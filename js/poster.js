/* =====================================================================
   손끝에서 종이까지. 누른 글자가 자판에서 날아올라 Pages에 내려앉고, 카메라가 그 뒤를 따라 종이 속으로 들어갑니다.
   깜빡이가 줄을 바꿔 가며 madapple을 다섯 번 씁니다. 줄마다 글꼴도 두께도 서식도 다르고, 카메라는 깜빡이를 따라 누비다가
   종이 한 장이 다 보일 때까지 솟아오릅니다.

     const poster = await loadPoster(stage, pane, mac);
     poster.set(u, free);             u: 장면이 시작된 뒤 지난 때. 자리와 두께가 모두 u에서만 나오므로 거꾸로 넘기면 거꾸로 돌아갑니다
                                      free: 창이 화면을 떠난 만큼. 화면에 붙은 창에서는 다른 창을 뚫지 않게 납작하고, 떠나면 돋을새김이 됩니다
     poster.dive(u)                   카메라가 종이에 들어간 정도 (0 책상 – 1 종이 속)
     poster.view(u)                   그때의 카메라. 종이 위의 보는 곳(x, y, z pt), 가로와 세로로 적어도 보일 만큼(pt), 방위각과 고도와 기울기, 화각
     poster.draw(gl, cam)             그리기 직전에. 보이는 만큼의 그림자를 찍습니다

   자리는 Pages 창의 왼쪽 위에서 잰 pt입니다.
   ===================================================================== */
import { T, RAD, clamp, lerp, smooth, smoother, span } from './stage.js';
import { U } from './panes.js';
import { KEYS } from './laptop.js';
import { loadType, LIGHT } from './type.js';

const WORD = [...'madapple'];
const [LEFT, WIDE] = [82, 499];            // 글줄의 왼쪽 끝과 너비
const [X0, X1] = [LEFT - 15, LEFT + WIDE + 15]; // 깜빡이가 오가는 두 끝
const INK = [0.012, 0.012, 0.014];
const RED = [1, 0.09, 0.16];
const ORANGE = [1, 0.27, 0.02];
export const END = 7.3;                    // 카메라가 책상으로 다 돌아온 때

/* 줄마다: 밑줄의 높이, 글자 크기, 깜빡이가 지나가는 때와 가는 쪽 */
const ROWS = [
  { y: 178, size: 98, from: 1.0, to: 1.9, way: 1 },
  { y: 278, size: 93, from: 2.15, to: 2.95, way: -1 },
  { y: 378, size: 94, from: 3.2, to: 3.85, way: 1 },
  { y: 478, size: 98, from: 4.15, to: 4.85, way: -1 },
  { y: 582, size: 98, from: 5.1, to: 5.85, way: 1 },
];
/* 셋째 줄은 글자마다 서식이 다릅니다 */
const MIX = [{ w: 1 }, { w: 0.2, lean: 0.24, font: 'serif', tone: RED }, { w: 1, hollow: true }, { w: 1, font: 'serif' }, { w: 0.02, tone: RED }, { w: 0.4, font: 'serif' }, { w: 0.7, hollow: true }, { w: 1, lean: 0.2, font: 'serif', tone: RED }];
const LIST = [
  ...WORD.map((ch) => ({ font: 'sans', ch })),
  ...WORD.map((ch) => ({ font: 'serif', ch })),
  ...WORD.map((ch, i) => ({ font: MIX[i].font || 'sans', ch, hollow: MIX[i].hollow })),
  ...WORD.map((ch) => ({ font: 'sans', ch, hollow: true })),
  ...WORD.map((ch) => ({ font: 'sans', ch })),
  ...Array.from({ length: 4 }, () => ({ font: 'mark', ch: '|' })),   // 깜빡이 하나, 밑줄 세 도막
];
const PEN = 40;

