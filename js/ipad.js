/* =====================================================================
   iPad 페이지. 스크롤 하나가 iPad 한 벌을 일곱 장면에 데려갑니다.

     수평선 → 배경화면의 빛 → 허공에 긋기 → 자석으로 붙기 → 음악(자판이 춤춤) → Numbers(막대가 자람) → 덮으면 다시 수평선

   움직이는 값마다 [스크롤 위치, 값] 표가 하나씩 있고, 프레임마다 그 사이를 읽습니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced, wait } from './stage.js';
import { RES } from './fleet.js';
import { loadTablet, makeFloor, FLOOR, PAD, PT, BODY, KEYS } from './tablet.js';
import { Mirror } from './mirror.js';
import { Aurora } from './aurora.js';
import { Sketch } from './sketch.js';
import { Veil } from './veil.js';
import { Bars } from './bars.js';
import { Cross } from './cross.js';
import { ink, tint, sound, flat, Voices } from './site.js';
import { Pad } from '../apps/pad.js';
import { PadMusic } from '../apps/music.js';
import { Numbers } from '../apps/numbers.js';

const $ = (q, el = document) => el.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const stage = new Stage($('#stage'));
const room = document.createElement('div');
room.className = 'room';
show.prepend(room);

/* ---------- 화면 속 앱 ---------- */
const device = document.createElement('div');
device.className = 'device';
device.innerHTML = '<div></div><button class="device__wake" type="button"></button>';
stage.back.append(device);
const wake = $('.device__wake', device);
const pad = new Pad(device.firstChild, { music: PadMusic, numbers: Numbers }, { wallpaper: 'assets/ipad/wall-landscape.webp' });
const { music, numbers } = pad.apps;
pad.el.inert = true;
pad.el.classList.add('is-asleep');
const plane = stage.plane({ el: device, w: PT.w, h: PT.h, matrix: null, rect: PAD, on: false });
pad.local = (e) => stage.local(plane, e.clientX, e.clientY);
const voices = new Voices(music);
const needles = sound(music);
music.queue = ['value', 'idol', 'kickback', 'mayonaka', 'bling', 'usseewa', 'nightdancer', 'specialz', 'newgenesis', 'gurenge', 'irisout', 'plastic'];
music.at = 0;
music.showTrack();
music.openNow('notes');

/* ---------- 치수와 스크롤 자리 ---------- */
const at = {};
const tr = {};
let narrow = false;
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const ZOOM = { music: PAD.w / 2, num: 0.17 };           // 좁은 화면에서 앱을 가까이 볼 때 화면 너비에 담을 길이. 세로로 세운 태블릿에는 거의 다 담습니다
const AWAY = 146;                                      // 허공에 다 긋고 떠날 때 카메라가 선 방향
const CORNER = 0.018;                                  // iPad 모서리의 둥근 반지름
const SLIT = -0.0027;                                   // 덮은 iPad와 자판 사이의 높이
const P0 = 0.12;                                       // 떠 있을 때 iPad 한가운데의 높이
const read = (k, s) => track(tr[k], s);
/* 자석: 천천히 다가오다 마지막에 끌려갑니다 */
const magnet = (t) => { t = clamp(t); return t * t * t * (0.35 + 0.65 * t); };

