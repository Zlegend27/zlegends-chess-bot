"""Makes the small copies of Chess Tactica's pictures that players download:

  worlds/<id>/{far,back,near,mid}.jpg -> .webp   about half the size, at a
                                       quality (82 to 88) with no difference to see
  env/<world>/<TEXTURES>.jpg -> .webp   the same
  env/<world>/sky.hdr                 -> sky.webp   about a tenth

The .jpg and .hdr files stay as the sources (the film scripts read them too).
Run again after any of them changes:  python3 scripts/tactica-webp.py

A sky is only ever used for reflections, so it is kept as an ordinary
picture of the logarithm of its light: 0 to 255 covers the range (from, to,
in stops) written in src/tactica/sets/skyRanges.js, and art.js reads it back."""
import glob, io, json, os
from multiprocessing import Pool
import numpy as np
from PIL import Image

T = "public/tactica"
# The textures in env/ the game still lays on things (art() and dress()).
TEXTURES = ["bin/snow_diff", "bin/snow_nor", "volcano/lava_diff", "volcano/lava_glow"]


def psnr(a, b):
    d = np.asarray(a, float) - np.asarray(b, float)
    return 10 * np.log10(65025 / max((d ** 2).mean(), 1e-9))


def webp(im, least, qualities=(82, 85, 88)):
    """The smallest that is at least this close. 88 is the most: past it a
    busy, grainy ground only gets bigger, not better to look at."""
    for q in qualities:
        x = io.BytesIO()
        im.save(x, "WEBP", quality=q, method=6)
        close = psnr(im, Image.open(x).convert("RGB"))
        if close >= least:
            break
    return x.getvalue(), q, close


def read_hdr(path):
    b = open(path, "rb").read()
    i = b.index(b"\n\n") + 2
    j = b.index(b"\n", i)
    _, h, _, w = b[i:j].split()
    h, w, p = int(h), int(w), j + 1
    out = np.zeros((h, 4, w), np.uint8)
    for y in range(h):
        assert b[p] == 2 and b[p + 1] == 2
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[p]
                p += 1
                if n > 128:
                    out[y, c, x:x + n - 128] = b[p]
                    p += 1
                    x += n - 128
                else:
                    out[y, c, x:x + n] = np.frombuffer(b[p:p + n], np.uint8)
                    p += n
                    x += n
    e = out[:, 3].astype(int)
    return np.stack([out[:, c] * np.where(e > 0, 2.0 ** (e - 136), 0) for c in range(3)], -1)


def shrink(f):
    im = Image.open(f).convert("RGB")
    data, q, close = webp(im, 44)
    if len(data) > 0.85 * os.path.getsize(f):  # all grain: that is what costs
        data, q, close = webp(im, 0, (78,))
    return data, q, close


def small(a, k=16):
    h, w, _ = a.shape
    return a.reshape(h // k, k, w // k, k, 3).mean((1, 3))


total, ranges = [0, 0], {}
worlds = sorted(glob.glob(f"{T}/worlds/*/*.jpg")) + [f"{T}/env/{n}.jpg" for n in TEXTURES]
with Pool() as pool:
    made = pool.map(shrink, worlds)
for f, (data, q, close) in zip(worlds, made):
    open(f[:-4] + ".webp", "wb").write(data)
    was, now = os.path.getsize(f), len(data)
    total[0] += was; total[1] += now
    print(f"{f[len(T) + 1:]:28} {was // 1024:5} -> {now // 1024:4} KB  q{q}  {close:.1f} dB")

for f in sorted(glob.glob(f"{T}/env/*/sky.hdr")):
    light = read_hdr(f)
    hi = float(np.log2(light.max()))
    lo = float(np.log2(max(np.percentile(light[light > 0], 1) / 2, light.mean() / 4096)))
    log = np.clip((np.log2(np.maximum(light, 2.0 ** lo)) - lo) / (hi - lo), 0, 1)
    im = Image.fromarray(np.round(log * 255).astype(np.uint8))
    x = io.BytesIO()
    im.save(x, "WEBP", quality=95, method=6)
    back = 2.0 ** (np.asarray(Image.open(x).convert("RGB")) / 255 * (hi - lo) + lo)
    a, b = small(light), small(back)
    off = np.abs(b - a) / (a + light.mean() * 0.02)
    folder = os.path.dirname(f)
    open(f"{folder}/sky.webp", "wb").write(x.getvalue())
    ranges[os.path.basename(folder)] = [round(lo, 4), round(hi, 4)]
    was, now = os.path.getsize(f), len(x.getvalue())
    total[0] += was; total[1] += now
    print(f"{f[len(T) + 1:]:28} {was // 1024:5} -> {now // 1024:4} KB  range {lo:.1f}..{hi:.1f}  average light {back.mean() / light.mean():.3f}, off by {off.mean() * 100:.1f}% (worst patch {off.max() * 100:.0f}%)")
open("src/tactica/sets/skyRanges.js", "w").write(
    "/* Written by scripts/tactica-webp.py: the light each sky.webp covers, in stops. */\n"
    f"export const SKY_RANGES = {json.dumps(ranges)};\n")
print(f"all: {total[0] / 1e6:.1f} -> {total[1] / 1e6:.1f} MB")
