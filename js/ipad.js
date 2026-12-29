/* =====================================================================
   iPad 페이지. 스크롤 하나가 iPad 한 벌을 일곱 장면에 데려갑니다.

     수평선 → 배경화면의 빛 → 허공에 긋기 → 자석으로 붙기 → 음악(카메라가 자판 위를 낮게 낢) → Numbers(99잔짜리 탑을 따라 솟음) → 덮으면 다시 수평선

   움직이는 값마다 [스크롤 위치, 값] 표가 하나씩 있고, 프레임마다 그 사이를 읽습니다.
   화면 속 앱은 웹 요소가 아니라 화면의 셰이더가 그립니다 (js/screen.js). 음악 장면의 카메라와 앨범 표지의 길은 js/gig.js에, 커피 블록과 그 카메라의 길은 js/cups.js에 있습니다.
   ===================================================================== */
import { readStory, watchLayout } from './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced } from './stage.js';
import { RES } from './fleet.js';
import { loadTablet, tabletFiles, makeFloor, FLOOR, KEY_TOP, PAD, BODY, KEYS } from './tablet.js';
import { Mirror } from './mirror.js';
import { Aurora } from './aurora.js';
import { Sketch } from './sketch.js';
import { Veil } from './veil.js';
import { Cross } from './cross.js';
import { Prints, chip } from './print.js';
import { loadScreen, SONGS } from './screen.js';
import { Gig, END } from './gig.js';
import { Cups, END as TOP } from './cups.js';
import { loadDigits } from './digits.js';
import { Haze } from './haze.js';
import { Song } from './song.js';
import { ink, tint, sound, unclick, Voices } from './site.js';

const $ = (q, el = document) => el.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const intro = show.hasAttribute('data-chapter') ? (await import('./pro.js')).intro : null;
const film = new T.Group();
const lampCopy = $('.s-lamp .text');
const stage = new Stage($('#stage'));
if (intro) { stage.cam.far = 40; stage.fine = 1.4; }
const room = document.createElement('div');
room.className = 'room';
show.prepend(room);

/* ---------- 노래 ---------- */
const song = new Song(show, SONGS[0]);
const voices = new Voices(song);
const needles = sound(song);

