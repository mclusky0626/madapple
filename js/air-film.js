/* =====================================================================
   화면에 나오는 영상과, 화면 앞의 공기.

     const film = new Film(still, dawn);
     film.play(true);            보이는 동안에만 틉니다
     film.look();                새 장면이 왔는지 봅니다
     film.dawn(k);               마지막 장면의 사진으로 넘어간 정도 (0 – 1)
     film.render(gl);            달라졌을 때만 다시 그립니다
     film.map, film.time         그림(빛의 양)과 영상의 시각(초)

   영상은 국제우주정거장에서 찍은 지구의 밤입니다(tools/air/film.sh). 받지 못했거나 저절로 틀 수 없으면 한 장면의 사진이 대신합니다.
   Beam은 화면에서 나와 허공에 번지는 빛, Dust는 그 빛과 햇빛에 드러나는 먼지입니다.
   ===================================================================== */
import { T, texture, reduced } from './stage.js';
import { SCREEN } from './air-body.js';

const [W, H] = [1280, 720];
export class Film {
  constructor(still) {
    this.rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 });
    this.map = this.rt.texture;
    this.still = texture(still, false);
    this.u = { uA: { value: this.still }, uB: { value: this.still }, uFlip: { value: 1 }, uMix: { value: 0 } };
    this.eye = new T.PerspectiveCamera();
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vUv; uniform sampler2D uA, uB; uniform float uFlip, uMix;
        vec3 open(vec3 c, float gain) { c = pow(max(c - .02, 0.) / .98, vec3(2.2)); return c * gain * (1. + 1.4 * smoothstep(.45, 1., max(c.r, max(c.g, c.b)))); }
        void main() { vec3 c = open(texture2D(uA, vec2(vUv.x, mix(vUv.y, 1. - vUv.y, uFlip))).rgb, 1.35); if (uMix > 0.) c = mix(c, open(texture2D(uB, vec2(vUv.x, 1. - vUv.y)).rgb, 1.), uMix); gl_FragColor = vec4(c, 1.); }` }));
    m.frustumCulled = false;
    this.scene = new T.Scene().add(m);
    this.stale = true;
    this.turn = 0;
    this.time = 8;
    addEventListener('pointerup', () => { if (this.want && this.video?.paused) this.roll(); });
  }
  sunrise(img) { this.u.uB.value = texture(img, false); this.stale = true; }
  dawn(k) { if (k !== this.u.uMix.value) { this.u.uMix.value = k; this.stale = true; } }
  load() {
    if (this.video || reduced()) return;
    const v = this.video = document.createElement('video');
    Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto', src: new URL('../assets/air/night.mp4', import.meta.url).href });
    v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true');
    v.tabIndex = -1;
    v.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;z-index:-1'; // Safari는 문서 밖의 영상을 멈춰 두기도 합니다
    document.body.append(v);
  }
  roll() { this.video.play().catch(() => {}); }
  play(on) {
    if (on) this.load();
    if (on === this.want || !this.video) return;
    this.want = on;
    if (on) this.roll(); else this.video.pause();
  }
  look() {
    const v = this.video;
    if (v?.error && this.tex) { this.u.uA.value = this.still; this.u.uFlip.value = 1; this.tex = null; this.time = 8; this.stale = true; this.turn++; }
    if (!v || v.error || v.readyState < 2 || (!this.tex && v.paused)) return;
    const n = Math.floor(v.currentTime * 30);
    if (this.tex && n === this.at) return;
    this.at = n;
    this.time = v.currentTime;
    if (!this.tex) { this.tex = new T.VideoTexture(v); this.tex.generateMipmaps = false; this.u.uA.value = this.tex; this.u.uFlip.value = 0; }
    this.tex.needsUpdate = true;
    this.stale = true;
    this.turn++;
  }
  render(gl) {
    if (!this.stale) return;
    this.stale = false;
    const { toneMapping } = gl;
    gl.toneMapping = T.NoToneMapping;
    gl.setRenderTarget(this.rt);
    gl.render(this.scene, this.eye);
    gl.setRenderTarget(null);
    gl.toneMapping = toneMapping;
  }
}

const HALF = [SCREEN.w / 2, SCREEN.h / 2];
const DEEP = 46;
const GLOW = /* glsl */`
  uniform sampler2D uFilm; uniform float uBeam;
  /** 화면 앞의 한 점이 받는 빛 */
  vec3 spill(vec3 p) {
    float z = max(p.z - .4, 0.), s = 1. + z * .022; vec2 h = vec2(${HALF[0].toFixed(3)}, ${HALF[1].toFixed(3)}), q = p.xy / (h * s), e = smoothstep(1. + .012 * z, .86 - .012 * z, abs(q));
    vec2 uv = q * vec2(${(HALF[0] / (HALF[1] * 16 / 9)).toFixed(4)}, 1.) * .5 + .5;
    return p.z < .4 ? vec3(0.) : textureLod(uFilm, clamp(uv, .02, .98), 4. + z * .06).rgb * e.x * e.y * exp(-z * .085);
  }`;
/** 화면에서 나와 허공에 번지는 빛 */
export function Beam(film) {
  const u = { uFilm: { value: film }, uBeam: { value: 0 }, uTime: { value: 0 }, uEye: { value: new T.Vector3() } };
  const g = new T.BoxGeometry(HALF[0] * 4.2, HALF[1] * 4.2, DEEP);
  g.translate(0, 0, DEEP / 2 + 0.4);
  const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, side: T.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; uniform vec3 uEye; uniform float uTime; ${GLOW}
      float h1(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h1(i), h1(i + vec3(1., 0., 0.)), f.x), mix(h1(i + vec3(0., 1., 0.)), h1(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(h1(i + vec3(0., 0., 1.)), h1(i + vec3(1., 0., 1.)), f.x), mix(h1(i + vec3(0., 1., 1.)), h1(i + 1.), f.x), f.y), f.z); }
      void main() {
        vec3 d = normalize(vP - uEye), lo = vec3(${(-HALF[0] * 2.1).toFixed(2)}, ${(-HALF[1] * 2.1).toFixed(2)}, .4), hi = vec3(${(HALF[0] * 2.1).toFixed(2)}, ${(HALF[1] * 2.1).toFixed(2)}, ${DEEP + 0.4});
        vec3 a = (lo - uEye) / d, b = (hi - uEye) / d, n = min(a, b), x = max(a, b); float t0 = max(max(n.x, max(n.y, n.z)), 0.), t1 = min(x.x, min(x.y, x.z)), dt = (t1 - t0) / 26.;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 c = vec3(0.);
        for (int i = 0; i < 26; i++) { vec3 p = uEye + d * (t0 + dt * (float(i) + j)); vec3 s = spill(p); if (s.r + s.g + s.b > .001) c += s * (.35 + 1.1 * noise(p * vec3(.16, .2, .1) + vec3(uTime * .1, -uTime * .05, -uTime * .22))) * dt; }
        c = 1. - exp(-c * .085 * uBeam); c = pow(c * c / (c + .006), vec3(1. / 2.2)); gl_FragColor = vec4(c, 0.);
      }` }));
  m.frustumCulled = false;
  m.renderOrder = 30;
  return Object.assign(m, { u });
}
/** 떠다니는 먼지. 초점에서 벗어난 것은 크고 옅습니다 */
export function Dust(film, count = 640) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new Float32Array(count * 4);
  let r = 7;
  const next = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  for (let i = 0; i < at.length; i++) at[i] = next();
  g.setAttribute('aAt', new T.InstancedBufferAttribute(at, 4));
  g.instanceCount = count;
  const u = { uFilm: { value: film }, uBeam: { value: 0 }, uTime: { value: 0 }, uIn: { value: new T.Matrix4() }, uMid: { value: new T.Vector3() }, uSpan: { value: 40 }, uFocus: { value: 40 }, uSun: { value: new T.Vector3() }, uSunC: { value: new T.Vector3() }, uH: { value: 900 } };
  const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: `attribute vec4 aAt; varying vec2 vQ; varying vec3 vC; varying float vS; uniform float uTime, uSpan, uFocus, uH; uniform vec3 uMid, uSun, uSunC; uniform mat4 uIn; ${GLOW}
      void main() {
        vec3 w = aAt.xyz * uSpan + uSpan * vec3(.012, -.009, .007) * uTime * (.4 + aAt.w) + .6 * sin(uTime * .3 * (aAt.w + .4) + aAt.yzx * 20.) * uSpan * .012;
        w = mod(w - uMid + uSpan * .5, uSpan) - uSpan * .5 + uMid;                    // 카메라가 가는 곳마다 둘레를 채웁니다
        vec4 v = viewMatrix * vec4(w, 1.); float z = -v.z, px = projectionMatrix[1][1] * uH * .5 / max(z, .1);
        float blur = abs(z - uFocus) / max(z, .1) * uSpan * .0022 * px, own = .5 + .012 * uSpan * .04 * px, size = clamp(own + blur, .8, 11.);
        vec3 d = normalize(w - cameraPosition); float on = pow(max(dot(d, uSun), 0.), 14.);
        vC = (uSunC * (on * .11 + .003) + spill((uIn * vec4(w, 1.)).xyz) * uBeam * 1.6) * (.3 + aAt.w) * smoothstep(uSpan * .02, uSpan * .08, z) * min(1., own * own * 1.7 / (size * size));
        vQ = position.xy; vS = size; vec4 c = projectionMatrix * v; c.xy += position.xy * size / vec2(uH * projectionMatrix[1][1] / projectionMatrix[0][0], uH) * 2. * c.w;
        gl_Position = z > .05 && vC.r + vC.g + vC.b > .0006 ? c : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vS; void main() { float r = length(vQ); vec3 c = vC * smoothstep(1., 1. - min(.9, 1.5 / vS), r) * mix(1., .75 + .5 * r * r, step(4., vS)); gl_FragColor = vec4(pow(1. - exp(-c), vec3(1. / 2.2)) * step(.0004, c.r + c.g + c.b), 0.); }` }));
  m.frustumCulled = false;
  m.renderOrder = 40;
  return Object.assign(m, { u });
}
