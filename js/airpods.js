/* =====================================================================
   AirPods 페이지. 소리가 눈에 보이는 바닥 위에서 케이스 하나가 열리고 닫힙니다.

     닫힌 케이스 → 탁, 열리고 → 불이 꺼진 방에서 가까이, 더 가까이 → 그물 너머 밤의 도시 → 고요 → 노래 → 목소리 → 닫힘

   스크롤은 카메라와 빛을 정하고, 순간은 시간이 정합니다. 뚜껑은 문턱을 넘는 순간 제 힘으로 튀고,
   그 소리와 물결, 유리 고리와 글자의 흔들림이 모두 같은 때에서 나옵니다. 길이는 cm입니다.
   ===================================================================== */
import { readStory } from './product.js';
import { T, Stage, Spring, Watch, RAD, asset, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadPods, mirror, BASE, HEART, HOVER, PANELS } from './pods.js';
import { Pins } from './pins.js';
import { Rings } from './rings.js';
import { Liquid } from './liquid.js';
import { Score } from './score.js';
import { Cross } from './cross.js';
import { Towns } from './towns.js';
import { ink, tint } from './site.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const show = $('#main');
const stage = new Stage($('#stage'), { lit: false });
stage.fine = 1.5; // 이음새와 그물이 가늘어, 화소가 큰 화면에서도 한 단계 촘촘하게 그립니다
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);
const score = new Score();
const at = { H: stage.h };
let narrow = false;
let pods;
let pins;
let rings;
let liquid;
let towns;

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
  // 고요. 흰 방의 흰 물건이라, 양옆을 어둡게 두어 윤곽을 세웁니다
  still: {
    sky: [0.25, 0.25, 0.26], even: [0.015, 0.015, 0.018], earth: [0.28, 0.28, 0.29],
    panels: [{ az: -40, el: 56, w: 1.2, h: 0.9, soft: 0.4, light: 2.3 }, { az: -100, el: 4, w: 0.3, h: 1.6, soft: 0.06, light: 1.2 }, { az: 100, el: 4, w: 0.16, h: 1.5, soft: 0.05, light: 1.6 }, { az: 20, el: 0, w: 1.2, h: 0.7, soft: 0.5, light: 0.24 }],
  },
  // 노래. 불을 끈 방에서 바닥의 표지가 아래를 비추고, 양옆의 가는 조명은 노래의 빛깔을 띱니다
  song: {
    follow: 1, air: 0.8, sky: [0.012, 0.012, 0.016], even: [0.01, 0.01, 0.014], earth: [0.02, 0.02, 0.024],
    panels: [{ az: 172, el: 44, w: 0.9, h: 0.26, soft: 0.1, light: 5 }, { az: -100, el: 14, w: 0.2, h: 1.5, soft: 0.04, light: 7, wash: 0.3 }, { az: 104, el: 10, w: 0.16, h: 1.5, soft: 0.04, light: 8, wash: 0.3 }, { az: -48, el: 40, w: 0.26, h: 0.5, soft: 0.05, light: 2.7, wash: 0.2 }],
  },
  off: { sky: [0, 0, 0], even: [0, 0, 0], earth: [0, 0, 0], panels: [] },
  // 도시의 밤. 길에서 올라오는 주황빛, 양쪽의 간판, 멀리 하늘가의 불빛
  night: {
    air: 0.9, sky: [0.02, 0.024, 0.04], even: [0.055, 0.042, 0.04], earth: [0.15, 0.085, 0.04],
    panels: [{ az: -34, el: 40, w: 0.66, h: 0.56, soft: 0.3, light: 1.9, color: [0.88, 0.94, 1] }, { az: -124, el: 12, w: 0.14, h: 1.3, soft: 0.05, light: 5, color: [0.42, 0.68, 1], wash: 0.6 }, { az: 122, el: 10, w: 0.14, h: 1.3, soft: 0.05, light: 5.4, color: [1, 0.5, 0.26], wash: 0.6 }, { az: 0, el: -58, w: 0.5, h: 0.3, soft: 0.24, light: 0.9, color: [1, 0.55, 0.24] }],
  },
};
const NONE = { az: 0, el: 0, w: 0.1, h: 0.1, soft: 0.1, round: 0.2, turn: 0, light: 0, wash: 1, color: [1, 1, 1] };
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], t)) : lerp(a, b, t));
/** 조명 하나의 상태. cam은 카메라의 방위각 */
function lit(name, cam) {
  const { follow, panels, air = 1, sky, even, earth } = LIGHTS[name];
  return { air, sky, even, earth, panels: Array.from({ length: PANELS }, (_, i) => { const p = { ...NONE, ...panels[i] }; if (follow) p.az += cam; return p; }) };
}
/** 두 상태의 사이. 한쪽에만 있는 조명은 그 자리에서 밝아지거나 어두워집니다 */
function blend(a, b, t) {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const panels = a.panels.map((x, i) => {
    let y = b.panels[i];
    if (!x.light) x = { ...y, light: 0 }; else if (!y.light) y = { ...x, light: 0 };
    const to = y.az + 360 * Math.round((x.az - y.az) / 360); // 가까운 쪽으로 돕니다
    return Object.fromEntries(Object.keys(NONE).map((k) => [k, mix(x[k], k === 'az' ? to : y[k], t)]));
  });
  return { air: lerp(a.air, b.air, t), sky: mix(a.sky, b.sky, t), even: mix(a.even, b.even, t), earth: mix(a.earth, b.earth, t), panels };
}
/** [자리, 조명 이름]의 줄에서 s의 상태 */
function lightAt(list, s, cam) {
  let i = 1;
  while (i < list.length - 1 && s >= list[i][0]) i++;
  const [a, b] = [list[i - 1], list[i]];
  const t = smooth(span(s, a[0], b[0]));
  return a[1] === b[1] ? lit(a[1], cam) : blend(lit(a[1], cam), lit(b[1], cam), t);
}
/** 노래의 조명. 가는 조명 셋에 표지에서 고른 빛깔을 입힙니다 */
function glow(cam, tones) {
  const l = lit('song', cam);
  [[0, 3, 0.4], [1, 1, 0.75], [2, 2, 0.75]].forEach(([i, k, much]) => { l.panels[i].color = mix([1, 1, 1], tones[k], much); });
  return l;
}
function shine({ air, sky, even, earth, panels }) {
  const u = pods.rig.uniforms;
  u.uSky.value.setRGB(...sky);
  u.uEven.value.setRGB(...even);
  u.uEarth.value.setRGB(...earth);
  u.uAir.value = air;
  panels.forEach((p, i) => pods.rig.panel(i, { ...p, color: { r: p.color[0], g: p.color[1], b: p.color[2] } }));
}

