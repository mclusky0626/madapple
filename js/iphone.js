/* =====================================================================
   iPhone 페이지. 휴대폰 열두 대가 스크롤을 따라 여섯 가지 대형으로 모입니다.

     물결 → 음악 앱(한 대가 앞으로) → 유리 속으로(js/pool.js) → 색 벽 앞의 두 대 → 카메라 속으로 → 렌즈 앞으로 → 둥글게

   색은 스크롤을 따라 물들지 않습니다. 정해 둔 자리를 지나는 순간 벽이 조리개처럼 닫히고, 두 대가 휘돌며 갈아입습니다.
   노래가 나와도 휴대폰은 뛰지 않습니다. 화면 열두 개가 그림 한 폭으로 이어져 흐르고, 그 빛이 벽에 번집니다(js/flow.js).

   대형 하나는 "i번째 휴대폰의 자리"를 돌려주는 함수입니다. 스크롤이 두 대형 사이에 있으면 자리를 섞습니다.
   ===================================================================== */
import { readStory, watchMotion } from './product.js';
import { T, Stage, Spring, Watch, RAD, asset, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadFleet, lockScreen, FINISH, RES, Shadows, PHONE, SCREEN, LENS, STOPS, holeOf } from './fleet.js';
import { Flow, Glow } from './flow.js';
import { Night, RATIO } from './night.js';
import { Walls } from './walls.js';
import { Optics } from './optics.js';
import { Prints, chip } from './print.js';
import { Song } from './song.js';
import { Feed, WIDE, TALL } from './feed.js';
import { Pool, END, DEEP } from './pool.js';
import { Cross } from './cross.js';
import { ink, tint, sound, unclick, Voices } from './site.js';

const $ = (q, el = document) => el.querySelector(q);
const N = 12;
const [WAVE, MUSIC, WALL, DIVE, LENSES, RING] = [0, 1, 2, 3, 4, 5]; // 대형의 차례
const BACK = 4;   // 벽 앞에서 뒷면을 보이고, 카메라가 벌어지고, 렌즈 장면으로 이어지는 휴대폰
let front = 0;    // 음악 장면에서 앞에 나선 휴대폰 (0 – 3). 뒤에 선 것을 누르면 바뀝니다
let carrier = 0;  // 앱이 켜져 있는 휴대폰. 자리를 바꾸는 동안 앞의 것이 등을 돌리는 순간 옮겨 갑니다
const show = $('#main');
/* 색 벽 네 장. size는 화면 너비에 견준 글자 크기 */
const SHADES = [
  { id: 'burgundy', name: '버건디', size: 0.33, wall: '#8d3c4c', ink: '#a5505f', dark: true },
  { id: 'glacier', name: '글레이셔', size: 0.255, wall: '#a4bbf4', ink: '#bdd0ff' },
  { id: 'silver', name: '실버', size: 0.46, wall: '#d3d1cc', ink: '#e6e4df' },
  { id: 'black', name: '블랙', size: 0.46, wall: '#141416', ink: '#26262a', dark: true },
];
const intro = show.hasAttribute('data-chapter') ? (await import('./a20.js')).intro : null;
const hero = $('.hero');
const stage = new Stage($('#stage'));
if (intro) stage.fine = 1.4;
stage.onratio = (w, h) => RES.value.set(w, h);

/* ---------- 화면 속 앱 ---------- */
const flow = new Flow();
const prints = new Prints(stage);
const feed = new Feed(prints);
const song = new Song(show, 'idol');
const voices = new Voices(song);
const bars = sound(song);
let pool;

/* ---------- 치수와 스크롤 자리 ---------- */
const at = {};            // 스크롤 위치 (px)
const v = {};             // 무대 치수 (미터)
function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const top = (q) => (typeof q === 'string' ? $(q) : q).getBoundingClientRect().top - zero;
  at.begin = intro ? hero.offsetTop : 0;
  const w0 = top('.shades');
  Object.assign(at, { H, music: top('.music'), glass: top('#card-glass'), w0, dive: top('.dive'), camera: top('.camera'), bloom: top('.bloom') });
  // 유리 속을 지나 버건디 벽 앞에 다다르는 곳. 움직임을 줄였으면 잠수하지 않습니다
  const calm = reduced();
  at.lock = calm ? w0 - H * 0.92 : at.glass + H * END;
  // 색이 바뀌는 자리. 버건디는 유리 속에 있는 동안 칠해 둡니다. 마지막은 검은 벽이 열리며 종이로 돌아가는 곳입니다
  at.step = [calm ? w0 - H * 0.32 : at.glass + H * (DEEP[0] + 0.2), w0 + H, w0 + H * 2, w0 + H * 3, at.bloom - H * 0.66];
  // 대형이 자리를 지키는 구간
  at.hold = [[-1, at.begin + H * 0.22], [at.music - H * 0.08, at.lock], [w0 - H * 0.14, w0 + H * 3.62], [at.dive - H * 0.06, at.camera - H * 0.84], [at.camera + H * 0.02, at.bloom - H * 1.02], [at.bloom - H * 0.2, Infinity]];
  // 유리 속에서 창을 돌려도 물결은 원래 화각을 기준으로 배치한다.
  v.H = 2 * Math.tan(11 * RAD);
  v.W = v.H * (stage.w / stage.h);
  if (intro) intro.layout(v.H);
  v.narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  at.end = show.offsetHeight - H;
  // 글과 단추를 둘러싼 원이 회전 중에도 기기의 안쪽 모서리에 닿지 않아야 한다.
  const unit = v.H / H;
  const short = matchMedia('(max-height: 480px) and (min-aspect-ratio: 4/5)').matches;
  const space = short ? 0 : Math.min(v.H * .3, (Math.hypot(finale.offsetWidth, finale.offsetHeight) / 2 + 18) * unit);
  const inset = short ? Math.min(v.W * .7, (finale.offsetWidth + 32) * unit) : 0;
  const half = PHONE.h * .43;
  const margin = Math.min(H * .17, $('#nav').offsetHeight + 24) * unit;
  const extent = Math.min(v.H * .45, v.H * .5 - margin);
  const side = Math.min(extent, (v.W - inset) * .47);
  const natural = Math.min(v.H * .465, v.W * lerp(.66, .5, span(v.W / v.H, .5, .68))) / .2;
  const scale = Math.min(natural, (short ? side : extent) / (.125 + half), (extent - space) / (2 * half));
  v.ring = { scale, radius: Math.max(.125 * scale, space + half * scale), x: inset / 2 };
  walls.layout({ w: stage.w, h: stage.h, x: stage.w / 2, y: H * (v.narrow ? 0.55 : 0.515), type: H * (v.narrow ? 0.215 : 0.5) });
  walls.pose(calm);
  pool.paint(stage.gl, stage.w, stage.h);
  // 밤 사진의 자리: 넓은 화면은 렌즈 왼쪽을 위에서부터 채우고, 좁은 화면은 렌즈 아래 모서리와 글 사이에 놓입니다
  const W = stage.w;
  if (v.narrow) {
    const lo = H * 0.215 + W * 0.2;
    const hi = H * 0.94 - $('.camera__text').offsetHeight;
    const h = Math.max((hi - lo) * 1.36, W * 0.92);            // 왼쪽 끝까지 사진이 닿습니다
    at.hang = [W * 0.5 + h * RATIO * 0.13, (lo + hi) / 2 + h * 0.02, h * RATIO, h, 1e-4, 0.24, 0.24, 1, 0];
  } else {
    v.lens = Math.min(W * 0.845, W - stage.h * 0.2);          // 렌즈의 한가운데 (px)
    const w = (v.lens - stage.h * 0.33) / 0.68;               // 휴대폰에 가리지 않는 너비에 사진의 68%를 담습니다
    const h = w / RATIO;
    const low = Math.min(1, stage.h / h);
    at.hang = [w * 0.42, h / 2, w, h, 0.08, 1e-4, low * 0.46, low, 0.6];
  }
  // 카메라를 막 뚫고 나왔을 때는 사진이 화면을 가득 채웁니다
  const full = Math.max(W, stage.h * RATIO) * 1.01;
  at.wide = [W / 2, stage.h / 2, full, full / RATIO, 1e-4, 1e-4, 1e-4, 1, 0];
  // 글이 휴대폰 위를 지나가지 않도록, 휴대폰이 움직이기 전에 걷고 좁은 화면에서는 자리에 다 왔을 때만 보입니다: [요소, 나타나는 곳, 사라지는 곳]
  for (const [el] of at.words || []) el.style.opacity = '';
  const from = (n) => (v.narrow ? n : -Infinity);
  at.words = [[$('#card-app'), from(at.music), Infinity], [$('#card-glass'), from(at.glass), calm ? w0 - H * 1.02 : at.glass + H * 0.78], [$('.dive__text'), from(at.dive), at.dive + H * 1.2], [$('.camera__text'), -Infinity, at.bloom - H * 0.98]];
}
const X = (f) => (f - 0.5) * v.W;
const Y = (f) => (0.5 - f) * v.H;