function layout() {
  const H = innerHeight;
  const zero = show.getBoundingClientRect().top;
  const [L, P, D, M, N, E] = ['.s-lamp', '.s-draw', '.s-dock', '.s-music', '.s-num', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, L, P, D, M, N, E, end: show.offsetHeight - H });
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  const asp = stage.w / stage.h;
  const vh = H / stage.h;
  // 너비 w가 화면의 fw만큼, 높이 h가 fh만큼을 넘지 않는 거리
  const fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * vh * 2 * tan));
  at.fit = fit;
  const n = narrow;
  const t = n ? span(asp, 0.52, 0.74) : 0;          // 0 휴대폰 – 1 세로로 세운 태블릿
  const m = (a, b) => lerp(a, b, t);
  ZOOM.music = m(PAD.w / 2, PAD.w * 1.03);
  ZOOM.num = m(0.17, BODY.w * 1.04);
  // 좁은 화면에서는 글이 기기 위를 지나가지 않도록, 장면이 끝나면 글을 먼저 거둡니다
  for (const p of at.pins || []) p.el.style.opacity = '';
  at.pins = n ? [...document.querySelectorAll('.part:not(.s-end)')].filter((p) => $('.pin.over', p)).map((p) => ({ el: $('.pin.over', p), end: p.getBoundingClientRect().bottom - zero - H, v: 1 })) : [];
  const full = 1 - (2 * parseFloat(getComputedStyle(nav).paddingLeft)) / stage.w;   // 선은 글과 같은 여백에 맞춰 화면을 가로지릅니다
  Object.assign(tr, {
    az: [[0, 0], [L + 0.75 * H, 0], [L + 1.3 * H, -28, smoother], [P - 0.5 * H, 22], [P + 1.8 * H, AWAY, (t) => t], [D - 0.95 * H, AWAY + 8, (t) => t], [D, 218, smoother], [D + 0.6 * H, 292], [D + 1.45 * H, 345], [M, 360], [N - 0.9 * H, 360], [N - 0.1 * H, n ? 344 : 333, smoother], [E - 0.9 * H, n ? 344 : 333], [E, 360, smoother]],
    el: [[0.05 * H, 0], [L, 0], [L + 0.75 * H, 0], [L + 1.3 * H, 15], [P - 0.6 * H, 18], [P + 0.2 * H, 26], [P + 1.6 * H, 20], [D - 0.9 * H, 16], [D, 15], [D + 1.4 * H, 14], [M, n ? 33 : 27], [N - 0.9 * H, n ? 33 : 27], [N - 0.1 * H, n ? 30 : 25], [E - 0.9 * H, n ? 30 : 25], [E - 0.05 * H, 0, smoother]],
    d: [[0, fit(BODY.w, full) + BODY.h / 2], [L * 0.86, n ? fit(BODY.w, 0.92) : fit(BODY.w, 0.52, BODY.h, 0.56)], [L + 0.02 * H, n ? fit(BODY.w, 0.92) : fit(BODY.w, 0.52, BODY.h, 0.56)], [L + 0.21 * H, n ? fit(0.34, 0.98) : fit(0.34, 0.6, 0.34, 0.8)], [L + 0.45 * H, n ? fit(BODY.h, 0.66) : fit(BODY.h, 0.4, BODY.w, 0.66)], [L + 0.85 * H, n ? fit(0.36, 0.96) : fit(0.35, 0.6, 0.35, 0.92)], [L + 1.25 * H, n ? fit(0.34, 0.94) : fit(0.34, 0.6, 0.2, 0.7)], [P - 0.6 * H, n ? fit(0.34, 0.94) : fit(0.34, 0.6, 0.2, 0.7)], [P + 0.3 * H, n ? fit(0.32, 0.94) : fit(0.32, 0.6, 0.29, 0.86)], [P + 1.5 * H, n ? fit(0.36, 0.94) : fit(0.35, 0.6, 0.38, 0.88)], [D - H, n ? fit(0.36, 0.94) : fit(0.35, 0.6, 0.36, 0.86)],
      [D, n ? fit(0.42, 0.94) : fit(0.38, 0.56, 0.4, 0.8)], [D + 0.7 * H, n ? fit(0.42, 0.94) : fit(0.38, 0.58, 0.38, 0.8)], [D + 1.45 * H, n ? fit(0.37, 0.96) : fit(0.36, 0.6, 0.28, 0.68)], [M, n ? fit(0.3, m(0.98, 0.79)) : fit(0.36, 0.76, 0.31, 0.72)], [N - 0.9 * H, n ? fit(0.3, m(0.98, 0.79)) : fit(0.36, 0.76, 0.31, 0.72)], [N - 0.1 * H, n ? fit(0.38, m(0.98, 0.8)) : fit(0.37, 0.64, 0.33, 0.75)], [E - 0.9 * H, n ? fit(0.38, m(0.98, 0.8)) : fit(0.37, 0.64, 0.33, 0.75)], [E, fit(BODY.w, full) + 0.1085, smoother]],
    ty: [[0, P0 - 0.0026], [L * 0.8, P0], [P - 0.6 * H, P0], [P + 0.3 * H, 0.13], [P + 1.5 * H, 0.185], [D - H, 0.18], [D, 0.12], [D + 0.6 * H, 0.115], [D + 1.2 * H, 0.075], [M - 0.2 * H, 0.066], [E - 0.9 * H, 0.066], [E, 0]],
    tz: [[D - H, 0], [D, -0.075], [D + 1.4 * H, -0.06], [M, -0.045], [E - 0.9 * H, -0.05], [E, 0]],
    cx: [[0, 0.5], [L, n ? 0.5 : 0.655], [L + 1.2 * H, n ? 0.5 : 0.63], [D - H, n ? 0.5 : 0.64], [D, n ? 0.5 : 0.36], [D + 0.6 * H, n ? 0.5 : 0.37], [D + 1.4 * H, n ? 0.5 : 0.4], [M, 0.5], [N - 0.9 * H, 0.5], [N - 0.1 * H, n ? 0.5 : 0.655], [E - 0.9 * H, n ? 0.5 : 0.655], [E, 0.5]],
    cy: [[0, 0.615], [L, n ? 0.36 : 0.41], [L + 0.21 * H, n ? 0.36 : 0.47], [L + 0.45 * H, n ? 0.36 : 0.43], [L + 0.8 * H, n ? 0.36 : 0.43], [L + 1.3 * H, n ? 0.38 : 0.57], [P - 0.6 * H, n ? 0.38 : 0.57], [P + 0.2 * H, n ? 0.38 : 0.51], [D - H, n ? 0.36 : 0.5], [D, n ? 0.4 : 0.51], [D + 1.4 * H, n ? 0.4 : 0.53], [M, n ? m(0.48, 0.488) : 0.63], [N - 0.9 * H, n ? m(0.48, 0.488) : 0.63], [N - 0.1 * H, n ? m(0.36, 0.43) : 0.62], [E - 0.9 * H, n ? m(0.36, 0.43) : 0.62], [E, 0.4]],
    pitch: [[0.04 * H, -90], [L * 0.82, 0, smoother], [L + 0.8 * H, 0], [L + 1.3 * H, -78, smoother], [P - 0.6 * H, -78], [P + 0.1 * H, -90], [D - 0.95 * H, -90], [D - 0.35 * H, -24]],
    roll: [[L + 0.02 * H, 0], [L + 0.4 * H, -90, smoother], [L + 0.68 * H, -90], [L + 1.12 * H, 0, smoother]],
    fy: [[0, 0], [L + 0.8 * H, 0], [L + 1.3 * H, -0.03], [P - 0.5 * H, -0.03], [P + 0.2 * H, -0.05], [D - 0.95 * H, -0.05], [D - 0.35 * H, 0.05]],
    sit: [[L * 0.3, 0], [L * 0.8, 1], [D - 0.95 * H, 1], [D - 0.4 * H, 0]],
    over: [[L + 0.8 * H, 0.008], [L + 1.3 * H, 0.02], [P - 0.6 * H, 0.02], [P + 0.2 * H, 0.03]],
    near: [[D - 0.7 * H, 0], [D + 0.12 * H, 1]],
    gap: [[D + 0.18 * H, 1], [D + 0.72 * H, 0, magnet]],
    kit: [[D - 0.85 * H, 0], [D - 0.15 * H, 1]],
    fold: [[D - 0.55 * H, 0], [D + 0.4 * H, 1, (t) => clamp(t)], [E - 0.8 * H, 1], [E - 0.08 * H, 0, (t) => clamp(t)]],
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
  sketch.plan(AWAY, n);
}

/* ---------- 움직이는 값 ---------- */
let set;
let aurora;
let sketch;
let veil;
let bars;
let floor;
let wet;
const spin = new Spring(0, 60, 12);     // 손으로 돌린 각도
const tip = new Spring(0, 60, 12);
const near = new Spring(0, 52, 15);     // 앱 가까이
const thud = new Spring(0, 220, 14);    // 자석이 붙는 순간의 떨림
const back = new Spring(0, 40, 13);     // 막대가 높이 솟으면 한 걸음 물러섭니다
const turned = new Spring(0, 90, 17);   // 화면 속 그림이 도는 정도
const pan = new Spring(0, 90, 18);      // 좁은 화면에서 앱을 옆으로 민 거리 (px)
const sway = new Spring(1, 5, 4.4);      // 허공에 긋는 장면에서 카메라가 좌우로 도는 정도. 손이 긋는 동안은 멈춥니다
const cross = new Cross(stage, { come: 2.1, go: 0.95 }); // 선에서 열리고, 떠날 때는 맥의 틈에서 새는 빛 한 줄이 됩니다
const scroll = new Spring(scrollY, 260, 32);
const lamp = [new T.Color('#7fb4ff'), new T.Color('#ffffff'), new T.Color('#ffffff')];
const goal = lamp.map(() => new T.Color());
const tone = new T.Color();
const ripples = [];
let time = 0;
const watch = new Watch();
let still = 0;
const CHROMIUM = !!navigator.userAgentData; // 움직이는 동안 흐림을 꺼 두어야 하는 쪽
let scene = 'line';
let snapped = [0, 0];
let linger = 0;                          // 앱을 닫는 동안은 화면을 켜 둡니다
const open1 = new T.Matrix4();           // 다 펼친 자판에 iPad가 붙는 자리

const mA = new T.Matrix4();
const mB = new T.Matrix4();
const mC = new T.Matrix4();
const e1 = new T.Euler(0, 0, 0, 'YXZ');
const [pA, pB, sA] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
const [qA, qB] = [new T.Quaternion(), new T.Quaternion()];
const ONE = new T.Vector3(1, 1, 1);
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
  for (const r of ripples) {
    const age = time - r.t;
    const far = Math.hypot(KEYS[i][1] - r.x, KEYS[i][2] - r.z);
    v += Math.exp(-age * 2.4) * Math.exp(-(((far - age * 0.3) / 0.016) ** 2)) * 1.2;
  }
  return Math.min(1.25, v) * read('keys', at.s);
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
  for (const x of [spin, tip, near, thud, back, turned, pan, sway]) x.step(dt);
  cross.step(dt);
  const wink = Math.sin(Math.PI * smooth(cross.in));       // 선이 iPad로 열려 화면을 보였다가 다시 선이 됩니다
  const go = smoother(span(cross.out, 0, 0.8));             // 떠나며 다음 페이지의 자리로 내려가는 정도
  const night = smooth(span(cross.out, 0.1, 0.7));          // 그동안 꺼지는 방의 불
  if (cross.in < 1) cross.show(1 - smooth(span(cross.in, 0.03, 0.12)));
  voices.step(dt);
  needles((i) => voices.at(i));

  // 장면
  const now = s < L - H * 0.3 ? 'line' : s < P - H * 0.42 ? 'lamp' : s < D - H * 0.72 ? 'draw' : s < M - H * 0.62 ? 'dock' : s < N - H * 0.6 ? 'music' : s < E - H * 0.8 ? 'num' : 'end';
  if (now !== scene) enter(now);
  if (awake && ((scene !== 'music' && scene !== 'num') || Math.abs(raw - woke) > H * 0.16)) setAwake(false);

  // 방의 불
  const dark = Math.max(read('dark', s), night);
  const c = dark > 0.999 ? '#000' : `rgb(${[245, 245, 247].map((v) => Math.round(v * (1 - dark) ** 1.6)).join()})`;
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
  const n = smooth(near.v);
  const face = scene === 'num'
    ? { az: 360, el: narrow ? 42 : 39, d: narrow ? fit(ZOOM.num, 1) : fit(BODY.w, 0.8, 0.3, 0.97), ty: narrow ? 0.05 : 0.074, tz: narrow ? -0.06 : -0.078, cx: 0.5, cy: narrow ? 0.575 : 0.535 }
    : { az: 360, el: 30, d: narrow ? fit(ZOOM.music, 1) : fit(PAD.w, 0.985, PAD.h, 0.9), ty: 0.1087, tz: -0.1324, cx: 0.5, cy: narrow ? 0.5 : 0.527 };
  const get = (k) => (n > 0 ? lerp(read(k, s), face[k], n) : read(k, s));
  const docked = join === 1;
  const drift = calm ? 0 : 7 * Math.sin(time * 0.42) * sway.v * span(s, P - 0.3 * H, P + 0.3 * H) * (1 - span(s, P + 1.6 * H, P + 2.1 * H));
  const az = (get('az') + drift - (docked ? spin.v : 0)) * RAD;
  const el = clamp(get('el') + (docked ? tip.v : 0), -8, 74) * RAD;
  const d = get('d') + back.v * (1 - n) + 0.14 * wink;
  const v = stage.view;
  Object.assign(v, { tx: 0, ty: lerp(get('ty') + lift, SLIT, go), tz: get('tz') });
  Object.assign(v, { x: v.tx + d * Math.sin(az) * Math.cos(el), y: v.ty + d * Math.sin(el), z: v.tz + d * Math.cos(az) * Math.cos(el) });
  v.sx = (get('cx') - 0.5) * stage.w + pan.v * n;
  v.sy = (get('cy') - 0.5) * H - (stage.h - H) / 2 - Math.max(0, raw - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
  if (go > 0) { const y = v.sy; v.sy = lerp(y, cross.goal.y - stage.h / 2, go); cross.show(smooth(span(cross.out, 0.24, 0.8)), v.sy - cross.goal.y + stage.h / 2); }

  for (const p of at.pins) {
    const o = 1 - smooth(span(s, p.end, p.end + 0.2 * H));
    if (o !== p.v) p.el.style.opacity = p.v = o;
  }

  // 빛
  const aur = read('aur', s);
  aurora.u.uOn.value = aur;
  aurora.u.uT.value = calm ? 0 : time;
  const dim = at.dim = read('dim', s) * (1 - 0.985 * night);
  const glow = read('glow', s);
  const keys = read('keys', s);
  Kit.data.ALBUMS[Kit.data.TRACKS[music.track].album].tones.slice(1).forEach((x, i) => { goal[i].set(x); lamp[i].lerp(goal[i], Math.min(1, dt * 4)); });
  set.room(dim, glow * (0.7 + 0.5 * voices.level * voices.at(1)), scene === 'music' ? lamp[0] : 0x8fb6e8);
  const inks = sketch.step(dt, calm ? 0 : time, v, { fly: read('fly', s), draw: read('draw', s), off: read('off', s) });
  while (ripples.length && time - ripples[0].t > 2.2) ripples.shift();
  set.spark = keys * 1.2;
  set.dance(keys > 0 ? level : null, lamp[0], lamp[1], voices.level);
  const live = plane.on = docked && (s > M - H * 0.62 || performance.now() < linger);
  set.show(turned.v, live, lerp(1, 0.5, dark));
  const fu = floor.userData.u;
  floor.visible = kit > 0.9 && night < 1;
  fu.uShade.value = (1 - dark) * span(kit, 0.98, 1);
  // 붙는 장면에서는 배경화면의 빛이, 음악 장면에서는 자판 불빛이 책상에 번집니다
  fu.uGlow.value = dark * (1 - night) * lerp(0.34 * smooth(span(s, D - H * 0.2, D + H * 0.7)), 0.4 + 0.8 * voices.level * (voices.at(0) + voices.at(2)), keys);
  fu.uA.value.set('#ff8a2a').lerp(lamp[0], keys);
  fu.uB.value.set('#38c4ff').lerp(lamp[1], keys);

  at.wet = read('wet', s);
  const ring = read('ring', s);
  wet.ring(ring > 0 ? (1 - ring) * Math.min(1, ring * 8) : 0, 0.4 * ring, fu.uA.value, fu.uB.value);
  const e = set.pad.matrix.elements;
  const half = (i) => (Math.abs(e[i]) * BODY.w + Math.abs(e[4 + i]) * BODY.h + Math.abs(e[8 + i]) * BODY.d) / 2;
  const j = smooth(join);
  wet.foot(e[12] * (1 - j), e[14] * (1 - j), lerp(half(0), 0.139, j), lerp(half(2), 0.106, j), (e[13] - under(e) - FLOOR) * (1 - j));
  const curtain = read('veil', s);
  veil.step(dt, curtain, voices.level, (i) => voices.at(i), lamp, calm);
  set.back(curtain * (0.8 + 0.6 * voices.level), lamp[0], lamp[1]);

  // 막대
  const deep = scene === 'num' && pad.app === 'numbers' && s > N - H * 0.22;
  if (deep !== at.deep) { at.deep = deep; numbers.el.toggleAttribute('data-deep', deep); }
  const grow = bars.step(dt, deep);
  back.to = deep ? bars.over * 1.15 : 0;
  const down = set.step(dt);

  // 달라진 것이 없으면 그리지 않습니다
  const moved3 = watch.moved([v.x, v.y, v.z, v.ty, v.tz, v.sx, v.sy, pen, fold, kit, dim, glow, turned.v, dark, thud.v, curtain, at.wet, cross.in, cross.out], set.pad.matrix.elements, set.pencil.matrix.elements);
  still = moved3 ? 0 : still + dt;
  stage.host.classList.toggle('is-moving', CHROMIUM && still < 0.12);
  if (!moved3 && !grow && !down && !((aur > 0 || inks) && !calm) && !(keys > 0 && !calm)) return false;
  set.root.updateMatrixWorld(true);
  set.update();
  return true;
}

/* ---------- 젖은 바닥에 비칠 모습 ----------
   바닥 자신과, 따로 비춰 둔 커튼과, 유리에 비친 띠는 빼고 그립니다. 화면 속 앱은 DOM이라 비칠 수 없으니 앨범의 빛깔로 대신합니다 */
const hues = new T.DataTexture(new Uint8Array(12), 3, 1);
hues.colorSpace = T.SRGBColorSpace;
hues.minFilter = hues.magFilter = T.LinearFilter;
let kept;
function swap(on, eye, gl) {
  const u = set.screen.material.userData.u;
  if (on) {
    kept = [floor.visible, veil.root.visible, u.uHole.value, u.uA.value, u.uMix.value];
    u.uOn.value = 1.9;                                                  // 화면은 그림의 흰색보다 밝습니다
    aurora.render(gl, eye, set.pad.matrixWorld, [], aurora.low);
    if (u.uHole.value) {
      lamp.forEach((c, i) => { const b = tone.copy(c).convertLinearToSRGB(); hues.image.data.set([b.r * 255, b.g * 255, b.b * 255, 255], i * 4); });
      hues.needsUpdate = true;
      [u.uHole.value, u.uA.value, u.uMix.value] = [0, hues, 0];
    }
    floor.visible = veil.root.visible = false;
    set.room(at.dim * 0.25);                                            // 바닥을 보는 쪽에는 방의 불빛이 들지 않습니다
  } else [floor.visible, veil.root.visible, u.uHole.value, u.uA.value, u.uMix.value] = kept;
  if (!on) { set.room(at.dim); u.uOn.value = 1; }
  sketch.mirrored(on);
}

/* ---------- 막대 위의 숫자 ---------- */
const tags = document.createElement('div');
tags.setAttribute('aria-hidden', 'true');
stage.front.append(tags);
function tag() {
  const on = bars.deep.v > 0.004;
  tags.hidden = !on;
  if (!on) return;
  bars.list.forEach((b, i) => {
    const t = tags.children[i] || tags.appendChild(Object.assign(document.createElement('b'), { className: 'tag' }));
    const has = b.v !== null && b.h.v > 0.001;
    t.style.opacity = has ? 1 : 0;
    if (!has) return;
    const text = String(Math.round(b.v * 100) / 100);
    if (t.textContent !== text) t.textContent = text;
    const [x, y] = stage.project(b.x, b.base + b.h.v + 0.0035, bars.deep.v, set.pad.matrixWorld);
    t.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  });
}

/* ---------- 장면이 바뀔 때 ---------- */
let opening = 0;
function enter(now) {
  const was = scene;
  scene = now;
  spin.to = tip.to = 0;
  spin.v = ((spin.v + 180) % 360 + 360) % 360 - 180;
  const app = { music: 'music', num: 'numbers', end: 'numbers' }[now] || '';
  pad.el.classList.toggle('is-asleep', !app);
  show.classList.toggle('is-drawing', now === 'draw');
  clearTimeout(opening);
  if (!app) { linger = pad.app ? performance.now() + 700 : 0; pad.home(!linger); pad.lock(true); } else if (pad.app !== app) {
    pad.lock(!pad.app);
    pad.home();
    setTimeout(() => pad.lock(false), 60);
    opening = setTimeout(() => pad.open(app, null, reduced()), was === 'dock' || was === 'end' ? 620 : 460);
  }
  wake.setAttribute('aria-label', app === 'numbers' ? 'Numbers 가까이 보기' : '음악 앱 가까이 보기');
  if (now === 'num' && !typed) start(); else if (now !== 'num') halt();
}

/* ---------- 앱 가까이 가기 ---------- */
const leave = $('#leave');
const toGrid = () => $('.tb__grid', numbers.el).focus({ preventScroll: true });
/** 좁은 화면에서 옆으로 밀 수 있는 거리 */
const reach = () => Math.max(0, (stage.w * ((scene === 'num' ? BODY.w : PAD.w) / ZOOM[scene] - 1)) / 2 + 8);
let awake = false;
let woke = 0;
function setAwake(on, x, y) {
  if (on === awake) return;
  awake = on;
  woke = scrollY;
  near.to = on ? 1 : 0;
  if (reduced()) near.jump(near.to);
  spin.to = tip.to = 0;
  pad.el.inert = !on;
  wake.hidden = on;
  leave.hidden = !on;
  show.classList.toggle('is-near', on);
  if (!on) { if (pad.el.contains(document.activeElement)) document.activeElement.blur(); return; }
  if (narrow) pan.jump(clamp((0.5 - (x == null ? 0.25 : stage.local(plane, x, y)[0] / PT.w)) * PAD.w / ZOOM[scene] * stage.w, -reach(), reach()));
  if (scene === 'num') { halt(); toGrid(); }
  if (x == null) return;
  // 켜는 데 쓴 첫 누름도 그 자리의 단추나 칸에 전합니다
  const hit = document.elementFromPoint(x, y);
  if (!hit || !pad.el.contains(hit)) return;
  const b = hit.closest('button');
  if (b) b.click(); else for (const k of ['pointerdown', 'pointerup']) hit.dispatchEvent(new PointerEvent(k, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }));
}
wake.addEventListener('click', (e) => { if (!moved) setAwake(true, e.detail ? e.clientX : null, e.clientY); });
leave.addEventListener('click', () => { setAwake(false); wake.focus({ preventScroll: true }); });
pad.el.addEventListener('pad-app', (e) => { if (awake && scene === 'num' && e.detail.app === 'numbers') toGrid(); });
numbers.el.addEventListener('click', (e) => { if (awake && e.detail) toGrid(); }); // 단추를 누른 뒤에도 글쇠는 표로 갑니다
music.el.addEventListener('click', (e) => { const b = e.detail && e.target.closest('button'); if (b) b.blur(); }); // 스페이스가 방금 누른 단추 대신 재생을 맡습니다