/* ---------- 이어버드의 자리 ---------- */
const VENT = { at: [-0.982, 0.157, -0.787], az: -126, el: 12 };   // 바깥 그물
const TIP = { at: [0.978, 0.386, -0.149], az: 75, el: 14 };       // 이어팁
const C = [0, 15, 0];                                              // 가까이 볼 때 이어버드가 떠 있는 곳
const EARS = 8.6;                                                  // 도시 위에서 귀에 꽂은 듯 마주 보는 높이. 그 사이가 듣는 사람의 자리입니다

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
let city;

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const top = (q) => { const n = $(q); return n ? n.getBoundingClientRect().top - zero : 1e7; };
  Object.assign(at, { H, near: top('.s-near'), city: top('.s-city'), hush: top('.s-hush'), song: top('.s-song'), end: show.offsetHeight - H });
  at.quiet = at.hush + 0.12 * H;   // 이 문턱을 넘으면 고요가 번집니다
  at.songs = SONGS.map((_, i) => at.song + (0.32 + i * 1.04) * H);   // 노래가 하나씩 떨어지는 자리
  at.hold = at.songs[3] + 1.16 * H;   // 누가 부르면 노래가 비켜서고
  at.back = at.hold + 1.5 * H;        // 말이 끝나면 듣던 자리에서 돌아옵니다
  at.cast = at.back + 0.92 * H;       // 바닥이 빚은 덩어리가 무너지며 케이스가 드러나고
  at.again = at.back + 1.1 * H;       // 뚜껑이 다시 열리고
  at.shut = at.back + 1.95 * H;       // '탁'
  for (const t of steps) t.style.opacity = '';
  at.open = 0.5 * H;
  at.corner = Math.hypot(stage.w, stage.h) / 2 / stage.h; // 가운데에서 구석까지 (화면 높이를 1로)
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  const n = narrow;
  const asp = stage.w / stage.h;
  // 너비 w cm가 화면의 너비에, 높이 h cm가 화면의 높이에 다 들어오는 거리. 자릿수가 크게 달라져도 고르게 다가가도록 로그로 잇습니다
  const see = (o) => { const k = 2 * Math.tan((o.fov * RAD) / 2); return Math.log(Math.max(o.w / (k * asp), o.h / k)); };
  const shots = (list) => { let last = { ...FIRST, w: 14, h: 10 }; return list.map(([s, o]) => { last = { ...last, ...o }; return [s, { ...last, d: see(last) }]; }); };
  const { open: O, near: N, city: T0, quiet: K } = at;
  const cutTo = T0 - 0.05 * H;     // 그물 속의 어둠에서 도시의 어둠으로 넘어가는 자리
  const alt = towns.keys({ cutTo, T0, K, S0: at.songs[0], H, n, asp, see });   // 도시를 바꿔 끼웠으면 그 장면의 길과 조명
  if (alt) Object.assign(LIGHTS, alt.rooms);
  const ear = n ? 2.4 : 3.6;
  const V = VENT.at;
  const P = TIP.at;
  // 노래마다의 자리. 표지를 비스듬히 내려다보고, 물결에 스칠 만큼 낮게 날고, 곧장 위에서 천천히 돌고, 마주 앉습니다
  const [S0, S1, S2, S3] = at.songs;
  const B = at.back;
  const home = { x: 0, y: 0, z: 0, fov: 46, cx: 0.5, cy: 0.5 };
  const high = { ...home, az: -14, el: 46, w: n ? 38 : 62, h: 44 };
  const high2 = { ...high, az: -4, el: 51, w: n ? 36 : 57, h: 41 };
  const low = { ...home, az: 24, el: 5, w: n ? 5.4 : 11, h: 7.8, y: 4.2 };
  const low2 = { ...low, az: 52, el: 7, w: n ? 5.8 : 12 };
  const over = { ...home, az: 34, el: 87, w: n ? 44 : 62, h: 52 };
  const over2 = { ...over, az: -26 };
  const face = { ...home, az: -9, el: 25, w: n ? 8 : 24, h: 17, x: 4, y: 2.8, z: 9.8 };   // 레몬 앞
  // 장면과 장면 사이. 카메라가 크게 움직일 때도 이어버드는 곁에 있습니다
  const rise = { ...home, az: -8, el: 27, w: n ? 9 : 30, h: 22, y: 2.4 };
  const dive = { ...home, az: 8, el: 25, w: n ? 9 : 27, h: 20, y: 3 };
  const lift = { ...home, az: 46, el: 48, w: n ? 13 : 32, h: 25, y: 2 };
  const land = { ...home, az: -14, el: 50, w: n ? 13 : 34, h: 26, y: 2.6 };
  // 솟은 말을 한눈에 내려다봅니다. 이어버드는 '이거' 옆의 빈자리에서 듣습니다
  const talk1 = { ...home, az: 0, el: 56, w: n ? 46 : 84, h: 54, x: n ? -0.9 : -0.6, z: 2, cy: n ? 0.5 : 0.42 };
  const talk2 = { ...talk1, el: 48, w: n ? 43.5 : 80, h: 51 };
  /** 카메라 앞 q cm에 둡니다. u는 오른쪽, v는 위로 */
  const before = (o, q, u, v) => {
    const [a, e, k] = [o.az * RAD, o.el * RAD, Math.exp(o.d || see(o)) - q];
    return { x: o.x + Math.sin(a) * Math.cos(e) * k + Math.cos(a) * u - Math.sin(a) * Math.sin(e) * v, y: o.y + Math.sin(e) * k + Math.cos(e) * v, z: o.z + Math.cos(a) * Math.cos(e) * k - Math.sin(a) * u - Math.cos(a) * Math.sin(e) * v };
  };
  /** 그 카메라에서 볼 때의 자세 */
  const facing = (o, pose) => spin(o.az, -o.el).multiply(pose);
  const around = (r, deg) => [r * Math.cos(deg * RAD), r * Math.sin(deg * RAD)];
  /** before의 거꾸로: 세상의 자리가 그 카메라 앞의 어디인지 */
  const seen = (o, p) => {
    const [a, e, x, y, z] = [o.az * RAD, o.el * RAD, p.x - o.x, p.y - o.y, p.z - o.z];
    return [Math.exp(o.d || see(o)) - (Math.sin(a) * Math.cos(e) * x + Math.sin(e) * y + Math.cos(a) * Math.cos(e) * z), Math.cos(a) * x - Math.sin(a) * z, -Math.sin(a) * Math.sin(e) * x + Math.cos(e) * y - Math.cos(a) * Math.sin(e) * z];
  };
  /** a에서 b까지 카메라에 태웁니다. from과 to는 카메라 앞의 자리 */
  const ride = (a, b, from, to) => Array.from({ length: 5 }, (_, i) => { const [s, x] = [lerp(a, b, i / 4), i / 4]; return [s, before(eyeAt(s), ...from.map((v, k) => lerp(v, to[k], x)))]; });
  eyeAt = path(shots([
    [0, { az: -26, el: 7, w: n ? 8.6 : 14.4, h: 10.4, x: 0, y: 2.5, z: 0, fov: 22, cx: n ? 0.5 : 0.71, cy: ((n ? 0.635 : 0.515) * stage.low) / H }],
    [O, { az: -15, el: 9, w: n ? 8.4 : 13, h: 9.6, y: 2.7, cy: n ? 0.635 : 0.54 }],
    [O + 0.42 * H, { az: -9, el: 11, w: n ? 8.6 : 14, h: 11, y: 4, cx: n ? 0.5 : 0.6, cy: 0.57 }],
    [O + 1.05 * H, { az: 6, el: 6, w: n ? 9 : 13, h: 10, y: 6.6, cx: 0.5, cy: 0.52 }],
    [N - 0.42 * H, { az: 9, el: 4, w: n ? 9 : 13, h: 9.4, x: 0, y: 11, cy: 0.5 }],
    [N, { az: -60, el: 10, w: n ? 8 : 12.4, h: 7.2, x: C[0], y: C[1] - 0.3, z: C[2], fov: 20, cx: n ? 0.5 : 0.64, cy: n ? 0.36 : 0.48 }],
    [N + 0.5 * H, { az: -36, el: 9, w: n ? 6 : 8.6, h: 5.4 }],
    [N + 1.33 * H, { az: 34, el: 16, w: n ? 3 : 4.2, h: 2.7, x: C[0] + P[0] * 0.8, y: C[1] + P[1] * 0.9, z: C[2] + P[2], cx: n ? 0.5 : 0.66, cy: n ? 0.34 : 0.5 }],
    [N + 1.75 * H, { az: 62, el: 14, w: n ? 2.6 : 3.6, h: 2.2 }],
    [N + 2.3 * H, { az: 170, el: 22, w: n ? 5 : 6.8, h: 4.6, x: C[0] - 0.3, y: C[1] - 0.1, z: C[2] - 0.3, cx: n ? 0.5 : 0.62 }],
    [N + 2.8 * H, { az: 250, el: 15, w: n ? 1.9 : 2.5, h: 1.6, x: C[0] + V[0], y: C[1] + V[1], z: C[2] + V[2], cx: n ? 0.5 : 0.7, cy: n ? 0.34 : 0.5 }],
    [N + 3.3 * H, { az: 246, el: 13, w: n ? 1.5 : 1.9, h: 1.2 }],
    [cutTo, { az: 234, el: 12, w: 0.16, h: 0.12, cx: 0.5, cy: 0.5 }],
    // 밤의 도시. 그물눈 같은 길을 곧장 내려다보다가 큰길로 내려앉아 두 쪽 사이로 날아듭니다
    ...(alt ? alt.eye : [
      [cutTo + 0.5, { az: -28, el: 86, w: n ? 9 : 50, h: 40, x: 0, y: 0, z: 0, fov: 46, cx: 0.5, cy: 0.5 }],
      [T0 + 0.55 * H, { az: -7, el: 62, w: n ? 9 : 38, h: 30, y: 1 }],
      [T0 + 1.15 * H, { az: 0, el: 9, w: n ? 9 : 34, h: 25, y: 3.4 }],
      [T0 + 1.75 * H, { az: 0, el: -3, w: n ? 8 : 24, h: 17, y: 5.6 }],
      [K - 0.1 * H, { az: 0, el: n ? 7 : 3, w: n ? 7.4 : 17, h: 12, y: EARS - 0.35 }],
      [K + 0.15 * H, {}],
      [K + 1.1 * H, { el: 13, w: n ? 7.2 : 16, h: 11.4, y: 4.4 }],
    ]),
    [S0 + 0.04 * H, {}], [S0 + 0.3 * H, rise], [S0 + 0.62 * H, high], [S1 - 0.18 * H, high2], [S1 + 0.03 * H, dive], [S1 + 0.26 * H, low], [S2 - 0.2 * H, low2], [S2 + 0.02 * H, lift], [S2 + 0.26 * H, over], [S3 - 0.18 * H, over2], [S3 + 0.08 * H, land], [S3 + 0.4 * H, face], [S3 + 0.66 * H, { az: -5, el: 27 }], [at.hold - 0.06 * H, talk1], [B + 0.03 * H, talk2],
    // 바닥 한가운데로 내려와 케이스가 솟는 것을 보고, 닫힌 뒤에는 첫 장면의 자리로 돌아갑니다
    [B + 0.62 * H, { ...home, az: -30, el: 27, w: n ? 10 : 21, h: 16, y: 3.4, fov: 34 }],
    [B + 0.95 * H, { az: -20, el: 17, w: n ? 9.4 : 17, h: 13.6, y: 4.5, fov: 28 }],
    [B + 1.4 * H, { az: -6, el: 12, w: n ? 9 : 15, h: 12, y: 4.4, fov: 24 }],
    [at.shut - 0.06 * H, { az: 12, el: 9, w: n ? 8.4 : 13.4, h: 9.8, y: 2.7, fov: 22, cy: 0.6 }],
    [at.shut + 0.3 * H, { az: 16, w: n ? 8.6 : 14, h: 10.2, y: 2.5, cx: n ? 0.5 : 0.69, cy: n ? 0.635 : 0.515 }],
    [at.end, { az: 30, el: 7, cx: n ? 0.5 : 0.71 }],
  ]), FIRST);

  if (n !== talk.narrow) board(n);
  const sit = (side) => ({ x: 4 + side * ear * (n ? 1.08 : 1.25), y: 6, z: 9.4 });                 // 레몬 뒤에 마주 앉은 자리
  const hear = (side) => (n ? [18, side * 1.9, 5.1] : [18, 4.9 + side * 2.5, 3.6]);               // 말을 듣는 자리

  // 이어버드: 케이스에서 곧게 올라온 다음에야 몸을 돌립니다
  const seat = { x: -HEART[0], y: HEART[1] + BASE, z: HEART[2] };
  const [up, off] = [O + 0.2 * H, N - 0.3 * H];
  leftAt = path([
    [up, seat], [up + 0.3 * H, { y: seat.y + 2.1 }], [up + 0.72 * H, { x: -1.667, y: 6.75, z: 0.89 }], [off - 0.35 * H, { y: 7.4 }],
    [N - 0.05 * H, { x: C[0], y: C[1], z: C[2] }],
    [cutTo, {}], ...(alt ? alt.left : [[cutTo + 0.5, { x: -ear, y: 25, z: 0 }], [T0 + 0.95 * H, {}], [T0 + 2 * H, { y: EARS }], [K + 0.12 * H, {}], [K + 1.1 * H, { y: 5 }]]),
    [S0 + 0.04 * H, {}], [S0 + 0.3 * H, before(rise, 12.4, ...(n ? [-1.2, 1.9] : [-4, 0.7]))], ...ride(S0 + 0.62 * H, S1 - 0.18 * H, [13, ...(n ? [-1.1, 2.9] : [-4.7, 0.5])], [12.6, ...(n ? [-1.2, 3] : [-4.5, 0.2])]),
    [S1 + 0.03 * H, before(dive, 9.4, ...(n ? [-0.4, 1.2] : [-0.6, 0.4]))], ...ride(S1 + 0.26 * H, S2 - 0.2 * H, n ? [7.4, 0.4, 0.16] : [5.9, 1.42, 0.16], n ? [7, 0.3, 0.1] : [5.5, 1.45, 0.1]),
    [S2 + 0.02 * H, before(lift, 11, ...(n ? [-1, 0.6] : [-1.6, 0.2]))], ...ride(S2 + 0.26 * H, S3 - 0.18 * H, [n ? 20 : 16, ...around(n ? 2 : 3.7, 180 - 18)], [n ? 20 : 16, ...around(n ? 2 : 3.7, 180 + 26)]),
    [S3 + 0.08 * H, before(land, n ? 20 : 15, n ? -2 : -3.8, 0)], [S3 + 0.4 * H, sit(-1)],
    ...ride(S3 + 0.66 * H, at.hold - 0.06 * H, seen(eyeAt(S3 + 0.66 * H), sit(-1)), hear(-1)), ...ride(at.hold, at.back, hear(-1), hear(-1)),
    ...ride(B + 0.03 * H, B + 0.62 * H, hear(-1), seen(eyeAt(B + 0.62 * H), { x: -1.9, y: 8.4, z: 0.89 })),
    [B + 1.02 * H, { x: -1.667, y: 8.4, z: 0.89 }], [B + 1.24 * H, { y: 7.2 }], [B + 1.5 * H, { ...seat, y: seat.y + 2.1 }], [B + 1.74 * H, seat],
  ], seat);
  rightAt = path([
    [up + 0.07 * H, { ...seat, x: HEART[0] }], [up + 0.37 * H, { y: seat.y + 2.1 }], [up + 0.79 * H, { x: 1.667, y: 6.75, z: 0.89 }], [off - 0.35 * H, { y: 7.4 }],
    [N - 0.05 * H, { x: C[0] + 0.95, y: C[1] - 0.45, z: C[2] + 2.05 }], [N + 0.45 * H, {}], [N + 1.3 * H, { x: C[0] + 1.2, y: C[1] - 5.5, z: C[2] + 4 }],
    [cutTo, {}], ...(alt ? alt.right : [[cutTo + 0.5, { x: ear, y: 25, z: 0 }], [T0 + 0.95 * H, {}], [T0 + 2 * H, { y: EARS }], [K + 0.12 * H, {}], [K + 1.1 * H, { y: 5 }]]),
    [S0 + 0.04 * H, {}], [S0 + 0.3 * H, before(rise, 13.4, ...(n ? [1.2, -1.2] : [4.2, 0.1]))], ...ride(S0 + 0.62 * H, S1 - 0.18 * H, [14.4, ...(n ? [1.3, -2.4] : [4.9, -0.7])], [14, ...(n ? [1.2, -2.2] : [4.7, -0.5])]),
    [S1 + 0.03 * H, before(dive, 13, ...(n ? [0.6, -1.4] : [1.4, -0.4]))], ...ride(S1 + 0.26 * H, S2 - 0.2 * H, [13.5, n ? -1.9 : -4.4, 1.1], [12.6, n ? -1.8 : -4.6, 1.2]),
    [S2 + 0.02 * H, before(lift, 14, ...(n ? [1, -0.8] : [0.8, -0.8]))], ...ride(S2 + 0.26 * H, S3 - 0.18 * H, [n ? 20 : 16, ...around(n ? 2 : 3.7, -18)], [n ? 20 : 16, ...around(n ? 2 : 3.7, 26)]),
    [S3 + 0.08 * H, before(land, n ? 20 : 15, n ? 2 : 3.8, 0)], [S3 + 0.4 * H, sit(1)],
    ...ride(S3 + 0.66 * H, at.hold - 0.06 * H, seen(eyeAt(S3 + 0.66 * H), sit(1)), hear(1)), ...ride(at.hold, at.back, hear(1), hear(1)),
    ...ride(B + 0.03 * H, B + 0.62 * H, hear(1), seen(eyeAt(B + 0.62 * H), { x: 1.9, y: 8.4, z: 0.89 })),
    [B + 1.02 * H, { x: 1.667, y: 8.4, z: 0.89 }], [B + 1.31 * H, { y: 7.2 }], [B + 1.57 * H, { ...seat, x: HEART[0], y: seat.y + 2.1 }], [B + 1.81 * H, { ...seat, x: HEART[0] }],
  ], { ...seat, x: HEART[0] });
  const I = spin();
  leftTurn = turns([[up + 0.24 * H, I], [up + 0.75 * H, HOVER], [off - 0.3 * H, HOVER], [N - 0.05 * H, I],
    ...(alt ? [[cutTo, I], ...alt.leftTurn] : [[S0 + 0.04 * H, I]]), [S0 + 0.62 * H, facing(high, HOVER)], [S1 - 0.18 * H, facing(high2, spin(-14, 4, 4).multiply(HOVER))], [S1 + 0.26 * H, facing(low, spin(-74, -6, 4))], [S2 - 0.2 * H, facing(low2, spin(-104, -8, 2))],
    [S2 + 0.26 * H, facing(over, spin(0, 0, -18))], [S3 - 0.18 * H, facing(over2, spin(0, 0, 26))], [S3 + 0.4 * H, I], [S3 + 0.66 * H, I], [at.hold - 0.06 * H, facing(talk1, I)], [B + 0.03 * H, facing(talk2, I)], [B + 0.7 * H, HOVER], [B + 1.2 * H, HOVER], [B + 1.48 * H, I]]);
  rightTurn = turns([[up + 0.31 * H, I], [up + 0.82 * H, mirror(HOVER)], [off - 0.3 * H, mirror(HOVER)], [N - 0.05 * H, spin(-120, 0, 0).multiply(spin(0, 0, 180))], [cutTo, spin(-120, 0, 0).multiply(spin(0, 0, 180))],
    ...(alt ? alt.rightTurn : [[cutTo + 0.5, I], [S0 + 0.04 * H, I]]), [S0 + 0.62 * H, facing(high, mirror(HOVER))], [S1 - 0.18 * H, facing(high2, spin(16, 4, -4).multiply(mirror(HOVER)))], [S1 + 0.26 * H, facing(low, spin(-24, 0, -8))], [S2 - 0.2 * H, facing(low2, spin(-50, 0, -4))],
    [S2 + 0.26 * H, facing(over, spin(0, 0, -18))], [S3 - 0.18 * H, facing(over2, spin(0, 0, 26))], [S3 + 0.4 * H, I], [S3 + 0.66 * H, I], [at.hold - 0.06 * H, facing(talk1, I)], [B + 0.03 * H, facing(talk2, I)], [B + 0.7 * H, mirror(HOVER)], [B + 1.27 * H, mirror(HOVER)], [B + 1.55 * H, I]]);

  // 방의 불: 이어버드 뒤의 둥근 빛이 줄어들며 꺼집니다 (화면 높이를 1로 본 반지름)
  spotAt = (s) => (s < N - 0.56 * H ? 0 : at.corner * 2.76 * (1 - smooth(span(s, N - 0.56 * H, N - 0.05 * H))) ** 1.25);
  lampAt = curve([[N - 0.06 * H, 1], [N - 0.05 * H, 0], ...(alt ? alt.lamp : [[cutTo, 0], [cutTo + 0.5, 1]])]);
  lights = [[0, 'day'], [N - 0.62 * H, 'day'], [N - 0.12 * H, 'rim'], [N + 0.14 * H, 'rim'], [N + 0.75 * H, 'near'], [T0 - 0.42 * H, 'near'], [T0 - 0.08 * H, 'off'], ...(alt ? alt.lights : [[T0 + 0.9 * H, 'off'], [T0 + 1.5 * H, 'night'], [K, 'night'], [K + 1, 'still']]), [B, 'still'], [at.cast, 'day'], [1e7, 'day']];
  city = path([
    [cutTo, { night: 0 }], [cutTo + 0.5, { night: 1 }], [T0 + 0.05 * H, { rise: 0 }], [T0 + 0.5 * H, { glint: 1 }], [T0 + 0.95 * H, { rise: 1 }],
  ], { night: 0, rise: 0, glint: 0 });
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
const cast = { mould: 0, bare: 1 };       // 바닥이 빚는 덩어리와, 케이스가 드러난 정도
let clock = 0;
let todo = [];
const later = (sec, fn) => { if (sec <= 0) fn(); else todo.push([clock + sec, fn]); };