/* 카메라의 길: [때, x, y, z, 보이는 너비, 보이는 높이, 방위각, 고도, 기울기, 화각] */
const PATH = [
  [0.9, 215, 176, 0, 460, 280, -20, 52, 0, 34],
  [1.2, 165, 158, 8, 285, 175, -34, 35, -4, 42],
  [1.9, 495, 158, 8, 285, 175, 22, 33, 5, 42],
  [2.25, 520, 236, 8, 320, 200, 42, 40, 8, 42],
  [2.95, 165, 262, 8, 290, 180, -20, 32, -7, 42],
  [3.3, 250, 345, 0, 520, 320, -16, 62, -3, 37],
  [3.85, 415, 360, 0, 500, 310, 14, 58, 3, 37],
  [4.25, 490, 456, 8, 300, 185, 36, 32, 6, 44],
  [4.85, 190, 460, 8, 300, 185, -22, 30, -5, 44],
  [5.2, 170, 556, 20, 330, 200, -32, 17, -6, 50],
  [5.85, 430, 552, 24, 410, 240, 14, 15, 4, 50],
  [6.1, 380, 490, 10, 520, 320, 8, 44, 0, 44],
  [6.5, 331, 352, 0, 760, 580, 0, 88, 0, 30],
  [7.3, 450, 320, 0, 1100, 700, 0, 88, 0, 24],
];
const LOG = [4, 5];                        // 보이는 만큼은 배율로 셈합니다
const settle = (t, k = 1.3) => { const p = clamp(t) - 1; return 1 + (k + 1) * p * p * p + k * p * p; }; // 조금 넘쳤다 돌아옵니다
const bump = (t) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t) ** 2);

export async function loadPoster(stage, pane, mac) {
  const small = Math.max(stage.w, stage.h) * devicePixelRatio < 2000;
  return new Poster(stage, pane, mac, await loadType(LIST, { plate: pane.plate, free: pane.front.material.uniforms.uFree, size: small ? 1024 : 2048 }));
}

const [M, N, S, R] = Array.from({ length: 4 }, () => new T.Matrix4());
const [P, V, P0, P1] = Array.from({ length: 4 }, () => new T.Vector3());
const [Q, QA, QB] = Array.from({ length: 3 }, () => new T.Quaternion());
const FLAT = new T.Quaternion();
const E = new T.Euler();

export class Poster {
  constructor(stage, pane, mac, type) {
    Object.assign(this, { stage, pane, mac, type, u: null, was: [], top: 1, down: new Set() });
    this.group = new T.Group();                       // 원점을 종이의 왼쪽 위로, 단위를 pt로
    this.group.scale.setScalar(U);
    this.group.position.set(-pane.W / 2, pane.H / 2, 0);
    this.group.updateMatrix();
    this.group.matrixAutoUpdate = false;
    this.group.add(type.mesh);
    pane.group.add(this.group);
    this.keys = WORD.map((c) => KEYS.findIndex((k) => k[0] === `Key${c.toUpperCase()}`));
    // 두께가 바뀌지 않는 줄의 자리는 한 번만 셈합니다
    const still = [null, () => 0.75, (i) => MIX[i].w, () => 0.8, () => 1];
    this.rows = still.map((w, r) => w && this.line(r, w));
    Object.assign(pane.front.material.uniforms, type.u);
  }
  /** 종이에 앉는 그림자와 물든 빛. 창을 만들 때 넘기는 셰이더 조각입니다 */
  static pane = {
    more: { uInk: { value: 0 } },
    head: `uniform float uInk; ${LIGHT}`,
    body: `if (uInk > 0.) {
      vec2 p = vec2(at.x, -at.y); vec4 by = near(p, 14.);
      vec3 dark = mix(vec3(.30, .27, .42), by.rgb / max(by.a, .02) * .55 + .12, .55);
      vec3 k = mix(vec3(1.), dark, fallen(p)) * (1. - .5 * by.a) + by.rgb * .55;
      c *= mix(vec3(1.), pow(clamp(k, 0., 1.), vec3(.4545)), uInk);
    }`,
  };

  /* ---------- 자리와 때 ---------- */
  /** 줄 하나를 같은 너비로 채웁니다. 글자가 굵어져 넓어지면 사이가 좁아집니다. [가운데 x, 너비(em), 왼쪽 끝 x] */
  line(r, weight) {
    const { size } = ROWS[r];
    const box = WORD.map((_, i) => this.type.size(r * 8 + i, weight(i)));
    const gap = (WIDE + (box[0].l + box[7].w - box[7].r) * size - box.reduce((s, b) => s + b.w, 0) * size) / 7;
    let x = LEFT - box[0].l * size;
    return box.map((b) => { const at = { x: x + (b.w * size) / 2, w: b.w, l: x + b.l * size, r: x + b.r * size }; x += b.w * size + gap; return at; });
  }
  /** 깜빡이가 줄 r의 x를 지나는 때와, 때 u에 깜빡이가 있는 x. 줄을 다 지난 뒤에도 물결은 그대로 흘러 나갑니다 */
  when(r, x) { const { from, to, way } = ROWS[r]; const t = (x - X0) / (X1 - X0); return lerp(from, to, way > 0 ? t : 1 - t); }
  pen(r, u) { const { from, to, way } = ROWS[r]; const t = (u - from) / (to - from); return way > 0 ? lerp(X0, X1, t) : lerp(X1, X0, t); }
  dive(u) { return smoother(span(u, 0.38, 1.14)) * (1 - smoother(span(u, 6.6, END))); }

