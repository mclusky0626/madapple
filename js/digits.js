/* =====================================================================
   두께가 있는 숫자. 글꼴의 윤곽(assets/type/letters.json)을 깎아 열 가지 덩어리를 만들고, 같은 숫자끼리 한 번에 그립니다.

     const digits = await loadDigits();
     group.add(digits.mesh);
     digits.begin();
     digits.write(value, m, size, { roll, ink, from });     value: 적을 수, m: 놓을 자리와 방향(T.Matrix4), size: 글자 크기 (m)
     digits.end();

   수가 바뀌는 동안에는 자리마다 앞의 숫자가 위로 넘어가고 다음 숫자가 밑에서 올라와 섭니다.
   ===================================================================== */
import { T, asset, clamp, smooth } from './stage.js';

const HIGH = 0.745;             // 숫자의 높이 (글자 크기에 견준 값)
const WIDE = 0.605;             // 숫자 하나가 차지하는 너비
const DEEP = 0.17;              // 두께
const ROUND = 0.016;            // 모서리를 깎은 만큼
const MANY = 24;

const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** 가는 윤곽과 굵은 윤곽을 섞어 앞뒤로 볼록한 덩어리를 만듭니다. 원점은 숫자 한가운데 */
function carve(g, k = 0.9) {
  const wide = (g.w[0] + (g.w[1] - g.w[0]) * k) / 2000;
  const all = Array.from({ length: g.a.length / 2 }, (_, i) => [(g.a[i * 2] + (g.b[i * 2] - g.a[i * 2]) * k) / 1000 - wide, (g.a[i * 2 + 1] + (g.b[i * 2 + 1] - g.a[i * 2 + 1]) * k) / 1000 - HIGH / 2]);
  const rings = [];
  let from = 0;
  for (const n of g.n) { rings.push(all.slice(from, from + n)); from += n; }
  const way = Math.sign(-area(rings.reduce((m, r) => (Math.abs(area(r)) > Math.abs(area(m)) ? r : m))));
  const [pos, nor, ix, face] = [[], [], [], []];
  const put = (x, y, z, a, b, c) => { pos.push(x, y, z); nor.push(a, b, c); return pos.length / 3 - 1; };
  const levels = [[-1, -90], [-1, -45], [-1, 0], [1, 0], [1, 45], [1, 90]].map(([s, a]) => { const [c, n] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]; return { z: s * (DEEP / 2 - ROUND) + ROUND * n, inset: ROUND * (1 - c), c, n }; });
  for (const r of rings) {
    const n = r.length;
    const side = r.map((a, i) => { const b = r[(i + 1) % n]; const [x, y] = [b[0] - a[0], b[1] - a[1]]; const l = Math.hypot(x, y) || 1; return [(-y / l) * way, (x / l) * way]; });
    const at = r.map((_, i) => {
      const [p, q] = [side[(i + n - 1) % n], side[i]];
      const d = p[0] * q[0] + p[1] * q[1];
      const m = [p[0] + q[0], p[1] + q[1]];
      const l = Math.hypot(...m) || 1;
      const w = Math.min(1 / Math.max(0.2, 1 + d), 1.4);
      return { s: [m[0] / l, m[1] / l], m: [m[0] * w, m[1] * w], soft: d > 0.8 };
    });
    for (let i = 0; i < n; i++) {
      const cols = [i, (i + 1) % n].map((v) => { const [nx, ny] = at[v].soft ? at[v].s : side[i]; return levels.map((e) => put(r[v][0] - at[v].m[0] * e.inset, r[v][1] - at[v].m[1] * e.inset, e.z, nx * e.c, ny * e.c, e.n)); });
      for (let e = 0; e + 1 < levels.length; e++) ix.push(cols[0][e], cols[1][e], cols[0][e + 1], cols[0][e + 1], cols[1][e], cols[1][e + 1]);
    }
    for (const s of [1, -1]) (face[s] = face[s] || []).push(...r.map((p, i) => put(p[0] - at[i].m[0] * ROUND, p[1] - at[i].m[1] * ROUND, (s * DEEP) / 2, 0, 0, s)));
  }
  for (const s of [1, -1]) for (const i of g.i) ix.push(face[s][i]);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  geo.setIndex(ix);
  return geo;
}