/* ---------- 자판: 진짜 자판, 3D 자판, 저절로 치는 손이 모두 이리로 옵니다 ---------- */
let typed = false;     // 견본을 치기 시작했는지
let half = false;      // 아직 치는 중인지
let ghost = 0;         // 저절로 치는 손의 번호. 바뀌면 멈춥니다
function down(code) {
  const i = set.key(code);
  if (i < 0) return;
  set.press(i, true);
  if (scene === 'music') { ripples.push({ x: KEYS[i][1], z: KEYS[i][2], t: time }); if (ripples.length > 6) ripples.shift(); }
}
const up = (code) => set.press(code, false);
async function type(codes, gap) {
  const id = ++ghost;
  for (const code of codes) {
    if (id !== ghost) return false;
    down(code);
    numbers.key({ code });
    await wait(gap * 0.55);
    up(code);
    await wait(gap * (0.35 + Math.random() * 0.5) + (code === 'Tab' || code === 'Enter' ? gap * 0.5 : 0));
  }
  return id === ghost;
}
async function start() {
  typed = true;
  numbers.clear();
  if (reduced()) { numbers.fill(); return; }
  half = true;
  const id = ++ghost;
  await wait(1250);
  if (id === ghost && await type(Numbers.script(), 104)) { half = false; numbers.fill(); }
}
/** 저절로 치던 손을 멈춥니다. 덜 쳤으면 나머지를 채웁니다 */
function halt() { ghost++; if (half) { half = false; KEYS.forEach((k, i) => set.press(i, false)); numbers.fill(); } }

