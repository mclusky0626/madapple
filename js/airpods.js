/* =====================================================================
   AirPods 페이지. 소리가 눈에 보이는 바닥 위에서 케이스 하나가 열리고 닫힙니다.

     닫힌 케이스 → 탁, 열리고 → 불이 꺼진 방에서 가까이, 더 가까이 → …

   스크롤은 카메라와 빛을 정하고, 순간은 시간이 정합니다. 뚜껑은 문턱을 넘는 순간 제 힘으로 튀고,
   그 소리와 물결, 유리 고리와 글자의 흔들림이 모두 같은 때에서 나옵니다. 길이는 cm입니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadPods, BASE, HEART, PANELS } from './pods.js';
import { Pins } from './pins.js';
import { Rings } from './rings.js';
import { Score } from './score.js';
import { ink, tint, flat } from './site.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const show = $('#main');
const stage = new Stage($('#stage'));
stage.fine = 1.5; // 이음새와 그물이 가늘어, 화소가 큰 화면에서도 한 단계 촘촘하게 그립니다
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);
const score = new Score();
const at = { H: innerHeight };
let narrow = false;
let pods;
let pins;
let rings;

/* ---------- 길 ----------
   점들을 잇는 부드러운 곡선. 같은 값이 이어지면 멈춰 있고, 점 사이에서 값이 넘치지 않습니다 */