/* ---------- 움직이는 값 ---------- */
const flip = Array.from({ length: N }, () => new Spring(1, 40, 11));    // 물결: 0 뒷면, 1 앞면
const turn = new Spring(0, 70, 13);                                     // 손으로 돌린 각도
const wheel = { a: 0, speed: 0, held: false };
const iris = new Spring(0, 60, 14);                                     // 조리개 칸 0 – 3
let stopAt = 0;
let closed = 0;                                                         // 스크롤이 지금까지 조인 만큼 (0 – 3)
let time = 0;

/* ---------- 앞뒤 자리 바꾸기 ----------
   seat[i] = i번 휴대폰이 앉은 자리(0 앞, 1–3 뒤)와, 옮겨 앉는 중이면 떠나온 자세.
   지나가는 길은 위에서 내려다본 네 대가 서로 뚫고 지나가지 않게 미리 맞춰 둔 것입니다 */
const seat = Array.from({ length: 4 }, (_, i) => ({ role: i, from: null, arc: [0, 0], t: new Spring(1, 26, 9.8) }));
// 물결에서 서는 순서. 앞의 네 자리는 음악 장면에서 앉은 자리를 따릅니다. 보이지 않는 동안 바뀌므로 줄이 흐트러지지 않습니다
const slot = (i) => (i < 4 ? seat[i].role : i);
const lean = Array.from({ length: 4 }, () => new Spring(0, 80, 16));    // 손끝이 닿은 뒤쪽 휴대폰은 살짝 몸을 돌립니다
const reveal = new Spring(1, 60, 15.5);                                 // 앞에 나선 휴대폰의 잠금 화면이 걷히는 정도
const ROUTE = { 1: { come: [-0.075, 0.07], leave: [0.02, -0.02] }, 2: { come: [-0.053, 0.066], leave: [0.044, 0.004] }, 3: { come: [0.155, 0.14], leave: [0, 0], pass: [-0.122, 0] } };
let swapping = false;
let seated = false;                                                     // 음악 장면에 다 와서, 자리를 바꿔도 되는지
/** i번 휴대폰을 앞으로 부릅니다 */
function call(i) {
  if (i === front || scene !== MUSIC || !seated || !fleet || away > 0 || (swapping && seat[i].t.v < 0.75)) return;
  const way = ROUTE[seat[i].role];
  const was = seat[i].role;
  const move = (n, role, arc) => { Object.assign(seat[n], { role, arc, from: { ...pose[n] } }); seat[n].t.jump(0); seat[n].t.to = 1; };
  // 맨 뒤의 것을 부르면 앞에 있던 것은 가운데 자리로 가고, 가운데 것이 맨 뒤로 물러납니다
  const mid = was === 3 ? seat.findIndex((s) => s.role === 2) : -1;
  move(front, was === 3 ? 2 : was, way.leave);
  if (mid >= 0) move(mid, 3, way.pass);
  move(i, 0, way.come);
  front = i;
  laps[i] = laps[carrier];
  swapping = true;
  turn.to = 0;
  if (reduced()) seat.forEach((s) => s.t.jump(1));
  name();
}
/** 새로 나선 휴대폰의 앱을 켭니다 */
function carry() {
  carrier = front;
  reveal.jump(reduced() ? 1 : 0);
  reveal.to = 1;
  feed.turn(carrier);
}

/* ---------- 색 바꾸기 ----------
   phase: 0 음악 장면, 1–4 색 벽, 5 마지막 장면. 바뀔 때마다 앞에 선 두 대가 한 바퀴 휘돕니다.
   색은 옆모습이 되어 앞뒤가 다 안 보이는 순간에 갈아입힙니다. 그래서 바퀴마다 무슨 색인지만 적어 둡니다 */
const whirl = new Spring(0, 40, 9);
const skin = { 0: 0 };                   // 바퀴 번호 → phase
const laps = { 0: 0, [BACK]: 0 };        // 휴대폰마다 지금 보이는 바퀴
let spin = 1;
let phase = 0;
const coat = (n, i) => (n >= 1 && n <= 4 ? SHADES[n - 1].id : FINISH[i % 4]);
function lapOf(yaw) {
  const edge = ((270 - yaw) % 180 + 180) % 180 + (spin > 0 ? 180 : 0); // 도는 쪽으로 봐서 두 번째 옆모습
  return Math.floor((whirl.v - edge) / 360) + 1;
}
function change(to) {
  spin = Math.sign(to - phase);
  phase = to;
  const now = spin > 0 ? Math.max(laps[front], laps[BACK]) : Math.min(laps[front], laps[BACK]);
  skin[now + spin] = to;
  whirl.to = (now + spin) * 360;
}