let script = '';
addEventListener('keydown', (e) => {
  if (!set || e.isComposing) return;
  const code = e.key === 'HangulMode' ? 'Lang1' : e.code;
  const field = e.target.matches && e.target.matches('input:not([type="range"]), textarea');
  const here = scene === 'music' || scene === 'num';
  if (here && !e.repeat) down(code === 'Lang1' ? 'CapsLock' : code);
  if (here && field && code === 'Escape') e.target.blur();
  if (!here || field) return;
  const meta = e.metaKey || e.ctrlKey;
  if (code === 'Escape' && awake) {
    if (scene === 'num' ? !numbers.key({ code }) : !music.escape()) { setAwake(false); wake.focus({ preventScroll: true }); }
    e.preventDefault();
    return;
  }
  // 쓰던 입력 언어를 따라갑니다
  const kind = /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(e.key) ? 'ko' : /^[a-z]$/i.test(e.key) ? 'en' : '';
  if (scene === 'num' && kind && kind !== script && !meta) { if (script || kind !== numbers.lang) numbers.setLang(kind, !script); script = kind; }
  if (scene === 'num' && pad.app === 'numbers' && !e.altKey) {
    if (!awake && (meta || !/^(Key[A-Z]|Digit\d|Numpad.+|Equal|Minus|Period)$/.test(code))) return;
    const b = e.target.closest && e.target.closest('button');
    if (b && (b === leave || code === 'Space' || code === 'Enter')) return;
    halt();
    if (numbers.key({ code, shift: e.shiftKey, meta, caps: e.getModifierState && e.getModifierState('CapsLock') })) { e.preventDefault(); if (!awake) setAwake(true); }
  } else if (scene === 'music' && awake && !meta && !e.altKey && !(e.target.closest && e.target.closest('button') && (code === 'Space' || code === 'Enter'))) { if (music.key({ code })) e.preventDefault(); }
});
addEventListener('keyup', (e) => { if (set) up(e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code); });
addEventListener('blur', () => { if (set) KEYS.forEach((k, i) => set.press(i, false)); });

