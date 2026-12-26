/* =====================================================================
   Duo의 경첩 속. Apple의 모델에는 속이 없어, 공개된 분해 사진과 CT 사진(출처는 README.md)을 보고 자리와 크기를 재어 다시 만든 모형입니다.

     const hinge = new Hinge();
     stage.scene.add(hinge.root);
     hinge.set(matrix, fold, slide);     기기의 자리, 접힌 정도, 등뼈가 밀린 거리(duo.slide(fold))

   위아래에 같은 묶음이 거울처럼 섭니다. 끝에서부터
     끝 죔쇠(48–55mm) · 받침(40–44) · 긴 용수철 넷(33–38) · 톱니바퀴 여덟(24–31) · 짧은 용수철 넷(18–22)
   이 차례이고, 가운데는 케이블이 지나가도록 비어 있습니다. 가운데 죔쇠는 아래쪽에만 있습니다.
   축 넷이 나란히 맞물려 양쪽을 같은 각도로 돌리고, 물결 모양으로 깎인 축의 끝이 판을 밀어 용수철을 누릅니다.
   길이는 mm로 적고 마지막에 m로 줄입니다. x는 옆, y는 경첩의 축, z는 화면 쪽입니다.
   ===================================================================== */
import { T } from './stage.js';

const R = 0.82;                  // 톱니바퀴의 반지름. 축 넷은 ±R, ±3R에 있습니다
const OUT = R * 3;
const DEEP = 2.2;                // 화면에서 축까지의 깊이
const TEETH = 12;
const LIFT = 0.42;               // 다 접었을 때 판이 밀리는 거리
const NICKEL = [0.43, 0.395, 0.35], BRIGHT = [0.64, 0.61, 0.57], SHADE = [0.2, 0.187, 0.17], BLACK = [0.018, 0.018, 0.02], CHASSIS = [0.03, 0.031, 0.034];
/* 묶음 안의 자리 (가운데에서 잰 거리) */
const GEAR = 27.25, LONG = [32.9, 38.4], SHORT = [18.5, 21.9];

/** 여러 도형을 색을 입혀 하나로 모읍니다 */
class Heap {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geometry, color, x = 0, y = 0, z = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const [p, n] = [g.attributes.position.array, g.attributes.normal.array];
    const dim = g.attributes.shade?.array;           // 틈 안쪽의 그늘
    for (let i = 0; i < p.length; i += 3) { this.p.push(p[i] + x, p[i + 1] + y, p[i + 2] + z); this.n.push(n[i], n[i + 1], n[i + 2]); const k = dim ? dim[i / 3] : 1; this.c.push(color[0] * k, color[1] * k, color[2] * k); }
    return this;
  }
  mesh(material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p.map((v) => v / 1000), 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    const m = new T.Mesh(g, material);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    return m;
  }
}

