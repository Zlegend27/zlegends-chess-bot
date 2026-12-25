/* Turns a heartbreak replay into a video file on the player's own device;
   nothing is uploaded. Where the browser can make an MP4 with sound itself,
   every frame is drawn and packed as fast as it goes. Older iPhones and
   Firefox can't, so there the canvas is recorded while it plays through
   once, which takes as long as the replay does. */
import { AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from "mediabunny";
import { FILM_H, FILM_W } from "./film";

const FPS = 30;
const VIDEO_BITS = 6_000_000, AUDIO_BITS = 128_000;
/* Recorded live, a smaller picture keeps an older phone smooth. */
const LIVE_SCALE = 2 / 3;
const LIVE_TYPES = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];

const canvasFor = (scale) => {
  const c = document.createElement("canvas");
  c.width = Math.round(FILM_W * scale); c.height = Math.round(FILM_H * scale);
  return c;
};
const breathe = () => new Promise((r) => setTimeout(r, 0));
const canPack = async (sound) => {
  try {
    return typeof VideoEncoder !== "undefined" && await canEncodeVideo("avc", { width: FILM_W, height: FILM_H, bitrate: VIDEO_BITS })
      && (!sound || await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: sound.sampleRate, bitrate: AUDIO_BITS }));
  } catch { return false; }
};
const liveType = () => (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream
  ? null : LIVE_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null);

async function pack(film, sound, signal, onProgress) {
  const canvas = canvasFor(1);
  const g = canvas.getContext("2d");
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const video = new CanvasSource(canvas, { codec: "avc", bitrate: VIDEO_BITS });
  output.addVideoTrack(video, { frameRate: FPS });
  const audio = sound && new AudioBufferSource({ codec: "aac", bitrate: AUDIO_BITS });
  if (audio) output.addAudioTrack(audio);
  try {
    await output.start();
    if (audio) { await audio.add(sound); audio.close(); }
    const frames = Math.round(film.length * FPS);
    for (let i = 0; i < frames; i++) {
      if (signal.aborted) throw new DOMException("closed", "AbortError");
      film.draw(g, i / FPS);
      await video.add(i / FPS, 1 / FPS);
      onProgress(i / frames);
      await breathe(); // the preview keeps playing meanwhile
    }
    await output.finalize();
  } catch (e) {
    if (output.state !== "finalized" && output.state !== "canceled") await output.cancel().catch(() => {});
    throw e;
  }
  return new File([output.target.buffer], "heartbreak.mp4", { type: "video/mp4" });
}

function recordLive(film, sound, audioCtx, type, signal, onProgress) {
  return new Promise((resolve, reject) => {
    const canvas = canvasFor(LIVE_SCALE);
    const g = canvas.getContext("2d");
    film.draw(g, 0);
    const stream = canvas.captureStream(FPS);
    let source = null;
    if (sound && audioCtx?.state === "running") {
      const out = audioCtx.createMediaStreamDestination();
      source = audioCtx.createBufferSource();
      source.buffer = sound; source.connect(out);
      out.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: VIDEO_BITS });
    const parts = [];
    let raf = 0;
    const stop = () => { cancelAnimationFrame(raf); if (recorder.state !== "inactive") recorder.stop(); };
    recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    recorder.onerror = (e) => { stop(); reject(e.error ?? new Error("recording failed")); };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const plain = type.split(";")[0];
      if (signal.aborted) reject(new DOMException("closed", "AbortError"));
      else if (!parts.length) reject(new Error("nothing was recorded"));
      else resolve(new File(parts, plain === "video/mp4" ? "heartbreak.mp4" : "heartbreak.webm", { type: plain }));
    };
    signal.addEventListener("abort", stop);
    recorder.start(500);
    source?.start();
    const started = performance.now();
    const frame = () => {
      const t = (performance.now() - started) / 1000;
      film.draw(g, Math.min(t, film.length - 0.01));
      onProgress(Math.min(1, t / film.length));
      if (t < film.length) raf = requestAnimationFrame(frame); else stop();
    };
    raf = requestAnimationFrame(frame);
  });
}

/** The replay as a video File, or null if this browser can't make one.
 *  `audioCtx`: a running AudioContext, needed only for live recording. */
export async function makeVideo(film, sound, { audioCtx, signal, onProgress = () => {} }) {
  if (await canPack(sound)) return pack(film, sound, signal, onProgress);
  const type = liveType();
  if (type) return recordLive(film, sound, audioCtx, type, signal, onProgress);
  return (await canPack(null)) ? pack(film, null, signal, onProgress) : null;
}