const FORM = [
  /* 물결: 비늘처럼 겹쳐 서서 위아래로 넘실거립니다 */
  (i) => {
    const n = slot(i);
    const sc = v.narrow ? 0.98 : Math.min(1.42, v.W * 2.5);
    const dx = Math.max(0.0315 * sc, v.W / 10.9);
    const a = n * 0.56 + time * 0.55;
    const f = flip[i].v;
    return { x: (n - 5.5) * dx, y: Y((v.narrow ? Math.max(0.69 * stage.low, 456) : 0.705 * stage.low) / stage.h) + 0.017 * sc * Math.sin(a), z: 0.016 * Math.sin(Math.PI * clamp(f)), yaw: 218 + 104 * f, pitch: 0, roll: 1.6 * Math.cos(a), scale: sc };
  },
  /* 음악 앱: 한 대가 앞으로, 세 대가 뒤에. 뒤의 것을 부르면 자리를 바꿔 앉습니다 */
  (i) => {
    const sc = (v.narrow ? 0.555 : 0.84) * v.H / PHONE.h;
    const cx = v.narrow ? X(0.5) : X(0.7);
    const cy = v.narrow ? Y(0.7) : Y(0.515);
    if (i < 4) {
      const k = (v.narrow ? 0.72 : 1) * sc / 2.1;
      const { role, from, arc, t } = seat[i];
      const l = lift;
      const a = time * 0.5 + role * 2.1;
      const n = lean[i].v * (role === 1 ? -1 : 1);
      const to = role === 0
        ? { x: cx, y: cy, z: 0, yaw: 341 - 2 * l + turn.v, pitch: 4 + 9 * l, roll: 0, scale: sc }
        : {
          x: cx + ([0, -0.082, 0.098, 0.182][role] + 0.016 * n) * k + (role === 1 ? -0.95 : 0.5 + 0.1 * role) * v.W * away, y: cy + ([0, 0.012, 0.02, -0.006][role] + 0.004 * Math.sin(a)) * k, z: [0, -0.13, -0.17, -0.27][role] + 0.016 * Math.abs(n),
          yaw: [0, 206, 158, 160][role] + 13 * n + (role === 1 ? -30 : 24) * away, pitch: 0, roll: [0, 5, -5, -8][role] + 0.7 * Math.cos(a) + 1.5 * n, scale: sc * 0.94, shade: 1 - away,
        };
      if (!from) return to;
      // 회전문처럼 모두 한 방향으로 돕니다. 앞의 것과 나오는 것이 같은 때에 옆모습이 되어, 앱이 옮겨 가는 것이 보이지 않습니다
      const way = ((to.yaw - from.yaw) % 360 + 360) % 360;
      const p = mix(from, { ...to, yaw: from.yaw + (way > 340 && role ? way - 360 : way) }, t.v);
      const h = Math.sin(Math.PI * clamp(t.v));
      p.x += arc[0] * k * h;
      p.z += arc[1] * h;
      return p;
    }
    // 나머지는 위로 물러납니다
    const u = i - 7.5;
    return { x: u * 0.09, y: v.H * 0.98, z: -0.06, yaw: 218, pitch: 0, roll: u * -4, scale: sc * 0.7, shade: 0 };
  },
  /* 색 벽: 앞면과 뒷면이 나란히 */
  (i, k) => {
    const sc = v.narrow ? Math.min(0.5 * v.H / PHONE.h, v.W / 0.165) : 0.72 * v.H / PHONE.h; // 두 대가 나란히 화면 너비에 들어옵니다
    const cy = v.narrow ? Y(0.55) : Y(0.515);
    const sway = (k - 0.5) * 26;
    if (i === front) return { x: X(0.5) + 0.037 * sc, y: cy - 0.006 * sc, z: -0.03, yaw: 338 + sway * 0.8 + turn.v, pitch: 3, roll: 5, scale: sc };
    if (i === BACK) return { x: X(0.5) - 0.036 * sc, y: cy + 0.006 * sc, z: 0.03, yaw: 203 + sway + turn.v, pitch: -3, roll: 5, scale: sc };
    const side = i % 2 ? -1 : 1;
    return { x: side * (v.W / 2 + 0.2), y: cy, z: -0.1, yaw: 180 + side * 40, pitch: 0, roll: side * 20, scale: sc * 0.7, shade: 0 };
  },
  /* 카메라 속으로: 부품이 한 줄로 벌어지고, 그 줄이 눈과 나란해지면 뚫고 들어갑니다 */
  (i) => {
    if (i !== BACK) return aside(i);
    const { apart, face, go, sway } = dive;
    const hand = 38 * Math.tanh(turn.v / 120) * (1 - face);
    const from = v.narrow ? { yaw: 208, pitch: 54.6, roll: 23.8, x: X(0.47), y: Y(0.37) } : { yaw: 244, pitch: -8.1, roll: -16.1, x: X(0.5), y: Y(0.38) };
    return {
      ax: LENS.x, ay: LENS.y, az: LENS.z - 0.029 * apart, x: lerp(from.x, 0, face), y: lerp(from.y, 0, face), z: 1.25 * (1 - (1 - go) ** 1.9),
      yaw: lerp(from.yaw + sway + hand, 180, face), pitch: lerp(from.pitch, 0, face), roll: lerp(from.roll, 0, face), scale: (v.narrow ? 13.4 : 20) * v.H,
    };
  },
  /* 렌즈 앞으로 */
  (i, k) => {
    if (i !== BACK) return aside(i);
    // 좁은 화면에서는 가로로 뉘어 위쪽만 차지하게 합니다
    const sc = v.narrow ? 4.6 * (v.W / 0.18) : 20 * v.H;
    return { ax: LENS.x, ay: LENS.y, az: LENS.z, x: v.narrow ? X(0.56) : X(0.5 + (v.lens / stage.w - 0.5) * 0.9), y: v.narrow ? Y(0.215) : Y(0.5), z: 0.1, yaw: 190 - 14 * k + turn.v * 0.3, pitch: -5 + 6 * k, roll: v.narrow ? -90 : 0, scale: sc };
  },
  /* 둥글게 */
  (i) => {
    const { radius, scale, x } = v.ring;
    const a = i * 30 + wheel.a;
    return { x: x + radius * Math.sin(a * RAD), y: Y(0.5) + radius * Math.cos(a * RAD), z: 0, yaw: 209, pitch: 0, roll: -a, scale: scale * .86 };
  },
];
/** 화면 밖에 비켜선 휴대폰 */
function aside(i) { return { x: (i % 2 ? -1 : 1) * (v.W / 2 + 0.3), y: Y(0.5), z: -0.1, yaw: 200, pitch: 0, roll: 0, scale: 1 }; }
const WALL_Z = [-0.055, -0.36, -0.13, -0.3, -0.3, -0.05];
const SHADE = [0.34, 0.3, 0.42, 0, 0, 0.3];
const GLOW = [0.75, 1, 0, 0, 0, 1];    // 대형마다 화면의 빛이 벽에 번지는 정도
const ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ((i * 5) % 12) / 11);
const KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'ax', 'ay', 'az'];

function mix(a, b, t) {
  const p = { show: 1, shade: lerp(a.shade ?? 1, b.shade ?? 1, t), scale: a.scale * Math.pow(b.scale / a.scale, t) };
  for (const k of KEYS) p[k] = lerp(a[k] || 0, b[k] || 0, t);
  return p;
}
// 돌아가는 길이 가까운 쪽이 되도록 맞춥니다
const near = (from, to) => to + 360 * Math.round((from - to) / 360);

