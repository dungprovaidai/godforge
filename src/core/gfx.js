// Renderer + anime post pipeline: HDR scene -> depth-edge ink lines -> mip bloom -> grade.
import * as THREE from 'three';

const VS = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BRIGHT = /* glsl */`
uniform sampler2D tSrc; uniform vec2 texel; uniform float threshold;
varying vec2 vUv;
void main(){
  vec3 c = vec3(0.0);
  c += texture2D(tSrc, vUv + texel*vec2(-1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0, 1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0, 1.0)).rgb;
  c *= 0.25;
  c = min(c, vec3(12.0));
  float m = max(c.r, max(c.g, c.b));
  float k = smoothstep(threshold - 0.15, threshold + 0.6, m);
  gl_FragColor = vec4(c * k, 1.0);
}`;

const DOWN = /* glsl */`
uniform sampler2D tSrc; uniform vec2 texel;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0, 1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;

const UP = /* glsl */`
uniform sampler2D tSrc; uniform vec2 texel; uniform float weight;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0, 0.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0, 0.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + texel*vec2( 0.0,-1.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + texel*vec2( 0.0, 1.0)).rgb * 2.0;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0,-1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2(-1.0, 1.0)).rgb;
  c += texture2D(tSrc, vUv + texel*vec2( 1.0, 1.0)).rgb;
  gl_FragColor = vec4(c / 16.0 * weight, 1.0);
}`;

const COMPOSITE = /* glsl */`
uniform sampler2D tColor, tDepth, tBloom;
uniform vec2 texel;
uniform float near, far, lineWidth, bloomStrength, flash, vignette, aberr, desat;
uniform vec3 flashColor, tint;
uniform vec4 haze; // xy centre (uv), z radius, w strength
uniform float time;
varying vec2 vUv;
float invZ(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  float z = near * far / (far - d * (far - near));
  return 1.0 / z;
}
vec3 toSRGB(vec3 c){
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c));
}
// compress by the brightest channel so hot orange stays orange, and only the very hottest turns white
vec3 tone(vec3 x){
  const float a = 0.74;
  float m = max(x.r, max(x.g, x.b));
  if (m <= a) return x;
  float mm = a + (1.0 - a) * (1.0 - exp(-(m - a) / (1.0 - a) * 0.6));
  vec3 c = x * (mm / m);
  return mix(c, vec3(mm), smoothstep(2.2, 8.0, m) * 0.7);
}
void main(){
  vec2 uv = vUv;
  if (haze.w > 0.001) {
    vec2 dh = uv - haze.xy; dh.x *= texel.y / texel.x;
    float f = haze.w * smoothstep(haze.z, 0.0, length(dh));
    uv += vec2(sin(uv.y * 90.0 - time * 7.0), cos(uv.x * 70.0 + time * 5.0)) * 0.0022 * f;
  }
  vec3 col;
  if (aberr > 0.001) {
    vec2 dir = (uv - 0.5) * aberr * 0.02;
    col.r = texture2D(tColor, uv + dir).r;
    col.g = texture2D(tColor, uv).g;
    col.b = texture2D(tColor, uv - dir).b;
  } else col = texture2D(tColor, uv).rgb;

  vec2 o = texel * lineWidth;
  float c = invZ(uv);
  float l = invZ(uv - vec2(o.x, 0.0)), r = invZ(uv + vec2(o.x, 0.0));
  float u = invZ(uv + vec2(0.0, o.y)), d = invZ(uv - vec2(0.0, o.y));
  float a1 = invZ(uv + o * 0.72), a2 = invZ(uv - o * 0.72);
  float b1 = invZ(uv + vec2(o.x, -o.y) * 0.72), b2 = invZ(uv - vec2(o.x, -o.y) * 0.72);
  float mw = max(c, max(max(l, r), max(u, d)));
  float lap = (abs(l + r - 2.0*c) + abs(u + d - 2.0*c) + 0.6*abs(a1 + a2 - 2.0*c) + 0.6*abs(b1 + b2 - 2.0*c)) / mw;
  float edge = smoothstep(0.0075, 0.024, lap);
  float z = 1.0 / mw;
  edge *= 1.0 - smoothstep(9.0, 45.0, z) * 0.7;
  edge *= 1.0 - step(160.0, z);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  edge *= 1.0 - smoothstep(1.1, 2.4, lum); // glowing things keep their glow
  col = mix(col, col * 0.12 + vec3(0.012, 0.004, 0.014), edge * 0.92);

  col += texture2D(tBloom, uv).rgb * bloomStrength;
  col = tone(col);
  float g = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(g), col, 1.12 - desat);
  col *= tint;
  vec2 q = vUv - 0.5;
  col *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(q, q) * 2.0);
  col = mix(col, flashColor, clamp(flash, 0.0, 1.0));
  gl_FragColor = vec4(toSRGB(clamp(col, 0.0, 1.0)), 1.0);
}`;

export class Gfx {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(1);
    this.scale = 1;
    this.samples = 4;
    this.width = 2; this.height = 2;
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    const mk = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.mBright = mk(BRIGHT, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 1.12 } });
    this.mDown = mk(DOWN, { tSrc: { value: null }, texel: { value: new THREE.Vector2() } });
    this.mUp = mk(UP, { tSrc: { value: null }, texel: { value: new THREE.Vector2() }, weight: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mComp = mk(COMPOSITE, {
      tColor: { value: null }, tDepth: { value: null }, tBloom: { value: null }, texel: { value: new THREE.Vector2() },
      near: { value: 0.05 }, far: { value: 400 }, lineWidth: { value: 1.3 }, bloomStrength: { value: 0.5 },
      flash: { value: 0 }, flashColor: { value: new THREE.Color(1, 0.9, 0.7) }, tint: { value: new THREE.Color(1, 1, 1) },
      vignette: { value: 0.34 }, aberr: { value: 0 }, desat: { value: 0 }, haze: { value: new THREE.Vector4(0.5, 0.5, 0.2, 0) }, time: { value: 0 },
    });
    this.mips = [];
  }

  get params() { return this.mComp.uniforms; }

  setSize(w, h) {
    this.cssW = w; this.cssH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
    const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr));
    this.width = W; this.height = H;
    this.renderer.setSize(W, H, false);
    this.rt?.dispose();
    this.mips.forEach((m) => m.dispose());
    const depth = new THREE.DepthTexture(W, H);
    depth.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: depth });
    this.mips = [];
    let mw = W >> 1, mh = H >> 1;
    for (let i = 0; i < 5; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(Math.max(1, mw), Math.max(1, mh), { type: THREE.HalfFloatType, depthBuffer: false }));
      mw >>= 1; mh >>= 1;
    }
    this.mComp.uniforms.texel.value.set(1 / W, 1 / H);
    this.mComp.uniforms.lineWidth.value = Math.max(1, H / 760);
  }

  pass(mat, target, clear = true) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.autoClear = clear;
    this.renderer.render(this.quadScene, this.quadCam);
    this.renderer.autoClear = true;
  }

  render(scene, camera, time) {
    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.render(scene, camera);

    const m = this.mips;
    this.mBright.uniforms.tSrc.value = this.rt.texture;
    this.mBright.uniforms.texel.value.set(0.5 / this.width, 0.5 / this.height);
    this.pass(this.mBright, m[0]);
    for (let i = 1; i < m.length; i++) {
      this.mDown.uniforms.tSrc.value = m[i - 1].texture;
      this.mDown.uniforms.texel.value.set(1 / m[i - 1].width, 1 / m[i - 1].height);
      this.pass(this.mDown, m[i]);
    }
    for (let i = m.length - 1; i > 0; i--) {
      this.mUp.uniforms.tSrc.value = m[i].texture;
      this.mUp.uniforms.texel.value.set(1 / m[i].width, 1 / m[i].height);
      this.mUp.uniforms.weight.value = 0.72;
      this.pass(this.mUp, m[i - 1], false);
    }
    const u = this.mComp.uniforms;
    u.tColor.value = this.rt.texture;
    u.tDepth.value = this.rt.depthTexture;
    u.tBloom.value = m[0].texture;
    u.near.value = camera.near;
    u.far.value = camera.far;
    u.time.value = time;
    this.pass(this.mComp, null);
  }
}
