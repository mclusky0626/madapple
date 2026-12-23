/* =====================================================================
   화면을 떠난 창들. 창 하나는 진짜 DOM 한 장이고, 3D 속에서는 무게와 두께를 가진 유리판입니다.

     const panes = new Panes(stage, mac);
     const p = panes.add({ id: 'music', el, w: 960, h: 720, k: 0.8, home: [480, 380] });
     p.away.pos, p.away.rot        밖으로 나갔을 때의 자리. p.grow는 그때의 크기입니다
     p.out = 0.5;                  0 화면에 붙음 – 1 밖
     p.pin = { pos, rot };         카메라 앞에 붙잡아 둘 자리 (가까이 보기). 카메라가 움직이면 함께 갑니다
     p.held = { pos, rot };        손에 잡힌 자리
     p.show.to = 0;                Dock으로 접힘
     panes.gravity(true);          중력. 모서리마다 부딪힘을 셈해 떨어지고, 튀고, 서로 위에 쌓입니다
     panes.step(dt);

   붙어 있는 동안에는 화면과 한 몸으로 움직이고, 떨어지면 저마다의 스프링과 회전으로 납니다.
   ===================================================================== */
import { T, Spring, clamp, lerp } from './stage.js';
import { SCREEN, PT, BODY, shared, SHADE } from './laptop.js';

/** 바탕 화면의 1pt가 몇 미터인지 */
export const U = SCREEN.w / PT.w;
const THICK = 0.0016;
const FLAT = 0.03;       // 화면에 비친 iPhone의 두께. 화면을 떠나며 제 두께를 얻습니다
const G = 2.6;           // 눈에 보일 만큼 느린 중력 (m/s²)
const HALO = 0.05;
const UP = new T.Vector3(0, 1, 0);
const [A, B, C, D, X, N, V, J] = Array.from({ length: 8 }, () => new T.Vector3());
const [Q, Q2] = [new T.Quaternion(), new T.Quaternion()];
const M = new T.Matrix4();
const SPOTS = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]];

/* 모서리가 둥근 네모: 앞면(구멍), 옆면과 뒷면(판) */
function outline(w, h, r, n = 7) {
  const p = [];
  for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  return p;
}
function geometry(position, normal, index) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}
function face(w, h, r) {
  const o = outline(w, h, r);
  return geometry([0, 0, 0, ...o.flatMap(([x, y]) => [x, y, 0])], new Array(o.length + 1).fill([0, 0, 1]).flat(), o.flatMap((_, i) => [0, i + 1, ((i + 1) % o.length) + 1]));
}
function slab(w, h, r) {
  const o = outline(w, h, r);
  const [p, n, ix] = [[], [], []];
  for (const [x, y, nx, ny] of o) { p.push(x, y, -0.00004, x, y, -THICK); n.push(nx, ny, 0, nx, ny, 0); }
  o.forEach((_, i) => { const [a, b] = [i * 2, ((i + 1) % o.length) * 2]; ix.push(a, a + 1, b, b, a + 1, b + 1); });
  const k = p.length / 3;
  p.push(0, 0, -THICK);
  n.push(0, 0, -1);
  for (const [x, y] of o) { p.push(x, y, -THICK); n.push(0, 0, -1); }
  o.forEach((_, i) => ix.push(k, k + 1 + ((i + 1) % o.length), k + 1 + i));
  return geometry(p, n, ix);
}

