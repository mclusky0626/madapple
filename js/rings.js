/* =====================================================================
   유리 고리. 소리가 지나간 자리를 유리로 남깁니다.

   고리는 속이 찬 유리 대롱입니다. 빛이 들어갈 때와 나올 때 두 번 꺾이는 것을 그대로 셈하고,
   방금 그린 화면에서 그 꺾인 자리를 찾아 옵니다. 그래서 뒤에 선 케이스가 정말로 휘어 보입니다.
   빛깔 여섯 가지가 저마다 조금씩 다르게 꺾여 가장자리에 무지개가 맺힙니다.
   ===================================================================== */
import { T } from './stage.js';
import { LIGHT } from './pods.js';

const MAX = 10;

export class Rings {
  constructor(shared) {
    const list = (f) => Array.from({ length: MAX }, f);
    this.items = [];
    this.u = {
      ...shared,
      uRing: { value: list(() => new T.Vector4(0, 0, 0, 1)) },   // 가운데와 반지름
      uWay: { value: list(() => new T.Vector4(0, 1, 0, 0.1)) },  // 고리가 바라보는 쪽과 대롱의 굵기
      uClear: { value: list(() => 0) },                          // 진하기
      uSeen: { value: null },                                    // 고리가 없는 화면
      uReach: { value: 5 },                                      // 고리에서 그 뒤까지의 거리
      uSplit: { value: 1.6 },                                    // 무지개의 세기
    };
    const g = new T.InstancedBufferGeometry();
    const [U, V] = [200, 20];
    const P = [];
    const I = [];
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) P.push((i / U) * Math.PI * 2, (j / V) * Math.PI * 2, 0);
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j; const b = a + V + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.instanceCount = MAX;
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({
      glslVersion: '300 es',
      uniforms: this.u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: /* glsl */`
        uniform vec4 uRing[${MAX}], uWay[${MAX}];
        uniform float uClear[${MAX}];
        out vec3 vW, vN, vT;
        flat out float vA;
        void main() {
          int i = gl_InstanceID;
          vec3 a = normalize(uWay[i].xyz);
          vec3 s = normalize(cross(a, abs(a.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t = cross(a, s);
          vec3 o = s * cos(position.x) + t * sin(position.x);
          vN = o * cos(position.y) + a * sin(position.y);
          vT = t * cos(position.x) - s * sin(position.x);
          vW = uRing[i].xyz + o * uRing[i].w + vN * uWay[i].w;
          vA = uClear[i];
          gl_Position = vA > 0. ? projectionMatrix * viewMatrix * vec4(vW, 1.) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */`
        precision highp float;
        in vec3 vW, vN, vT;
        flat in float vA;
        out vec4 color;
        uniform mat4 projectionMatrix;
        uniform sampler2D uFloor, uSeen;
        uniform vec2 uFloorIs;
        uniform float uSplit, uReach;
        ${LIGHT}
        /* 점 p에서 d로 나간 빛이 닿는 곳. 똑바로 지나온 빛은 화면에서, 많이 꺾인 빛은 스튜디오에서 찾습니다 */
        vec4 beyond(vec3 p, vec3 d, vec3 ahead) {
          vec4 q = projectionMatrix * viewMatrix * vec4(p + d * uReach, 1.);
          vec2 uv = q.xy / q.w * .5 + .5, e = abs(uv - .5);
          float seen = smoothstep(.5, .45, max(e.x, e.y)) * smoothstep(.12, .6, dot(d, ahead)) * step(0., q.w);
          vec3 c = studio(d, .06);
          if (d.y < -.01) {
            float t = p.y / -d.y;
            vec2 g = p.xz + d.xz * t, at = vec2(g.x, -g.y) / uFloorIs.x + .5, o = abs(at - .5);
            c = mix(c, textureLod(uFloor, at, 1.2 + min(t * .05, 2.)).rgb, smoothstep(.5, .4, max(o.x, o.y)) * smoothstep(0., .12, -d.y));
          }
          return mix(vec4(film(c), 1.), textureLod(uSeen, uv, 0.), seen);
        }
        void main() {
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN), A = normalize(vT);
          if (dot(N, V) < 0.) discard;
          vec3 c = vec3(0.), sum = vec3(0.);
          float a = 0.;
          for (int k = 0; k < 6; k++) {
            float w = float(k) / 5., n = 1.45 + (w - .4) * .1 * uSplit;
            vec3 t1 = refract(-V, N, 1. / n);
            vec3 q = t1 - A * dot(t1, A);
            vec3 N2 = normalize(N - 2. * q * dot(N, q) / max(dot(q, q), 1e-5));
            vec3 d = refract(t1, -N2, n);
            if (dot(d, d) < .01) d = reflect(t1, -N2);
            vec3 hue = vec3(smoothstep(.62, .1, w), 1. - smoothstep(.0, .42, abs(w - .45)), smoothstep(.4, .9, w));
            vec4 b = beyond(vW, d, -V);
            c += b.rgb * hue; sum += hue; a += b.a / 6.;
          }
          c /= sum;
          float nv = max(dot(N, V), 0.), f = .04 + .96 * pow(1. - nv, 5.);
          c = mix(c, film(studio(reflect(-V, N), .02)), f);
          color = vec4(c, mix(a, 1., f)) * vA;
        }`,
      premultipliedAlpha: true,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (gl) => { // 고리를 그리기 직전의 화면을 떠 둡니다
      const { width, height } = gl.domElement;
      let t = this.u.uSeen.value;
      if (!t || t.image.width !== width || t.image.height !== height) {
        if (t) t.dispose();
        t = this.u.uSeen.value = new T.FramebufferTexture(width, height);
        t.minFilter = t.magFilter = T.LinearFilter;
      }
      gl.copyFramebufferToTexture(t);
    };
  }

  /** 소리 하나가 고리로 퍼집니다. at 자리, axis 방향, from → to 반지름, wide 굵기, life 초, ease 처음에 얼마나 세게 */
  fire(o) { this.items.push({ axis: [0, 1, 0], from: 1, to: 20, wide: 0.4, life: 1, ease: 2.4, drift: 0, light: 1, delay: 0, ...o, t: 0 }); if (this.items.length > MAX) this.items.shift(); }
  clear() { this.items.length = 0; }

  /** 흐르는 고리가 있으면 true */
  step(dt) {
    for (const r of this.items) r.t += dt;
    this.items = this.items.filter((r) => r.t - r.delay < r.life);
    const { uRing, uWay, uClear } = this.u;
    for (let i = 0; i < MAX; i++) {
      const r = this.items[i];
      const x = r ? (r.t - r.delay) / r.life : -1;
      if (x < 0) { uClear.value[i] = 0; continue; }
      const go = (1 - Math.exp(-r.ease * x)) / (1 - Math.exp(-r.ease));
      const far = r.drift * go;
      uRing.value[i].set(r.at[0] + r.axis[0] * far, r.at[1] + r.axis[1] * far, r.at[2] + r.axis[2] * far, r.from + (r.to - r.from) * go);
      uWay.value[i].set(...r.axis, r.wide * (1 - x) ** 0.7 * Math.min(1, x * 9 + 0.15));
      uClear.value[i] = r.light * Math.min(1, x * 12, (1 - x) * 2.2);
    }
    this.mesh.visible = this.items.length > 0;
    return this.mesh.visible;
  }
}
