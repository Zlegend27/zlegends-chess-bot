/* The finishing passes over every frame: bright things glow, the picture
   darkens toward its corners and takes the world's colour cast, and edges are
   smoothed. three.js's own passes do this in five full-screen steps (add the
   glow, grade, tone, smooth, and the copies between them), each reading and
   writing every pixel of a sharp phone screen. Here everything but the
   smoothing happens in one step, with the same sums in the same order. */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { Pass, FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { FXAAShader } from "three/examples/jsm/shaders/FXAAShader.js";

const VERTEX = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/* The glow, made as three.js makes it but left in its own small picture for
   the finish to add, instead of being blended over the whole frame. */
class Glow extends UnrealBloomPass {
  get texture() { return this.renderTargetsHorizontal[0].texture; }
  /* A blur shows nothing finer than this: on the sharpest screens it is
     made at the size it has at twice the page's pixels, which also keeps it
     as wide there as everywhere else. */
  setSize(w, h) { const k = Math.min(1, 2 / this.sharpness); super.setSize(Math.round(w * k), Math.round(h * k)); }
  draw(renderer, material, target) {
    this._fsQuad.material = material;
    renderer.setRenderTarget(target);
    renderer.clear();
    this._fsQuad.render(renderer);
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.getClearColor(this._oldClearColor);
    const alpha = renderer.getClearAlpha(), autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = readBuffer.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    this.draw(renderer, this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i], across = this.renderTargetsHorizontal[i], down = this.renderTargetsVertical[i];
      blur.uniforms.colorTexture.value = from.texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      this.draw(renderer, blur, across);
      blur.uniforms.colorTexture.value = across.texture;
      blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      this.draw(renderer, blur, down);
      from = down;
    }
    const mix = this.compositeMaterial.uniforms;
    mix.bloomStrength.value = this.strength;
    mix.bloomRadius.value = this.radius;
    mix.bloomTintColors.value = this.bloomTintColors;
    this.draw(renderer, this.compositeMaterial, this.renderTargetsHorizontal[0]);
    renderer.setClearColor(this._oldClearColor, alpha);
    renderer.autoClear = autoClear;
  }
}

/* Glow, grade, tone (ACES) and screen colours in one step, then the edges
   (FXAA) on the way to the screen, from a plain 8-bit picture. */
class Finish extends Pass {
  constructor(glow, smooth) {
    super();
    this.glow = glow;
    this.needsSwap = false;
    this.uniforms = {
      tDiffuse: { value: null }, tGlow: { value: null }, toneMappingExposure: { value: 1 },
      vignette: { value: 0.45 }, tint: { value: new THREE.Color("#ffffff") }, contrast: { value: 1.06 }, saturation: { value: 1 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: VERTEX, depthTest: false, depthWrite: false, toneMapped: false,
      fragmentShader: `uniform sampler2D tDiffuse, tGlow; uniform float vignette, contrast, saturation; uniform vec3 tint; varying vec2 vUv;
        ${THREE.ShaderChunk.tonemapping_pars_fragment}
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb + texture2D(tGlow, vUv).rgb;
          float edge = smoothstep(0.35, 0.95, length((vUv - 0.5) * vec2(1.0, 1.15)) * 1.25);
          c *= tint * (1.0 - vignette * edge);
          c = max(vec3(0.0), (c - 0.18) * contrast + 0.18);
          float grey = dot(c, vec3(0.299, 0.587, 0.114));
          c = max(vec3(0.0), mix(vec3(grey), c, saturation));
          gl_FragColor = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c), 1.0));
        }`,
    });
    this.quad = new FullScreenQuad(this.material);
    if (smooth) {
      this.picture = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
      this.edges = new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.clone(FXAAShader.uniforms), vertexShader: FXAAShader.vertexShader, fragmentShader: FXAAShader.fragmentShader,
        depthTest: false, depthWrite: false, toneMapped: false,
      });
      this.edges.uniforms.tDiffuse.value = this.picture.texture;
    }
  }
  /** Leaves the glow out from now on, on a phone that can't keep up. */
  dim(glow) {
    glow.enabled = false;
    this.noGlow ??= new THREE.DataTexture(new Uint8Array(4), 1, 1);
    this.noGlow.needsUpdate = true;
  }
  setSize(w, h) {
    this.picture?.setSize(w, h);
    this.edges?.uniforms.resolution.value.set(1 / w, 1 / h);
  }
  draw(renderer, material, target) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tGlow.value = this.noGlow ?? this.glow.texture;
    this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    this.draw(renderer, this.material, this.picture ?? null);
    if (this.picture) this.draw(renderer, this.edges, null);
  }
  dispose() {
    this.noGlow?.dispose();
    this.picture?.dispose();
    this.edges?.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}

/** { composer, bloom, grade }: `bloom` and `grade.uniforms` are what a
 *  world's look sets (scene.js setLook). `smooth` picks the edge smoothing
 *  over multisampling. */
export function finishing(renderer, scene, camera, smooth) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: smooth ? 0 : 4 }));
  const bloom = new Glow(new THREE.Vector2(256, 256), 0.45, 0.7, 0.9);
  Object.defineProperty(bloom, "sharpness", { get: () => renderer.getPixelRatio() });
  const grade = new Finish(bloom, smooth);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(grade);
  return { composer, bloom, grade };
}