  /** 길 위의 한 점. 점과 점 사이는 앞뒤를 보고 휘어 지나갑니다 */
  view(u) {
    const n = PATH.length;
    u = clamp(u, PATH[0][0], PATH[n - 1][0]);
    let i = 0;
    while (i < n - 2 && u > PATH[i + 1][0]) i++;
    const h = PATH[i + 1][0] - PATH[i][0];
    const t = (u - PATH[i][0]) / h;
    const val = (k, c) => (LOG.includes(c) ? Math.log(PATH[k][c]) : PATH[k][c]);
    const rise = (k, c) => (val(k + 1, c) - val(k, c)) / (PATH[k + 1][0] - PATH[k][0]);
    const slope = (k, c) => { if (k === 0 || k === n - 1) return 0; const [p, q] = [rise(k - 1, c), rise(k, c)]; return p * q <= 0 ? 0 : (2 * p * q) / (p + q); };
    const [t2, t3] = [t * t, t * t * t];
    const [x, y, z, wide, tall, az, el, roll, fov] = Array.from({ length: 9 }, (_, k) => { const c = k + 1; const v = val(i, c) * (2 * t3 - 3 * t2 + 1) + slope(i, c) * h * (t3 - 2 * t2 + t) + val(i + 1, c) * (3 * t2 - 2 * t3) + slope(i + 1, c) * h * (t3 - t2); return LOG.includes(c) ? Math.exp(v) : v; });
    return { x, y, z, wide, tall, az, el, roll, fov };
  }