/* ---------- 치수와 스크롤 자리 ---------- */
const at = {};
const tr = {};
let narrow = false;
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const AWAY = 146;                                      // 허공에 다 긋고 떠날 때 카메라가 선 방향
const CORNER = 0.018;                                  // iPad 모서리의 둥근 반지름
const SLIT = -0.0027;                                   // 덮은 iPad와 자판 사이의 높이
const P0 = 0.12;                                       // 떠 있을 때 iPad 한가운데의 높이
const read = (k, s) => track(tr[k], s);
/* 자석: 천천히 다가오다 마지막에 끌려갑니다 */
const magnet = (t) => { t = clamp(t); return t * t * t * (0.35 + 0.65 * t); };

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const [L, P, D, M, N, E] = ['.s-lamp', '.s-draw', '.s-dock', '.s-music', '.s-num', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, L, P, D, M, N, E, begin: L, end: show.offsetHeight - H });
  if (intro) intro.layout();
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  const asp = stage.w / stage.h;
  // 너비 w가 화면의 fw만큼, 높이 h가 fh만큼을 넘지 않는 거리
  const fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.fit = fit;
  const n = narrow;
  const t = n ? span(asp, 0.52, 0.74) : 0;          // 0 휴대폰 – 1 세로로 세운 태블릿
  const m = (a, b) => lerp(a, b, t);
  // 좁은 화면에서는 글이 기기 위를 지나가지 않도록, 장면이 끝나면 글을 먼저 거둡니다. 음악 장면의 글은 카메라가 떠날 때 물러납니다
  for (const p of at.pins || []) p.el.style.opacity = '';
  const fly = !reduced();
  at.pins = n ? [...document.querySelectorAll('.part:not(.s-end)')].filter((p) => $('.pin.over', p) && !(fly && p.matches('.s-music'))).map((p) => ({ el: $('.pin.over', p), end: p.getBoundingClientRect().bottom - zero - H, v: 1 })) : [];
  if (fly) at.pins.push(...[...document.querySelectorAll('.s-music .pin')].map((el) => ({ el, end: M + 0.1 * H, v: 1 })));
  // Numbers 장면의 글은 둘입니다. 탑이 다 선 다음에 뒤의 글이 앞의 글을 대신합니다
  const [first, last] = document.querySelectorAll('.s-num .pin');
  at.pins = at.pins.filter((p) => p.el !== first && p.el !== last);
  at.pins.push({ el: first, end: N + (fly ? 0.2 : 1.1) * H, v: 1 }, { el: last, from: N + (fly ? TOP - 0.22 : 1.3) * H, end: E - (n ? 1 : 0.72) * H, v: 1 });
  const full = 1 - (2 * parseFloat(getComputedStyle(nav).paddingLeft)) / stage.w;   // 선은 글과 같은 여백에 맞춰 화면을 가로지릅니다
  Object.assign(tr, {
    az: [[0, 0], [L + 0.75 * H, 0], [L + 1.3 * H, -28, smoother], [P - 0.5 * H, 22], [P + 1.8 * H, AWAY, (t) => t], [D - 0.95 * H, AWAY + 8, (t) => t], [D, 218, smoother], [D + 0.6 * H, 292], [D + 1.45 * H, 345], [M, 360], [N - 0.9 * H, 360], [N - 0.1 * H, n ? 344 : 333, smoother], [E - 0.9 * H, n ? 344 : 333], [E, 360, smoother]],
    el: [[0.05 * H, 0], [L, 0], [L + 0.75 * H, 0], [L + 1.3 * H, 15], [P - 0.6 * H, 18], [P + 0.2 * H, 26], [P + 1.6 * H, 20], [D - 0.9 * H, 16], [D, 15], [D + 1.4 * H, 14], [M, n ? 33 : 27], [N - 0.9 * H, n ? 33 : 27], [N - 0.1 * H, n ? 30 : 25], [E - 0.9 * H, n ? 30 : 25], [E - 0.05 * H, 0, smoother]],
    d: [[0, fit(BODY.w, full) + BODY.h / 2], [L * 0.86, n ? fit(BODY.w, 0.92) : fit(BODY.w, 0.52, BODY.h, 0.56)], [L + 0.02 * H, n ? fit(BODY.w, 0.92) : fit(BODY.w, 0.52, BODY.h, 0.56)], [L + 0.21 * H, n ? fit(0.34, 0.98) : fit(0.34, 0.6, 0.34, 0.8)], [L + 0.45 * H, n ? fit(BODY.h, 0.66) : fit(BODY.h, 0.4, BODY.w, 0.66)], [L + 0.85 * H, n ? fit(0.36, 0.96) : fit(0.35, 0.6, 0.35, 0.92)], [L + 1.25 * H, n ? fit(0.34, 0.94) : fit(0.34, 0.6, 0.2, 0.7)], [P - 0.6 * H, n ? fit(0.34, 0.94) : fit(0.34, 0.6, 0.2, 0.7)], [P + 0.3 * H, n ? fit(0.32, 0.94) : fit(0.32, 0.6, 0.29, 0.86)], [P + 1.5 * H, n ? fit(0.36, 0.94) : fit(0.35, 0.6, 0.38, 0.88)], [D - H, n ? fit(0.36, 0.94) : fit(0.35, 0.6, 0.36, 0.86)],
      [D, n ? fit(0.42, 0.94) : fit(0.38, 0.56, 0.4, 0.8)], [D + 0.7 * H, n ? fit(0.42, 0.94) : fit(0.38, 0.58, 0.38, 0.8)], [D + 1.45 * H, n ? fit(0.37, 0.96) : fit(0.36, 0.6, 0.28, 0.68)], [M, n ? fit(0.3, m(0.98, 0.79)) : fit(0.36, 0.76, 0.31, 0.72)], [N - 0.9 * H, n ? fit(0.3, m(0.98, 0.79)) : fit(0.36, 0.76, 0.31, 0.72)], [N - 0.1 * H, n ? fit(0.38, m(0.98, 0.8)) : fit(0.37, 0.64, 0.33, 0.75)], [E - 0.9 * H, n ? fit(0.38, m(0.98, 0.8)) : fit(0.37, 0.64, 0.33, 0.75)], [E, fit(BODY.w, full) + 0.1085, smoother]],
    ty: [[0, P0 - 0.0026], [L * 0.8, P0], [P - 0.6 * H, P0], [P + 0.3 * H, 0.13], [P + 1.5 * H, 0.185], [D - H, 0.18], [D, 0.12], [D + 0.6 * H, 0.115], [D + 1.2 * H, 0.075], [M - 0.2 * H, 0.066], [E - 0.9 * H, 0.066], [E, 0]],
    tz: [[D - H, 0], [D, -0.075], [D + 1.4 * H, -0.06], [M, -0.045], [E - 0.9 * H, -0.05], [E, 0]],
    cx: [[0, 0.5], [L, n ? 0.5 : 0.655], [L + 1.2 * H, n ? 0.5 : 0.63], [D - H, n ? 0.5 : 0.64], [D, n ? 0.5 : 0.36], [D + 0.6 * H, n ? 0.5 : 0.37], [D + 1.4 * H, n ? 0.5 : 0.4], [M, 0.5], [N - 0.9 * H, 0.5], [N - 0.1 * H, n ? 0.5 : 0.655], [E - 0.9 * H, n ? 0.5 : 0.655], [E, 0.5]],
    cy: [[0, (0.615 * stage.low) / H], [L, n ? 0.36 : 0.41], [L + 0.21 * H, n ? 0.36 : 0.47], [L + 0.45 * H, n ? 0.36 : 0.43], [L + 0.8 * H, n ? 0.36 : 0.43], [L + 1.3 * H, n ? 0.38 : 0.57], [P - 0.6 * H, n ? 0.38 : 0.57], [P + 0.2 * H, n ? 0.38 : 0.51], [D - H, n ? 0.36 : 0.5], [D, n ? 0.4 : 0.51], [D + 1.4 * H, n ? 0.4 : 0.53], [M, n ? m(0.48, 0.488) : 0.63], [N - 0.9 * H, n ? m(0.48, 0.488) : 0.63], [N - 0.1 * H, n ? m(0.36, 0.43) : 0.62], [E - 0.9 * H, n ? m(0.36, 0.43) : 0.62], [E, 0.4]],
    pitch: [[0.04 * H, -90], [L * 0.82, 0, smoother], [L + 0.8 * H, 0], [L + 1.3 * H, -78, smoother], [P - 0.6 * H, -78], [P + 0.1 * H, -90], [D - 0.95 * H, -90], [D - 0.35 * H, -24]],
    roll: [[L + 0.02 * H, 0], [L + 0.4 * H, -90, smoother], [L + 0.68 * H, -90], [L + 1.12 * H, 0, smoother]],
    fy: [[0, 0], [L + 0.8 * H, 0], [L + 1.3 * H, -0.03], [P - 0.5 * H, -0.03], [P + 0.2 * H, -0.05], [D - 0.95 * H, -0.05], [D - 0.35 * H, 0.05]],
    sit: [[L * 0.3, 0], [L * 0.8, 1], [D - 0.95 * H, 1], [D - 0.4 * H, 0]],
    over: [[L + 0.8 * H, 0.008], [L + 1.3 * H, 0.02], [P - 0.6 * H, 0.02], [P + 0.2 * H, 0.03]],
    near: [[D - 0.7 * H, 0], [D + 0.12 * H, 1]],
    gap: [[D + 0.18 * H, 1], [D + 0.72 * H, 0, magnet]],
    kit: [[D - 0.85 * H, 0], [D - 0.15 * H, 1]],
    fold: [[D - 0.55 * H, 0], [D + 0.4 * H, 1, (t) => clamp(t)], [E - 0.8 * H, 1], [E - 0.08 * H, 0, (t) => clamp(t)]],
    home: [[M - 0.75 * H, 0], [M - 0.52 * H, 1]],
    open: [[M - 0.46 * H, 0], [M - 0.14 * H, 1, smoother], [N - 0.78 * H, 1], [N - 0.54 * H, 0, smoother], [N - 0.48 * H, 0], [N - 0.18 * H, 1, smoother]],
    ui: [[M + 0.3 * H, 1], [M + 0.62 * H, 0], [M + (END - 0.25) * H, 0], [M + (END + 0.02) * H, 1]],
    flat: [[E - 0.86 * H, 0], [E - 0.55 * H, 1]],
    pen: [[D + 0.72 * H, 0], [D + 1.25 * H, 1, magnet]],
    dark: [[L * 0.34, 0], [L * 0.86, 1], [N - 0.78 * H, 1], [N - 0.3 * H, 0]],
    dim: [[L * 0.4, 1], [L * 0.95, 0.6], [L + 1.2 * H, 0.4], [P - 0.3 * H, 0.4], [P + 0.2 * H, 0.3], [P + 2.1 * H, 0.3], [D - 0.2 * H, 1], [D + 0.6 * H, 1], [D + 1.3 * H, 0.6], [M, 0.17], [N - 0.78 * H, 0.17], [N - 0.3 * H, 1]],
    glow: [[D, 0], [D + 0.7 * H, 0.4], [M, 0.85], [N - 0.8 * H, 0.85], [N - 0.4 * H, 0]],
    keys: [[D + 0.9 * H, 0], [M - 0.2 * H, 1], [N - 0.85 * H, 1], [N - 0.5 * H, 0]],
    aur: [[L + 1.05 * H, 0], [L + 1.5 * H, 1], [P - 0.25 * H, 1], [P + 0.35 * H, 0.42], [D - 1.2 * H, 0.42], [D - 0.72 * H, 0]],
    fly: [[P - 0.75 * H, 0], [P - 0.08 * H, 1, (t) => t]],
    draw: [[P + 0.02 * H, 0], [P + 1.62 * H, 1, (t) => t], [P + 2.2 * H, 2, (t) => t]],
    off: [[P + 1.66 * H, 0], [P + 2.5 * H, 1, (t) => t * t * (1.6 - 0.6 * t)]],
    wet: [[L * 0.8, 0], [L, 1], [D + 1.45 * H, 1], [M - 0.25 * H, 0]],
    ring: [[D - 0.31 * H, 0], [D + 0.45 * H, 1, (t) => t]],
    veil: [[M - 0.85 * H, 0], [M - 0.1 * H, 1], [N - 0.9 * H, 1], [N - 0.55 * H, 0]],
  });
  if (intro) {
    // OLED의 줄무늬가 같은 방향으로 솟도록 가로 화면을 유지한 채 눕힌다.
    const glide = (key, start, from, to) => {
      const later = tr[key].filter(([t]) => t > L + 1.3 * H);
      tr[key] = [[L + start * H, from], [L + 1.3 * H, to, smoother], ...later];
    };
    tr.roll = [[L, 0]];
    glide('d', 0, n ? fit(BODY.w, .92) : fit(BODY.w, .52, BODY.h, .56), n ? fit(.34, .94) : fit(.34, .6, .2, .7));
    glide('cy', 0, n ? .36 : .41, n ? .38 : .57);
    glide('pitch', .12, 0, -78);
    glide('az', .2, 0, -28);
    glide('el', .2, 0, 15);
    tr.aur[0][0] = L + .6 * H;
  }
  sketch.plan(AWAY, n);
}