/* ---------- 도형 ---------- */
const poly = (points, s = new T.Shape()) => { points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const disc = (r) => { const s = new T.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); return s; };
const hole = (s, x, y, r) => { const h = new T.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); return s; };
const extrude = (shape, depth, bevel, curve) => new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve }).translate(0, 0, bevel);
/** (x, y)로 그린 판을 z0에서 z1까지 */
const plate = (shape, z0, z1, bevel = 0.07) => extrude(shape, z1 - z0, bevel, 8).translate(0, 0, z0);
/** (x, z)로 그린 단면을 y0에서 y1까지 */
const bar = (shape, y0, y1, bevel = 0.05, curve = 8) => { const [a, b] = y0 < y1 ? [y0, y1] : [y1, y0]; return extrude(shape, b - a, bevel, curve).rotateX(Math.PI / 2).translate(0, b, 0); };
const box = (x0, y0, x1, y1, z0, z1, bevel) => { const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0]; const [c, d] = y0 < y1 ? [y0, y1] : [y1, y0]; return plate(poly([[a, c], [b, c], [b, d], [a, d]]), z0, z1, bevel); };
function gear(phase) {
  const step = (Math.PI * 2) / TEETH;
  const pts = [];
  for (let i = 0; i < TEETH; i++) for (const [k, r] of [[-0.3, R - 0.15], [-0.2, R + 0.02], [-0.11, R + 0.12], [0.11, R + 0.12], [0.2, R + 0.02], [0.3, R - 0.15]]) { const a = (i + k + phase) * step; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return poly(pts);
}
/** 끝이 물결 모양으로 깎인 원통. from이 물결, to가 평평한 끝입니다 */
function wave(r, from, to, high) {
  const [seg, p, n, index] = [40, [], [], []];
  const dir = Math.sign(to - from);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const edge = from + dir * high * (0.5 - 0.5 * Math.cos(a * 2));
    p.push(c * r, edge, s * r, c * r, to, s * r, c * r, edge, s * r, c * r * 0.5, edge, s * r * 0.5);
    n.push(c, 0, s, c, 0, s, 0, -dir, 0, 0, -dir, 0);
    if (i < seg) { const q = i * 4; const t = dir > 0 ? [0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7] : [0, 4, 1, 1, 4, 5, 2, 3, 6, 3, 7, 6]; index.push(...t.map((v) => v + q)); }
  }
  return mesh(p, n, index);
}
function mesh(p, n, index) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setIndex(index);
  return g;
}
/** y0에서 y1까지 감긴 용수철. 두꺼운 철사가 촘촘히 감겨 있습니다 */
function coil(y0, y1, turns) {
  const [r, wire, thick] = [0.59, 0.19, 0.33];
  const [seg, ring] = [turns * 20, 8];
  const [p, n, dim, index] = [[], [], [], []];
  const [lo, hi] = [y0 + 0.12, y1 - 0.12];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * turns * Math.PI * 2;
    for (let k = 0; k <= ring; k++) {
      const b = (k / ring) * Math.PI * 2;
      const [u, v] = [Math.cos(b), Math.sin(b)];
      p.push(Math.cos(a) * (r + wire * u), lo + (i / seg) * (hi - lo) + thick * v, Math.sin(a) * (r + wire * u));
      dim.push(0.04 + 0.96 * Math.max(0, u) ** 1.3);
      const l = Math.hypot(u / wire, v / thick);
      n.push((Math.cos(a) * u) / wire / l, v / thick / l, (Math.sin(a) * u) / wire / l);
      if (i < seg && k < ring) { const q = i * (ring + 1) + k; index.push(q, q + 1, q + ring + 1, q + 1, q + ring + 2, q + ring + 1); }
    }
  }
  const g = mesh(p, n, index);
  g.setAttribute('shade', new T.Float32BufferAttribute(dim, 1));
  return g;
}

/** 오목한 홈. 얇은 고리에 안쪽으로 기운 결을 주어 움푹해 보이게 합니다 */
function dish(out, inside) {
  const [p, n, index] = [[], [], []];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    for (const [r, t] of [[out, 0.15], [out - 0.12, 0.62], [inside + 0.25, 0.55], [inside, 0.1]]) { p.push(c * r, s * r, 0); n.push(-c * t, -s * t, -Math.sqrt(1 - t * t)); }
    if (i < 40) for (let k = 0; k < 3; k++) { const q = i * 4 + k; index.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); }
  }
  return mesh(p, n, index);
}
/** 모래로 갈아 낸 금속의 결. 멀어지면 사라집니다 */
function grain(shader) {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * 14000.0;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vAt;
      float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float dust(vec3 x) {
        vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 step3 = fwidth(vAt);
      float near = 1.0 - smoothstep(0.12, 0.5, max(step3.x, max(step3.y, step3.z)));
      float fine = dust(vAt) - 0.5, wide = dust(vAt * 0.07) - 0.5;
      roughnessFactor = clamp(roughnessFactor + wide * 0.08 + fine * 0.1 * near, 0.1, 1.0);
      diffuseColor.rgb *= 1.0 + wide * 0.09 + fine * 0.07 * near;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + (vec3(dust(vAt + 31.0), dust(vAt + 67.0), 0.5) - 0.5) * 0.03 * near);`)
    // 흰 방만 비치면 금속이 밋밋합니다. 띠 모양 조명 사이의 어둠을 비춰 줍니다
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      vec3 seen = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
      float lamp = 0.5 + 0.5 * sin(seen.x * 4.4 + seen.y * 1.2 + 2.3);
      radiance *= mix(0.2, 1.45, smoothstep(0.12, 0.8, lamp));`);
}