  /* ---------- 글자 놓기 ---------- */
  /** 글자 하나를 놓습니다. 가운데 (P)와 돌린 만큼 (Q)은 미리 정해 둡니다. mid는 글자 안에서 가운데로 삼을 자리 (em) */
  put(i, size, o, mid = [o.w / 2, 0.27]) {
    const { lean = 0 } = o;
    M.compose(P, Q, V.setScalar(Math.max(size, 1e-4))).multiply(S.set(1, lean, 0, -mid[0] - mid[1] * lean, 0, 1, 0, -mid[1], 0, 0, 1, 0, 0, 0, 0, 1));
    this.type.put(i, M, o);
    if (size > 1) this.top = Math.max(this.top, P.z + ((o.height || 0) + (o.pen ? o.pen[2] : 0)) * size);
  }
  set(u, free = 0) {
    // 날고 있는 글자의 길은 창과 자판이 놓인 자리에 달려 있습니다. 창이 Dock에서 튀어나오는 동안에도 다시 셈합니다
    const still = u >= ROWS[0].to || this.pane.matrix.elements.every((v, i) => v === this.was[i]);
    if (u === this.u && free === this.free && still) return false;
    Object.assign(this, { u, free, was: [...this.pane.matrix.elements] });
    this.top = 0.5;
    const end = smooth(span(u, 6.15, 6.85));             // 다 쓰고 물러나는 동안 낮은 돋을새김으로 가라앉습니다
    const low = (h, k) => lerp(h, k * lerp(0.2, 1, free), end);
    this.write(u);
    this.rows.forEach((at, r) => at && WORD.forEach((_, i) => {
      const { y, size, way } = ROWS[r];
      const pen = this.pen(r, u);
      const go = u - this.when(r, at[i].x);              // 깜빡이가 이 글자를 지난 뒤 흐른 때
      P.set(at[i].x, 0.27 * size - y, 0);
      Q.identity();
      this[['', 'rise', 'flip', 'wall', 'drop'][r]](r * 8 + i, i, go, { w: at[i].w, size, pen, way, low });
    }));
    this.under(u, low);
    this.blade(u, low);
    this.pane.front.material.uniforms.uInk.value = 1;
    return true;
  }
  /** 첫째 줄: 자판에서 날아온 글자가 가늘게 내려앉고, 깜빡이가 지나간 자리만 굵게 부풀어 오릅니다 */
  write(u) {
    const { y, size } = ROWS[0];
    const pen = this.pen(0, u);
    const fat = (i) => { const s = Math.max(0, pen - (LEFT + 30 + i * 63)) / 58; return 0.06 + 0.9 * (s * Math.exp(1 - s)) ** 1.5; };
    const at = this.line(0, fat);
    const down = new Set();
    R.copy(this.pane.matrix).multiply(this.group.matrix).invert().multiply(this.mac.root.matrixWorld);
    WORD.forEach((_, i) => {
      const t0 = 0.03 + i * 0.085;
      const t1 = this.when(0, at[i].x) - 0.03;
      const go = span(u, t0 + 0.02, t1);
      if (u > t0 && u < t0 + 0.07) down.add(this.keys[i]);
      P.set(at[i].x, 0.27 * size - y, 0);
      Q.identity();
      if (go < 1) this.fly(i, go);
      const near = smoother(span(go, 0.55, 1));
      this.put(i, go > 0 ? Math.exp(lerp(Math.log(58), Math.log(size), smooth(go))) * smooth(span(go, 0, 0.06)) * (1 + 1.2 * bump(span(go, 0, 0.85))) : 0, { w: at[i].w, weight: lerp(0.5, 0.06, near), height: lerp(0.2, 0.03, near), bevel: 0.012, hue: [0.02, 1 / 640], pen: [pen, 1, 0.6, 0.9] });
    });
    for (const k of new Set([...down, ...this.down])) if (down.has(k) !== this.down.has(k)) this.mac.press(k, down.has(k));
    this.down = down;
  }
  /** 눌린 키에서 떠올라 보는 사람 쪽으로 크게 휘고, 한 바퀴 돌아 종이 위로 곧게 내려앉습니다 */
  fly(i, t) {
    const [, kx, kz] = KEYS[this.keys[i]];
    N.makeRotationX(-Math.PI / 2).setPosition(kx, 0.0045, kz).premultiply(R).decompose(P0, QB, V);
    const k = smooth(t);
    P1.set(P.x + 80 * Math.sin(i * 2.4), P.y - 110, 430);
    P.multiplyScalar(k * k).addScaledVector(P1, 2 * k * (1 - k)).addScaledVector(P0, (1 - k) ** 2);
    Q.copy(FLAT).slerp(QB, 1 - smooth(span(t, 0.1, 0.9))).multiply(QA.setFromAxisAngle(V.set(0.25, 1, 0).normalize(), 2 * Math.PI * smooth(span(t, 0.08, 0.95)) * (i % 2 ? 1 : -1)));
  }
  /** 둘째 줄: 굵은 명조가 깜빡이 뒤에서 솟으며 바람에 눕습니다 */
  rise(n, i, go, { w, size, pen, way, low }) {
    const s = Math.max(0, (pen - P.x) * way) / 75;
    this.put(n, size, { w, lean: 0.2 + 0.26 * (s * Math.exp(1 - s)) ** 1.5, weight: 0.75, height: low(0.09, 0.05), bevel: 0.007, hue: [0.1, 1 / 1000], ink: true, pen: [pen, way, 0.52, 0] });
  }
  /** 셋째 줄: 글자마다 다른 모양이 종이 밑에서 뒤집혀 올라옵니다 */
  flip(n, i, go, { w, size, low }) {
    const o = MIX[i];
    const t = span(go, 0, 0.42);
    P.z = 64 * bump(t);
    Q.setFromAxisAngle(V.set(1, 0, 0), -Math.PI * (1 - settle(smooth(t), 1.1)));
    this.put(n, t > 0 ? size : 0, { w, lean: o.lean, weight: o.w, height: low(0.22 + 0.1 * ((i * 5) % 3), 0.05), bevel: 0.012, hue: [0.28 + 0.09 * i, 0], tone: o.tone || INK });
  }
  /** 넷째 줄: 속이 빈 벽이 외곽선을 따라 섭니다 */
  wall(n, i, go, { w, size, pen, way, low }) {
    this.put(n, size, { w, weight: 0.8, height: low(0.16, 0.05), bevel: 0.016, hue: [0.42, 1 / 1000], ink: true, pen: [pen, way, 0.36, 0] });
  }
  /** 다섯째 줄: 가장 굵은 글자가 하늘에서 떨어집니다. 그림자가 먼저 와서 기다립니다 */
  drop(n, i, go, { w, size, low }) {
    const t = span(go, -0.24, 0.05);
    const after = span(go, 0.05, 0.15);
    P.z = 440 * (1 - t * t) + 9 * bump(after);
    Q.setFromEuler(E.set((0.5 - (i * 0.37) % 1) * 1.1 * (1 - t ** 3), 0.5 * Math.sin(i * 2.1) * (1 - t ** 3), 0.5 * Math.sin(i * 4.7) * (1 - t ** 3)));
    this.put(n, t > 0 ? size : 0, { w, weight: 1, height: low(0.5 + 0.5 * Math.sin(i * 2.1 + 1) ** 2, 0.06), bevel: 0.02, hue: [-0.14, 1 / 500] });
  }
  /** 넷째 줄의 밑줄. p의 다리가 지나는 데서는 끊어 비켜 갑니다 */
  under(u, low) {
    const { y, size, way } = ROWS[3];
    const at = this.rows[3];
    const pen = this.pen(3, u);
    const stem = 0.135 * size;
    [[at[0].l, at[4].l - 6], [at[4].l + stem + 6, at[5].l - 6], [at[5].l + stem + 6, at[7].r]].forEach(([a, b], i) => {
      const long = b - a;
      P.set((a + b) / 2, -y - 0.17 * size, 0);
      Q.setFromAxisAngle(V.set(0, 0, 1), -Math.PI / 2);
      const thick = 5.4 / long;
      this.put(PEN + 1 + i, long, { w: thick, weight: (thick - 0.01) / 0.99, height: low(6, 4) / long, bevel: 1 / long, hue: [0.42, 1 / 1000], ink: true, pen: [pen, way, 8 / long, 0] }, [thick / 2, 0.5]);
    });
  }
  /** 깜빡이. 줄이 끝나면 다음 줄로 훌쩍 건너뜁니다 */
  blade(u, low) {
    let [x, y, z] = [X0, ROWS[0].y, 0];
    ROWS.forEach((row, r) => {
      if (u <= row.from) return;
      x = this.pen(r, Math.min(u, row.to));
      const next = ROWS[r + 1];
      const k = next ? smoother(span(u, row.to, next.from)) : 0;
      y = next ? lerp(row.y, next.y, k) : row.y;
      z = 46 * bump(k);
    });
    const tall = 104;
    P.set(x, 34 - y, z);
    Q.identity();
    this.put(PEN, tall, { w: 0.032, weight: 0.0222, height: low(30, 3) / tall, bevel: 0.006, tone: ORANGE, hue: [0.03, 0], glow: 1 }, [0.016, 0.5]);
    this.type.pen(x, -y, 1 - smooth(span(u, 6.0, 6.4)));
  }