/* ---------- 움직이는 값 ---------- */
let set;
let aurora;
let sketch;
let veil;
let cups;
let floor;
let wet;
let screen;
let gig;
let haze;
let bulb;
const spin = new Spring(0, 60, 12);     // 손으로 돌린 각도
const tip = new Spring(0, 60, 12);
const thud = new Spring(0, 220, 14);    // 자석이 붙는 순간의 떨림
const turned = new Spring(0, 90, 17);   // 화면 속 그림이 도는 정도
const disc = new Spring(0.878, 130, 17); // 앨범 표지의 크기. 멈추면 한 걸음 물러납니다
const sway = new Spring(1, 5, 4.4);      // 허공에 긋는 장면에서 카메라가 좌우로 도는 정도. 손이 긋는 동안은 멈춥니다
const cross = new Cross(stage, { come: intro ? 1.3 : 2.1, go: 0.95 }); // 선에서 열리고, 떠날 때는 맥의 틈에서 새는 빛 한 줄이 됩니다
const scroll = new Spring(scrollY, 260, 32);
const lamp = [new T.Color('#7fb4ff'), new T.Color('#ffffff'), new T.Color('#ffffff')]; // 무대에 오른 곡의 빛깔 셋
const swap = { from: 0, k: 1 };          // 곡을 고르면 앞 곡의 빛깔 위로 새 빛깔이 번집니다
let stay = 0;                            // 무대에 오른 곡과 나오는 노래가 다른 채로 지난 때
const ripples = [];
let time = 0;
const lit = document.documentElement.classList.contains('from-light'); // 성능 페이지의 마지막 장면에서 이어서 열렸습니다. 불은 이미 꺼져 있습니다
let water = lit ? 0 : 1;                 // 그때는 바닥의 물이 열린 다음에 차오릅니다
const watch = new Watch();
let scene = 'line';
let snapped = [0, 0];
const open1 = new T.Matrix4();           // 다 펼친 자판에 iPad가 붙는 자리