/* ---------- 물결에서 음악 앱으로 ----------
   열두 대가 서로 뚫고 지나가지 않는 길입니다. 먼저 모두 같은 쪽을 보고 나란해집니다. 뒤의 여덟 대가 왼쪽부터 차례로 솟아 길을 비우면,
   남은 네 대가 앞뒤로 벌어져 저마다의 깊이에서 오른쪽으로 건너갑니다.
   자리마다 [떠나는 때, 걸리는 동안]: go 옆과 위아래, deep 앞뒤, spin 도는 것. out은 가는 길에 앞(+)뒤(-)로 더 벌어지는 거리 */
const PATH = [
  { go: [0.25, 0.5], deep: [0.22, 0.62], spin: [0.09, 0.68], out: 0.062 },
  { go: [0.295, 0.505], deep: [0.285, 0.58], spin: [0.35, 0.49], out: 0 },
  { go: [0.25, 0.5], deep: [0.25, 0.52], spin: [0.315, 0.47], out: 0.024 },
  { go: [0.2, 0.5], deep: [0.3, 0.435], spin: [0.29, 0.5], out: 0.012 },
];
const RISE = { go: [0, 0.46], side: [0.175, 0.51], spin: [0.28, 0.45], gap: 0.005 };
function part(i, t) {
  const from = FORM[0](i);
  const to = FORM[1](i);
  const n = slot(i);
  const way = PATH[n] || RISE;
  const late = n < 4 ? 0 : (n - 4) * RISE.gap;
  const k = ([a, b]) => smoother((t - late - a) / b);
  from.yaw = lerp(from.yaw, 322, smooth(t / 0.16));
  to.yaw = near(from.yaw, to.yaw);
  const p = mix(from, to, k(way.go));
  p.yaw = lerp(from.yaw, to.yaw, k(way.spin));
  if (way.deep) {
    const d = k(way.deep);
    p.z = lerp(from.z, to.z, d) + way.out * Math.sin(Math.PI * d);
  } else {
    // 곧게 솟은 다음에야 옆으로 퍼집니다. 솟으면서 퍼지면 옆 휴대폰의 카메라에 닿습니다
    const y = p.y;
    Object.assign(p, mix(from, to, k(way.side)), { y, yaw: p.yaw });
  }
  return p;
}

/* ---------- 유리 속에서 벽 앞으로 ----------
   카메라가 버건디 벽 앞에 떠오르면, 두 대가 화면 아래에서 돌아 올라옵니다. 나머지는 이미 비켜나 있습니다 */
function rise(p, i, t) {
  if (i !== front && i !== BACK) return { ...p, show: 0 };
  const side = i === front ? 1 : -1;
  const k = 1 - (1 - clamp((t - (i === front ? 0 : 0.1)) / 0.9)) ** 2.8;
  return { ...mix({ ...p, x: p.x + side * 0.05, y: p.y - v.H * 1.15, z: p.z + 0.16, yaw: p.yaw + side * 200, pitch: p.pitch + 38, roll: p.roll - side * 18 }, p, k), show: 1 };
}

/* ---------- 카메라 속으로 ----------
   apart 부품이 벌어진 정도, face 부품의 줄이 눈과 나란해진 정도, go 뚫고 들어간 정도, stop 조리개 (f값),
   light 부품을 꿰뚫는 빛줄기, night 창 너머의 밝기 */
const dive = {};
function plunge(y, calm) {
  const s = (a, b) => span(y, at.dive + at.H * a, at.dive + at.H * b);
  const go = calm ? 0 : s(1.4, 3.3);
  dive.apart = smoother(s(-0.42, 0.72));
  dive.face = calm ? 0 : smoother(s(1.05, 2.05));
  dive.go = go;
  dive.cut = calm && y > at.dive + at.H * 1.6;   // 움직임을 줄였으면 뚫고 들어가지 않고 곧바로 밤으로 바뀝니다
  dive.sway = 10 - 18 * s(-0.6, 1.5);
  dive.stop = lerp(lerp(STOPS[0], STOPS[3], smooth(dive.apart)), 1.15, smooth(span(go, 0.1, 0.55)));
  dive.light = 0.42 * smooth(s(0.05, 0.8)) * (1 - smooth(s(1.15, 1.75)));
  dive.night = calm ? smooth(s(1.6, 1.95)) : 0.1 * smooth(s(0, 0.8)) + 0.9 * smooth(s(1.4, 2.5));
}

/* ---------- 매 프레임 ---------- */
let fleet;
let shadows;
let glow;
let walls;
let optics;
const night = new Night();
const pose = [];                       // 휴대폰마다 이번 프레임의 자세
const lock = {};
const scroll = new Spring(scrollY, 260, 32);
let lift = 0;                          // 막대의 유리가 화면에서 떨어진 정도
let away = 0;                          // 카메라가 다가가는 동안 뒤의 세 대가 비켜난 정도
const cross = new Cross(stage, { come: intro ? 1.3 : 1.7, go: 1 }); // 누운 열두 대의 옆모습에서 열리고, 떠날 때는 고리가 누워 iPad의 옆모습이 됩니다
const lay = new T.Matrix4();           // 고리가 눕는 회전
const turned = new T.Matrix4();
const watch = new Watch();
let expose = 0;                        // 밤 사진이 떠오른 정도
let sliding = false;                   // 조리개 눈금을 손으로 끄는 중

/** 화면이 이쪽을 보고 있는지 */
function facing(m) {
  const e = m.elements;
  return e[8] * (stage.view.x - e[12]) + e[9] * (stage.view.y - e[13]) + e[10] * (stage.view.z - e[14]) > 0;
}

/* ---------- 선에서, 선으로 ---------- */
/** 무대의 세로 자리(px)를 장면의 높이로 */
const high = (px) => (0.5 - px / stage.h) * v.H;
/** 등을 대고 누운 휴대폰이 왼쪽부터 차례로 일어섭니다. 다 서면 조금 넘어갔다가 바로 섭니다 */
function stand(p, n) {
  const t = span(cross.in, 0.05 + 0.032 * n, 0.55 + 0.032 * n);
  const k = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
  p.pitch = lerp(-90, p.pitch, k);
  p.y = lerp(high(cross.goal.y) * (1 - 0.081 * p.scale), p.y, clamp(k));   // 눈에 가까운 모서리가 선 위에 놓이게 합니다
  p.shade = smooth(t);
}
/** 고리가 누우며 다가와 가로선이 됩니다. 옆에서 본 고리는 iPad의 옆모습에 자리를 내줍니다 */
function recline(raw) {
  const t = smoother(span(cross.out, 0, 0.82));
  const y0 = Y(0.5);
  const sc = pose[0].scale / 0.86;
  const size = lerp(1, ((cross.goal.w / stage.w) * v.W) / (0.379 * sc), t);
  lay.makeTranslation(0, lerp(y0, high(cross.goal.y + Math.max(0, raw - at.end)), t), 0).multiply(turned.makeRotationX(-90 * RAD * t)).multiply(turned.makeScale(size, size, size)).multiply(turned.makeTranslation(0, -y0, 0));
  cross.show(smooth(span(cross.out, 0.72, 0.9)));
  stage.canvas.style.opacity = cross.out > 0.8 ? 1 - smooth(span(cross.out, 0.8, 0.96)) : '';
  return t;
}

