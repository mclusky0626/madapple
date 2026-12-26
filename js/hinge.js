/* =====================================================================
   Duo의 경첩 속. Apple의 모델에는 속이 없어, 움직임에 맞는 부품을 여기서 만듭니다.

     const hinge = new Hinge();
     stage.scene.add(hinge.root);
     hinge.set(matrix, fold, slide);     기기의 자리, 접힌 정도, 등뼈가 밀린 거리(duo.slide(fold))

   톱니바퀴 네 개가 한 줄로 맞물립니다. 바깥 둘에는 팔이 달려 양쪽 반의 홈에 꽂혀 있고, 가운데 둘이 그 둘을 서로 반대로 돌립니다.
   그래서 한쪽을 접으면 다른 쪽도 똑같이 접힙니다. 톱니바퀴의 축이 지나는 높이와 간격(AT)이 같아, 팔은 어느 자세에서도 홈을 벗어나지 않습니다.
   길이는 mm로 적고 마지막에 m로 줄입니다. y가 경첩의 축입니다.
   ===================================================================== */
import { T } from './stage.js';

const AT = 2.25;                 // 바깥 톱니바퀴의 축: 가운데에서 옆으로, 화면에서 뒤로
const R = AT / 3;                // 톱니바퀴의 반지름. 넷이 빈틈없이 늘어섭니다
const TEETH = 12;
const STEEL = [0.36, 0.365, 0.38], PALE = [0.58, 0.58, 0.59], DARK = [0.075, 0.078, 0.085], WARM = [0.72, 0.36, 0.15];