const mA = new T.Matrix4();
const mB = new T.Matrix4();
const mC = new T.Matrix4();
const e1 = new T.Euler(0, 0, 0, 'YXZ');
const [pA, pB, sA] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const [qA, qB, qC] = [new T.Quaternion(), new T.Quaternion(), new T.Quaternion()];
const ONE = new T.Vector3(1, 1, 1);
const JADE = new T.Color('#2fe07a');
/* 탑이 솟는 저녁의 방. 흰 방이 에메랄드빛으로 물들었다가 꺼집니다: [어두워진 정도, 빛깔] */
const DUSK = [[0, 245, 245, 247], [0.2, 158, 236, 190], [0.5, 26, 142, 80], [0.8, 4, 48, 26], [1, 0, 0, 0]];
function dusk(k) {
  const i = Math.max(1, DUSK.findIndex((x) => x[0] >= k));
  const t = span(k, DUSK[i - 1][0], DUSK[i][0]);
  return [1, 2, 3].map((j) => lerp(DUSK[i - 1][j], DUSK[i][j], t));
}
const UP = new T.Vector3(0, 1, 0);
const at3 = (m, x, y, z, rx = 0, ry = 0, rz = 0) => m.compose(pA.set(x, y, z), qA.setFromEuler(e1.set(rx * RAD, ry * RAD, rz * RAD)), ONE);

/* 네 음역가 자판 맨 앞줄에 낮은 음부터 나란히 서서 물결을 내보냅니다. 멀리 있는 글쇠일수록 조금 늦게 듣습니다 */
function level(x, z, i) {
  let v = 0;
  if (voices.level) {
    for (let k = 0; k < 4; k++) {
      const far = Math.abs(x - k / 3);
      if (far < 0.5) v += Math.exp(-((far / 0.23) ** 2)) * voices.at(k, z * 0.3 + far * 0.34);
    }
    v = smooth(span(v * (1 - z * 0.18), 0.2, 1));
  }
  v += (1 - voices.level) * (0.3 + 0.16 * Math.sin(x * 7 - time * 1.1 + z * 2.4));
  if (at.show > 0) v = lerp(v, Math.max(v * 0.8, 0.95 * gig.wave(KEYS[i][1], KEYS[i][2], at.u)), at.show); // 카메라가 나는 동안에는 스크롤이 물결을 밀어 보냅니다
  for (const r of ripples) {
    const age = time - r.t;
    const far = Math.hypot(KEYS[i][1] - r.x, KEYS[i][2] - r.z);
    v += Math.exp(-age * 2.4) * Math.exp(-(((far - age * 0.3) / 0.016) ** 2)) * 1.2;
  }
  return Math.min(1.25, v) * at.keys;
}

/** 모서리가 둥근 판을 돌렸을 때, 한가운데에서 가장 낮은 점까지의 높이 */
const under = (e) => (BODY.w / 2 - CORNER) * Math.abs(e[1]) + (BODY.h / 2 - CORNER) * Math.abs(e[5]) + (BODY.d / 2) * Math.abs(e[9]) + CORNER * Math.hypot(e[1], e[5]);

