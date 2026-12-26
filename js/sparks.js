/* =====================================================================
   디스플레이에 나오는 그림. 밤바다 위의 불꽃놀이와, 낮의 배경화면입니다.

     const show = new Sparks(wall);
     show.set(clock, day);         clock: 불꽃의 시계 (초), day: 배경화면으로 바뀐 정도
     show.render(gl);              달라졌을 때만 다시 그립니다
     show.map                      그림. 밝기는 눌러 담지 않고 빛의 양 그대로 둡니다

   불꽃은 영상이 아니라 식입니다. 시계의 어느 때든 곧바로 그릴 수 있어, 거꾸로 넘기면 꽃이 오므라듭니다.
   그림은 작아지는 그림(mipmap)까지 함께 만들어 둡니다. 가로 64, 세로 36칸짜리가 곧 조명판의 밝기입니다(js/panel.js).
   ===================================================================== */
import { T } from './stage.js';

const [W, H] = [1280, 720];
const SLOTS = 13;                  // 한꺼번에 떠 있을 수 있는 꽃
const EACH = 260;                  // 꽃 하나의 불씨
const CYCLE = 4.6;                 // 같은 자리에서 다시 쏘아 올리기까지 (초)
const SEG = 7;                     // 꼬리의 마디
const SEA = -0.52;                 // 수평선의 높이 (-1 – 1)

const TONES = [['#ffb45a', '#ff5a2a'], ['#ff4f8a', '#ffb0c8'], ['#5aa8ff', '#c9e4ff'], ['#ffd98a', '#ff9a3c'], ['#9a6bff', '#ff7ad0'], ['#5dffb8', '#d8fff0'], ['#fff1d6', '#ffc46b']].map((p) => p.map((c) => new T.Color(c)));
const pick = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7 + 3.3) * 43758.5453; return x - Math.floor(x); };

const target = (o) => new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, ...o });

export class Sparks {
  constructor(wall) {
    this.raw = target();
    this.rt = target();
    this.map = this.rt.texture;
    this.u = {
      uAt: { value: Array.from({ length: SLOTS }, () => new T.Vector4()) },      // 터진 자리, 나이, 크기
      uHue: { value: Array.from({ length: SLOTS }, () => new T.Color()) },
      uTip: { value: Array.from({ length: SLOTS }, () => new T.Color()) },
      uKind: { value: Array.from({ length: SLOTS }, () => new T.Vector2()) },    // 늘어지는 정도, 고리인지
      uRaw: { value: this.raw.texture }, uWall: { value: wall }, uDay: { value: 0 }, uClock: { value: 0 },
    };
    this.eye = new T.PerspectiveCamera();
    this.sky = new T.Scene().add(this.fire());
    this.film = new T.Scene().add(this.compose());
  }