  /** 보이는 만큼의 그림자를 찍습니다 */
  draw(gl, cam) {
    if (!this.pane.group.visible) return;
    const { type } = this;
    R.copy(this.pane.matrix).multiply(this.group.matrix).invert();
    const eye = type.u.uEye.value.copy(cam.position).applyMatrix4(R);
    // 화면의 귀퉁이에서 쏜 선이 종이에 닿는 네모. 지평선 너머로 가는 선은 글자가 있는 데까지만 봅니다
    let [x0, x1, y0, y1] = [1e4, -1e4, 1e4, -1e4];
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) {
      const d = P.set(x, y, 0.5).unproject(cam).applyMatrix4(R).sub(eye);
      const t = d.z < -1e-6 ? Math.min(-eye.z / d.z, 1500 / Math.hypot(d.x, d.y)) : 1500 / Math.hypot(d.x, d.y);
      x0 = Math.min(x0, eye.x + d.x * t); x1 = Math.max(x1, eye.x + d.x * t); y0 = Math.min(y0, eye.y + d.y * t); y1 = Math.max(y1, eye.y + d.y * t);
    }
    const top = Math.min(this.top, 255);
    const m = Math.min(this.top, 110) * 0.9 + 14;
    x0 = clamp(x0 - m, 40, 600); x1 = clamp(x1 + m, 60, 640); y0 = clamp(y0 - m, -640, -80); y1 = clamp(y1 + m, -620, -60);
    // 카메라가 움직여도 그림자의 눈금이 흔들리지 않도록 크기는 단계로, 자리는 눈금에 맞춥니다
    const size = Math.min(600, 75 * 2 ** (Math.ceil(Math.log2(Math.max(x1 - x0, y1 - y0, 75) / 75) * 4) / 4));
    const step = size / 64;
    const now = [Math.floor(clamp((x0 + x1 - size) / 2, 40, 640 - size) / step) * step, Math.floor(clamp((y0 + y1 - size) / 2, -640, Math.max(-640, -50 - size)) / step) * step, size];
    if (!type.dirty && this.cast && now.every((v, i) => v === this.cast[i])) return;
    this.cast = now;
    type.cast(gl, ...now, top);
  }
}