export async function loadDigits() {
  const { sans } = await fetch(asset('assets/type/letters.json')).then((r) => r.json());
  return new Digits(Array.from({ length: 10 }, (_, d) => carve(sans[d])));
}

const [M, R, S] = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()];

class Digits {
  constructor(shapes) {
    this.u = { uNight: { value: 0 }, uUp: { value: new T.Vector3(0, 1, 0) } };
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide, blending: T.NoBlending, uniforms: this.u,
      vertexShader: `attribute float iInk; varying vec3 vN, vAt; varying float vInk, vHigh, vFace;
        void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vAt = w.xyz; vN = mat3(m) * normal; vFace = abs(normal.z); vInk = iInk; vHigh = position.y / .7451 + .5; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vN, vAt; varying float vInk, vHigh, vFace; uniform float uNight;
        void main() {
          vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
          vec3 r = reflect(-v, n); float f = .04 + .96 * pow(1. - max(dot(n, v), 0.), 5.);
          float box = smoothstep(.55, .8, r.y) * 1.6 + smoothstep(.16, .06, abs(r.x + .62)) * smoothstep(-.2, .2, r.y) * 1.8 + smoothstep(.1, .04, abs(r.x - .7)) * smoothstep(-.1, .3, r.y);
          vec3 day = mix(vec3(.013, .013, .015), vec3(.27, .27, .29), vInk) * (.55 + .5 * n.y + .4 * n.z) + (vec3(.2) + box * 1.6) * f;
          // 밤에는 스스로 빛나고, 밑에서부터 탑의 초록빛이 배어듭니다
          vec3 late = mix(vec3(.05, .85, .32), mix(vec3(.96, 1., .97), vec3(.3, .62, .42), vInk), vFace * smoothstep(-.35, .8, vHigh)) * mix(.55, 1., vFace) + box * f * .4;
          gl_FragColor = vec4(mix(day, late, uNight), 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new T.Group();
    this.list = shapes.map((g) => {
      const ink = new T.InstancedBufferAttribute(new Float32Array(MANY), 1);
      ink.setUsage(T.DynamicDrawUsage);
      g.setAttribute('iInk', ink);
      const m = new T.InstancedMesh(g, mat, MANY);
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.mesh.add(m);
      return { m, ink, n: 0 };
    });
  }
  begin() { for (const l of this.list) l.n = 0; }
  end() { for (const { m, ink, n } of this.list) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; ink.needsUpdate = true; } } }
  put(d, m, ink) { const l = this.list[d]; if (l.n >= MANY) return; l.m.setMatrixAt(l.n, m); l.ink.array[l.n++] = ink; }
  /** 수를 가운데 맞춰 적습니다. value의 소수 부분은 다음 수로 넘어가는 중인 정도이고, align은 -1 왼쪽 끝, 0 가운데, 1 오른쪽 끝을 원점에 맞춥니다 */
  write(value, at, size, { ink = 0, align = 0 } = {}) {
    const n = Math.floor(value + 1e-6);
    const k = smooth(clamp((value - n - 0.62) / 0.38));        // 다음 수로는 막바지에 넘어갑니다
    const next = n + 1;
    const long = String(n).length + (String(next).length > String(n).length ? k : 0);
    const left = (-0.5 - align * 0.5) * long * WIDE;
    for (let i = 0; i < String(next).length; i++) { // 일의 자리부터
      const p = 10 ** i;
      const [a, b] = [Math.floor(n / p) % 10, Math.floor(next / p) % 10];
      const x = left + (long - i - 0.5) * WIDE;
      const has = n >= p || i === 0;
      if (a === b && has) this.roll(a, at, size, x, 0, ink);
      else { if (has && k < 1) this.roll(a, at, size, x, k, ink); if (k > 0) this.roll(b, at, size, x, k - 1, ink); }
    }
  }
  /** 정육면체의 한 면처럼 굴러 넘어가는 숫자. t는 -1 밑, 0 앞, 1 위 */
  roll(d, at, size, x, t, ink) {
    const a = -t * Math.PI / 2;
    M.makeTranslation(x * size, 0, 0);
    if (t) M.multiply(S.makeTranslation(0, 0, (-HIGH / 2) * size)).multiply(R.makeRotationX(a)).multiply(S.makeTranslation(0, 0, (HIGH / 2) * size));
    this.put(d, M.premultiply(at).multiply(S.makeScale(size, size, size)), ink);
  }
}