  fire() {
    const g = new T.InstancedBufferGeometry();
    const [P, I] = [[], []];
    for (let i = 0; i <= SEG; i++) { P.push(i / SEG, -1, 0, i / SEG, 1, 0); if (i) I.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    const dir = new Float32Array(SLOTS * EACH * 4);
    const more = new Float32Array(SLOTS * EACH * 2);
    for (let s = 0; s < SLOTS; s++) for (let i = 0; i < EACH; i++) {
      // 공 위에 고르게 흩은 방향. 화면에는 앞뒤를 눌러 그립니다
      const y = 1 - (2 * (i + 0.5)) / EACH;
      const a = i * 2.39996 + s;
      const r = Math.sqrt(1 - y * y);
      dir.set([r * Math.cos(a), y, r * Math.sin(a), pick(i, s)], (s * EACH + i) * 4);
      more.set([s, (i / EACH) * Math.PI * 2], (s * EACH + i) * 2);
    }
    g.setAttribute('aDir', new T.InstancedBufferAttribute(dir, 4));
    g.setAttribute('aMore', new T.InstancedBufferAttribute(more, 2));
    g.instanceCount = SLOTS * EACH;
    const m = new T.Mesh(g, new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
      vertexShader: `
        attribute vec4 aDir; attribute vec2 aMore;
        uniform vec4 uAt[${SLOTS}]; uniform vec3 uHue[${SLOTS}], uTip[${SLOTS}]; uniform vec2 uKind[${SLOTS}];
        varying vec3 vC; varying float vX;
        void main() {
          int k = int(aMore.x + .5); vec4 at = uAt[k]; vec2 kind = uKind[k];
          float seed = aDir.w, age = at.z, u = position.x;
          vec3 d = mix(aDir.xyz * mix(.72, 1.06, seed), vec3(cos(aMore.y), sin(aMore.y) * .42, .3) * mix(.97, 1.03, seed), kind.y);
          float tail = mix(.2, .85, kind.x) * smoothstep(0., .5, age), a = max(age - tail * u, 0.);
          float drag = mix(2.5, 1.7, kind.x), out_ = 1. - exp(-a * drag);
          vec2 p = at.xy + d.xy * at.w * out_ - vec2(0., .075 * a * a * mix(1., 1.9, kind.x));
          vec2 v = d.xy * at.w * drag * exp(-a * drag) - vec2(0., .15 * a * mix(1., 1.9, kind.x)) + 1e-5;
          vec2 n = normalize(vec2(-v.y, v.x));
          float life = mix(2., 3.3, kind.x) * mix(.72, 1.05, seed), fade = smoothstep(life, life * .42, age) * step(1e-4, age);
          float wink = mix(1., .35 + 1.3 * step(.5, fract(seed * 57. + age * (3. + seed * 5.))), smoothstep(life * .4, life * .75, age));
          vX = position.y;
          vC = mix(mix(vec3(1., .96, .88), uHue[k], smoothstep(0., .28, age)), uTip[k], smoothstep(.75, 1.7, age)) * fade * wink * pow(1. - u, 1.6) * mix(11., 3.6, smoothstep(0., .8, age));
          p += n * position.y * .0052 * (1. - .6 * u);
          gl_Position = fade > 0. ? vec4(p.x / ${(W / H).toFixed(5)}, p.y, 0., 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: 'varying vec3 vC; varying float vX; void main() { gl_FragColor = vec4(vC * exp(-vX * vX * 3.4), 1.); }',
    }));
    m.frustumCulled = false;
    return m;
  }

  compose() {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: this.u, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `
        varying vec2 vUv; uniform sampler2D uRaw, uWall; uniform vec4 uAt[${SLOTS}]; uniform vec3 uHue[${SLOTS}]; uniform float uDay, uClock;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
        /** 작아진 그림은 칸이 져 보이므로 반 칸씩 비켜 여러 번 읽습니다 */
        vec3 soft(vec2 uv, float lod) {
          vec2 e = exp2(lod) / vec2(${W}., ${H}.); vec3 c = textureLod(uRaw, uv, lod).rgb * .2;
          for (int i = 0; i < 8; i++) { float a = float(i) * .7854 + .39; c += textureLod(uRaw, uv + vec2(cos(a), sin(a)) * e * (i % 2 == 0 ? .8 : 1.5), lod).rgb * (i % 2 == 0 ? .12 : .08); }
          return c;
        }
        vec3 bloom(vec2 uv) { return textureLod(uRaw, uv, 0.).rgb + soft(uv, 2.).rgb * .5 + soft(uv, 4.).rgb * .55; }
        /** 터지는 순간 하늘과 연기를 물들이는 빛 */
        vec3 flash(vec2 p) {
          vec3 c = vec3(0.);
          for (int i = 0; i < ${SLOTS}; i++) { vec4 a = uAt[i]; if (a.z <= 0.) continue; vec2 d = p - a.xy; c += uHue[i] * exp(-dot(d, d) * 2.6) * exp(-a.z * 1.5) * a.w; }
          return c;
        }
        float ridge(float x) { return ${SEA.toFixed(2)} + .035 + .11 * noise(vec2(x * 1.3 + 4., 1.)) + .03 * noise(vec2(x * 5., 2.)); }
        void main() {
          vec2 p = (vUv * 2. - 1.) * vec2(${(W / H).toFixed(5)}, 1.);
          vec3 c;
          if (p.y > ${SEA.toFixed(2)}) {
            float smoke = noise(p * 2.6 + 3.) * .6 + noise(p * 6.) * .4;
            c = mix(vec3(.0016, .0026, .008), vec3(.0001, .0002, .0008), smoothstep(-.5, .7, p.y)) + flash(p) * (.012 + .1 * smoke * smoke);
            vec2 g = p * 46., q = floor(g); float s = hash(q);
            c += vec3(.75, .85, 1.) * step(.972, s) * exp(-dot(fract(g) - .5, fract(g) - .5) * 46.) * (s - .97) * 14. * smoothstep(-.3, .3, p.y);
            float hill = ridge(p.x), px = 2. / ${H}.;
            c = mix(c, vec3(.0009, .001, .002) + flash(vec2(p.x, -.2)) * .006, smoothstep(px, -px, p.y - hill));
            vec2 l = vec2(p.x * 58., (p.y - ${SEA.toFixed(2)}) * 58.), li = floor(l); float on = hash(li + 9.);
            float town = step(1. - .5 * exp(-li.y * .55) * smoothstep(.25, .6, noise(vec2(p.x * 2.2, 7.))), on) * step(li.y * .0172 + ${SEA.toFixed(2)}, hill - .02);
            c += mix(vec3(1., .55, .2), vec3(1., .86, .66), hash(li + 2.)) * town * exp(-dot(fract(l) - .5, fract(l) - .5) * 26.) * .8;
          } else {
            // 물결. 멀수록 잘고, 비친 불빛은 위아래로 늘어집니다
            float deep = ${SEA.toFixed(2)} - p.y, far = 1. / (deep + .035);
            vec3 sum = vec3(0.); float all = 0.;
            for (int i = 0; i < 7; i++) {
              float k = float(i) / 6., w = 1. - k * .6;
              vec2 r = vec2(noise(vec2(p.x * 16. * (1. + far * .06), far * 5. + float(i) * 3.)) - .5, noise(vec2(p.x * 7., far * 8. + float(i) * 5.)) - .5);
              vec2 at = vec2(p.x + r.x * (.03 + deep * .22), ${SEA.toFixed(2)} + deep * (.9 + k * 1.5) + r.y * (.05 + deep * .8));
              sum += (textureLod(uRaw, vec2(at.x / ${(W / H).toFixed(5)}, at.y) * .5 + .5, 1.5 + k * 2.).rgb * 1.5 + flash(at) * .1) * w; all += w;
            }
            float town = smoothstep(.25, .6, noise(vec2(p.x * 2.2, 7.))) * hash(vec2(floor(p.x * 58.), 3.)) * exp(-deep * 13.) * (.4 + .6 * noise(vec2(p.x * 30., far * 9.)));
            c = sum / all * mix(.75, .38, smoothstep(0., .4, deep)) + vec3(1., .6, .3) * town * .22 + vec3(.0007, .001, .003);
          }
          c += bloom(vUv) * step(${SEA.toFixed(2)}, p.y);
          vec3 day = texture2D(uWall, vec2(vUv.x, 1. - vUv.y)).rgb;
          c = mix(c, -log(1. - min(day, .97)), uDay);
          gl_FragColor = vec4(min(c, 24.), 1.);
        }`,
    }));
    m.frustumCulled = false;
    return m;
  }

  set(clock, day) {
    if (this.clock === clock && this.day === day) return;
    this.clock = clock;
    this.day = day;
    this.stale = true;
    const { uAt, uHue, uTip, uKind } = this.u;
    this.u.uDay.value = day;
    this.u.uClock.value = clock;
    for (let i = 0; i < SLOTS; i++) {
      const q = clock / CYCLE - i / SLOTS + 1;
      const n = Math.floor(q);
      const r = (k) => pick(i + k * 0.37, n + k);
      const side = ((i * 5) % SLOTS) / (SLOTS - 1) * 2 - 1;                     // 잇달아 터지는 꽃은 서로 떨어진 자리에 핍니다
      const age = (q - n) * CYCLE;
      const willow = r(4) > 0.72 ? 1 : 0;
      uAt.value[i].set(side * 1.28 + 0.24 * (r(1) - 0.5), 0.12 + 0.5 * r(2), age, (willow ? 0.6 : 0.4) + 0.24 * r(3));
      const [a, b] = TONES[willow ? 3 : Math.floor(r(5) * TONES.length)];
      uHue.value[i].copy(a);
      uTip.value[i].copy(b);
      uKind.value[i].set(willow, !willow && r(6) > 0.8 ? 1 : 0);
    }
  }
  render(gl) {
    if (!this.stale) return;
    this.stale = false;
    const { toneMapping } = gl;
    gl.toneMapping = T.NoToneMapping;
    if (this.day < 1) { gl.setRenderTarget(this.raw); gl.clear(); gl.render(this.sky, this.eye); }
    gl.setRenderTarget(this.rt);
    gl.render(this.film, this.eye);
    gl.setRenderTarget(null);
    gl.toneMapping = toneMapping;
  }
}