/** 여러 도형을 색을 입혀 하나로 모읍니다 */
class Heap {
  constructor() { this.p = []; this.n = []; this.c = []; }
  add(geometry, color, x = 0, y = 0, z = 0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    const [p, n] = [g.attributes.position.array, g.attributes.normal.array];
    for (let i = 0; i < p.length; i += 3) { this.p.push(p[i] + x, p[i + 1] + y, p[i + 2] + z); this.n.push(n[i], n[i + 1], n[i + 2]); this.c.push(...color); }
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
const outline = (points) => { const s = new T.Shape(); points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; };
const disc = (r) => { const s = new T.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); return s; };
const hole = (s, x, y, r) => { const h = new T.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); return s; };
function soft(x0, y0, x1, y1, r, s = new T.Shape()) {
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0); s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI); s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
/** 두께를 줍니다. axis가 y면 축을 따라 [0, depth]로, 아니면 화면에서 뒤쪽으로 섭니다 */
function solid(shape, depth, bevel = 0.06, axis = 'y', curve = 10) {
  const g = new T.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: curve });
  g.translate(0, 0, bevel);
  if (axis === 'y') { g.rotateX(Math.PI / 2); g.translate(0, depth, 0); }
  return g;
}
function gear(phase) {
  const step = (Math.PI * 2) / TEETH;
  const pts = [];
  for (let i = 0; i < TEETH; i++) for (const [k, r] of [[-0.29, R - 0.13], [-0.2, R + 0.02], [-0.11, R + 0.11], [0.11, R + 0.11], [0.2, R + 0.02], [0.29, R - 0.13]]) { const a = (i + k + phase) * step; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return outline(pts);
}
/** 축에 감긴 용수철 */
function coil(length, r, wire, turns) {
  const [seg, ring] = [turns * 18, 7];
  const p = [], n = [], index = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * turns * Math.PI * 2;
    for (let k = 0; k <= ring; k++) {
      const b = (k / ring) * Math.PI * 2;
      const [u, v] = [Math.cos(b), Math.sin(b)];
      p.push(Math.cos(a) * (r + wire * u), (i / seg) * length + wire * v, Math.sin(a) * (r + wire * u));
      n.push(Math.cos(a) * u, v, Math.sin(a) * u);
      if (i < seg && k < ring) { const q = i * (ring + 1) + k; index.push(q, q + 1, q + ring + 1, q + 1, q + ring + 2, q + ring + 1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setIndex(index);
  return g;
}
/** 육각 홈이 파인 나사 머리 */
const screw = (r) => { const s = disc(r); const h = new T.Path(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; h[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48); } h.closePath(); s.holes.push(h); return s; };

export class Hinge {
  constructor() {
    const metal = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.3 });
    this.root = new T.Group();
    this.parts = [];
    const put = (heap, kind, side) => { const m = heap.mesh(metal); this.parts.push({ m, kind, side }); this.root.add(m); };
    // 축을 따라 네 군데에 같은 묶음이 섭니다. 끝의 둘은 바깥을 향해 톱니부터 보입니다
    const units = [[-57.2, 1], [-21, 1], [21, -1], [57.2, -1]];
    const along = ([y, way], from, depth) => (way > 0 ? y + from : y - from - depth);
    const rod = solid(disc(0.36), 113.6, 0.08);
    const cap = solid(screw(0.5), 0.5, 0.06);
    const teeth = [solid(gear(0), 4.2, 0.05), solid(gear(0.5), 4.2, 0.05)];
    const spring = coil(11, 0.62, 0.13, 13);
    const ring = solid(disc(0.84), 0.7, 0.1, 'y', 14);

    for (const side of [1, -1]) {
      const main = new Heap(); const idle = new Heap(); const arm = new Heap();
      const eye = new T.Shape();                         // 톱니바퀴에 붙어 도는 팔
      eye.absarc(0, 0, 0.8, Math.PI / 2, Math.PI * 1.5); eye.lineTo(8.6, -0.42); eye.absarc(8.6, 0, 0.42, -Math.PI / 2, Math.PI / 2); eye.closePath();
      const lever = solid(outline(eye.getPoints(10).map((q) => [q.x * side, q.y])), 2.2, 0.08);
      main.add(rod, PALE, 0, -56.8, 0);
      idle.add(rod, PALE, 0, -56.8, 0);
      for (const u of units) {
        main.add(teeth[side > 0 ? 0 : 1], STEEL, 0, along(u, 0.4, 4.2), 0).add(cap, PALE, 0, along(u, 0, 0.5), 0)
          .add(lever, PALE, 0, along(u, 4.8, 2.2), 0).add(spring, WARM, 0, along(u, 8.6, 11), 0);
        idle.add(teeth[side > 0 ? 1 : 0], WARM, 0, along(u, 0.4, 4.2), 0).add(cap, PALE, 0, along(u, 0, 0.5), 0);
        for (const k of [4.9, 6.2]) idle.add(solid(disc(0.7), 0.9, 0.08), STEEL, 0, along(u, k, 0.9), 0);
        for (const k of [20.2, 21.2]) main.add(ring, STEEL, 0, along(u, k, 0.7), 0);

        // 양쪽 반에 박힌 판. 가운데의 홈으로 팔이 드나듭니다
        const c = along(u, 4.8, 2.2) + 1.1;
        const [lo, hi] = [Math.max(-56.6, c - 11) - c, Math.min(56.6, c + 11) - c];
        const X = (x) => x * side;
        const plate = outline([[4.9, lo], [20, lo], [22, lo + 2], [22, hi - 2], [20, hi], [4.9, hi], [4.9, 1.35], [10.4, 1.35], [10.4, -1.35], [4.9, -1.35]].map(([x, y]) => [X(x), y]));
        for (const y of [lo + 2.6, hi - 2.6]) {
          hole(plate, X(12.5), y, 0.95); hole(plate, X(15.6), y, 0.95);
          for (const x of [7.2, 19.2]) arm.add(solid(screw(1.05), 0.55, 0.08, 'z'), PALE, X(x), c + y, -1.66).add(solid(screw(1.05), 0.55, 0.08, 'z').rotateY(Math.PI), PALE, X(x), c + y, -2.84);
        }
        plate.holes.push(soft(...(side > 0 ? [13, -1.7, 18.6, 1.7] : [-18.6, -1.7, -13, 1.7]), 0.8, new T.Path()));
        arm.add(solid(plate, 1.1, 0.1, 'z'), STEEL, 0, c, -2.8);
      }
      // 화면을 받치는 판과 배터리
      arm.add(solid(side > 0 ? soft(5, -56, 80, 56, 1.5) : soft(-80, -56, -5, 56, 1.5), 0.3, 0.05, 'z'), DARK, 0, 0, -1.15);
      arm.add(solid(side > 0 ? soft(25, -50, 76, 50, 2) : soft(-76, -50, -25, 50, 2), 2.6, 0.3, 'z'), DARK, 0, 0, -4.2);
      put(main, 'main', side); put(idle, 'idle', side); put(arm, 'arm', side);
    }
    // 축을 붙드는 등뼈의 받침
    const frame = new Heap();
    const block = () => soft(-3.35, -1.02, 3.35, 1.02, 0.95);
    for (const u of units) { frame.add(solid(block(), 1, 0.12), DARK, 0, along(u, 7.3, 1), 0).add(solid(block(), 1, 0.12), DARK, 0, along(u, 22.4, 1), 0); }
    put(frame, 'frame', 0);
  }
  set(matrix, fold, slide) {
    const a = (fold * Math.PI) / 2;
    for (const { m, kind, side } of this.parts) {
      const turn = kind === 'frame' ? 0 : kind === 'idle' ? a * side : -a * side;
      m.matrix.makeRotationY(turn);
      if (kind !== 'arm') m.matrix.setPosition(((kind === 'main' ? AT : kind === 'idle' ? R : 0) * side) / 1000, 0, slide - AT / 1000);
      m.matrix.premultiply(matrix);
    }
  }
}