function curve(keys) {
  const n = keys.length;
  const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0] || 1));
  const m = keys.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0;
    const [a, b] = [keys[i][0] - keys[i - 1][0], keys[i + 1][0] - keys[i][0]];
    const [p, q] = [2 * b + a, b + 2 * a];
    return (p + q) / (p / d[i - 1] + q / d[i]);
  });
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    if (s >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 1;
    while (s >= keys[i][0]) i++;
    const [a, b] = [keys[i - 1], keys[i]];
    const h = b[0] - a[0];
    const t = (s - a[0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return a[1] * (2 * t3 - 3 * t2 + 1) + m[i - 1] * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m[i] * h * (t3 - t2);
  };
}
/** [자리, { 이름: 값 }]의 줄. 적지 않은 값은 앞의 것을 이어받습니다. 이름마다 곡선 하나가 됩니다 */
function path(list, first) {
  const cols = Object.fromEntries(Object.keys(first).map((k) => [k, []]));
  let now = { ...first };
  for (const [s, o] of list) { now = { ...now, ...o }; for (const k in cols) cols[k].push([s, now[k]]); }
  const f = Object.fromEntries(Object.entries(cols).map(([k, v]) => [k, curve(v)]));
  return (s) => Object.fromEntries(Object.entries(f).map(([k, c]) => [k, c(s)]));
}
/** [자리, 회전]의 줄 */
const Q = new T.Quaternion();
function turns(list) {
  return (s, out) => {
    if (s <= list[0][0]) return out.copy(list[0][1]);
    for (let i = 1; i < list.length; i++) if (s < list[i][0]) return out.copy(list[i - 1][1]).slerp(Q.copy(list[i][1]), smoother((s - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
    return out.copy(list[list.length - 1][1]);
  };
}
const spin = (yaw = 0, pitch = 0, roll = 0) => new T.Quaternion().setFromEuler(new T.Euler(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ'));
/** 왼쪽 이어버드의 자세를 거울에 비추면 오른쪽의 자세입니다 */
const mirror = (q) => new T.Quaternion(q.x, -q.y, -q.z, q.w);

/* ---------- 빛 ----------
   방마다의 조명. az는 정면이 0, follow면 카메라를 따라 돕니다 */
const LIGHTS = {
  day: {
    sky: [0.5, 0.5, 0.505], even: [0.2, 0.2, 0.206], earth: [0.42, 0.42, 0.43],
    panels: [{ az: 0, el: 78, w: 0.9, h: 0.6, soft: 0.16, light: 1.5 }, { az: -88, el: 10, w: 0.3, h: 1.6, soft: 0.05, light: 2.3 }, { az: 92, el: 14, w: 0.2, h: 1.5, soft: 0.04, light: 2 }, { az: 20, el: 24, w: 0.8, h: 0.7, soft: 0.4, light: 0.54 }],
  },
  // 불이 꺼진 방. 뒤에서 비추는 가는 조명만 남아 윤곽이 드러납니다
  rim: {
    follow: 1, air: 0.04, sky: [0.003, 0.003, 0.004], even: [0.0015, 0.0015, 0.002], earth: [0.001, 0.001, 0.001],
    panels: [{ az: 180, el: 34, w: 0.8, h: 0.5, soft: 0.2, light: 2.2, wash: 0.35 }, { az: -122, el: 10, w: 0.12, h: 1.5, soft: 0.05, light: 6, wash: 0.5 }, { az: 124, el: 4, w: 0.08, h: 1.4, soft: 0.05, light: 5, wash: 0.5 }],
  },
  // 가까이 볼 때. 옆에서 넓게, 반대편에서 가늘게
  near: {
    follow: 1, air: 0.7, sky: [0.016, 0.016, 0.019], even: [0.012, 0.012, 0.015], earth: [0.004, 0.004, 0.005],
    panels: [{ az: 160, el: 58, w: 0.7, h: 0.3, soft: 0.1, light: 2.6 }, { az: -68, el: 30, w: 0.44, h: 0.9, soft: 0.09, light: 2.5 }, { az: 78, el: 8, w: 0.1, h: 1.6, soft: 0.03, light: 5.5 }, { az: 10, el: -52, w: 0.4, h: 0.3, soft: 0.2, light: 0.28 }],
  },
};
const NONE = { az: 0, el: 0, w: 0.1, h: 0.1, soft: 0.1, round: 0.2, turn: 0, light: 0, wash: 1 };
function mixLights(list, s, cam) {
  let i = 1;
  while (i < list.length - 1 && s >= list[i][0]) i++;
  const [a, b] = [list[i - 1], list[i]];
  const t = smooth(span(s, a[0], b[0]));
  const [A, B] = [LIGHTS[a[1]], LIGHTS[b[1]]];
  const u = pods.rig.uniforms;
  for (const [k, n] of [['sky', 'uSky'], ['even', 'uEven'], ['earth', 'uEarth']]) u[n].value.setRGB(...A[k].map((v, c) => lerp(v, B[k][c], t)));
  u.uAir.value = lerp(A.air ?? 1, B.air ?? 1, t);
  const out = [];
  for (let p = 0; p < PANELS; p++) {
    let [x, y] = [A.panels[p], B.panels[p]];
    x = { ...NONE, ...(x || (y && { ...y, light: 0 })) };
    y = { ...NONE, ...(y || { ...x, light: 0 }) };
    if (A.follow) x.az += cam;
    if (B.follow) y.az += cam;
    while (y.az - x.az > 180) y.az -= 360;
    while (y.az - x.az < -180) y.az += 360;
    out.push(Object.fromEntries(Object.keys(NONE).map((k) => [k, lerp(x[k], y[k], t)])));
  }
  return out;
}

/* ---------- 이어버드의 자리 ---------- */
/* 애플의 원본에서 이어버드가 케이스 위에 떠 있는 자세 (왼쪽) */
const HOVER = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(0.746, -0.0638, -0.6628, 0, -0.2449, 0.8993, -0.3623, 0, 0.6192, 0.4327, 0.6553, 0, 0, 0, 0, 1));
const VENT = { at: [-0.982, 0.157, -0.787], az: -126, el: 12 };   // 바깥 그물
const TIP = { at: [0.978, 0.386, -0.149], az: 75, el: 14 };       // 이어팁
const C = [0, 15, 0];                                              // 가까이 볼 때 이어버드가 떠 있는 곳

/* ---------- 카메라 ---------- */
const FIRST = { az: 0, el: 8, d: 3, x: 0, y: 2.6, z: 0, fov: 22, cx: 0.5, cy: 0.6 };
let eyeAt;
let leftAt;
let rightAt;
let leftTurn;
let rightTurn;
let lampAt;
let spotAt;
let lights;

function layout() {
  const H = innerHeight;
  const zero = show.getBoundingClientRect().top;
  const top = (q) => { const n = $(q); return n ? n.getBoundingClientRect().top - zero : 1e7; };
  Object.assign(at, { H, near: top('.s-near'), end: show.offsetHeight - H });
  for (const t of steps) t.style.opacity = '';
  at.open = 0.5 * H;
  at.shut = 1e7;
  at.corner = Math.hypot(stage.w, stage.h) / 2 / stage.h; // 가운데에서 구석까지 (화면 높이를 1로)
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  const n = narrow;
  const asp = stage.w / stage.h;
  const vh = H / stage.h;
  // 너비 w cm가 화면의 너비에, 높이 h cm가 화면의 높이에 다 들어오는 거리. 자릿수가 크게 달라져도 고르게 다가가도록 로그로 잇습니다
  const see = (o) => { const k = 2 * Math.tan((o.fov * RAD) / 2); return Math.log(Math.max(o.w / (k * asp), o.h / (k * vh))); };
  const shots = (list) => { let last = { ...FIRST, w: 14, h: 10 }; return list.map(([s, o]) => { last = { ...last, ...o }; return [s, { ...last, d: see(last) }]; }); };
  const { open: O, near: N } = at;
  const V = VENT.at;
  const P = TIP.at;
  eyeAt = path(shots([
    [0, { az: -26, el: 7, w: n ? 8.6 : 14.4, h: 10.4, x: 0, y: 2.5, z: 0, fov: 22, cx: 0.5, cy: n ? 0.6 : 0.63 }],
    [O, { az: -15, el: 9, w: n ? 8.4 : 13, h: 9.6, y: 2.7 }],
    [O + 0.42 * H, { az: -9, el: 11, w: n ? 8.6 : 14, h: 11, y: 4, cy: 0.58 }],
    [O + 1.05 * H, { az: 6, el: 6, w: n ? 9 : 13, h: 10, y: 6.6, cy: 0.52 }],
    [N - 0.42 * H, { az: 9, el: 4, w: n ? 9 : 13, h: 9.4, x: 0, y: 11, cy: 0.5 }],
    [N, { az: -60, el: 10, w: n ? 8 : 12.4, h: 7.2, x: C[0], y: C[1] - 0.3, z: C[2], fov: 20, cx: n ? 0.5 : 0.64, cy: n ? 0.36 : 0.48 }],
    [N + 0.5 * H, { az: -36, el: 9, w: n ? 6 : 8.6, h: 5.4 }],
    [N + 1.33 * H, { az: 34, el: 16, w: n ? 3 : 4.2, h: 2.7, x: C[0] + P[0] * 0.8, y: C[1] + P[1] * 0.9, z: C[2] + P[2], cx: n ? 0.5 : 0.66, cy: n ? 0.34 : 0.5 }],
    [N + 1.75 * H, { az: 62, el: 14, w: n ? 2.6 : 3.6, h: 2.2 }],
    [N + 2.3 * H, { az: 170, el: 22, w: n ? 5 : 6.8, h: 4.6, x: C[0] - 0.3, y: C[1] - 0.1, z: C[2] - 0.3, cx: n ? 0.5 : 0.62 }],
    [N + 2.8 * H, { az: 250, el: 15, w: n ? 1.9 : 2.5, h: 1.6, x: C[0] + V[0], y: C[1] + V[1], z: C[2] + V[2], cx: n ? 0.5 : 0.7, cy: n ? 0.34 : 0.5 }],
    [N + 3.3 * H, { az: 246, el: 13, w: n ? 1.5 : 1.9, h: 1.2 }],
    [N + 3.92 * H, { az: 234, el: 12, w: 0.16, h: 0.12, cx: 0.5, cy: 0.5 }],
  ]), FIRST);

  // 이어버드: 케이스에서 곧게 올라온 다음에야 몸을 돌립니다
  const seat = { x: -HEART[0], y: HEART[1] + BASE, z: HEART[2] };
  const [up, off] = [O + 0.2 * H, N - 0.3 * H];
  leftAt = path([
    [up, seat], [up + 0.3 * H, { y: seat.y + 2.1 }], [up + 0.72 * H, { x: -1.667, y: 6.75, z: 0.89 }], [off - 0.35 * H, { y: 7.4 }],
    [N - 0.05 * H, { x: C[0], y: C[1], z: C[2] }],
  ], seat);
  rightAt = path([
    [up + 0.07 * H, { ...seat, x: HEART[0] }], [up + 0.37 * H, { y: seat.y + 2.1 }], [up + 0.79 * H, { x: 1.667, y: 6.75, z: 0.89 }], [off - 0.35 * H, { y: 7.4 }],
    [N - 0.05 * H, { x: C[0] + 0.95, y: C[1] - 0.45, z: C[2] + 2.05 }], [N + 0.45 * H, {}], [N + 1.3 * H, { x: C[0] + 1.2, y: C[1] - 5.5, z: C[2] + 4 }],
  ], { ...seat, x: HEART[0] });
  const I = spin();
  leftTurn = turns([[up + 0.24 * H, I], [up + 0.75 * H, HOVER], [off - 0.3 * H, HOVER], [N - 0.05 * H, I]]);
  rightTurn = turns([[up + 0.31 * H, I], [up + 0.82 * H, mirror(HOVER)], [off - 0.3 * H, mirror(HOVER)], [N - 0.05 * H, spin(-120, 0, 0).multiply(spin(0, 0, 180))]]);

  // 방의 불: 이어버드 뒤의 둥근 빛이 줄어들며 꺼집니다 (화면 높이를 1로 본 반지름)
  spotAt = (s) => (s < N - 0.56 * H ? 0 : at.corner * 2.76 * (1 - smooth(span(s, N - 0.56 * H, N - 0.05 * H))) ** 1.25);
  lampAt = curve([[N - 0.06 * H, 1], [N - 0.05 * H, 0]]);
  lights = [[0, 'day'], [N - 0.62 * H, 'day'], [N - 0.12 * H, 'rim'], [N + 0.14 * H, 'rim'], [N + 0.75 * H, 'near'], [1e7, 'near']];
}

/* ---------- 탁 ----------
   뚜껑은 자석에 붙어 있다가, 문턱을 넘으면 스스로 튀어 걸쇠에 부딪히고 조금 되튑니다.
   닫힐 때는 자석이 끌어당겨 점점 빨라지다가 한 번에 멈춥니다 */
const FULL = 112;
const flip = { open: false, t: 9, from: 0, time: 0.2 };
function lidNow() {
  const { open, t, from, time } = flip;
  if (open) return t < time ? lerp(from, FULL, (t / time) ** 1.6) : FULL - 9 * Math.abs(Math.sin((t - time) * 17)) * Math.exp((time - t) * 8.5);
  return t < time ? from * (1 - (t / time) ** 2.3) : 1.2 * Math.abs(Math.sin((t - time) * 40)) * Math.exp((time - t) * 24);
}
const rock = new Spring(0, 420, 15);    // 케이스가 뒤로, 앞으로 기우뚱하는 각도
const kick = new Spring(0, 260, 17);    // 카메라가 받는 충격
let glint = 9;                          // 뚜껑이 움직일 때 표면을 훑고 가는 빛
let led = 0;
let clock = 0;
let todo = [];
const later = (sec, fn) => { if (sec <= 0) fn(); else todo.push([clock + sec, fn]); };

function snap(open, deg, quick) {
  Object.assign(flip, { open, t: quick ? 9 : 0, from: deg, time: open ? 0.205 : 0.1 + (0.13 * deg) / FULL });
  if (quick) return;
  const { time } = flip;
  if (open) {
    score.snap('open');
    strike(0.8, 1);
    rock.s += 26;
    glint = 0;
    later(time, () => { pins.knock(0, 0, 0.35); rock.s -= 74; });
  } else {
    score.snap('shut', time);
    later(time, () => { strike(1.25, 1.5); rock.s += 46; glint = 0; });
  }
}
/** 부딪힌 순간: 바닥이 물결치고, 유리 고리가 퍼지고, 글자가 차례로 들썩입니다 */
function strike(power, light) {
  pins.knock(0, 0, power);
  [[0, 0.34, 25], [0.075, 0.22, 21], [0.17, 0.13, 17]].forEach(([delay, wide, to]) => rings.fire({ at: [0, 4.35, 0], from: 2.6, to, wide: wide * power ** 0.5, life: 1.15, ease: 2.1, light: Math.min(1, light), delay }));
  kick.s -= 5 * power;
  nudge(power);
}
const steps = $$('.step');
const letters = [];
for (const h of $$('.hero__words, .shut__words')) { // 한 글자씩 나눕니다. 읽어 주는 이름은 그대로입니다
  h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' '));
  for (const n of [...h.childNodes]) if (n.nodeType === 3) {
    const f = document.createDocumentFragment();
    for (const c of n.data) f.append(c.trim() ? Object.assign(document.createElement('span'), { className: 'ch', textContent: c, ariaHidden: 'true' }) : ' ');
    n.replaceWith(f);
  }
  letters.push(...$$('.ch', h));
}
function nudge(power) {
  const [x, y] = stage.project(0, 4.4, 0);
  for (const n of letters) {
    const b = n.getBoundingClientRect();
    if (b.bottom < 0 || b.top > stage.h) continue;
    const [dx, dy] = [b.left + b.width / 2 - x, b.top + b.height / 2 - y];
    const far = Math.hypot(dx, dy);
    const k = (power * b.height * 0.2) / (1 + far / (stage.w * 0.5));
    const [u, v] = [(dx / far) * k * 0.5, -k];
    const tip = (dx / far) * power * 3.2;
    n.animate([0, 1, -0.42, 0.16, -0.05, 0].map((q, i) => ({ offset: [0, 0.16, 0.42, 0.64, 0.83, 1][i], transform: `translate(${(u * q).toFixed(1)}px, ${(v * q).toFixed(1)}px) rotate(${(tip * q).toFixed(2)}deg)`, easing: 'ease-in-out' })), { duration: 760, delay: far * 0.34 });
  }
}

/* ---------- 매 프레임 ---------- */
const scroll = new Spring(scrollY, 260, 32);
const watch = new Watch();
const V3 = new T.Vector3();
const PAPER = new T.Color('#f5f5f7');
const byte = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
let stir = 1;                  // 바닥이 아직 움직이는 시간
let shade = '';

function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  const leap = calm || !stage.ready || Math.abs(raw - scroll.v) > at.H * 2.5; // 멀리 건너뛰면 사이의 순간은 지나칩니다
  if (leap) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, open: O } = at;
  score.step(dt);
  clock += dt;
  const due = todo.filter(([t]) => t <= clock);
  if (due.length) { todo = todo.filter(([t]) => t > clock); due.forEach(([, fn]) => fn()); }

  // 뚜껑
  const slack = 0.07 * H;
  const want = s > O - (flip.open ? slack : 0) && s < at.shut - (flip.open ? 0 : slack);
  const thumb = flip.open ? 0 : 8 * smooth(span(s, O - 0.26 * H, O)) * (s < at.shut - H ? 1 : 0);   // 문턱까지는 손가락이 밀어 올립니다
  flip.t += dt;
  let deg = Math.max(lidNow(), thumb);
  if (want !== flip.open) { snap(want, deg, leap); deg = lidNow(); }
  if (!calm) { rock.step(dt); kick.step(dt); } else { rock.jump(0); kick.jump(0); }
  glint += dt;
  led += ((flip.open ? 1 : 0) - led) * (calm ? 1 : Math.min(1, dt * (flip.open ? 7 : 2.2)));

  // 카메라
  const eye = eyeAt(s);
  const v = stage.view;
  const d = Math.exp(eye.d) * (1 + 0.012 * kick.v);
  const [az, el] = [eye.az * RAD, eye.el * RAD];
  Object.assign(v, { fov: eye.fov, tx: eye.x, ty: eye.y, tz: eye.z });
  v.x = v.tx + d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + d * Math.sin(el);
  v.z = v.tz + d * Math.cos(az) * Math.cos(el);
  v.sx = (eye.cx - 0.5) * stage.w;
  v.sy = (eye.cy - 0.5) * H - (stage.h - H) / 2 - Math.max(0, scrollY - at.end);
  stage.cam.near = clamp(d * 0.04, 0.008, 0.5);
  stage.aim();

  // 케이스
  const { box, left, right, shared, rig } = pods;
  pods.open(deg);
  box.visible = v.ty < 13;
  box.rotation.x = rock.v * RAD;
  box.position.set(0, BASE + Math.abs(Math.sin(rock.v * RAD)) * 0.7, Math.sin(rock.v * RAD) * BASE);
  box.updateMatrixWorld(true);
  shared.uLed.value.set(0.12, 1, 0.3).multiplyScalar(led * 0.9);

  // 이어버드. 앉아 있을 때는 케이스와 함께 기웁니다
  const free = smooth(span(leftAt(s).y, 3.3, 5.2));
  for (const [b, where, turn, side] of [[left, leftAt, leftTurn, -1], [right, rightAt, rightTurn, 1]]) {
    const p = where(s);
    pods.seat(side, V3);
    b.position.set(p.x + (V3.x - HEART[0] * side), p.y + (V3.y - HEART[1] - BASE), p.z + (V3.z - HEART[2]));
    turn(s, b.quaternion).premultiply(Q.copy(box.quaternion));
  }

  // 빛과 방
  const lamp = lampAt(s);
  const panels = mixLights(lights, s, eye.az);
  if (glint < 0.6 && !calm) { const x = glint / 0.6; panels[5] = { ...NONE, az: eye.az + lerp(-84, 100, smooth(x)), el: 26, w: 0.09, h: 1.3, soft: 0.05, round: 0.08, wash: 0.1, light: 5 * Math.sin(Math.PI * x) }; }
  panels.forEach((p, i) => rig.panel(i, p));
  pins.u.uLamp.value = lamp;
  const wide = spotAt(s);
  shared.uFloorIs.value.y = smooth(span(v.y, 24, 12)) * (wide > 0 ? smooth(span(wide, 0.35, 1.7)) : lamp); // 불이 꺼지면 바닥도 비치지 않습니다
  if (wide > 0 && lamp > 0) {
    const [x, y] = stage.project((left.position.x + right.position.x) / 2, (left.position.y + right.position.y) / 2, 0);
    pins.u.uSpot.value.set(x * stage._ratio, (stage.h - y) * stage._ratio, wide * stage.h * stage._ratio, 1);
  } else pins.u.uSpot.value.w = 0;
  const paint = `rgb(${[PAPER.r, PAPER.g, PAPER.b].map((c) => byte(c * lamp)).join()})`;
  if (paint !== shade) { room.style.backgroundColor = shade = paint; tint(lamp > 0.995 ? '' : paint); }
  const dark = lamp < 0.32 || (wide > 0 && wide < at.corner * 1.32);
  ink(dark);
  show.classList.toggle('is-night', dark);

  // 좁은 화면에서는 글이 위로 지나가다 3D에 닿기 전에 물러납니다
  if (narrow) for (const n of steps) { const y = n.offsetTop + n.parentNode.offsetTop - s; n.style.opacity = smooth(span(y / H, -0.36, -0.2)).toFixed(3); }

  // 바닥
  pods.update(free);
  pins.u.uCase.value.set(0, 0, 0, box.visible ? 1 : 0);
  pins.mesh.visible = lamp > 0 && v.y - d < 30;
  const flying = rings.step(dt);
  const waves = pins.u.uRipple.value.some((r) => r.w > 0);
  stir = waves ? 0.6 : stir - dt;
  if (stir > 0) pins.step(dt);
  pins.sky.visible = pins.u.uSpot.value.w > 0;

  const moved = watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, v.fov, deg, rock.v, led, lamp, wide]);
  return moved || flying || stir > 0 || glint < 0.6 ? true : false;
}