function snap(open, deg, quick) {
  Object.assign(flip, { open, t: quick ? 9 : 0, from: deg, time: open ? 0.205 : 0.1 + (0.13 * deg) / FULL });
  if (quick) return;
  const { time } = flip;
  if (open) {
    score.snap('open');
    strike(0.8);
    rock.s += 26;
    glint = 0;
    later(time, () => { liquid.strike(0.4); rock.s -= 74; });
  } else {
    score.snap('shut', time);
    later(time, () => { strike(1.25); rock.s += 46; glint = 0; });
  }
}
/** 부딪힌 순간: 케이스를 둘러싼 액체 유리가 밀려나고, 글자가 차례로 들썩입니다 */
function strike(power) {
  liquid.strike(power);
  kick.s -= 5 * power;
  nudge(power);
}
const opening = $('.s-hero .opening');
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

/* ---------- 도시 ----------
   소리의 시계가 스무 초를 돌 때마다 같은 자리에서 경적이 울리고 사이렌이 지나갑니다. 소리가 난 자리에서 빛의 고리가 번집니다 */
const loudness = new Float32Array(4);
const HUES = [[1, 0.5, 0.16], [1, 0.72, 0.4], [1, 0.34, 0.12]];
let siren = null;
const HOME = 6;               // 닫힌 뒤 도시가 이어지는 자리
let heard = 0;
/** 돌아온 도시에서 경적이 울릴 때마다 흰 바닥 저쪽에서 잔물결이 옵니다 */
function echo() {
  const { t } = score.city;
  for (const e of score.note.city.events) if (e.n === 'horn' && e.t > heard && e.t <= t) liquid.drop(e.at[0], e.at[1], 260, 1.4);
  heard = t;
}
function streets(level) {
  const { events } = score.note.city;
  const { uHorn, uHue, uDin } = pins.u;
  const now = score.city.t;
  score.city.bands.read(now, loudness);
  uDin.value = level * (0.25 + 0.9 * loudness[0]);
  siren = null;
  let k = 0;
  for (const [i, e] of events.entries()) {
    const age = (now - e.t + 20) % 20;
    if (e.n === 'horn' && age < 1.9 && k < 3) {
      uHue.value[k].set(...HUES[i % 3]);
      uHorn.value[k++].set(e.at[0], e.at[1], age, 1.5 * e.g * level);
    } else if (e.n === 'siren' && age < e.s) {
      const x = age / e.s;
      const red = Math.sin(age * 11) > 0;
      siren = { x: lerp(e.at[0], e.to[0], x), hue: red ? [1, 0.06, 0.05] : [0.08, 0.2, 1], power: level * Math.sin(Math.PI * x) ** 0.5 * (0.55 + 0.45 * Math.abs(Math.sin(age * 11))) };
    }
  }
  for (; k < 3; k++) uHorn.value[k].w = 0;
  uHorn.value[3].set(siren ? siren.x : 0, 0.4, 0, siren ? siren.power * 1.7 : 0);
  if (siren) uHue.value[3].set(...siren.hue);
}