/* ---------- 매 프레임 ---------- */
function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, L, P, D, M, N, E, fit } = at;
  if (!calm) time += dt;
  disc.to = song.playing ? 1 : 0.878;
  for (const x of [spin, tip, thud, turned, disc, sway]) x.step(dt);
  if (intro && raw > 40 && cross.in < 1) cross.settle();
  cross.step(dt);
  if (intro) {
    // #light로 바로 오면 소수점이 있는 장면의 시작과 브라우저의 스크롤 값이 한 픽셀 안에서 다르다.
    const before = s < L - 1;
    if (intro.active !== before) {
      film.visible = !before;
      intro.toggle(before);
      at.fresh = true;
      if (before) {
        enter('line');
        spin.jump(0);
        tip.jump(0);
        hand = null;
        show.classList.remove('is-turning', 'is-lit');
        lampCopy.style.opacity = at.brightness = 0;
      }
    }
    if (before) return intro.draw(s / H, calm);
    const brightness = calm ? 1 : smooth(span(s, L, L + .25 * H));
    if (brightness !== at.brightness) lampCopy.style.opacity = at.brightness = brightness;
  }
  const wink = Math.sin(Math.PI * smooth(cross.in));       // 선이 iPad로 열려 화면을 보였다가 다시 선이 됩니다
  const go = smoother(span(cross.out, 0, 0.8));             // 떠나며 다음 페이지의 자리로 내려가는 정도
  const night = smooth(span(cross.out, 0.1, 0.7)) * !cross.day; // 그동안 꺼지는 방의 불. 흰 방으로 이어질 때는 켜 둡니다
  if (cross.in < 1) cross.show(1 - smooth(span(cross.in, 0.03, 0.12)));
  voices.step(dt);
  needles((i) => voices.at(i));

  // 장면
  const now = s < L - H * 0.3 ? 'line' : s < P - H * 0.42 ? 'lamp' : s < D - H * 0.72 ? 'draw' : s < M - H * 0.62 ? 'dock' : s < N - H * 0.6 ? 'music' : s < E - H * 0.8 ? 'num' : 'end';
  if (now !== scene) enter(now);

  // 방의 불
  // Numbers 장면이 시작된 뒤 지난 때. 움직임을 줄인 화면에서는 표를 다 채우면 곧바로 99잔이 쌓여 있습니다
  const m = (s - N) / H;
  const n = !calm ? m : m < 1.1 ? lerp(0.5, 1.97, span(m, 0.05, 1)) : s < E - 0.9 * H ? TOP : TOP + 0.5;
  cups.calm = calm;
  const late = calm ? 0 : cups.night(n);                    // 탑이 솟는 동안에는 밤이 됩니다
  const dark = Math.max(read('dark', s), night, late);
  const c = dark > 0.999 ? '#000' : `rgb(${(late > 0 ? dusk(dark) : [245, 245, 247].map((v) => v * (1 - dark) ** 1.6)).map(Math.round).join()})`;
  if (c !== room.__c) room.style.background = room.__c = c;
  ink(dark > 0.3);
  tint(dark > 0.5 ? '#000' : '');
  show.classList.toggle('is-lit', dark < 0.3);

  // 자판 덮개와 iPad
  const fold = read('fold', s);
  set.fold(fold);
  const kit = read('kit', s);
  set.kit.visible = kit > 0;
  set.kit.position.set(0, -0.34 * (1 - smoother(kit)), 0);
  set.kit.rotation.x = -thud.v * 0.8 * RAD;
  const gap = read('gap', s);
  const dock = gap > 0 ? open1 : set.dockPad(mA);
  const join = read('near', s);
  const roll = read('roll', s);
  const free = 1 - join;
  let lift = 0;
  if (free > 0) {
    const bob = calm ? 0 : Math.sin(time * 0.9) * (1 - span(s, 0, H * 0.4));
    at3(mB, 0, 0, 0, 0, spin.v, 0).multiply(at3(mC, 0, 0, 0, read('pitch', s) + tip.v + 27 * wink, 0, 0)).multiply(at3(mC, 0, 0, 0, 0, 0, roll + bob * 0.25));
    // 바닥이 젖어 있는 동안에는 가장 낮은 모서리가 바닥에서 일정하게 떠 있습니다. 돌리면 모서리로 딛고 넘어가듯 오르내립니다
    const y = P0 + read('fy', s);
    lift = read('sit', s) * (FLOOR + read('over', s) + under(mB.elements) - y);
    mB.elements[13] = y + lift + bob * 0.0016;
  }
  mC.copy(dock).multiply(at3(set.pad.matrix, 0, 0.05 * gap, 0.2 * gap, -9 * gap, 0, 0));
  if (free > 0) {
    mB.decompose(pA, qA, sA);
    mC.decompose(pB, qB, sA);
    set.pad.matrix.compose(pA.lerp(pB, join), qA.slerp(qB, join), ONE);
  } else set.pad.matrix.copy(mC);
  const pen = read('pen', s);
  set.pencil.visible = pen > 0;
  sway.to = sketch.drawing || sketch.held.to ? 0 : 1;
  if (pen > 0) set.pencil.matrix.copy(set.pad.matrix).multiply(at3(mC, 0.2 * (1 - pen), 0.075 * (1 - pen), 0.06 * (1 - pen), 0, -20 * (1 - pen), -24 * (1 - pen))).multiply(set.pen0);
  // 붙는 순간
  const hit = [gap < 0.004 && join === 1 ? 1 : 0, pen > 0.996 ? 1 : 0];
  if (hit[0] > snapped[0] && !calm) thud.s += 26;
  if (hit[1] > snapped[1] && !calm) thud.s += 9;
  snapped = hit;
  turned.to = roll < -45 ? 1 : 0;
  if (calm) turned.jump(turned.to);

  // 카메라
  const docked = join === 1;
  const drift = calm ? 0 : 7 * Math.sin(time * 0.42) * sway.v * span(s, P - 0.3 * H, P + 0.3 * H) * (1 - span(s, P + 1.6 * H, P + 2.1 * H));
  const az = (read('az', s) + drift - (docked ? spin.v : 0)) * RAD;
  const el = clamp(read('el', s) + (docked ? tip.v : 0), -8, 74) * RAD;
  // 다음도 iPad면 옆모습 그대로 물러나며 다음 선의 너비가 됩니다
  const d = lerp(read('d', s) + 0.14 * wink, (0.2816 * H) / (2 * Math.tan((FOV * RAD) / 2) * (cross.goal?.w || 1)), cross.day ? go : 0);
  stage.canvas.style.opacity = cross.day && cross.out > 0.6 ? 1 - smooth(span(cross.out, 0.6, 0.9)) : '';
  const v = stage.view;
  Object.assign(v, { tx: 0, ty: lerp(read('ty', s) + lift, SLIT, cross.day ? 0 : go), tz: read('tz', s), q: null, near: 0.02, fov: FOV });
  Object.assign(v, { x: v.tx + d * Math.sin(az) * Math.cos(el), y: v.ty + d * Math.sin(el), z: v.tz + d * Math.cos(az) * Math.cos(el) });
  v.sx = (read('cx', s) - 0.5) * stage.w;
  v.sy = (read('cy', s) - 0.5) * H - Math.max(0, raw - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
  if (go > 0) { const y = v.sy; v.sy = lerp(y, cross.goal.y - stage.h / 2, go); cross.show(smooth(span(cross.out, 0.24, 0.8)), v.sy - cross.goal.y + stage.h / 2); }
  // 음악 장면의 카메라: 자판 위를 낮게 날다가 돌아옵니다
  const u = at.u = (s - M) / H;
  const fly = at.show = calm ? 0 : gig.dive(u);
  if (fly > 0) {
    const asp = stage.w / stage.h;
    const [x, y, z, tx, ty, tz, tilt, fov] = gig.view(u, asp);
    const open = Math.tan((fov * RAD) / 2) * (asp < 1 ? Math.min(1.45, asp ** -0.5) : 1);     // 세로로 긴 화면에서는 더 넓게 봅니다
    pA.set(x, y, z);
    pB.set(tx, ty, tz);
    qC.setFromRotationMatrix(mC.lookAt(pA, pB, UP)).multiply(qA.setFromAxisAngle(sA.set(0, 0, 1), tilt * RAD));
    stage.rush(fly, pB, qC, 2 * pA.distanceTo(pB) * open * asp, (2 * Math.atan(open)) / RAD, KEY_TOP + 0.01);
  }
  // Numbers 장면의 카메라: 표에서 그래프로, 그래프에서 탑의 꼭대기로
  const climb = calm ? 0 : cups.dive(n);
  if (climb > 0) {
    const asp = stage.w / stage.h;
    const shot = cups.view(n);
    const open = Math.tan((shot.fov * RAD) / 2) * (asp < 1 ? Math.min(1.45, asp ** -0.5) : 1);
    set.pad.matrix.decompose(pB, qB, sA);
    pA.copy(shot.at).applyMatrix4(set.pad.matrix);
    qC.copy(qB).multiply(shot.q);
    pB.set(0, 0, -shot.far).applyQuaternion(qC).add(pA);
    stage.rush(climb, pB, qC, 2 * shot.far * open * asp, (2 * Math.atan(open)) / RAD, KEY_TOP + 0.01);
  }
  nav.classList.toggle('is-away', fly > 0.35 || climb > 0.35);

  for (const p of at.pins) {
    const o = (1 - smooth(span(s, p.end, p.end + 0.2 * H))) * (p.from ? smooth(span(s, p.from, p.from + 0.2 * H)) : 1);
    if (o === p.v) continue;
    p.el.style.opacity = p.v = o;
    p.el.style.visibility = o ? '' : 'hidden';
  }

  // 빛
  const aur = read('aur', s);
  aurora.u.uOn.value = aur;
  aurora.u.uT.value = calm ? 0 : time;
  const dim = at.dim = read('dim', s) * (1 - 0.985 * night) * (1 - 0.86 * late);
  const glow = read('glow', s);
  const keys = read('keys', s);
  at.keys = Math.max(keys, 0.75 * late);
  // 무대에 오른 곡. 스크롤이 넘기거나, 곡을 고르면 그 곡부터 다시 셉니다
  const [turn, spread] = calm ? [0, 0] : gig.turn(u);
  let [a, b, k] = [gig.list[turn], gig.list[turn + 1], spread];
  if (swap.k < 1) {
    swap.k = turn || spread || calm ? 1 : Math.min(1, swap.k + dt / 0.9);
    if (swap.k < 1) [a, b, k] = [swap.from, gig.list[0], smooth(swap.k)];
  }
  at.on = k > 0.5 ? b : a;
  const due = SONGS[swap.k < 1 ? gig.list[0] : at.on];
  if (due === song.track) stay = 0; else if (!song.playing) song.track = due; else if ((stay += dt) > 0.3) song.play(due); // 스크롤이 지나쳐 가는 곡은 틀지 않습니다
  const [ta, tb] = [screen.tones[a], screen.tones[b]];
  lamp.forEach((x, i) => x.lerpColors(ta[i + 1], tb[i + 1], smooth(k)));
  screen.song(a, b, k);
  screen.play(dt, song, voices, calm);
  screen.set({ home: read('home', s), open: read('open', s), app: s < N - 0.51 * H ? 'music' : 'sheet', ui: calm ? 1 : read('ui', s) });
  screen.table(cups.fill(n), cups.big(n));
  gig.set(calm ? 0 : u, disc.v, lamp);
  screen.art(disc.v, gig.mesh.visible ? 0 : 1, u * 560 + screen.time * 16);
  if (scene === 'num') set.hue([JADE, JADE]); else set.hue([ta[1], ta[2]], [tb[1], tb[2]], k > 0 ? k * 0.25 : -1);
  bulb.intensity = 0.8 * (1 - fly);                            // 무대에서는 방의 등을 끕니다. 화면에 흰 점으로 비칩니다
  set.room(dim, Math.max(glow * (0.7 + 0.5 * voices.level * voices.at(1)) * (1 + 0.6 * fly), 1.1 * late), scene === 'music' ? lamp[0] : scene === 'num' ? 0xb9ffd2 : 0x8fb6e8);
  const inks = sketch.step(dt, calm ? 0 : time, v, { fly: read('fly', s), draw: read('draw', s), off: read('off', s) });
  while (ripples.length && time - ripples[0].t > 2.2) ripples.shift();
  set.spark = Math.max(keys * 1.2, climb * 0.8);
  set.dance(at.keys > 0 ? level : null, Math.max(voices.level, 0.8 * fly));
  set.show(turned.v, false, lerp(1, 0.5, dark));
  const fu = floor.userData.u;
  floor.visible = kit > 0.9 && night < 1;
  fu.uShade.value = (1 - dark) * span(kit, 0.98, 1);
  // 붙는 장면에서는 배경화면의 빛이, 음악 장면에서는 자판 불빛이 책상에 번집니다
  fu.uGlow.value = dark * (1 - night) * lerp(0.34 * smooth(span(s, D - H * 0.2, D + H * 0.7)), 0.4 + 0.8 * voices.level * (voices.at(0) + voices.at(2)), keys);
  fu.uA.value.set('#ff8a2a').lerp(lamp[0], keys);
  fu.uB.value.set('#38c4ff').lerp(lamp[1], keys);
  fu.uFall.value = lerp(17, 7, late);
  if (late > 0) { fu.uGlow.value = late * (1 - night) * 1.5; fu.uA.value.copy(JADE); fu.uB.value.copy(JADE); }

  if (water < 1) water = calm ? 1 : Math.min(1, water + dt / 1.4);
  at.wet = read('wet', s) * (intro ? smooth(span(s, L, L + .4 * H)) : smooth(water));
  const ring = read('ring', s);
  wet.ring(ring > 0 ? (1 - ring) * Math.min(1, ring * 8) : 0, 0.4 * ring, fu.uA.value, fu.uB.value);
  const e = set.pad.matrix.elements;
  const half = (i) => (Math.abs(e[i]) * BODY.w + Math.abs(e[4 + i]) * BODY.h + Math.abs(e[8 + i]) * BODY.d) / 2;
  const j = smooth(join);
  wet.foot(e[12] * (1 - j), e[14] * (1 - j), lerp(half(0), 0.139, j), lerp(half(2), 0.106, j), (e[13] - under(e) - FLOOR) * (1 - j));
  const curtain = read('veil', s);
  veil.step(dt, curtain, voices.level, (i) => voices.at(i), lamp, calm);
  set.back(curtain * (0.8 + 0.6 * voices.level), lamp[0], lamp[1]);

  // 커피 블록. 스크롤이 표를 채우는 동안 그 숫자의 글쇠가 눌립니다
  cups.set(s < E - 0.1 * H ? n : -1, read('flat', s));
  const key = cups.typed(n);
  if (key !== at.key) { if (at.key) set.press(at.key, false); if (key) set.press(key, true); at.key = key; }
  const down = set.step(dt);

  // 달라진 것이 없으면 그리지 않습니다
  const moved3 = watch.moved([v.x, v.y, v.z, v.ty, v.tz, v.sx, v.sy, pen, fold, kit, dim, glow, turned.v, dark, thud.v, curtain, at.wet, cross.in, cross.out, read('home', s), read('open', s), n * +cups.group.visible, disc.v, k], set.pad.matrix.elements, set.pencil.matrix.elements);
  if (!moved3 && !down && !at.fresh && !((aur > 0 || inks) && !calm) && !(keys > 0 && !calm)) return false;
  at.fresh = false;
  set.root.updateMatrixWorld(true);
  set.update();
  return true;
}

