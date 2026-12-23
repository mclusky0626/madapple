/* 초점이 나간 불빛들. 불빛 하나의 모양은 조리개 구멍의 모양이고, 크기는 구멍의 지름에 비례합니다.
   그래서 날 여섯 장이 닫히면 둥근 빛망울이 육각형으로 줄어들고, 점들이 이어져 글자가 됩니다. */
import { T } from './stage.js';
import { RES } from './fleet.js';

/* "안녕"의 획. 글자마다 가로세로 1인 네모 안에 그립니다. ['c', x, y, 반지름] 또는 점들 */
const GLYPHS = [
  [['c', 0.3, 0.27, 0.2], [[0.73, 0.02], [0.73, 0.64]], [[0.78, 0.31], [0.97, 0.31]], [[0.2, 0.7], [0.2, 0.97], [0.86, 0.97]]],
  [[[0.12, 0.05], [0.12, 0.5], [0.5, 0.5]], [[0.8, 0.02], [0.8, 0.62]], [[0.55, 0.17], [0.75, 0.17]], [[0.55, 0.37], [0.75, 0.37]], ['c', 0.52, 0.86, 0.17]],
];
const GAP = 0.084;

function dots() {
  const out = [];
  GLYPHS.forEach((strokes, g) => strokes.forEach((s) => {
    if (s[0] === 'c') {
      const n = Math.round((2 * Math.PI * s[3]) / GAP);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([g * 1.14 + s[1] + s[3] * Math.cos(a), s[2] + s[3] * Math.sin(a)]); }
      return;
    }
    for (let k = 1; k < s.length; k++) {
      const [a, b] = [s[k - 1], s[k]];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / GAP));
      for (let i = k > 1 ? 1 : 0; i <= n; i++) out.push([g * 1.14 + a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    }
  }));
  return out.map(([x, y]) => [x / 2.14, y]);
}

const HUES = [[1, 0.42, 0.48], [1, 0.62, 0.36], [1, 0.86, 0.62], [0.7, 0.82, 1], [0.42, 0.6, 1]];
const hue = (t) => { const k = Math.min(3.999, Math.max(0, t * 4)); const i = Math.floor(k); return HUES[i].map((v, c) => v + (HUES[i + 1][c] - v) * (k - i)); };

export class Lights {
  constructor() {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const list = dots().map(([x, y]) => ({ x, y, word: 1, c: hue(x * 0.94 + rnd() * 0.06), z: 0.94 + rnd() * 0.12, l: 0.75 + rnd() * 0.25 }));
    // 글자 둘레에 흩어진 불빛
    for (let i = 0; i < 64; i++) list.push({ x: rnd(), y: rnd(), word: 0, c: hue(rnd()), z: 0.5 + rnd() * 1.1, l: 0.12 + rnd() * 0.3 });
    const n = list.length;
    const g = new T.PlaneGeometry(2, 2);
    const a = new Float32Array(n * 4);
    const c = new Float32Array(n * 4);
    list.forEach((d, i) => { a.set([d.x, d.y, d.z, d.word], i * 4); c.set([...d.c, d.l], i * 4); });
    g.setAttribute('iAt', new T.InstancedBufferAttribute(a, 4));
    g.setAttribute('iTint', new T.InstancedBufferAttribute(c, 4));
    this.u = {
      uRes: RES, uPix: { value: 1 }, uBox: { value: new T.Vector4() }, uView: { value: new T.Vector2() },
      uR: { value: 40 }, uOpen: { value: 1 }, uRound: { value: 1 }, uTurn: { value: 0 }, uOn: { value: 0 }, uTime: { value: 0 }, uBeat: { value: new T.Vector4() },
    };
    this.mesh = new T.InstancedMesh(g, new T.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, depthTest: true,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, premultipliedAlpha: true,
      vertexShader: `
        attribute vec4 iAt; attribute vec4 iTint;
        uniform vec4 uBox; uniform vec2 uView; uniform float uR, uTime, uOn; uniform vec4 uBeat;
        varying vec2 vP; flat varying vec4 vTint; flat varying float vR; flat varying vec2 vCat; flat varying float vGain;
        void main() {
          vGain = iAt.w > .5 ? 1. : 1.9;
          vec2 at = iAt.w > .5 ? uBox.xy + iAt.xy * uBox.zw : iAt.xy * uView * vec2(1.1, 1.05) - uView * .05;
          float seed = fract(sin(dot(iAt.xy, vec2(12.9, 78.2))) * 43758.5);
          int voice = int(seed * 3.99);
          float beat = uBeat[voice];
          vR = uR * iAt.z * (1. + .1 * beat) + 1.3;
          vP = position.xy * (vR + 2.);
          vTint = iTint; vTint.a *= uOn * (.9 + .1 * sin(uTime * (.6 + seed) + seed * 40.) + .35 * beat);
          // 화면 가장자리로 갈수록 렌즈 통에 가려 한쪽이 깎입니다
          vCat = (at / uView - .5) * 1.1;
          vec2 q = (at + vP * vec2(1., -1.)) / uView * 2. - 1.;
          gl_Position = vec4(q.x, -q.y, .9999, 1.);
        }`,
      fragmentShader: `
        varying vec2 vP; flat varying vec4 vTint; flat varying float vR; flat varying vec2 vCat;
        uniform float uRound, uTurn, uPix, uOpen; flat varying float vGain;
        float hexa(vec2 p) { p = abs(p); return max(p.x * .5 + p.y * .866025, p.x); }
        void main() {
          vec2 p = vP / vR; float c = cos(uTurn), s = sin(uTurn); vec2 h = mat2(c, s, -s, c) * p;
          float d = mix(hexa(h) * 1.06, length(p), uRound);
          d = max(d, length(p - vec2(-vCat.x, vCat.y) * uRound) - .02);
          float aa = 1.2 * uPix / vR;
          float disc = 1. - smoothstep(1. - aa, 1., d);
          if (disc <= 0.) discard;
          float small = 1. - smoothstep(.38, 1., uOpen);           // 구멍이 작을수록 빛이 모여 밝아집니다
          float body = mix(.085 + .075 * smoothstep(.5, .97, d), .62, small) * vGain;
          vec3 col = mix(vTint.rgb, vec3(1.), .5 * small * (1. - d)) * body * vTint.a * disc;
          gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));  // 빛은 겹칠수록 더해집니다
        }`,
    }), n);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -6;
    this.mesh.visible = false;
  }
}