// 한 대가 서 있는 자세에서 양옆의 기기들이 들어온다. 선택한 마감의
// 실제 모델이 같은 투영 크기와 자세에서 출발한다. 거꾸로 넘겨도 같다.
function spread(p, i, t) {
  const center = 4 + intro.chosen;
  if (i === center) {
    const k = smoother(t);
    p.x *= k;
    p.y = lerp(Y(.55), p.y, k);
    p.yaw = lerp(180, p.yaw, k);
    p.roll *= k;
    p.scale = lerp(.55 * v.H / PHONE.h, p.scale, k);
  } else {
    const gap = slot(i) - center;
    const k = smoother(span(t, 0, .87 + .012 * Math.abs(gap)));
    p.x += Math.sign(gap) * (.82 * v.W + .14) * (1 - k);
    p.z -= .055 * (1 - k);
  }
  p.shade = smooth(t);
}

function frame(dt, t) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const y = scroll.v;
  if (!calm && y >= at.begin) time += dt;
  if (intro && raw > 40 && cross.in < 1) cross.settle();
  cross.step(dt);

  // 잠수 장면의 카메라 기울기와 줌을 내려놓고 어느 방향에서든 같은 자세로 돌아온다.
  Object.assign(stage.view, { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 0, fov: 22, sx: 0, sy: 0, q: null, near: 0.02 });
  let opening = 1;
  if (intro) {
    const before = y < (calm ? at.begin - at.H * .5 : 11.5 * at.H);
    if (before !== intro.active) {
      intro.toggle(before);
      watch.a.length = 0;
      if (before) {
        for (const el of [shadows.mesh, walls.root, glow.mesh, optics.root, pool.mesh]) el.visible = false;
        fleet.root.visible = true;
        fleet.apart(BACK, 0);
        tell(0);
        hint(-1);
        show.classList.remove('can-tap', 'is-turning');
      }
    }
    if (before) {
      hero.inert = true;
      return intro.draw(dt, y / at.H, calm);
    }
    opening = calm ? 1 : span(y, 11.5 * at.H, at.begin);
    const opacity = smooth(span(opening, .38, .86)) * (1 - smooth(span(raw - at.begin, .04 * at.H, .32 * at.H)));
    hero.style.opacity = opacity;
    hero.inert = opacity < .03;
    hero.style.transform = opacity ? `translateY(${raw - at.begin}px)` : '';
  }

  // 어느 대형과 대형 사이인가
  let j = at.hold.findIndex(([, end]) => y <= end);
  const [start] = at.hold[j];
  const t01 = y < start ? 1 - (start - y) / (start - at.hold[j - 1][1]) : 1;
  if (t01 >= 1 && scene !== j) enter(j);
  seated = j === MUSIC && t01 >= 1;
  plunge(y, calm);
  const local = (n) => { const [a, b] = at.hold[n]; return clamp((y - a) / ((b === Infinity ? a + at.H : b) - a)); };

  // 손과 음악
  voices.step(dt);
  bars((i) => voices.at(i));
  flow.step(dt, song.playing, (i) => voices.at(i), window.Kit.data.ALBUMS[window.Kit.data.TRACKS[song.track].album].tones, calm);
  for (const s of [...flip, ...lean, turn, iris, reveal]) s.step(dt);
  for (const s of seat) if (s.from) { s.t.step(dt); if (s.t.still) s.from = null; }
  if (!wheel.held) { wheel.speed += ((calm ? 0 : 5) - wheel.speed) * Math.min(1, dt * 1.3); wheel.a += wheel.speed * dt; }
  // 유리 한 장 차이. 카메라는 여기서만 움직이고, 나머지 장면은 늘 같은 자리에서 봅니다
  const u = (y - at.glass) / at.H;
  const swim = !calm && y > at.glass + at.H * 0.6 && y < at.lock;
  lift = phase > 0 && !swim ? 0 : smoother(span(u, -0.42, 0.14));
  away = calm ? 0 : smoother(span(u, 0.8, 1.45));

  stage.view.sy = -Math.max(0, raw - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
  for (const [el, come, go] of at.words) {
    const o = Math.min(1 - smooth(span(come - raw, at.H * 0.05, at.H * 0.24)), 1 - smooth(span(raw - go, 0, at.H * 0.2)));
    el.style.opacity = o;
    el.style.visibility = o > 0 ? '' : 'hidden';
  }

  // 색 벽. 검은 벽은 조리개 장면까지 이어지고, 마지막에 열리며 종이가 드러납니다
  const next = at.step.filter((s, n) => (n ? raw : y) >= s).length;
  if (next !== phase) change(next);
  if (calm || pool.deep) whirl.jump(whirl.to); else whirl.step(dt);
  walls.push = j > DIVE ? 1 : j === DIVE ? smooth(t01 * 1.6) : 0;
  walls.drift = phase >= 1 && phase <= 4 ? -(clamp((y - (phase > 1 || calm ? at.step[phase - 1] : at.lock)) / at.H) - 0.5) * stage.w * 0.07 : 0;
  const turning = walls.step(dt, phase === 5 ? 0 : phase, calm, pool.deep);
  const cover = walls.at(stage.w - 60, 26);
  ink(pool.deep ? pool.dark : !!cover && !!SHADES[cover - 1].dark);
  tint(walls.base ? SHADES[walls.base - 1].wall : '', stage.host);
  if (phase === 5) finale.style.opacity = walls.at(stage.w / 2, at.H * 0.92) ? 0 : 1;
  tell(raw < at.hold[WALL][1] && raw > at.lock + at.H * (calm ? 0 : 0.3) ? phase : 0);
  const rush = clamp(Math.abs(whirl.s) / 1000) * Math.sign(whirl.s);

  const live = swim ? 1 : skin[laps[front]] === 0 ? smooth(span(y, at.music - at.H * 0.42, at.music - at.H * 0.12)) * reveal.v : 0;
  // 넘기는 만큼 앱의 내용도 넘어갑니다. 유리가 떠 있는 동안에는 표지가 그 밑을 천천히 지나갑니다
  feed.scroll(calm ? 0 : 385 * smooth(span(y, at.music + at.H * 0.1, at.glass)) + 45 * span(u, 0, 1.2));

  const down = cross.out > 0 ? recline(raw) : 0;
  for (let i = 0; i < N; i++) {
    let p = FORM[j](i, local(j));
    if (t01 < 1 && j === MUSIC) p = part(i, t01);
    else if (t01 < 1 && j === WALL && !calm) p = rise(p, i, t01);
    else if (j === LENSES) { // 뚫고 지나온 휴대폰은 이미 등 뒤에 있습니다. 화면 밖에서 돌아 들어옵니다
      const far = 1 - smoother(t01 / 0.86);
      p.show = 1;
      if (i === BACK) { p.x += v.narrow ? 0 : v.W * 0.72 * far; p.y += v.narrow ? v.H * 0.5 * far : 0; p.yaw += 46 * far; }
    } else if (t01 < 1) {
      const d = i === front || i === BACK ? 0 : ORDER[i] * 0.26;
      const k = smoother((t01 - d) / 0.74);
      const from = FORM[j - 1](i, 1);
      p.yaw = near(from.yaw, p.yaw);
      p.roll = near(from.roll, p.roll);
      p = mix(from, p, k);
    } else p.show = 1;
    if ((j === MUSIC && i !== front && away >= 1) || ((j === DIVE || j === LENSES) && t01 >= 1 && i !== BACK)) p.show = 0;   // 화면 밖에 비켜서 있습니다
    let color = FINISH[i % 4];
    if (i === front || i === BACK) {
      laps[i] = lapOf(p.yaw);
      color = coat(skin[laps[i]], i);
      // 빨리 돌수록 서로 벌어지고, 앞으로 나오고, 도는 쪽으로 기웁니다. 좁은 화면에서는 가장자리를 넘지 않게 덜 벌립니다
      const hard = Math.abs(rush) * (v.narrow ? 0.3 : 1);
      p.yaw += whirl.v % 360;
      p.roll += 9 * rush;
      p.x += (i === front ? 1 : -1) * 0.016 * hard * Math.min(p.scale, 3);
      p.scale *= 1 + 0.1 * hard;
    }
    if (opening < 1 && j === WAVE) {
      spread(p, i, opening);
      if (i === 4 + intro.chosen) color = FINISH[intro.chosen];
    }
    pose[i] = p;
    if (cross.in < 1 && j === WAVE) stand(p, slot(i));
    if (down > 0) p.yaw = lerp(p.yaw, 180, down);   // 비스듬히 선 날개를 눕히며 폅니다
    fleet.set(i, p, down > 0 ? lay : null);
    fleet.paint(i, color);
    const shade = (t01 < 1 ? lerp(SHADE[j - 1], SHADE[j], smooth(t01)) : SHADE[j]) * (1 - down);
    shadows.set(i, fleet.matrices[i], PHONE.w / 2, PHONE.h / 2, PHONE.d / 2, shade * (p.shade ?? 1));
    // 노래가 나오면 화면이 켜지며 한 폭으로 이어지고, 그 빛이 벽에 번집니다
    const lit = flow.on.v > 0.001 ? flow.lit(slot(i) / (N - 1)) : 0;
    fleet.lit(i, lit);
    glow.set(i, fleet.matrices[i], PHONE.w / 2, PHONE.h / 2, lit * (t01 < 1 ? lerp(GLOW[j - 1], GLOW[j], smooth(t01)) : GLOW[j]) * (p.shade ?? 1));
  }
  // 앞에 있던 휴대폰이 등을 돌리면 그때 앱을 옮깁니다
  if (carrier !== front && !facing(fleet.matrices[carrier])) carry();
  for (let i = 0; i < N; i++) { fleet.screen(i, lock[fleet.finish(i)]); fleet.app(i, i === carrier ? live : 0); }
  if (swapping && carrier === front && seat[front].t.v > 0.985) swapping = false;
  // 떨어져 나와 녹는 유리와, 그 속으로 들어가는 카메라
  pool.at(fleet.matrices[carrier]);
  pool.set(u, { rest: y < at.lock && (swim || facing(fleet.matrices[carrier])) ? live : 0, calm, dt, beat: flow.breath[0] * flow.on.v, drift: walls.drift / stage.w });
  if (swim) pool.view(stage, u);
  // 벌어진 카메라와 그 사이의 유리알. 맨 안쪽의 창이 화면을 다 덮으면 휴대폰은 등 뒤로 지나간 셈입니다
  const apart = j === DIVE ? dive.apart : 0;
  fleet.apart(BACK, apart);
  optics.set(fleet.matrices[BACK], apart);
  optics.beam(dive.light, holeOf(dive.stop));
  const gone = j === DIVE && t01 >= 1 && (dive.cut || optics.through(stage));
  optics.root.visible = !gone;
  if (gone) fleet.set(BACK, { ...pose[BACK], show: 0 });
  shadows.z = glow.z = t01 < 1 ? lerp(WALL_Z[j - 1], WALL_Z[j], smooth(t01)) : WALL_Z[j];
  glow.mesh.visible = flow.on.v > 0.001;

  // 조리개와 밤 사진. 넘기는 만큼 저절로 조여지고, 눈금은 언제든 손으로 바꿀 수 있습니다
  const tight = 3 * span(raw, at.camera + at.H * 0.12, at.camera + at.H * 1.5);
  if (tight !== closed) { if (!sliding) setStop(clamp(stopAt + tight - closed, 0, 3), true); closed = tight; }
  const f = clamp(iris.v, 0, 3);
  const f0 = Math.min(2, Math.floor(f));
  fleet.iris(BACK, j === DIVE ? dive.stop : STOPS[f0] * Math.pow(STOPS[f0 + 1] / STOPS[f0], f - f0));
  if (raw > at.w0) night.load(stage.gl);
  const shown = !night.ready || j < DIVE ? 0 : j === DIVE ? dive.night : 1;
  expose += (shown - expose) * (calm || Math.abs(shown - expose) < 0.002 ? 1 : Math.min(1, dt * 5));
  // 사진은 먼저 카메라 속의 창으로 보이다가, 창을 빠져나오면 벽을 가득 채우고, 렌즈가 들어오면서 제자리로 물러납니다
  night.uniforms.uExpose.value = j > DIVE || gone ? expose : 0;
  optics.night(expose, 1 - smooth(span(dive.go, 0.2, 0.8)));
  if (expose > 0) night.set(f);
  const settle = j < LENSES ? 0 : j === LENSES ? smoother(span(t01, 0.2, 1)) : 1;
  const [px, py, pw, ph, ...edge] = at.wide.map((a, n) => lerp(a, at.hang[n], n < 4 ? settle : smooth(settle * 6)));
  const grow = calm ? 1 : 1 + 0.5 * (1 - smooth(dive.go));
  walls.hang(px, py, pw * grow, ph * grow, edge.slice(0, 4), edge[4]);

  // 유리 속에서는 휴대폰도 벽도 보이지 않습니다
  const dry = !pool.deep;
  for (const o of [fleet.root, shadows.mesh, walls.root]) o.visible = dry;
  if (!dry) glow.mesh.visible = optics.root.visible = false;

  // 달라진 것이 없으면 그리지 않습니다
  const moving = watch.moved(fleet.iMat.array, fleet.iFin.array, [lift, live, f, expose, pool.on ? u : 0, pool.on ? pool.time : 0, feed.u.uPage.value.y, apart, dive.go, dive.light, dive.night, settle, flow.on.v, flow.on.v > 0.001 ? flow.uniforms.uFlowTime.value : 0, stage.view.sy, cross.in, cross.out]) || turning || feed.changed;
  const filled = prints.step();                 // 받아 둔 표지를 한 프레임에 한 칸씩 끼웁니다
  if (!moving && !filled) return false;
  feed.changed = false;
  fleet.commit();
  shadows.commit();
  glow.commit(stage.w / stage.h);
  return true;
}