/* ---------- 고요 ----------
   문턱을 넘으면 두 쪽 사이에 방울이 맺혔다가, 숨을 한 번 고르고, 도시 끝까지 번집니다. 되돌아가면 거꾸로 걷힙니다 */
const HUSHED = 1.3;
const quiet = { on: false, t: 0 };
const reach = (t) => (t <= 0 ? 0 : 4.4 * (1 - (1 - Math.min(1, t / 0.36)) ** 3) + 128 * Math.max(0, (t - 0.34) / 0.92) ** 2.5);

/* ---------- 노래 ----------
   문턱을 넘으면 첫 박자가 떨어지고, 그 물결을 타고 표지의 빛깔이 바닥 끝까지 번집니다.
   그동안 방의 불은 꺼지고 바닥이 스스로 빛나, 이어버드는 앨범 표지에 비춰집니다 */
const SONGS = ['suzume', 'nightdancer', 'idol', 'lemon'];
const ENTER = [2.56, 4.47, 1.27, 1.58];     // 미리듣기에서 가장 세게 들어오는 박자
const VIVID = [0, 0, 0, 1];                 // 옅은 표지는 짙은 곳만 빛나게 합니다
const names = $$('.tune');
const tune = { k: -1, view: -1, last: -1, title: -1, t: 9, dim: 0, low: 0, mean: 0, since: 0 };
const covers = [];
let blankPage;
let asked = false;
let fetched = false;
for (const line of $$('.tune > :not(.tune__text)')) { // 제목도 한 글자씩
  line.setAttribute('aria-label', line.textContent);
  line.replaceChildren(...[...line.textContent].map((c, i) => { const b = Object.assign(document.createElement('span'), { className: 'ch', textContent: c, ariaHidden: 'true' }); b.style.setProperty('--i', i); return b; }));
}
const linear = (hex) => new T.Color(hex).toArray();
const picture = (source) => { const t = new T.CanvasTexture(source); Object.assign(t, { colorSpace: T.SRGBColorSpace, flipY: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); return t; };
const PALE = [[0.6, 0.6, 0.62], [1, 1, 1], [1, 1, 1], [1, 1, 1]];
const tones = (k) => (k < 0 ? PALE : covers[k].tones);
/** 앨범 표지. 가장자리의 흰 테두리는 조금 잘라 냅니다. 그림을 풀고 줄이는 일은 브라우저가 뒤에서 하도록 맡깁니다.
    캔버스에 그려 줄이면 받는 순간마다 화면이 멈춥니다 */
async function sleeve(album) {
  const file = await (await fetch(Kit.cover(album))).blob();
  const whole = await createImageBitmap(file);
  const part = [whole.width * 0.034, whole.height * 0.034, whole.width * 0.932, whole.height * 0.932].map(Math.round);
  try { return await createImageBitmap(file, ...part, { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' }); } catch (e) { // 풀면서 줄이지 못하는 브라우저
    const c = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
    c.getContext('2d', { willReadFrequently: true }).drawImage(whole, ...part, 0, 0, 512, 512);
    return c;
  }
}
/** 노래의 표지와 세기를 받습니다. 표지가 오기 전에는 그 노래의 빛깔을 번져 둡니다 */
function prepare() {
  asked = true;
  SONGS.forEach((name, k) => {
    const album = Kit.data.TRACKS[name].album;
    const hex = Kit.data.ALBUMS[album].tones;
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = hex[0];
    g.fillRect(0, 0, 256, 256);
    [[70, 90, 150, hex[1]], [200, 150, 130, hex[2]], [120, 220, 90, hex[3]]].forEach(([x, y, r, q]) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, q); l.addColorStop(1, `${q}00`); g.fillStyle = l; g.fillRect(0, 0, 256, 256); });
    covers[k] = { tones: hex.map(linear), map: picture(c) };
    sleeve(album).then((art) => {
      covers[k].map.dispose();
      covers[k].map = picture(art);
      covers[k].real = true;
      stir = Math.max(stir, 0.3);
    }).catch(() => {});
  });
  fetch(asset('assets/music/bands.json')).then((r) => r.json()).then((b) => SONGS.forEach((k) => score.bands(k, b[k]))).catch(() => {});
}
/** 바닥의 그림을 바꿉니다. 가운데서부터 물결을 타고 번집니다. view가 -1이면 흰 종이 */
function cover(view, title, leap) {
  Object.assign(tune, { last: leap ? view : tune.view, view, title, t: leap ? 9 : 0, mean: 0 });
  names.forEach((n, i) => { n.classList.toggle('is-on', i === title); n.classList.toggle('is-past', i < title); });
  show.classList.toggle('is-singing', view >= 0);
  if (!leap && title < names.length) pins.knock(0, 0, view < 0 ? 0.3 : 0.95); // 뚜껑이 닫힐 때의 물결은 액체 유리의 몫입니다
}

/* ---------- 목소리 ----------
   누가 부르면 노래는 작고 먹먹하게 비켜서고, 색이 빠진 흰 바닥에서 말이 한 음절씩 활자로 솟습니다.
   말이 끝나면 활자는 가라앉고 노래는 듣던 자리에서 되돌아옵니다 */
const SAID = [['저기요.', '이거', '떨어뜨리셨어요.'], ['저기요.', '이거', '떨어뜨리', '셨어요.']];
const CALL = 0.42;            // 노래가 물러나고 첫마디가 들리기까지
const TALL = 2.4;             // 활자의 높이
const talk = { on: false, t: 9, leap: true, narrow: null, spots: [], next: 0 };
function board(narrow) {
  talk.narrow = narrow;
  talk.spots = pins.type(SAID[+narrow], { size: 18, line: 21, font: getComputedStyle(document.body).fontFamily });
  pins.u.uInk.value.set(0.011, 0.011, 0.0125, TALL);   // 먹빛과, 다 솟은 높이
}
function speak(on, leap) {
  Object.assign(talk, { on, leap, t: leap ? 9 : 0, next: 0 });
  if (on && !leap) score.voice.play(-CALL); else score.voice.stop(0.12);
}
/** 들리는 음절까지 활자를 올립니다 */
function rise(dt, calm) {
  const { at: beats } = score.note.voice;
  const now = !talk.on ? -1 : talk.leap ? 9 : score.voice.t;
  const { value } = pins.u.uSay;
  beats.forEach((b, i) => { value[i] = Math.max(TALL * smooth(span(now, b - 0.05, b + 0.1)), calm ? 0 : value[i] - dt * 9); });
  while (!calm && talk.on && talk.next < 12 && now > beats[talk.next]) { // 낱말의 첫소리마다 바닥에 잔물결이 입니다
    if (now < 3 && [0, 3, 5, 9].includes(talk.next)) pins.knock(...talk.spots[talk.next], 0.2);
    talk.next++;
  }
  score.voice.set(1, 480 * 40 ** smooth(span(now, 0.02, 0.42)), 0.03);         // 첫마디는 먹먹하게 시작해서 또렷해집니다
  if (score.song) score.song.set(talk.on ? 0.085 : 1, talk.on ? 620 : 20000, talk.on ? 0.07 : 0.22);
}

/** 지난 1초 남짓 들은 소리를 바닥에 넘깁니다. 바깥일수록 조금 전의 소리입니다 */
function listen(dt, calm) {
  const { trail, history, u } = pins;
  const l = score.song;
  for (let i = 0; i < 128; i++) {
    const t = l ? l.t - (i / 127) * 1.3 : 0;
    if (l && l.bands && t > l.began - 0.02) l.bands.read(t, trail, i * 4); else trail.fill(0, i * 4, i * 4 + 4);
  }
  history.needsUpdate = true;
  tune.low += (trail[0] - tune.low) * (1 - Math.exp(-dt * (trail[0] > tune.low ? 16 : 3.4)));
  const flat = smooth(span(at.s, at.back + 0.12 * at.H, at.back + 0.5 * at.H));        // 케이스가 설 자리에서는 그림이 평평해집니다
  u.uSong.value = calm ? 0.0001 : Math.max(tune.dim * (1 - flat), talk.on ? 0.05 : 0.0001);
  u.uRelief.value = 0.75 * tune.dim * (1 - flat);
  u.uEven1.value = flat;
  // 박자가 크게 들어올 때마다 노즐에서 유리 고리가 흘러나옵니다
  tune.since += dt;
  const hit = trail[0] > tune.mean * 1.18 + 0.1 && trail[0] > trail[4 * 6];
  tune.mean += (trail[0] - tune.mean) * (1 - Math.exp(-dt * 2.6));
  if (calm || !hit || tune.since < 0.44 || tune.dim < 0.3 || tune.t < 0.5 || flat > 0.9) return;
  tune.since = 0;
  for (const [b, side] of [[pods.left, 1], [pods.right, -1]]) {
    V3.set(TIP.at[0] * side, TIP.at[1], TIP.at[2]).applyQuaternion(b.quaternion).add(b.position);
    const a = new T.Vector3(0.937 * side, 0.242, 0.251).applyQuaternion(b.quaternion);
    rings.fire({ at: V3.toArray(), axis: a.toArray(), from: 0.42, to: 1.7, wide: 0.1, life: 1.25, ease: 1.6, drift: 3.4, light: 0.95 });
  }
}

/* ---------- 매 프레임 ---------- */
const scroll = new Spring(scrollY, 260, 32);
const watch = new Watch();
const cross = new Cross(stage, { come: 1.5, go: 0.95 }); // 뚜껑의 이음새 한 줄에서 부풀고, 떠날 때는 다시 그 한 줄로 눕습니다
const SEAM = [3.24, 6.2];      // 이음새의 높이와 너비 (cm)
const V3 = new T.Vector3();
const sat = {};                // 케이스에 앉아 있는지
const PAPER = new T.Color('#f5f5f7');
const byte = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
let stir = 0.1;                // 바닥이 아직 움직이는 시간
let shade = '';
let was = false;
let hid = false;               // 바닥이 바꿔 끼운 도시에 가려져 있는지
let puff = 1;                  // 0 선 – 1 케이스

/** 떠날 때 다음 페이지의 선에서 케이스가 눕는 토막 (0 – 1). 선이 화면 끝까지 뻗어 있으면 케이스는 그 한가운데에서 화면에 다 담길 만큼만 커지고, 남은 양옆은 선이 뻗어 채웁니다 */
const stub = () => (cross.out > 0 ? Math.min(1, (0.8 * stage.w) / cross.goal.w, ((stage.h - cross.goal.y) * 0.94 * SEAM[1]) / SEAM[0] / cross.goal.w) : 1);

/** 선이 부풀어 케이스가 됩니다. 똑바로 마주 본 케이스는 납작한 그림이나 마찬가지라, 그림을 이음새에서부터 세로로 폅니다 */
function swell() {
  const { in: a, out: b } = cross;
  if (b > 0 && cross.line) cross.line.style.clipPath = `inset(0 ${(50 * (1 - stub()) * (1 - smoother(span(b, 0.76, 1)))).toFixed(2)}%)`;
  const k = a < 1 ? 1 - Math.exp(-7.5 * a) * Math.cos(8.6 * a) : 1 - smoother(span(b, 0.46, 0.9));
  if (k === puff) return;
  if (a < 1 && puff < 0.86 && k >= 0.86 && a > 0) strike(0.6);   // 다 부푼 순간 글자가 들썩입니다
  puff = k;
  stage.canvas.style.transformOrigin = `50% ${stage.project(0, SEAM[0], 1.09)[1].toFixed(1)}px`;
  stage.canvas.style.transform = k === 1 ? '' : `scaleY(${Math.max(1e-4, k).toFixed(4)})`;
  cross.show(a < 1 ? 1 - smooth(span(a, 0.02, 0.14)) : smooth(span(b, 0.7, 0.88)));
}

function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  const leap = calm || !stage.ready || Math.abs(raw - scroll.v) > at.H * 2.5; // 멀리 건너뛰면 사이의 순간은 지나칩니다
  if (leap) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, open: O } = at;
  // 이어버드가 떠오르기 전에 제목과 소리 단추가 먼저 자리를 비운다.
  const intro = 1 - smooth(span(s / H, 0.42, 0.79));
  if (intro !== at.intro) {
    at.intro = intro;
    opening.style.opacity = intro;
    opening.inert = intro < 0.05;
  }
  cross.step(dt);
  score.step(dt);
  clock += dt;
  const due = todo.filter(([t]) => t <= clock);
  if (due.length) { todo = todo.filter(([t]) => t > clock); due.forEach(([, fn]) => fn()); }

  // 뚜껑
  const slack = 0.07 * H;
  const [early, late] = flip.open ? [slack, 0] : [0, slack];
  const want = (s > O - early && s < at.near - late) || (s > at.again - early && s < at.shut - late);
  const thumb = flip.open || s > at.shut - 0.4 * H ? 0 : 8 * smooth(s < at.near ? span(s, O - 0.26 * H, O) : span(s, at.again - 0.1 * H, at.again));   // 문턱까지는 손가락이 밀어 올립니다
  const inside = s > at.near - 0.5 * H && s < at.cast;       // 케이스가 보이지 않는 동안에는 소리 없이 여닫습니다
  flip.t += dt;
  let deg = Math.max(lidNow(), thumb);
  if (want !== flip.open) { snap(want, deg, leap || inside); deg = lidNow(); }
  if (!calm) { rock.step(dt); kick.step(dt); } else { rock.jump(0); kick.jump(0); }
  glint += dt;
  led += ((flip.open || flip.t < 2.4 ? 1 : 0) - led) * (calm ? 1 : Math.min(1, dt * (flip.open ? 7 : 2.2)));

  // 카메라. 선에서 열릴 때와 떠날 때는 케이스를 똑바로 마주 봅니다
  const eye = eyeAt(s);
  const v = stage.view;
  const edge = Math.max(1 - smoother(span(cross.in, 0.26, 1)), smoother(span(cross.out, 0, 0.58)));
  if (edge > 0) {
    const { x, y } = cross.goal, w = cross.goal.w * stub();
    const to = { az: 360 * Math.round(eye.az / 360), el: 0, d: Math.log(SEAM[1] / ((w / stage.h) * 2 * Math.tan((eye.fov * RAD) / 2))), x: 0, y: SEAM[0], z: 0, cx: x / stage.w, cy: (y + Math.max(0, scrollY - at.end)) / H };
    for (const k in to) eye[k] = lerp(eye[k], to[k], edge);
  }
  const d = Math.exp(eye.d) * (1 + 0.012 * kick.v);
  const [az, el] = [eye.az * RAD, eye.el * RAD];
  Object.assign(v, { fov: eye.fov, tx: eye.x, ty: eye.y, tz: eye.z });
  v.x = v.tx + d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + d * Math.sin(el);
  v.z = v.tz + d * Math.cos(az) * Math.cos(el);
  v.sx = (eye.cx - 0.5) * stage.w;
  v.sy = (eye.cy - 0.5) * H - Math.max(0, scrollY - at.end);
  stage.cam.near = v.near = clamp(d * 0.04, 0.008, 0.5);
  stage.aim();
  swell();

  // 케이스
  const { box, left, right, shared, rig } = pods;
  pods.open(deg);
  // 두 번째에는 바닥이 먼저 케이스만 한 덩어리로 솟고, 그 덩어리가 무너지면 케이스가 서 있습니다
  const mould = s > at.cast || s < at.back ? 0 : smooth(span(s, at.back + 0.42 * H, at.back + 0.76 * H));
  if (mould !== cast.mould) { if (!mould && cast.mould > 0.9 && !leap && s > at.cast) { liquid.strike(0.6); glint = 0; } stir = Math.max(stir, 0.8); cast.mould = mould; }
  pins.u.uMould.value = mould;
  box.visible = s < at.near || s > at.back + 0.8 * H;
  const bare = s < at.near || s > at.cast ? 1 : 0;
  cast.bare = leap ? bare : lerp(bare, cast.bare, Math.exp(-dt * 9));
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
    const seated = p.y - HEART[1] - BASE < 0.04;
    if (seated !== sat[side]) { if (!leap && flip.open && sat[side] !== undefined) score.snap(seated ? 'back' : 'out', 0, 0.7, side > 0 ? 1.06 : 1); sat[side] = seated; }
  }

  // 도시와 고요
  const still = s > at.quiet - (quiet.on ? 0.06 * H : 0);
  const { alt, hushed } = towns;
  if (still !== quiet.on) { quiet.on = still; if (leap) quiet.t = still ? hushed : 0; }
  quiet.t = clamp(quiet.t + (quiet.on ? dt : -1.4 * dt), 0, hushed);
  const mute = (quiet.t * HUSHED) / hushed;     // 소리가 물러나는 때는 고요가 번지는 빠르기를 따릅니다
  const c = city(s);
  const night = !alt && !!pins.town && c.night > 0.5 && quiet.t < HUSHED;
  const near1 = at.city - 0.6 * H;
  const after = !flip.open && s > at.shut - slack ? flip.t - flip.time : -1;           // 뚜껑이 닫힌 뒤 흐른 시간
  const here = (s > near1 && s < at.quiet + 1.2 * H) || after > 0.3;
  if (here !== score.city.live) { if (here) score.city.play(after > 0 ? HOME : s > at.quiet ? 11 : 0.1); else score.city.stop(0.4); }
  show.classList.toggle('is-shut', after > 0);
  const din = here ? smooth(span(s, near1, at.city + 0.9 * H)) * (1 - smooth(span(mute, 0.1, 0.62))) : 0;
  const open = Math.min(span(s, at.city - 0.4 * H, at.city + 0.5 * H), 1 - span(mute, 0.02, 0.5));   // 그물 너머에서는 먹먹하고, 고요가 지나가면 높은 소리부터 사라집니다
  if (after > 0) { score.city.set(0.5 * smooth(span(after, 0.4, 2.8)), 320 * 62.5 ** (0.2 + 0.55 * smooth(span(after, 0.4, 3.6)))); if (!calm) echo(); } else score.city.set(din * towns.share, 320 * 62.5 ** open);
  Object.assign(pins.u.uNight, { value: night ? 1 : 0 });
  pins.u.uRise.value = night ? c.rise : 0;
  pins.u.uGlint.value = c.glint;
  pins.u.uHush.value = night ? reach(quiet.t) : 0;
  pins.u.uHeart.value.set(0, (left.position.y + right.position.y) / 2, 0);
  if (night) streets(calm ? 0 : 1);
  left.visible = right.visible = !night || s > at.city + 0.8 * H;

  // 노래
  if (!asked && s > at.hush - 2.4 * H) prepare();
  if (asked && score.on && !fetched) { fetched = true; SONGS.reduce((p, k) => p.then(() => score.fetchSong(k)), Promise.resolve()); }
  let k = -1;
  while (asked && k < SONGS.length - 1 && s > at.songs[k + 1] - (tune.k > k ? 0.04 * H : 0)) k++;
  const over = after > 0;
  if (over) k = -1;
  const calling = k === 3 && s > at.hold - (talk.on ? 0.04 * H : 0) && s < at.back + (talk.on ? 0.02 * H : -0.02 * H);
  const [other, called] = [k !== tune.k, calling !== talk.on];
  if (other) { tune.k = k; score.choose(k < 0 ? null : SONGS[k], over ? 0.02 : 0.35, ENTER[k]); if (!leap) kick.s -= 3; }
  if (called) speak(calling, leap);
  const title = over ? names.length : calling ? 5 : k + 1;
  if (other && (k < 0 || tune.view < 0) && !over && !calling) towns.turn(k < 0, leap);
  if (other || called || title !== tune.title) { cover(calling ? -1 : k, title, leap || !(other || called)); stir = Math.max(stir, 1.4); }
  talk.t += dt;
  rise(dt, calm);
  tune.t += dt;
  const { view } = tune;
  const dimmed = view < 0 ? 0 : 1;
  tune.dim = leap ? dimmed : lerp(dimmed, tune.dim, Math.exp(-dt * (talk.on || over ? 5.5 : 3.4)));
  if (Math.abs(tune.dim - dimmed) < 0.002) tune.dim = dimmed;
  const turning = tune.t < 1.25;
  if (tune.dim > 0 || turning || talk.on) listen(dt, calm); else pins.u.uSong.value = 0;
  const colours = tones(tune.last).map((a, i) => mix(a, tones(view)[i], smooth(span(tune.t, 0, 0.9))));
  Object.assign(pins.u.uTurn, { value: turning ? (tune.t * 1.08 + 0.05) / 1.35 : 1 });
  pins.u.uCoverA.value = tune.last < 0 ? blankPage : covers[tune.last].map;
  pins.u.uCoverB.value = view < 0 ? blankPage : covers[view].map;
  pins.u.uVivid.value.set(VIVID[tune.last] || 0, VIVID[view] || 0);
  pins.u.uTint.value = view >= 0 || turning ? 1 : 0;
  pins.u.uGlowUp.value = tune.dim * (1.25 + 0.55 * tune.low);
  pins.u.uMood.value.set(...mix(colours[0], colours[1], 0.1).map((v) => v * 0.15), tune.dim);

  // 빛과 방
  const lamp = lampAt(s) * lerp(1, 0.007, tune.dim);
  const light = !alt && quiet.t > 0 && quiet.t < HUSHED ? blend(lit('night', eye.az), lit('still', eye.az), smooth(span(quiet.t, 0.06, 0.45))) : blend(lightAt(lights, s, eye.az), glow(eye.az, colours), tune.dim);
  const panels = [...light.panels];
  if (glint < 0.6 && !calm) { const x = glint / 0.6; panels[5] = { ...NONE, az: eye.az + lerp(-84, 100, smooth(x)), el: 26, w: 0.09, h: 1.3, soft: 0.05, round: 0.08, wash: 0.1, light: 5 * Math.sin(Math.PI * x) }; }
  if (night && siren) panels[4] = { ...NONE, az: siren.x > 0 ? 84 : -84, el: -14, w: 0.3, h: 0.2, soft: 0.3, color: siren.hue, light: 9 * siren.power * Math.exp(-((siren.x / 13) ** 2)) * (1 - span(quiet.t, 0.02, 0.2)) };
  if (talk.on || talk.t < 1) panels[4] = { ...NONE, az: eye.az + 180, el: 47, w: 1.3, h: 0.16, soft: 0.14, light: 7 * (1 - tune.dim) * (talk.on ? 1 : 1 - span(talk.t, 0, 0.5)) };   // 활자의 윗면에 비치는 긴 조명
  shine({ ...light, panels });
  pins.u.uLamp.value = lamp;
  const wide = spotAt(s);
  shared.uFloorIs.value.y = Math.max(tune.dim, smooth(span(v.y, 24, 12)) * (wide > 0 ? smooth(span(wide, 0.35, 1.7)) : lamp)); // 불이 꺼지면 바닥도 비치지 않습니다
  if (wide > 0 && lamp > 0) {
    const [x, y] = stage.project((left.position.x + right.position.x) / 2, (left.position.y + right.position.y) / 2, 0);
    pins.u.uSpot.value.set(x * stage._ratio, (stage.h - y) * stage._ratio, wide * stage.h * stage._ratio, 1);
  } else pins.u.uSpot.value.w = 0;
  const paint = `rgb(${[PAPER.r, PAPER.g, PAPER.b].map((q) => byte(q * lamp)).join()})`;
  if (paint !== shade) room.style.backgroundColor = shade = paint;
  const lent = towns.frame(dt, s, { still: quiet.t, calm });       // 바꿔 끼운 도시가 화면에 있는지
  const alive = (night || lent || tune.dim > 0 || talk.on) && !calm;
  const dark = lamp < 0.32 || (wide > 0 && wide < at.corner * 1.32) || (night && quiet.t < 0.68);
  tint(night && dark ? '#05060d' : lamp < 0.995 ? paint : '');
  ink(dark);
  show.classList.toggle('is-night', dark);
  show.classList.toggle('is-hushed', mute > (alt ? 0.72 : 0.6));
  show.classList.toggle('is-town', s > at.city - 0.05 * H && s < at.songs[0] - (narrow ? 0.46 : 0.12) * H);      // 좁은 화면에서는 '이제, 노래만'이 올라오기 전에 비켜 줍니다

  // 좁은 화면에서는 글이 위로 지나가다 3D에 닿기 전에 물러납니다
  if (narrow) for (const n of steps) { const y = n.offsetTop + n.parentNode.offsetTop - s; n.style.opacity = smooth(span(y / H, -0.36, -0.2)).toFixed(3); }

  // 바닥
  const moved = watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, v.fov, deg, rock.v, led, lamp, wide, quiet.t, c.rise, c.glint, tune.dim, pins.u.uTurn.value, mould, cast.bare, cross.in, cross.out]);
  pods.update(free);
  pins.u.uCase.value.set(0, 0, 0, box.visible ? cast.bare : 0);
  const flying = rings.step(dt);
  if (leap || calm || night || lent || !box.visible) { if (liquid.left > 0) liquid.clear(); }
  const wet = liquid.step(dt, rock.s, box.visible);
  const waves = pins.u.uRipple.value.some((r) => r.w > 0);
  stir = waves ? 0.6 : stir - dt;
  if (night !== was) { was = night; stir = Math.max(stir, 0.6); if (!night) pins.clear(); }
  const under = lent && lamp <= 0 && tune.dim <= 0;                // 바꿔 끼운 도시가 다 가린 바닥은 움직이지 않습니다
  if (under !== hid) { hid = under; stir = Math.max(stir, 0.6); if (under) { pins.clear(); for (const r of pins.u.uRipple.value) r.w = 0; } }
  if (!under && (stir > 0 || alive || ((night || tune.dim > 0) && moved))) pins.step(dt);
  pins.show(lamp > 0 || tune.dim > 0, night || pins.u.uSpot.value.w > 0 || tune.dim > 0, night, !(stir > 0 || night || turning || talk.on || tune.dim > 0 || mould));

  return moved || flying || wet || alive || stir > 0 || glint < 0.6;
}