/* ---------- 손: 3D 자판 누르기, 끌어서 돌리기 ---------- */
let hand = null;
let moved = false;
show.addEventListener('pointerdown', (e) => {
  moved = false;
  const inside = device.contains(e.target);
  if (e.button || !set || (!inside && e.target.closest('a, button, input'))) return;
  if (awake && inside && (!narrow || e.target.closest('[data-bar], .o, .np__grab, .pad__home, input'))) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, spin: spin.v, tip: tip.v, key: -1, mouse: e.pointerType === 'mouse', pan: awake && narrow ? pan.v : null };
  if (scene === 'draw') { hand.draw = sketch.on; if (hand.draw && hand.mouse) e.preventDefault(); return; }
  if ((scene === 'music' || scene === 'num') && !device.contains(e.target)) {
    const i = set.pickKey(stage.ray(e.clientX, e.clientY));
    if (i >= 0) {
      hand.key = i;
      const code = KEYS[i][0];
      down(code);
      if (scene === 'num' && pad.app === 'numbers') { halt(); numbers.key({ code, shift: held }); held = /^Shift/.test(code) ? !held : false; } else if (scene === 'music') music.key({ code });
      e.preventDefault();
    }
  }
});
let held = false;   // 3D 자판의 Shift는 한 번 누르면 다음 글자까지 갑니다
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
  if (hand.pan !== null) { // 가까이 본 앱은 옆으로 밉니다
    pan.v = pan.to = clamp(hand.pan + dx, -reach() - 30, reach() + 30);
    pan.s = 0;
    return;
  }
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
    if (hand.pan !== null) pan.to = clamp(pan.v, -reach(), reach());
    addEventListener('click', (c) => { if (show.contains(c.target)) { c.stopPropagation(); c.preventDefault(); } }, { capture: true, once: true });
    setTimeout(() => { moved = false; }, 60);
  }
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* ---------- 단추 ---------- */
const play = $('#play');
play.addEventListener('click', () => music.toggle());
const picks = [...document.querySelectorAll('.songs-pick button')];
for (const b of picks) $('img', b).src = Kit.cover(Kit.data.TRACKS[b.dataset.track].album, true);
for (const b of picks) b.addEventListener('click', () => { if (music.track === b.dataset.track && music.playing) music.pause(); else if (music.track === b.dataset.track) music.start(); else music.play(b.dataset.track); });
music.el.addEventListener('app-play', (e) => {
  const { playing, track } = e.detail;
  $('span', play).textContent = playing ? '멈추기' : '노래 틀기';
  $('path', play).setAttribute('d', playing ? 'M3 1h2.6v12H3zM8.4 1H11v12H8.4z' : 'M2.5 1.2v11.6a.8.8 0 0 0 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8a.8.8 0 0 0-1.2.7z');
  for (const b of picks) { b.classList.toggle('is-on', playing && b.dataset.track === track); b.setAttribute('aria-pressed', playing && b.dataset.track === track); }
});
const burst = $('#burst');
burst.addEventListener('click', async () => {
  if (pad.app !== 'numbers') return;
  halt();
  if (numbers.n !== 0) { numbers.commit(); numbers.n = 0; numbers.build(); }
  numbers.select(5, 1);
  numbers.from = 1;
  const big = Number(numbers.raw(5, 1)) >= 99;
  await type([...(big ? ['Digit5'] : ['Digit9', 'Digit9']), 'Enter'], 230);
});
numbers.el.addEventListener('num-change', () => { if (bars) { bars.set(numbers.bars); burst.textContent = Number(numbers.raw(5, 1)) >= 99 ? '금요일을 5잔으로 되돌리기' : '금요일에 99잔 넣기'; } });

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => { RES.value.set(w, h); if (aurora) { aurora.size(w, h); wet.size(w, h); } };
stage.onresize = () => { if (set) layout(); };
stage.onaim = tag;
addEventListener('resize', () => { if (set) layout(); });
document.fonts.ready.then(() => { if (set) layout(); });
stage.start(async (s) => {
  set = await loadTablet();
  for (const g of [set.pad, set.pencil]) g.matrixAutoUpdate = false;
  aurora = new Aurora(set.walls.landscape);
  sketch = new Sketch(set);
  veil = new Veil(FLOOR);
  bars = new Bars();
  floor = makeFloor();
  wet = new Mirror({ y: FLOOR });
  set.pad.add(bars.group);
  // 반사의 세기를 재질마다 달리하려면 환경맵을 재질에 직접 물려야 합니다
  set.root.traverse((o) => { if (o.isMesh && o.material.envMapIntensity !== undefined && o.material.envMapIntensity !== 1) o.material.envMap = s.scene.environment; });
  const key = new T.DirectionalLight(0xffffff, 0.8);
  key.position.set(-0.4, 0.85, 0.7);
  s.scene.add(set.root, aurora.mesh, sketch.root, veil.root, floor, wet.mesh, key);
  s.onrender = (gl, cam) => { wet.draw(gl, cam, s.scene, at.wet, (on, eye) => swap(on, eye, gl)); aurora.render(gl, cam, set.pad.matrixWorld); };
  plane.matrix = set.pad.matrixWorld;
  set.fold(1);
  set.dockPad(open1);
  bars.set(numbers.bars);
  layout();
  scroll.jump(scrollY);
  frame(0.001);
  set.root.updateMatrixWorld(true);
  for (const o of [aurora.mesh, sketch.root, sketch.auto.root, sketch.tip.mesh, veil.root, bars.group, floor, wet.mesh, set.kit, set.pencil]) o.visible = true; // 셰이더를 미리 만들도록 모두 켭니다
}).then((s) => {
  cross.start();
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); flat(show, 'ipad', 940, 970); });
Object.assign(window, { __page: { KEYS, stage, pad, music, numbers, spin, tip, near, pan, at, tr, voices, setAwake, cross, type, get set() { return set; }, get bars() { return bars; }, get scene() { return scene; }, get aurora() { return aurora; }, get sketch() { return sketch; }, get veil() { return veil; }, get wet() { return wet; }, frame, tick(n = 1) { let on; for (let i = 0; i < n; i++) on = frame(1 / 60); stage.draw(); return on; } } });