export class Hinge {
  constructor() {
    const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.96, roughness: 0.22 });
    metal.onBeforeCompile = grain;
    const wire = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.96, roughness: 0.3 });   // 가는 철사에 띠 조명이 비치면 구슬처럼 보입니다
    this.root = new T.Group();
    this.parts = [];
    const put = (heap, kind, more = {}) => { const m = heap.mesh(kind === 'spring' ? wire : metal); this.parts.push({ m, kind, side: 0, way: 0, ...more }); this.root.add(m); };

    /* 십자 나사. 바깥(-z)을 봅니다 */
    const cross = (r) => { const [a, b] = [r * 0.62, r * 0.17]; return poly([[-a, -b], [-a, b], [-b, b], [-b, a], [b, a], [b, b], [a, b], [a, -b], [b, -b], [b, -a], [-b, -a], [-b, -b]], new T.Path()); };
    const screw = (heap, x, y, z, r = 0.82, color = BLACK) => {
      const head = disc(r); head.holes.push(cross(r));
      heap.add(plate(head, 0, 0.42, 0.09), color, x, y, z).add(plate(disc(r * 0.8), 0.1, 0.42, 0), BLACK, x, y, z);
    };

    /* ---------- 등뼈에 붙은 것 ---------- */
    const frame = new Heap();
    // 화면 쪽을 덮는 검은 판
    for (const [x, a, b] of [[3.4, 46.5, 57], [2.6, 40, 46.5], [3.5, 31.5, 40], [2.5, 23, 31.5], [3.5, 17, 23], [2.05, -8, 17], [3.4, -17, -8], [3.5, -23, -17], [2.5, -31.5, -23], [3.5, -40, -31.5], [2.6, -46.5, -40], [3.4, -57, -46.5]]) frame.add(box(-x, a, x, b, -1.32, -0.98, 0.08), CHASSIS);
    // 가운데의 지지대. 양옆은 케이블 자리입니다
    frame.add(box(-2.05, -4.6, 2.05, 14.6, -3.05, -1.3, 0.16), CHASSIS).add(box(-1.7, -4.1, 1.7, 14.1, -3.17, -3, 0.06), BLACK);
    const eye = (y) => frame.add(plate(hole(disc(1.12), 0, 0, 0.55), -2.9, -1.3, 0.1), BLACK, 0, y).add(box(-0.62, y - 1.6, -0.3, y + 1.6, -2.7, -1.3, 0.05), BLACK).add(box(0.3, y - 1.6, 0.62, y + 1.6, -2.7, -1.3, 0.05), BLACK);
    for (const y of [45.3, 16.2, -6.2, -45.3]) eye(y);

    // 죔쇠: 옆이 둥글게 말린 판을 나사 넷이 붙듭니다
    const clamp = (c, half, end) => {
      const s = new T.Shape();
      s.moveTo(-3.4, -1.45); s.lineTo(-3.4, -2.2); s.absarc(-2.35, -2.2, 1.05, Math.PI, Math.PI * 1.5); s.lineTo(2.35, -3.25); s.absarc(2.35, -2.2, 1.05, Math.PI * 1.5, Math.PI * 2); s.lineTo(3.4, -1.45); s.closePath();
      frame.add(bar(s, c - half, c + half, 0.1, 10), NICKEL);
      for (const k of [-1, 1]) {
        frame.add(box(-2.75, c + k * (half - 0.1), 2.75, c + k * (half + 1.35), -2.75, -1.3, 0.1), BLACK);
        frame.add(box(-0.75, c + k * (half - 0.2), 0.75, c + k * (half + 1.5), -3.12, -2.7, 0.08), NICKEL);
        for (const x of [-1.85, 1.85]) screw(frame, x, c + k * (half + 0.72), -3.32, 0.98);
      }
      if (end) {
        frame.add(plate(hole(disc(1.72), 0, 0, 1.05), -3.34, -3.2, 0.05), BRIGHT, 0, c).add(dish(1.75, 0.8), SHADE, 0, c, -3.36);
        screw(frame, 0, c, -3.42, 0.8);
      } else frame.add(plate(disc(0.78), -3.4, -3.2, 0.07), BRIGHT, 0, c);
    };
    clamp(50.9, 3.45, true); clamp(-50.9, 3.45, true); clamp(-12.2, 2.4, false);

    const main = { 1: new Heap(), [-1]: new Heap() };
    const idle = { 1: new Heap(), [-1]: new Heap() };
    const wing = { 1: new Heap(), [-1]: new Heap() };
    const teeth = (phase) => (a, b) => bar(gear(phase), a, b, 0.04);
    const rod = (r, a, b, bevel = 0.06) => bar(disc(r), a, b, bevel, 10);

    for (const way of [1, -1]) {
      const y = (v) => v * way;
      const g = y(GEAR);
      // 받침: 가운데에 나사, 양옆에 짧은 축
      const ear = poly([[-3.3, y(44.3)], [3.3, y(44.3)], [3.3, y(43.5)], [1.55, y(43.5)], [1.55, y(39.9)], [-1.55, y(39.9)], [-1.55, y(43.5)], [-3.3, y(43.5)]]);
      frame.add(plate(ear, -3.02, -1.5, 0.08), NICKEL).add(plate(hole(disc(1.2), 0, 0, 0.98), -3.12, -2.95, 0.04), BRIGHT, 0, y(41.95));
      screw(frame, 0, y(41.95), -3.2, 0.92);
      // 톱니 사이의 십자 판
      frame.add(box(-1.72, g - 1.28, 1.72, g + 1.28, -3.05, -1.4, 0.09), SHADE).add(box(-3.3, g - 0.8, 3.3, g + 0.8, -3, -1.4, 0.09), SHADE).add(plate(hole(disc(1.12), 0, 0, 0.96), -3.15, -2.98, 0.04), NICKEL, 0, g);
      screw(frame, 0, g, -3.24, 0.9);
      // 짧은 용수철을 막는 끝 판
      frame.add(box(-3.3, y(18.5), 3.3, y(17.75), -3, -1.4, 0.07), NICKEL).add(box(-1.3, y(17.9), 1.3, y(17.3), -2.7, -1.4, 0.07), SHADE);
      for (const x of [-OUT, OUT]) frame.add(rod(0.34, y(17.8), y(17.1)), BRIGHT, x, 0, -DEEP).add(rod(0.5, y(44.2), y(44.7)), BRIGHT, x, 0, -DEEP);

      for (const side of [1, -1]) {
        const [m, i, w] = [main[side], idle[side], wing[side]];
        const X = (d) => d * side;
        const pair = side > 0 ? [0, 0.5] : [0.5, 0];
        // 바깥 축
        m.add(rod(0.3, y(18.2), y(44.2)), BRIGHT);
        for (const k of [-1, 1]) {
          m.add(teeth(pair[0])(g + k * 0.95, g + k * 2.95), NICKEL);
          m.add(wave(0.8, g + k * 4.25, g + k * 3, -0.42 * k * Math.sign(k)), BRIGHT);
          m.add(rod(0.86, g + k * 2.92, g + k * 3.12, 0.05), NICKEL);
          i.add(teeth(pair[1])(g + k * 1.36, g + k * 2.75), NICKEL).add(rod(0.44, g + k * 2.7, g + k * 4.1), BRIGHT);
        }
        m.add(wave(0.8, y(39.5), y(40.9), -0.42), BRIGHT).add(rod(0.82, y(40.8), y(43.5), 0.06), NICKEL);
        i.add(rod(0.3, y(18.2), y(39.4)), SHADE);

        // 축에서 뻗은 팔. 축을 화면 쪽에서 감싼 다음 바깥으로 나갑니다
        const arm = (a, b, far = 10.7) => {
          const s = new T.Shape();
          s.absarc(0, 0, 1.12, Math.PI * 0.95, Math.PI * 0.2, true);
          s.lineTo(2.1, 0.1); s.lineTo(far - OUT, 0.1); s.lineTo(far - OUT, -0.72); s.lineTo(1.75, -0.72); s.lineTo(0.82, 0.12);
          s.absarc(0, 0, 0.84, Math.PI * 0.05, Math.PI * 0.95, false); s.closePath();
          const pts = s.getPoints(8).map((q) => [q.x * side, q.y]);
          m.add(bar(poly(pts), y(a), y(b), 0.06), NICKEL);
        };
        arm(39.3, 42.15);
        arm(27.32, 30.95, 7.3); arm(23.6, 27.18, 7.3);
        m.add(box(X(4.7), y(23.6), X(8.2), y(26), -0.72, 0.1, 0.07), NICKEL).add(box(X(4.7), y(28.6), X(8.2), y(30.95), -0.72, 0.1, 0.07), NICKEL).add(box(X(7.4), y(23.6), X(8.3), y(30.95), -0.72, 0.1, 0.07), NICKEL);
        // 끝 죔쇠에 물린 두 갈래 팔
        for (const [a, b] of [[51.2, 53.5], [45.6, 48.1]]) {
          m.add(bar(poly([[0.6, 0.55], [1.5, 0.55], [2.6, 0.05], [7.2, 0.05], [7.2, -0.5], [2.4, -0.5], [1.2, 0], [0.6, 0]].map(([p, q]) => [X(p), q])), y(a), y(b), 0.05), BRIGHT);
        }
        if (way < 0) m.add(bar(poly([[0.6, 0.55], [1.5, 0.55], [2.6, 0.05], [7.2, 0.05], [7.2, -0.5], [2.4, -0.5], [1.2, 0], [0.6, 0]].map(([p, q]) => [X(p), q])), -10.4, -13.6, 0.05), BRIGHT);

        // 양쪽 반에 박힌 판들
        const slab = (points, holes = [], z0 = -3.35, z1 = -1.5, color = NICKEL) => {
          const s = poly(points.map(([d, v]) => [X(d), y(v)]));
          for (const [d, v, r] of holes) hole(s, X(d), y(v), r);
          w.add(plate(s, z0, z1, 0.09), color);
        };
        const rivet = (d, v) => w.add(plate(disc(0.6), -3.45, -3.3, 0.05), BRIGHT, X(d), y(v));
        slab([[9.7, 54.5], [10.9, 54.5], [10.9, 43], [9.7, 43]]);
        slab([[5.7, 54.5], [9.8, 54.5], [9.8, 53.65], [5.7, 53.65]]);
        slab([[6.2, 50.8], [9.8, 50.8], [9.8, 48.2], [6.2, 48.2], [5.6, 48.8], [5.6, 50.2]], [[6.6, 49.5, 0.6]]); rivet(8.3, 49.5);
        slab([[5.2, 45.4], [9.8, 45.4], [9.8, 43], [5.2, 43]]); rivet(8.3, 44.1);
        slab([[9.2, 43], [10.9, 43], [10.9, 37.8], [9.2, 37.8]], [], -3.1);
        if (way > 0) { slab([[5, 37.7], [8.3, 37.7], [8.3, 34.6], [10.9, 34.6], [10.9, 32.2], [5, 32.2]]); rivet(8.9, 33.4); } else { slab([[5, 34.2], [6.4, 34.2], [6.4, 37], [5, 37], [5, 37.7], [10.9, 37.7], [10.9, 32.2], [5, 32.2]]); rivet(8.9, 36.2); }
        slab([[9.9, 32.2], [10.9, 32.2], [10.9, 22.2], [9.9, 22.2]], [], -3.1);
        slab([[8.3, 32.2], [9.9, 32.2], [9.9, 28.6], [8.3, 28.6]], [], -2.9); slab([[8.3, 26], [9.9, 26], [9.9, 22.2], [8.3, 22.2]], [], -2.9);
        if (way > 0) { slab([[5, 22.1], [10.7, 22.1], [10.7, 19.9], [5, 19.9]], [[6.5, 21, 0.62]]); rivet(8.9, 21); } else {
          slab([[5, 22.3], [10.9, 22.3], [10.9, 20.2], [8.5, 20.2], [8.5, 17.7], [10.9, 17.7], [10.9, 16.4], [9.8, 16.4], [9.8, 14.1], [5, 14.1]], [[6.5, 16.3, 0.7]]); rivet(8.4, 16.3); rivet(8.9, 21.2);
          slab([[9.8, 14.2], [10.9, 14.2], [10.9, 9.6], [9.8, 9.6]]); slab([[5.8, 10.3], [9.9, 10.3], [9.9, 9.6], [5.8, 9.6]]);
        }
      }
      // 물결을 따라 밀리는 판과 그사이의 용수철
      const block = (a, b, deep) => new Heap().add(box(-3.3, y(a), 3.3, y(b), -3.02, -1.4, 0.08), NICKEL).add(box(-1.7, y(a), 1.7, y(deep), -3.06, -1.4, 0.08), NICKEL);
      put(block(38.4, 39.25, 39.25), 'push', { way: -way });
      put(block(32.9, 31.95, 31.4), 'push', { way });
      put(block(21.9, 22.75, 23.2), 'push', { way: -way });
      for (const [[a, b], turns, both] of [[LONG, 7, true], [SHORT, 4, false]]) {
        const h = new Heap();
        const c = coil(-(b - a) / 2, (b - a) / 2, turns);
        for (const k of [-3, -1, 1, 3]) h.add(c, NICKEL.map((v) => v * 1.25), k * R, 0, -DEEP);
        put(h, 'spring', { at: (way * (a + b)) / 2, long: b - a, both, way });
      }
    }
    for (const side of [1, -1]) {
      const w = wing[side];
      const X = (d) => d * side;
      // 케이블이 지나는 홈의 테두리
      w.add(plate((() => { const s = poly([[X(5), 17], [X(11), 17], [X(11), -7.6], [X(5), -7.6]]); s.holes.push(poly([[X(5.9), 16], [X(9.6), 16], [X(9.6), -6.6], [X(5.9), -6.6]], new T.Path())); return s; })(), -2.6, -1.4, 0.1), SHADE);
      // 몸통에 붙이는 긴 띠와 나사
      w.add(box(X(11.3), -56, X(15.6), 56, -4.2, -3.6, 0.12), SHADE);
      for (const v of [52, 47.6, 38.4, 27, 19.6, -10.2, -17.4, -27.4, -38, -46.2, -52]) screw(w, X(13.4), v, -4.5, 1.05, NICKEL);
      // 화면을 받치는 판과 배터리
      w.add(box(X(11), -56.5, X(80), 56.5, -1.4, -0.95, 0.06), CHASSIS).add(box(X(19), -50, X(77), 50, -4.2, -1.3, 0.3), BLACK);
      put(main[side], 'main', { side }); put(idle[side], 'idle', { side }); put(w, 'wing', { side });
    }
    put(frame, 'frame');
  }

  set(matrix, fold, slide) {
    const a = (fold * Math.PI) / 2;
    const push = LIFT * Math.sin(a);
    for (const { m, kind, side, way, at, long, both } of this.parts) {
      const o = m.matrix;
      if (kind === 'wing') o.makeRotationY(-a * side);
      else if (kind === 'main') o.makeRotationY(-a * side).setPosition((OUT * side) / 1000, 0, slide - DEEP / 1000);
      else if (kind === 'idle') o.makeRotationY(a * side).setPosition((R * side) / 1000, 0, slide - DEEP / 1000);
      else if (kind === 'push') o.makeTranslation(0, (way * push) / 1000, slide);
      else if (kind === 'spring') o.makeScale(1, 1 - (push * (both ? 2 : 1)) / long, 1).setPosition(0, (at - (both ? 0 : (way * push) / 2)) / 1000, slide);
      else o.makeTranslation(0, 0, slide);
      o.premultiply(matrix);
    }
  }
}