/* ---------- 젖은 바닥에 비칠 모습 ----------
   바닥 자신과, 따로 비춰 둔 커튼과, 유리에 비친 띠는 빼고 그립니다 */
let kept;
function reflect(on, eye, gl) {
  const u = set.screen.material.userData.u;
  if (on) {
    kept = [floor.visible, veil.root.visible, haze.mesh.visible];
    u.uOn.value = 1.9;                                                  // 화면은 그림의 흰색보다 밝습니다
    aurora.render(gl, eye, set.pad.matrixWorld, [], aurora.low);
    floor.visible = veil.root.visible = haze.mesh.visible = false;
    set.room(at.dim * 0.25);                                            // 바닥을 보는 쪽에는 방의 불빛이 들지 않습니다
  } else [floor.visible, veil.root.visible, haze.mesh.visible] = kept;
  if (!on) { set.room(at.dim); u.uOn.value = 1; }
  sketch.mirrored(on);
}

/* ---------- 장면이 바뀔 때 ---------- */
function enter(now) {
  scene = now;
  spin.to = tip.to = 0;
  spin.v = ((spin.v + 180) % 360 + 360) % 360 - 180;
  show.classList.toggle('is-drawing', now === 'draw');
}

/* ---------- 자판: 진짜 자판과 3D 자판이 모두 이리로 옵니다 ---------- */
function down(code) {
  const i = set.key(code);
  if (i < 0) return;
  set.press(i, true);
  if (scene === 'music') { ripples.push({ x: KEYS[i][1], z: KEYS[i][2], t: time }); if (ripples.length > 6) ripples.shift(); }
}
const up = (code) => set.press(code, false);
addEventListener('keydown', (e) => {
  if (!set || e.isComposing || e.repeat || (scene !== 'music' && scene !== 'num')) return;
  down(e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code);
});
addEventListener('keyup', (e) => { if (set) up(e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code); });
addEventListener('blur', () => { if (set) KEYS.forEach((k, i) => set.press(i, false)); });