/* ---------- 색 벽의 글과 단추 ---------- */
const finale = $('.bloom__text');
const shades = $('.shades__ui');
const lines = [...shades.querySelectorAll('.shade')];
const tints = [...shades.querySelectorAll('.tints button')];
let told = 0;
function tell(n) {
  if (n === told) return;
  told = n;
  shades.classList.toggle('is-on', n >= 1 && n <= 4);
  shades.classList.toggle('is-light', !!SHADES[n - 1]?.dark);
  lines.forEach((l, i) => l.classList.toggle('is-on', i + 1 === n));
  tints.forEach((b, i) => b.setAttribute('aria-pressed', i + 1 === n));
}
tints.forEach((b, i) => b.addEventListener('click', () => {
  const zero = show.getBoundingClientRect().top + scrollY;
  scrollTo({ top: zero + (i ? at.step[i] + at.H * 0.42 : at.w0 + at.H * 0.38), behavior: 'instant' });
}));

/* ---------- 장면이 바뀔 때 ---------- */
let scene = WAVE;
let screensRequested = false;
function enter(n) {
  scene = n;
  // 첫 화면은 이미 준비돼 있다. 음악 앱에 들어올 때 나머지 세 화면만 받아 둔다.
  if (n === MUSIC && !screensRequested) {
    screensRequested = true;
    feed.rest();
  }
  turn.to = 0;
  turn.v = ((turn.v + 180) % 360 + 360) % 360 - 180;
}
/** 물결이 왼쪽에서 오른쪽으로 지나며 모두 같은 면으로 돌아섭니다 */
function ripple(to, gap = 70) { flip.forEach((f, i) => setTimeout(() => { f.to = to; }, slot(i) * gap)); }