/* ---------- 소리 켜기 ---------- */
const loud = $('#loud');
const bell = $('#sound');
const bars = $$('b', bell);
async function voice(on) {
  if (on) await score.enable(); else score.disable();
  bell.setAttribute('aria-pressed', score.on);
  bell.setAttribute('aria-label', score.on ? '소리 끄기' : '소리 켜기');
  loud.hidden = score.on;
  bars.forEach((b, i) => b.style.setProperty('--v', score.on ? 0.3 : [0.4, 0.85, 0.6, 0.35][i]));
}
for (const b of [loud, bell]) b.addEventListener('click', () => voice(!score.on));
voice(false);
document.addEventListener('visibilitychange', () => score.rest(document.hidden));

/* ---------- 시작 ---------- */
stage.onresize = () => { if (pods) layout(); };
addEventListener('resize', () => { if (pods) layout(); });
document.fonts.ready.then(() => { if (pods) layout(); });
stage.start(async (s) => {
  const [p] = await Promise.all([loadPods(), score.load()]);
  pods = p;
  pins = new Pins(s.gl, pods.rig);
  rings = new Rings(pods.shared);
  pins.u.uCast.value = pods.cast;
  pods.shared.uFloor.value = pins.patch.texture;
  pods.shared.uFloorIs.value.set(100, 1);
  s.cam.far = 400;
  s.scene.add(pods.root, pins.mesh, pins.sky, rings.mesh);
  layout();
  scroll.jump(scrollY);
  frame(0.001);
  pins.step(0.016);
  pins.sky.visible = rings.mesh.visible = pins.mesh.visible = true; // 셰이더를 미리 만들도록 모두 켭니다
}).then((s) => {
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); flat(show, 'airpods', 1400, 1050); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, score, at, flip, layout, scroll, LIGHTS, T, voice, snap, get pods() { return pods; }, get pins() { return pins; }, get rings() { return rings; }, get eye() { return eyeAt(at.s); } } });