/* ---------- 손: 3D 자판 누르기, 끌어서 돌리기 ---------- */
let hand = null;
let moved = false;
show.addEventListener('pointerdown', (e) => {
  moved = false;
  if (intro?.active || e.button || !set || e.target.closest('a, button, input')) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, spin: spin.v, tip: tip.v, key: -1, mouse: e.pointerType === 'mouse' };
  if (scene === 'draw') { hand.draw = sketch.on; if (hand.draw && hand.mouse) e.preventDefault(); return; }
  if (scene === 'music' || scene === 'num') {
    const i = set.pickKey(stage.ray(e.clientX, e.clientY));
    if (i >= 0) {
      hand.key = i;
      const code = KEYS[i][0];
      down(code);
      if (code === 'Space' && scene === 'music') song.toggle();
      e.preventDefault();
    }
  }
});
addEventListener('pointermove', (e) => {
  if (!hand || e.pointerId !== hand.id || hand.key >= 0) return;
  const [dx, dy] = [e.clientX - hand.x, e.clientY - hand.y];
  if (!moved) {
    if (Math.hypot(dx, dy) < (hand.draw ? 4 : 7)) return;
    if (!hand.mouse && Math.abs(dy) > Math.abs(dx)) { hand = null; return; }
    moved = true;
    if (hand.draw) sketch.begin(stage.ray(hand.x, hand.y)); else show.classList.add('is-turning');
  }
  if (hand.draw) { sketch.move(stage.ray(e.clientX, e.clientY), e.pointerType === 'pen' ? e.pressure : 0); return; }
  const free = scene === 'line' || scene === 'lamp' || scene === 'dock';
  const soft = (x, m) => m * Math.tanh(x / m);
  spin.v = spin.to = hand.spin + (free ? dx * 0.42 : soft(dx * 0.2, 62));
  if (hand.mouse) tip.v = tip.to = hand.tip + soft(dy * (free ? 0.22 : 0.1), free ? 50 : 22);
  spin.s = tip.s = 0;
});
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  if (hand.key >= 0) up(hand.key);
  if (hand.draw) sketch.end();
  if (moved) {
    spin.v = ((spin.v + 180) % 360 + 360) % 360 - 180;
    spin.to = tip.to = 0;
    unclick(show);
    setTimeout(() => { moved = false; }, 60);
  }
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* ---------- 단추 ---------- */
const play = $('#play');
play.addEventListener('click', () => song.toggle());
const picks = [...document.querySelectorAll('.songs-pick button')];
for (const b of picks) {
  const { track } = b.dataset;
  chip(Kit.data.TRACKS[track].album, 12 / 64).then((src) => { $('img', b).src = src; });
  b.addEventListener('click', () => {
    if (song.track === track) { song.toggle(); return; }
    const i = SONGS.indexOf(track);
    Object.assign(swap, { from: at.on, k: 0 });
    gig.list = SONGS.map((_, n) => (i + n) % SONGS.length); // 고른 곡이 먼저 오르고, 나머지가 차례로 뒤를 잇습니다
    song.play(track);
  });
}
show.addEventListener('app-play', (e) => {
  const { playing, track } = e.detail;
  $('span', play).textContent = playing ? '멈추기' : '노래 틀기';
  $('path', play).setAttribute('d', playing ? 'M3 1h2.6v12H3zM8.4 1H11v12H8.4z' : 'M2.5 1.2v11.6a.8.8 0 0 0 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8a.8.8 0 0 0-1.2.7z');
  for (const b of picks) { b.classList.toggle('is-on', playing && b.dataset.track === track); b.setAttribute('aria-pressed', playing && b.dataset.track === track); }
});

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => { RES.value.set(w, h); if (aurora) { aurora.size(w, h); wet.size(w, h); haze.size(w, h); } };
watchLayout(stage, at, () => { if (cups) layout(); });
document.fonts.ready.then(() => { if (set) layout(); });
stage.start(async (s) => {
  const [files, digits] = [tabletFiles(), loadDigits()];
  const product = intro?.load(s, cross, files);
  screen = await loadScreen(new Prints(s));
  [set] = await Promise.all([loadTablet({ app: screen.part, files }), product]);
  for (const g of [set.pad, set.pencil]) g.matrixAutoUpdate = false;
  aurora = new Aurora(set.walls.landscape);
  sketch = new Sketch(set);
  veil = new Veil(FLOOR);
  floor = makeFloor();
  wet = new Mirror({ y: FLOOR });
  gig = new Gig(s, set, screen);
  haze = new Haze(set);
  cups = new Cups(set, await digits, screen.u.uSheet.value);
  set.pad.add(cups.group);
  // 반사의 세기를 재질마다 달리하려면 환경맵을 재질에 직접 물려야 합니다
  set.root.traverse((o) => { if (o.isMesh && o.material.envMapIntensity !== undefined && o.material.envMapIntensity !== 1) o.material.envMap = s.scene.environment; });
  bulb = new T.DirectionalLight(0xffffff, 0.8);
  bulb.position.set(-0.4, 0.85, 0.7);
  film.add(set.root, aurora.mesh, sketch.root, veil.root, floor, wet.mesh, gig.mesh, haze.mesh);
  s.scene.add(film, bulb);
  s.onrender = (gl, cam) => {
    if (intro?.active) return;
    wet.draw(gl, cam, s.scene, at.wet, (on, eye) => reflect(on, eye, gl));
    aurora.render(gl, cam, set.pad.matrixWorld);
    haze.draw(gl, cam, at.show, screen.time, gig.mesh.visible ? gig.slab : null);
    cups.look(cam);
  };
  // 따로 그리는 그림들도 보이기 전에 한 번씩 그려 둡니다
  s.onwarm = (gl, cam) => {
    aurora.u.uOn.value = 1;
    wet.draw(gl, cam, s.scene, 1, (on, eye) => reflect(on, eye, gl));
    aurora.render(gl, cam, set.pad.matrixWorld);
    haze.draw(gl, cam, 1, 0, null);
    cups.set(3);
    cups.look(cam);
    const app = (name, ui, n) => () => { screen.set({ home: 1, open: 1, app: name, ui }); screen.table(n, 0); };
    return [app('music', 1, 0), app('music', 0.5, 0), app('sheet', 1, 0), app('sheet', 1, 3), () => cups.set(1.4)];
  };
  screen.load(() => { at.fresh = true; });
  set.fold(1);
  set.dockPad(open1);
  layout();
  scroll.jump(scrollY);
  frame(0.001);
  set.root.updateMatrixWorld(true);
}).then((s) => {
  cross.start();
  if (lit) {
    const root = document.documentElement;
    history.replaceState(history.state, '', location.pathname);
    setTimeout(() => root.classList.add('is-lit'), 120);      // 3D의 첫 장이 그려진 다음에 사진을 치우고 글을 밝힙니다
    setTimeout(() => { root.classList.remove('from-light', 'is-lit'); root.style.removeProperty('--still'); }, 1200);
  }
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => {
  if (intro) { console.warn(e); stage.host.dispatchEvent(new Event('stage-lost')); }
  else { document.documentElement.classList.remove('from-light'); console.warn(e); readStory('ipad', 940, 970); }
});
Object.assign(window, { __page: { KEYS, stage, intro, scroll, song, spin, tip, at, tr, voices, cross, get set() { return set; }, get screen() { return screen; }, get gig() { return gig; }, get haze() { return haze; }, get cups() { return cups; }, get scene() { return scene; }, get aurora() { return aurora; }, get sketch() { return sketch; }, get veil() { return veil; }, get wet() { return wet; }, frame, tick(n = 1) { let on; for (let i = 0; i < n; i++) on = frame(1 / 60); stage.draw(); return on; } } });