/* ---------- 손 ---------- */
let hand = null;
let moved = false;
const pickAt = (x, y) => { const r = stage.host.getBoundingClientRect(); return fleet ? fleet.pick(stage, x - r.left, y - r.top) : -1; };
function face(i, to) { flip[i].to = to; }
const other = (i) => (flip[i].to > 0.5 ? 0 : 1);
show.addEventListener('pointerdown', (e) => {
  moved = false;
  if (intro?.active || e.button || !fleet || e.target.closest('a, button, input')) return;
  const i = pickAt(e.clientX, e.clientY);
  if ((i < 0 && scene !== RING && scene !== DIVE) || swapping) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, i, turn: turn.v, px: e.clientX, py: e.clientY, t: e.timeStamp };
});
addEventListener('pointermove', (e) => {
  if (!hand || e.pointerId !== hand.id) return;
  const dx = e.clientX - hand.x;
  if (!moved) {
    if (Math.hypot(dx, e.clientY - hand.y) < 7) return;
    if (e.pointerType !== 'mouse' && Math.abs(e.clientY - hand.y) > Math.abs(dx) && scene !== RING) { hand = null; return; }
    moved = true;
    show.classList.add('is-turning');
    if (scene === WAVE) { hand.to = other(hand.i); hand.dir = Math.sign(dx) || 1; hand.far = e.clientX; }
    if (scene === RING) wheel.held = true;
  }
  if (scene === WAVE) {
    // 스팽글처럼 한 방향으로 쓸면 모두 같은 면으로, 되돌아 쓸면 반대 면으로 넘어갑니다
    if ((e.clientX - hand.far) * hand.dir > 0) hand.far = e.clientX;
    else if (Math.abs(e.clientX - hand.far) > 26) { hand.dir *= -1; hand.far = e.clientX; hand.to = 1 - hand.to; }
    // 빠르게 쓸면 두 점 사이가 벌어집니다. 그 사이에 선 휴대폰도 빠짐없이 넘깁니다
    const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - hand.px, e.clientY - hand.py) / 18));
    for (let k = 1; k <= n; k++) {
      const i = pickAt(lerp(hand.px, e.clientX, k / n), lerp(hand.py, e.clientY, k / n));
      if (i >= 0) face(i, hand.to);
    }
  } else if (scene === RING) {
    const c = stage.project(0, Y(0.5), 0);
    const r = stage.host.getBoundingClientRect();
    const ang = (x, y) => Math.atan2(y - r.top - c[1], x - r.left - c[0]) / RAD;
    let d = ang(e.clientX, e.clientY) - ang(hand.px, hand.py);
    d = ((d + 540) % 360) - 180;
    wheel.a += d;
    const dt = Math.max(4, e.timeStamp - hand.t) / 1000;
    wheel.speed = lerp(wheel.speed, clamp(d / dt, -900, 900), 0.5);
  } else {
    turn.v = turn.to = hand.turn + dx * (scene === LENSES ? 0.08 : scene === DIVE ? 0.3 : 0.55);
    turn.s = 0;
  }
  [hand.px, hand.py, hand.t] = [e.clientX, e.clientY, e.timeStamp];
});
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  if (moved) {
    if (scene === RING && e.timeStamp - hand.t > 90) wheel.speed = 0;
    if (scene === WALL) turn.to = 180 * Math.round(turn.v / 180); else if (scene !== WAVE) turn.to = 0;
    unclick(show);
    setTimeout(() => { moved = false; }, 60);
  } else if (scene === WAVE && e.type === 'pointerup') face(hand.i, other(hand.i));
  else if (scene === MUSIC && e.type === 'pointerup' && hand.i < 4) { if (hand.i === front) tap(e.clientX, e.clientY); else call(hand.i); }
  wheel.held = false;
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
/* 앞에 선 휴대폰의 화면. 표지를 누르면 그 노래가, 재생 막대를 누르면 멈추거나 다음 곡이 나옵니다 */
const QUEUE = ['idol', 'irisout', 'nightdancer', 'kickback', 'gurenge', 'lemon'];
/** 무대의 한 점에서 앞 휴대폰의 무엇이 눌리는지. 막대는 화면에서 떠 있으므로 보이는 높이에서 먼저 맞춰 봅니다 (pt) */
function touch(x, y) {
  if (carrier !== front || away > 0) return null;
  const { origin: o, direction: d } = stage.ray(x, y);
  const m = turned.copy(pool.mesh.matrixWorld).invert();
  const a = spot.copy(o).applyMatrix4(m);
  const b = aim.copy(o).add(d).applyMatrix4(m).sub(a);
  const meet = (z) => { const t = (z - a.z) / b.z; return [a.x + b.x * t, a.y + b.y * t]; };
  const glass = pool.u.uLump.value;
  const bar = feed.bar(...meet(glass.x + glass.y));
  if (bar !== undefined) return bar;
  const [u, w] = meet(0);
  return u > 0 && u < WIDE && w > 0 && w < TALL ? feed.hit(u, w) : null;
}
const spot = new T.Vector3();
const aim = new T.Vector3();
function tap(x, y) {
  const it = touch(x, y);
  if (!it) return;
  if (it === 'play') song.toggle();
  else if (it === 'next') song.play(QUEUE[(QUEUE.indexOf(song.track) + 1) % QUEUE.length]);
  else {
    feed.press(it.box, 0.28);
    setTimeout(() => feed.press(null), 160);
    if (song.track === it.track) song.toggle(); else song.play(it.track);
  }
}
// 뒤에 선 휴대폰 위로 손끝이 오면 누를 수 있다는 것을 몸짓으로 알립니다
let over = -1;
function hint(i) {
  if (i === over) return;
  over = i;
  lean.forEach((s, n) => { s.to = n === i ? 1 : 0; });
  show.classList.toggle('can-call', i >= 0);
}
addEventListener('pointermove', (e) => {
  if (intro?.active || e.pointerType !== 'mouse' || hand) return;
  const i = scene === MUSIC && !swapping && !away && !e.target.closest?.('a, button, input') ? pickAt(e.clientX, e.clientY) : -1;
  hint(i >= 0 && i < 4 && i !== front ? i : -1);
  show.classList.toggle('can-tap', i === front && !!touch(e.clientX, e.clientY));
}, { passive: true });