/* ---------- 소리 켜기 ---------- */
const loud = $('#loud');
const bell = $('#sound');
const bars = $$('b', bell);
async function voice(on) {
  if (on) await score.enable(); else score.disable();
  bell.setAttribute('aria-pressed', score.on);
  bell.setAttribute('aria-label', score.on ? '소리 끄기' : '소리 켜기');
  if (score.on && document.activeElement === loud) bell.focus({ preventScroll: true }); // 사라질 단추에 있던 초점은 위쪽 막대의 같은 단추로 옮깁니다
  loud.hidden = score.on;
  bars.forEach((b, i) => b.style.setProperty('--v', score.on ? 0.3 : [0.4, 0.85, 0.6, 0.35][i]));
}
for (const b of [loud, bell]) b.addEventListener('click', () => voice(!score.on));
voice(false);
document.addEventListener('visibilitychange', () => score.rest(document.hidden));

/* ---------- 시작 ---------- */
stage.onresize = () => { if (pods) layout(); };
document.fonts.ready.then(() => { if (pods) layout(); });
stage.start(async (s) => {
  const [p] = await Promise.all([loadPods(), score.load()]);
  pods = p;
  pins = new Pins(s.gl, pods.rig);
  rings = new Rings(pods.shared);
  liquid = new Liquid(s.gl, pods.shared);
  pins.u.uCast.value = pods.cast;
  pods.shared.uFloor.value = pins.patch.texture;
  pods.shared.uFloorIs.value.set(100, 1);
  s.cam.far = 400;
  s.scene.add(pods.root, pins.root, rings.mesh, liquid.mesh);
  blankPage = pins.u.uCoverA.value;
  towns = new Towns(s, pods, score, $('#towns'), layout);
  towns.old = () => pins.raise(s.ready && s.cam);
  if (towns.name === 'city') towns.old();
  // 바닥에 이는 물은 케이스가 처음 흔들릴 때에야 흐르므로, 여는 동안 한 번 흘려 봅니다
  s.onwarm = (gl) => { liquid.flow.run(gl, liquid.state[1]); liquid.shape.run(gl, liquid.form); };
  layout();
  scroll.jump(scrollY);
  frame(0.001);
  pins.step(0.016);
}).then((s) => {
  liquid.clear();
  cross.start();
  s.onframe = frame;
  s.onrender = (gl, cam) => { pins.render(gl, cam, s.w, s.h); towns.render(gl, cam); };
  s.onratio = (w, h) => towns.size(w, h);
  towns.start();
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.warn(e); readStory('airpods', 1400, 1050); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, score, at, flip, layout, scroll, cross, LIGHTS, T, voice, snap, quiet, streets, tune, talk, covers, get pods() { return pods; }, get pins() { return pins; }, get rings() { return rings; }, get liquid() { return liquid; }, get towns() { return towns; }, get eye() { return eyeAt(at.s); } } });