/* uFree: 화면에 붙어 있는 동안은 스스로 빛나므로 그늘이 지지 않습니다. 떠난 만큼 방의 그림자를 받습니다 */
const hole = (self) => new T.ShaderMaterial({
  uniforms: { ...shared, uFree: { value: 0 } }, blending: T.NoBlending,
  vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }',
  fragmentShader: `varying vec3 vWorld; uniform float uFree; ${SHADE} void main() { gl_FragColor = vec4(0., 0., 0., uFree > 0. ? .72 * uFree * (1. - shade(vWorld, ${self})) : 0.); }`,
});
/* 창 둘레의 옅은 그늘. 화면에 붙어 있을 때 창과 창 사이를 갈라 줍니다 */
const halo = (w, h, r) => new T.ShaderMaterial({
  uniforms: { uBox: { value: new T.Vector4(w / 2, h / 2, r, 0.4) } }, transparent: true, depthWrite: false,
  blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
  vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec2 vP; uniform vec4 uBox;
    float edge(vec2 p) { vec2 h = abs(p) - uBox.xy + uBox.z; return length(max(h, 0.)) + min(max(h.x, h.y), 0.) - uBox.z; }
    void main() { float a = uBox.w * (.62 * exp(-max(edge(vP + vec2(0., .006)), 0.) * 105.) + .38 * exp(-max(edge(vP), 0.) * 900.)); vec2 e = smoothstep(vec2(0.), vec2(.012), uBox.xy + ${HALO} - abs(vP)); gl_FragColor = vec4(0., 0., 0., a * e.x * e.y); }`,
});

/* 메뉴와 제어 센터처럼 창보다 위에 뜨는 것들의 자리. 캔버스를 그만큼 비워, 3D로 그린 iPhone 테두리와 창 그늘이 그 위로 비치지 않게 합니다.
   자리는 화면 유리에 맞추되 깊이만 6mm 앞으로 당겨 붙어 있는 창들을 이깁니다 */
const TOPS = 8;
const clear = () => new T.ShaderMaterial({
  uniforms: { uBox: { value: Array.from({ length: TOPS }, () => new T.Vector4()) }, uR: { value: new Array(TOPS).fill(0) }, uAll: { value: new T.Vector4() } }, blending: T.NoBlending,
  vertexShader: `uniform vec4 uAll; varying vec2 vP; void main() {
    vP = uAll.xy + position.xy * uAll.zw;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, ${SCREEN.z.toFixed(6)}, 1.);
    vec4 front = projectionMatrix * modelViewMatrix * vec4(vP, ${(SCREEN.z + 0.006).toFixed(6)}, 1.);
    gl_Position.z = front.z / front.w * gl_Position.w; }`,
  fragmentShader: `uniform vec4 uBox[${TOPS}]; uniform float uR[${TOPS}]; varying vec2 vP; void main() {
    for (int i = 0; i < ${TOPS}; i++) if (uBox[i].z > 0. && length(max(abs(vP - uBox[i].xy) - uBox[i].zw + uR[i], 0.)) <= uR[i]) { gl_FragColor = vec4(0.); return; }
    discard; }`,
});

/** 회전 rot에 각속도 w를 h초 동안 더합니다 */
function turn(rot, w, h) {
  const a = w.length() * h;
  if (a > 1e-9) rot.premultiply(Q.setFromAxisAngle(J.copy(w).normalize(), a)).normalize();
}
/** a에서 b로 가는 회전을 축 × 각도로 */
function between(a, b, out) {
  Q.copy(b).multiply(Q2.copy(a).invert());
  if (Q.w < 0) Q.set(-Q.x, -Q.y, -Q.z, -Q.w);
  const s = Math.hypot(Q.x, Q.y, Q.z);
  return out.set(Q.x, Q.y, Q.z).multiplyScalar(s < 1e-7 ? 2 : (2 * Math.atan2(s, Q.w)) / s);
}

class Pane {
  constructor(panes, o) {
    Object.assign(this, { k: 1, r: 16, dark: false, home: [676, 441], stiff: 84, base: THICK, ...o });
    this.panes = panes;
    this.W = this.W || this.w * this.k * U;
    this.H = this.H || this.h * this.k * U;
    this.R = this.R || this.r * U;
    this.pos = new T.Vector3();
    this.rot = new T.Quaternion();
    this.vel = new T.Vector3();
    this.spin = new T.Vector3();
    this.toPos = new T.Vector3();
    this.toRot = new T.Quaternion();
    this.away = { pos: new T.Vector3(), rot: new T.Quaternion() };
    this.off = new T.Vector3();          // 밖에서 손으로 옮긴 만큼
    this.grow = 1;
    this.size = 1;
    this.out = 0;
    this.lift = 1;                       // 화면 위에 쌓인 차례
    this.show = new Spring(1, 120, 17);
    this.from = null;                    // Dock 속 자리 [x, y]
    this.pin = this.held = this.loose = null;
    this.matrix = new T.Matrix4();
    this.stuck = true;
    this.idle = 0;
  }
  /** 화면에 붙어 있을 때의 자리. lift는 화면에서 뜬 높이 */
  dock(pos, rot, x = this.home[0], y = this.home[1], lift = 0.0003 + this.lift * 0.0004) {
    const s = this.from ? clamp(this.show.v) : 1;
    if (s < 1) { x = lerp(this.from[0], x, s); y = lerp(this.from[1], y, s); }
    pos.set(SCREEN.x + x * U, SCREEN.y - y * U, SCREEN.z + lift).applyMatrix4(this.panes.mac.face);
    rot.setFromRotationMatrix(this.panes.mac.face);
  }
  get hw() { return (this.W / 2) * this.size; }
  get hh() { return (this.H / 2) * this.size; }
  get home0() { return this.out === 0 && !this.pin && !this.held && !this.loose; }
  aim() {
    const { toPos: p, toRot: r } = this;
    const to = this.held || this.pin || this.loose;
    if (to) { p.copy(to.pos); r.copy(to.rot); } else {
      this.dock(p, r);
      if (this.out > 0) {
        p.lerp(A.copy(this.away.pos).add(this.off), this.out);
        r.slerp(this.away.rot, this.out);
        p.z += Math.sin(Math.PI * this.out) * 0.05;       // 앞으로 불룩하게 휘어 나옵니다
        if (this.twist) r.multiply(Q.setFromAxisAngle(UP, this.twist)); // 나오는 동안 제 축으로 돕니다
      }
    }
    if (this.stuck || this.pin) return;
    // 빨리 움직이면 앞서는 모서리가 바람에 밀립니다
    this.facing(N);
    const v = this.vel.length();
    if (v > 0.02) r.premultiply(Q.setFromAxisAngle(B.copy(N).cross(this.vel).normalize(), Math.min(0.42, 0.42 * B.copy(this.vel).addScaledVector(N, -this.vel.dot(N)).length())));
  }
  jump() { this.stuck = true; this.aim(); this.pos.copy(this.toPos); this.rot.copy(this.toRot); this.vel.set(0, 0, 0); this.spin.set(0, 0, 0); this.stuck = this.home0; this.falling = false; }
  /** 스프링으로 목표를 따라갑니다. 잡힌 동안은 단단하게 */
  chase(h) {
    const k = this.held ? 420 : this.stiff;
    const c = 2 * Math.sqrt(k) * (this.held ? 0.9 : 0.8);
    this.vel.addScaledVector(A.copy(this.toPos).sub(this.pos), k * h).multiplyScalar(Math.max(0, 1 - c * h));
    this.pos.addScaledVector(this.vel, h);
    const kr = this.held ? 110 : this.stiff * 0.9;
    this.spin.addScaledVector(between(this.rot, this.toRot, A), kr * h).multiplyScalar(Math.max(0, 1 - 2 * Math.sqrt(kr) * 0.72 * h));
    turn(this.rot, this.spin, h);
  }
  /** 창의 앞면이 향한 쪽 */
  facing(out) { return out.set(0, 0, 1).applyQuaternion(this.rot); }

  /* ---------- 떨어지기 ---------- */
  hit(r, n, deep) {
    this.pos.addScaledVector(n, deep * 0.6);
    V.copy(this.spin).cross(r).add(this.vel);
    const vn = V.dot(n);
    if (vn >= 0) return;
    const push = (dir, want, limit) => { // dir 쪽으로 속도를 want만큼 바꾸는 충격량
      const t = J.copy(r).cross(dir).applyQuaternion(Q2.copy(this.rot).invert());
      const [ww, hh] = [(this.W * this.size) ** 2, (this.H * this.size) ** 2];
      t.set(t.x * 12 / hh, t.y * 12 / ww, t.z * 12 / (ww + hh)).applyQuaternion(this.rot);
      const j = clamp(want / (1 + C.copy(t).cross(r).dot(dir)), -limit, limit);
      this.vel.addScaledVector(dir, j);
      this.spin.addScaledVector(t, j);
      return j;
    };
    const j = push(n, -vn * (vn < -0.12 ? 1.32 : 1), 1e9);
    B.copy(this.spin).cross(r).add(this.vel);
    B.addScaledVector(n, -B.dot(n));
    const slip = B.length();
    if (slip > 1e-5) push(X.copy(B).multiplyScalar(1 / slip), -slip, Math.abs(j) * 0.5);
  }
  /** 이 창 위의 한 점 (x, z)에서 판의 높이. 판 밖이면 null */
  above(x, z) {
    this.facing(N);
    if (Math.abs(N.y) < 0.35) return null;
    const y = this.pos.y - ((x - this.pos.x) * N.x + (z - this.pos.z) * N.z) / N.y;
    A.set(x, y, z).sub(this.pos).applyQuaternion(Q2.copy(this.rot).invert());
    return Math.abs(A.x) < this.hw && Math.abs(A.y) < this.hh ? y : null;
  }
  fall(h, others, lid) {
    this.vel.y -= G * h;
    this.facing(N);
    this.vel.addScaledVector(N, -this.vel.dot(N) * Math.min(0.5, 2.2 * h));  // 넓적한 판은 공기를 탑니다
    this.vel.clampLength(0, 2.4);
    this.spin.addScaledVector(A.copy(N).cross(B.set(0, N.y > -0.35 ? 1 : -1, 0)), 9 * h);  // 앞면을 위로 하고 눕고 싶어 합니다
    this.spin.multiplyScalar(1 - 0.9 * h).clampLength(0, 16);
    this.pos.addScaledVector(this.vel, h);
    turn(this.rot, this.spin, h);
    for (const [sx, sy] of SPOTS) {
      D.set(sx * this.hw, sy * this.hh, 0).applyQuaternion(this.rot);
      const [px, py, pz] = [this.pos.x + D.x, this.pos.y + D.y, this.pos.z + D.z];
      let y = ground(px, pz) + this.base;
      for (const q of others) { const a = q.above(px, pz); if (a !== null && a + this.base + q.base > y && py > a - 0.02) y = a + this.base; }
      if (py < y) this.hit(D, UP, y - py);
      // 덮개에 기대거나 미끄러집니다
      A.set(px, py, pz).applyMatrix4(lid.inv);
      const deep = SCREEN.z + this.base - A.z;
      if (Math.abs(A.x) < BODY.w / 2 && A.y > 0.004 && A.y < 0.217 && deep > 0 && deep < 0.05) this.hit(D, lid.n, deep);
    }
    for (const q of others) for (const [sx, sy] of [...SPOTS.slice(0, 4), [0, 0]]) {
      X.set(sx * q.hw, sy * q.hh, 0).applyQuaternion(q.rot).add(q.pos);
      const [px, py, pz] = [X.x, X.y + this.base, X.z];
      const y = this.above(px, pz);
      if (y !== null && y < py && y > py - 0.024) this.hit(D.set(px, y, pz).sub(this.pos), UP, py - y);
    }
  }
}
/** 책상과 본체의 높이 */
function ground(x, z) {
  const d = Math.max(Math.abs(x) - BODY.w / 2, Math.abs(z) - BODY.d / 2);
  return d < 0 ? BODY.deck : lerp(BODY.deck, BODY.foot, clamp(d / 0.006));
}

export class Panes {
  constructor(stage, mac) {
    Object.assign(this, { stage, mac, list: [], group: new T.Group(), heavy: false, layer: 0, on: true, dim: 1 });
    this.lid = { inv: new T.Matrix4(), n: new T.Vector3(), at: 0 };
    this.eye = new T.Matrix4();
    this.top = null;     // 화면에 붙은 창들보다 위에 놓일 DOM (메뉴 막대와 Dock)
    this.clear = new T.Mesh(new T.PlaneGeometry(1, 1), clear());
    this.clear.matrixAutoUpdate = this.clear.frustumCulled = false;
    this.clear.matrix = mac.face;
    this.group.add(this.clear);
  }
  /** 캔버스를 비울 자리들 [x, y, 너비, 높이, 둥글기] (pt). 지난번과 달라졌으면 true */
  open(list) {
    const key = list.join();
    if (key === this._open) return false;
    this._open = key;
    const { uBox, uR, uAll } = this.clear.material.uniforms;
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
    uBox.value.forEach((v, i) => {
      if (!list[i]) { v.z = 0; return; }
      const [x, y, w, h, r] = list[i];
      v.set(SCREEN.x + (x + w / 2) * U, SCREEN.y - (y + h / 2) * U, (w / 2) * U, (h / 2) * U);
      uR.value[i] = r * U;
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + w), Math.max(y1, y + h)];
    });
    this.clear.visible = list.length > 0;
    if (list.length) uAll.value.set(SCREEN.x + ((x0 + x1) / 2) * U, SCREEN.y - ((y0 + y1) / 2) * U, (x1 - x0) * U, (y1 - y0) * U);
    return true;
  }
  add(o) {
    const p = new Pane(this, o);
    const n = this.list.push(p) + 1;      // 그림자 판 번호. 0과 1은 덮개와 본체입니다
    p.plate = n;
    const g = p.group = new T.Group();
    g.matrixAutoUpdate = false;
    g.matrix = p.matrix;
    if (!p.phone) {
      p.tone = new T.Color(p.dark ? 0x2b2b30 : 0xdfe0e4);
      p.hole = new T.Mesh(face(p.W, p.H, p.R), hole(n));
      p.slab = new T.Mesh(slab(p.W, p.H, p.R), new T.MeshStandardMaterial({ color: p.tone, roughness: 0.32, metalness: 0.1 }));
      g.add(p.hole, p.slab);
    }
    p.halo = new T.Mesh(new T.PlaneGeometry(p.W + HALO * 2, p.H + HALO * 2), halo(p.W, p.H, p.R));
    p.halo.position.z = -0.0002;
    p.halo.renderOrder = 3;
    g.add(p.halo);
    for (const c of g.children) c.frustumCulled = false;
    this.group.add(g);
    p.lift = this.list.length;
    p.plane = this.stage.plane({ el: p.el, w: p.w, h: p.h, matrix: p.matrix, rect: p.rect || { x: -p.W / 2, y: p.H / 2, z: 0, w: p.W, h: p.H } });
    this[o.id] = p;
    return p;
  }
  /** 화면 위에서 맨 앞으로 */
  raise(p) {
    const order = this.list.filter((q) => q !== p).sort((a, b) => a.lift - b.lift);
    order.push(p);
    order.forEach((q, i) => { q.lift = i + 1; });
  }
  gravity(on) {
    if (on === this.heavy) return;
    this.heavy = on;
    for (const p of [...this.list].sort((a, b) => a.pos.y - b.pos.y)) if (!on) p.falling = false; else if (p.show.to > 0 && !p.pin && !p.held) this.drop(p, true);
  }
  /** 손에서 놓습니다. push면 저마다 조금씩 다르게 떠밀립니다 */
  drop(p, push) {
    p.falling = true;
    p.stuck = false;
    p.loose = null;
    p.layer = ++this.layer;
    for (const q of this.list) q.idle = 0;
    if (!push) return;
    // 맥 언저리에 떨어지도록 떠밉니다. 위를 보고 눕도록 뒤로 넘어가는 쪽에 힘을 줍니다
    const r = (a, b) => a + (b - a) * Math.random();
    const t = Math.sqrt((2 * Math.max(0.03, p.pos.y)) / G);
    p.vel.x += clamp((clamp(p.pos.x * 0.86, -0.27, 0.27) + r(-0.03, 0.03) - p.pos.x) / t, -0.7, 0.7);
    p.vel.z += clamp((r(0.06, 0.2) - p.pos.z) / t, -0.8, 0.35);
    p.vel.y += r(0, 0.22);
    p.spin.add(A.set(-r(0.7, 2.6), r(-1.1, 1.1), r(-0.9, 0.9)));
  }

  /** 한 걸음. 움직인 것이 있으면 true */
  step(dt, still) {
    const cam = this.stage.cam;
    this.lid.inv.copy(this.mac.face).invert();
    this.lid.n.set(0, 0, 1).transformDirection(this.mac.face);
    if (this.lid.at !== this.mac.angle) { this.lid.at = this.mac.angle; for (const p of this.list) p.idle = 0; }
    // 카메라 앞에 붙잡힌 창은 카메라와 함께 움직입니다
    const eye = M.copy(cam.matrixWorld).multiply(this.eye.invert());
    const swing = new T.Quaternion().setFromRotationMatrix(eye);
    for (const p of this.list) if (p.pin && !p.held) { p.pos.applyMatrix4(eye); p.rot.premultiply(swing); p.vel.applyQuaternion(swing); }
    this.eye.copy(cam.matrixWorld);
    this.clear.matrixWorldNeedsUpdate = true;

    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    let busy = false;
    for (const p of this.list) {
      p.show.step(dt);
      p.size = lerp(1, p.grow, p.out);
      if (still) { p.show.jump(p.show.to); if (!p.falling) { p.jump(); continue; } }
      if (p.falling && !p.held) continue;
      p.aim();
      if (p.stuck && p.home0) { p.pos.copy(p.toPos); p.rot.copy(p.toRot); continue; }
      p.stuck = false;
      for (let i = 0; i < n; i++) p.chase(h);
      const gap = p.pos.distanceTo(p.toPos);
      if (p.home0 && gap < 0.0006 && p.vel.length() < 0.02 && between(p.rot, p.toRot, A).length() < 0.012) { p.stuck = true; p.vel.set(0, 0, 0); p.spin.set(0, 0, 0); busy = true; }
      if (gap > 2e-5 || p.vel.length() > 2e-4 || p.spin.length() > 2e-3) busy = true;
    }
    const falling = this.list.filter((p) => p.falling && !p.held).sort((a, b) => a.layer - b.layer);
    falling.forEach((p, j) => {
      if (p.idle > 0.5) return;
      const under = falling.slice(0, j);
      for (let i = 0; i < n; i++) p.fall(h, under, this.lid);
      p.idle = p.vel.length() < 0.05 && p.spin.length() < 0.4 ? p.idle + dt : 0;
      if (p.pos.y < -0.3) p.idle = 1;
      busy = true;
    });

    for (const p of this.list) {
      const v = p.show.v;
      const on = this.on && (v > 0.02 || p.show.to > 0);
      let s = Math.max(0.0001, p.from ? 0.05 + 0.95 * clamp(v, 0, 1.06) : clamp(v, 0, 1.06));
      let z = s;
      p.free = p.falling || p.pin ? 1 : p.stuck ? 0 : clamp((A.copy(p.pos).applyMatrix4(this.lid.inv).z - SCREEN.z - 0.004) / 0.03); // 화면에서 얼마나 떠났는지
      if (p.hole) p.hole.material.uniforms.uFree.value = p.free;
      if (p.phone) { // 화면에서 멀어질수록 제 크기와 두께를 얻습니다
        p.real = p.free;
        s *= lerp(p.small, 1, p.real);
        z = s * lerp(FLAT, 1, p.real);
      }
      s *= p.size;
      z *= p.size;
      p.matrix.compose(p.pos, p.rot, A.set(s, s, z));
      p.group.matrixWorldNeedsUpdate = true;
      p.group.visible = on;
      p.plane.on = on;
      p.halo.material.uniforms.uBox.value.w = (p.stuck ? 0.42 : 0.13) * clamp(v * 3);
      if (p.slab) { p.slab.visible = !p.stuck; p.slab.material.color.copy(p.tone).multiplyScalar(this.dim); }
      shared.uPlate.value[p.plate].copy(M.compose(p.pos, p.rot, A.setScalar(1))).invert();
      shared.uSize.value[p.plate].set((p.W / 2) * s, (p.H / 2) * s, p.R, on ? 0.5 * clamp(v * 3) * p.free : 0);
      if (!p.show.still) busy = true;
    }
    return busy;
  }
  /** 붙은 창은 쌓인 차례로, 떠난 창은 카메라에서 먼 것부터 겹칩니다. 누운 창은 위에 놓인 것이 앞입니다 */
  sort() {
    const cam = this.stage.cam;
    cam.getWorldDirection(N);
    const score = (p) => (p.stuck ? -1000 + p.lift : (p.pin || p.held ? 100 : 0) - A.copy(p.pos).sub(cam.position).dot(N) + (p.falling && Math.abs(p.facing(B).y) > 0.7 ? p.pos.y * 200 : 0));
    const list = this.list.map((p) => [p, score(p)]).sort((a, b) => a[1] - b[1]);
    const key = list.map(([p, v]) => p.id + (v < -500 ? '' : '^')).join();
    if (key === this._key) return;
    this._key = key;
    list.forEach(([p, v], i) => { p.el.style.zIndex = i + (v < -500 ? 2 : 40); });
    if (this.top) this.top.style.zIndex = 30;
  }
}