/* ---------- 단추 ---------- */
const SONG = 'idol';
const perform = $('#perform');
perform.addEventListener('click', () => {
  if (song.playing && song.track === SONG) { song.pause(); return; }
  song.play(SONG);
  // 화면이 보이게 한 대씩 천천히 돌아섭니다. 이미 모두 앞을 보고 있으면 그대로 둡니다
  if (flip.some((f) => f.to < 0.5)) ripple(1, 95);
});
/* 뒤에 선 세 대를 부르는 단추. 자판과 화면 읽기를 위한 것이라 초점이 갔을 때만 보입니다 */
const calls = $('#calls');
const NAMES = { burgundy: '버건디', glacier: '글레이셔', silver: '실버', black: '블랙' };
function name() {
  calls.replaceChildren(...seat.map((s, i) => [s.role, i]).filter(([role]) => role).sort((a, b) => a[0] - b[0]).map(([, i]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: `${NAMES[FINISH[i]]} 앞으로` });
    b.addEventListener('click', () => { call(i); calls.querySelector('button').focus({ preventScroll: true }); });
    b.addEventListener('focus', () => hint(i));
    b.addEventListener('blur', () => hint(-1));
    return b;
  }));
}
name();
const picks = [...document.querySelectorAll('.pick')];
for (const b of picks) chip(window.Kit.data.TRACKS[b.dataset.track].album, 0.5).then((src) => { $('img', b).src = src; });
for (const b of picks) b.addEventListener('click', () => { if (song.playing && song.track === b.dataset.track) song.pause(); else song.play(b.dataset.track); });
show.addEventListener('app-play', (e) => {
  const { playing, track } = e.detail;
  if (feed.icons) feed.mini(track, playing);
  $('span', perform).textContent = playing && track === SONG ? '멈추기' : '노래 틀기';
  $('path', perform).setAttribute('d', playing && track === SONG ? 'M3 1h2.6v12H3zM8.4 1H11v12H8.4z' : 'M2.5 1.2v11.6a.8.8 0 0 0 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8a.8.8 0 0 0-1.2.7z');
  for (const b of picks) { b.classList.toggle('is-on', playing && b.dataset.track === track); b.setAttribute('aria-pressed', playing && b.dataset.track === track); }
});

const slider = $('#stop');
const marks = [...document.querySelectorAll('[data-stop]')];
function setStop(n, snap) {
  stopAt = n;
  iris.to = n;
  if (snap || document.activeElement !== slider) slider.value = n;
  const at = Math.round(n);
  marks.forEach((m, i) => m.classList.toggle('is-on', i === at));
  slider.setAttribute('aria-valuetext', marks[at].textContent);
}
slider.addEventListener('input', () => { setStop(+slider.value); });
slider.addEventListener('pointerdown', () => { sliding = true; });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { sliding = false; });
slider.addEventListener('change', () => setStop(Math.round(+slider.value), true));
slider.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (d) { e.preventDefault(); setStop(clamp(Math.round(stopAt) + d, 0, 3), true); }
});
marks.forEach((m, i) => m.addEventListener('click', () => setStop(i, true)));

/* ---------- 시작 ---------- */
stage.onresize = () => { if (shadows) layout(); };
watchMotion(stage, at);
document.fonts.ready.then(() => { if (shadows) layout(); });
stage.start(async (s) => {
  const files = Promise.all([loadFleet(N, { flow, app: feed.part }), feed.load()]);
  walls = new Walls(SHADES, await fetch(asset('assets/iphone/names.json')).then((r) => r.json()), night);
  optics = new Optics(walls);
  pool = new Pool(feed, walls);
  // 유리와 렌즈의 셰이더가 가장 오래 걸리므로, 휴대폰을 받는 동안 먼저 맡겨 둡니다
  for (const part of [2, 1, 0]) { pool.wear(part); s.ahead(pool.mesh, 1); }
  s.ahead(optics.root, 1);
  [fleet] = await files;
  feed.mini(song.track, song.playing);
  await Promise.all(FINISH.map(async (f) => { lock[f] = await lockScreen(f); }));
  if (intro) await intro.load(stage, cross, fleet, lock.burgundy);
  shadows = new Shadows(N);
  glow = new Glow(N, flow);
  s.scene.add(walls.root, fleet.root, shadows.mesh, glow.mesh, optics.root, pool.mesh);
  s.onwarm = () => [() => pool.wear(1), () => pool.wear(2)];
  layout();
  scroll.jump(scrollY);
  // 중간에서 다시 열었으면 그 자리의 색으로 시작합니다
  phase = skin[0] = at.step.filter((n) => scrollY >= n).length;
  walls.jump(phase === 5 ? 0 : phase);
  frame(0.001, 0);
}).then((s) => {
  cross.start();
  s.onframe = frame;
  s.onaim = () => { fleet.cast(s.cam); if (!intro?.active) { pool.aim(s); optics.aim(s.cam); } };
  if (intro || reduced()) flip.forEach((f) => f.jump(0)); else setTimeout(() => ripple(0, 80), cross.in < 1 ? 1350 : 350);
  // 첫 장면과 무관한 사진은 나중에 받고, 새로고침한 뒤에는 옛 문서에서 요청하지 않는다.
  const dusk = setTimeout(() => night.load(s.gl), 2500);
  addEventListener('pagehide', () => clearTimeout(dusk), { once: true });
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => {
  if (intro) { console.warn(e); stage.host.dispatchEvent(new Event('stage-lost')); }
  else { console.warn(e); readStory('iphone', 940, 960); }
});
Object.assign(window, { __page: { stage, song, scroll, frame, intro, feed, get pool() { return pool; }, cross, flip, turn, get lift() { return lift; }, wheel, iris, setStop, at, v, voices, whirl, flow, night, seat, call, pose, get front() { return front; }, get carrier() { return carrier; }, get swapping() { return swapping; }, dive, get walls() { return walls; }, get optics() { return optics; }, get phase() { return phase; }, get fleet() { return fleet; }, get scene() { return scene; }, tick(n = 1) { for (let i = 0; i < n; i++) frame(1 / 60, 0); stage.draw(); } } });
