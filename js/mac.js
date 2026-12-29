/* =====================================================================
   Mac 페이지. 덮개가 이 방의 조명 스위치입니다.

     성능과 마감 → 닫힌 맥에서 새는 빛 → 열면 새벽 → 책상 → 자판에서 종이로 → 창이 화면 밖으로 → iPhone 꺼내기 → 코드로 맥 움직이기 → 벌리면 여덟 겹 → 덮으면 밤

   방의 밝기는 스크롤이 아니라 덮개의 각도에서 나옵니다. 그래서 코드에서 덮개를 닫아도 밤이 옵니다.
   창과 iPhone은 저마다 스프링으로 제자리를 찾아갑니다(js/panes.js). 스크롤은 어디로 갈지만 정합니다.
   화면 속 앱은 모두 그림 한 장입니다(js/print.js). 웹 요소를 3D에 겹치지 않으므로 창이 몇 개 떠 있어도 무겁지 않습니다.
   ===================================================================== */
import { watchMotion } from './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced, picture, texture } from './stage.js';
import { loadMac, shared, seam, sunset, SCREEN, PT, BODY, KEYS } from './laptop.js';
import { Panes, U } from './panes.js';
import { Mirror } from './mirror.js';
import { loadFleet, RES, PHONE } from './fleet.js';
import { Cross } from './cross.js';
import { Dawn } from './dawn.js';
import { Prints } from './print.js';
import { loadEditor, NUM } from './editor.js';
import { Song } from './song.js';
import { loadPoster, Poster, END } from './poster.js';
import { Covers, END as LAST } from './covers.js';
import { ink, tint, sound, unclick, Voices } from './site.js';
import { productPath, chooseFinish, markFinish, flatMac } from './mac-product.js';

const $ = (q, el = document) => el.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const stage = new Stage($('#stage'));
const room = $('.room');
const dawn = new Dawn();

/* ---------- 창 다섯 개와 iPhone ---------- */
const SIZE = {
  pages: { w: 900, h: 640, r: 24, home: [676, 420] },
  finder: { w: 720, h: 440, r: 24, home: [610, 566] },
  photo: { w: 800, h: 480, r: 24, home: [838, 500], dark: true },
  code: { w: 640, h: 488, r: 24, home: [676, 420], dark: true },
  music: { w: 960, h: 661, r: 15, home: [506, 390] },
};
/** Dock 속 아이콘의 한가운데 (pt) */
const DOCK = { finder: 103, photo: 382, music: 754, pages: 893.5, phone: 1033, code: 1141 };
const spot = (id) => [DOCK[id], 850];
const prints = new Prints(stage);
const bars = {};                           // 앱마다의 메뉴 막대
let editor;
let poster;                                // Pages에 쓰는 글
let covers;                                // 음악에서 터져 나오는 앨범 표지
let panes = {};
let front = '';                            // 맨 앞에 있는 앱

/* 노래는 맥과 iPhone 가운데 한쪽에서 납니다 */
const player = new Song(show, 'idol');
let speaker = 'mac';
const voices = new Voices(player);
const needles = sound(player);

/* ---------- 치수와 스크롤 자리 ---------- */
const at = {};
const tr = {};
let narrow = false;
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const read = (k, s) => track(tr[k], s);
const pose = () => ({ pos: new T.Vector3(), rot: new T.Quaternion() });
const [vA, vB] = [new T.Vector3(), new T.Vector3()];
const qA = new T.Quaternion();
const eA = new T.Euler(0, 0, 0, 'YXZ');
/* 화면 밖에 뜬 창들: 화면 속 자리 x·y, 화면 너비에 견준 크기, yaw, pitch, 맥보다 앞으로 나온 만큼(m).
   둘째 줄은 좁은 화면입니다. 제목을 가리지 않게 y를 제목 밑(0)에서 맥의 발치(1)까지로 잽니다 */
const SPREAD = [
  { music: [0.185, 0.5, 0.31, 22, -3, 0.2], pages: [0.45, 0.3, 0.2, 7, 5, 0.05], photo: [0.72, 0.36, 0.23, -14, 4, 0.12], code: [0.855, 0.6, 0.25, -24, -4, 0.24], finder: [0.79, 0.86, 0.2, -16, -14, 0.34] },
  { music: [0.26, 0.17, 0.5, 14, 4, 0.2], pages: [0.74, 0.16, 0.45, -12, 6, 0.05], photo: [0.79, 0.45, 0.4, -18, 2, 0.12], code: [0.21, 0.5, 0.38, 20, -3, 0.28], finder: [0.81, 0.74, 0.36, -18, -8, 0.3] },
];

/** 화면의 한 자리(x, y)에서 d만큼 떨어진 곳. 카메라를 마주 보고 선 데서 yaw·pitch·roll만큼 돌려 둡니다 */
function anchor(out, x, y, d, yaw = 0, pitch = 0, roll = 0) {
  const c = stage.cam;
  c.getWorldDirection(vB);
  vA.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(c).sub(c.position);
  out.pos.copy(c.position).addScaledVector(vA, d / vA.dot(vB));
  out.rot.copy(c.quaternion).multiply(qA.setFromEuler(eA.set(pitch * RAD, yaw * RAD, roll * RAD)));
  return out;
}
/** 너비 w인 것이 화면 너비의 f만큼 보이는 거리 */
const reachOf = (w, f) => w / (f * 2 * tan * (stage.w / stage.h));
function aimAt(o) {
  const [az, el] = [o.az * RAD, o.el * RAD];
  const v = stage.view;
  Object.assign(v, { tx: o.tx || 0, ty: o.ty, tz: o.tz });
  v.x = v.tx + o.d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + o.d * Math.sin(el);
  v.z = v.tz + o.d * Math.cos(az) * Math.cos(el);
  v.sx = (o.cx - 0.5) * stage.w;
  v.sy = (o.cy - 0.5) * stage.h - Math.max(0, scrollY - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
}
const qP = new T.Quaternion();
const [tP, eX, eY, eZ] = Array.from({ length: 4 }, () => new T.Vector3());
const mB = new T.Matrix4();
/** 보는 곳 tP, 방향 qP로 날아듭니다. 몸통에 닿기 전에 멈춥니다 */
const rush = (k, wide, fov) => stage.rush(k, tP, qP, wide, fov, mac.root.position.y + BODY.deck + 0.012);
/** 창 속으로. to는 창 위의 보는 곳(x, y, z pt), 가로와 세로로 적어도 보일 만큼(pt), 방위각과 고도와 기울기, 화각입니다 */
function plunge(k, p, to) {
  const asp = stage.w / stage.h;
  const el0 = asp < 1 ? lerp(to.el, 90, 0.24) : to.el;        // 세로로 긴 화면에서는 조금 더 내려다봅니다
  const [az, el] = [(to.az - look[0].v * 5) * RAD, (el0 - look[1].v * 3) * RAD];
  eZ.set(Math.cos(el) * Math.sin(az), -Math.cos(el) * Math.cos(az), Math.sin(el));
  eY.set(-Math.sin(el) * Math.sin(az), Math.sin(el) * Math.cos(az), Math.cos(el));
  qP.setFromRotationMatrix(mac.face).multiply(qA.setFromRotationMatrix(mB.makeBasis(eX.copy(eY).cross(eZ), eY, eZ))).multiply(qA.setFromAxisAngle(eX.set(0, 0, 1), to.roll * RAD));
  tP.set(SCREEN.x + (p.home[0] + to.x - p.w / 2) * U, SCREEN.y - (p.home[1] + to.y - p.h / 2) * U, SCREEN.z + 0.002 + to.z * U).applyMatrix4(mac.face);
  rush(k, Math.max(to.wide * (asp < 1 ? 0.72 : 1), to.tall * asp) * U, to.fov);
}
/** 방 속으로. to는 보는 곳 x, y, z (m), 거리, 방위각, 고도, 기울기, 화각입니다 */
function wander(k, [x, y, z, d, az, el, roll, fov]) {
  tP.set(x, y, z);
  qP.setFromEuler(eA.set(-(el + look[1].v * 2) * RAD, (az - look[0].v * 4) * RAD, roll * RAD));
  const asp = stage.w / stage.h;
  const open = Math.tan((fov * RAD) / 2) * (asp < 1 ? Math.min(1.45, asp ** -0.5) : 1);  // 세로로 긴 화면에서는 더 넓게 봅니다
  rush(k, 2 * d * open * asp, (2 * Math.atan(open)) / RAD);
}
const SLIT = 0.0038;                       // 덮은 맥에서 덮개와 몸통 사이의 높이
const CAM = ['az', 'el', 'd', 'ty', 'tz', 'cx', 'cy'];
const eyeAt = (s) => Object.fromEntries(CAM.map((k) => [k, read(k, s)]));

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const [start, D, W, O, P, C, A, E] = ['.s-shut', '.s-desk', '.s-type', '.s-out', '.s-phone', '.s-code', '.s-apart', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, start, D, W, O, P, C, A, E, end: show.offsetHeight - H });
  // 글이 차지한 높이. 좁은 화면에서는 창과 iPhone이 이 사이에 섭니다
  const pad = (n, k) => parseFloat(getComputedStyle(n.closest('.pin'))[k]);
  const head = (q) => { const n = $(`${q} .text`); return 1 - (n.offsetHeight + pad(n, 'paddingBottom')) / H; };
  const words = $('.out__words');
  Object.assign(at, { sky: (words.offsetHeight + pad(words, 'paddingTop')) / H, phoneTop: head('.s-phone'), codeTop: head('.s-code') });
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  const asp = stage.w / stage.h;
  // 너비 w가 화면의 fw만큼, 높이 h가 fh만큼을 넘지 않는 거리
  const fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.fit = fit;
  const n = narrow;
  const [w, z] = [BODY.w, 0.24];
  const { end } = at;
  const turn = Math.min(W, D + 2.6 * H);     // 카메라가 방 속을 나는 동안 책상 앞의 자리는 다음 장면으로 옮겨 둡니다
  Object.assign(tr, {
    lid: [[start + 0.1 * H, 3.4], [start + 0.42 * H, 14, (t) => t * t], [D - 0.05 * H, 107, (t) => 1 - (1 - t) ** 2.2], [A - 0.3 * H, 107], [A + 0.6 * H, 116], [E - 1.3 * H, 116], [E - 0.5 * H, 107], [E - 0.25 * H, 107], [end - 0.1 * H, 0, smoother]],
    apart: [[A - 0.62 * H, 0], [A + 0.75 * H, 1, (t) => t], [E - 1.75 * H, 1], [E - 0.5 * H, 0, (t) => t]],
    az: [[start, -19], [D - 0.1 * H, n ? 0 : 17, smoother], [D + 0.9 * H, n ? 0 : 12], [turn, n ? 0 : -15, smoother], [O - 0.95 * H, n ? 0 : -10], [O, 0], [P - 0.9 * H, 0], [P, n ? 0 : -24, smoother], [C - 0.95 * H, n ? 0 : -18], [C, n ? -16 : 20, smoother], [A - 0.8 * H, n ? -16 : 20], [A + 0.55 * H, -24, smoother], [A + 1.35 * H, -58], [E - 1.1 * H, -30], [E - 0.2 * H, -12, smoother], [end, -19]],
    el: [[start, 9], [D, 9], [D + 0.9 * H, 9], [turn, 31, smoother], [O - 0.95 * H, 31], [O, 11], [P - 0.9 * H, 11], [P, 13], [C, 14], [A - 0.8 * H, 14], [A + 0.55 * H, 24], [A + 1.35 * H, 12], [E - 1.1 * H, 22], [E - 0.2 * H, 13], [end, 9]],
    d: [[start, fit(w, n ? 0.78 : 0.6, 0.12, 0.5)], [start + 0.5 * H, fit(w, n ? 0.8 : 0.56, 0.18, 0.5)], [D, fit(w, n ? 0.86 : 0.55, z, 0.62)], [D + 0.9 * H, fit(w, n ? 0.86 : 0.55, z, 0.62)], [turn, fit(w, n ? 0.94 : 0.58, 0.33, n ? 0.56 : 0.79)], [O - 0.95 * H, fit(w, n ? 0.94 : 0.58, 0.33, n ? 0.56 : 0.79)], [O, fit(w, n ? 0.62 : 0.36, z, 0.42)], [P - 0.9 * H, fit(w, n ? 0.62 : 0.36, z, 0.42)], [P, fit(w, n ? 0.8 : 0.47, z, 0.54)], [C - 0.95 * H, fit(w, n ? 0.8 : 0.47, z, 0.54)], [C, fit(w, n ? 0.72 : 0.46, z, 0.54)], [A - 0.8 * H, fit(w, n ? 0.72 : 0.46, z, 0.54)], [A + 0.55 * H, n ? fit(0.44, 0.94) : fit(0.38, 0.62, 0.36, 0.82)], [E - 1.4 * H, n ? fit(0.44, 0.94) : fit(0.38, 0.62, 0.36, 0.82)], [E - 0.2 * H, fit(w, n ? 0.72 : 0.5, z, 0.54)], [end, fit(w, n ? 0.8 : 0.54, 0.12, 0.5)]],
    ty: [[start, 0], [start + 0.4 * H, 0.03], [D, 0.092], [D + 0.9 * H, 0.092], [turn, 0.075], [O - 0.95 * H, 0.075], [O, 0.092], [A - 0.6 * H, 0.092], [A + 0.55 * H, 0.158], [E - 1.4 * H, 0.158], [E - 0.4 * H, 0.092], [E - 0.2 * H, 0.092], [end, 0]],
    tz: [[start, 0], [D, -0.04], [D + 0.9 * H, -0.04], [turn, 0], [O - 0.95 * H, 0], [O, -0.04], [E - 0.2 * H, -0.04], [end, 0]],
    cx: [[start, n ? 0.5 : 0.56], [D, n ? 0.5 : 0.65], [D + 0.9 * H, n ? 0.5 : 0.65], [turn, n ? 0.5 : 0.655], [O - 0.95 * H, n ? 0.5 : 0.655], [O, 0.5], [P - 0.9 * H, 0.5], [P, n ? 0.5 : asp > 1.75 ? 0.6 : 0.53], [C - 0.95 * H, n ? 0.5 : asp > 1.75 ? 0.6 : 0.53], [C, n ? 0.5 : 0.7], [A - 0.8 * H, n ? 0.5 : 0.7], [A + 0.4 * H, n ? 0.5 : 0.62], [E - 1.0 * H, n ? 0.5 : 0.62], [end, 0.5]],
    cy: [[start, (0.6 * stage.low) / H], [D, n ? 0.36 : 0.53], [D + 0.9 * H, n ? 0.36 : 0.53], [turn, n ? 0.4 : 0.555], [O - 0.95 * H, n ? 0.4 : 0.555], [O, 0.66], [P - 0.9 * H, 0.66], [P, n ? 0.3 : 0.43], [C - 0.95 * H, n ? 0.3 : 0.43], [C, n ? 0.3 : 0.44], [A - 0.8 * H, n ? 0.3 : 0.44], [A + 0.55 * H, n ? 0.36 : 0.49], [E - 1.2 * H, n ? 0.36 : 0.49], [end, 0.72]],
  });
  at.product = productPath(fit, asp, H, eyeAt(start));
  // 좁은 화면에서는 글이 기기 위를 지나가지 않도록 장면마다, 넓은 화면에서는 코드 창 밑으로 들어가는 글만 먼저 거둡니다: 끝나는 자리와 사라지는 길이
  for (const p of at.pins || []) p.el.style.opacity = '';
  const leave = (q, stop, fade) => ({ el: $(`${q} .pin.over .text`), end: stop - H, fade, v: -1 });
  at.pins = [{ el: $('.s-end .text'), end: null, v: -1 }, leave('.s-code', A, 0.06), leave('.s-apart', E, 0.14), reduced() ? leave('.s-type', O, 0.14) : { ...leave('.s-type', O, 0.16), end: W + 0.3 * H }];
  if (!reduced()) at.pins.push({ ...leave('.s-desk', W, 0.16), end: D + 0.26 * H }); else if (n) at.pins.push(leave('.s-desk', W, 0.14));
  if (n) at.pins.push(leave('.s-out', P, 0.14), leave('.s-phone', C, 0.14));
  if (!panes.list) return;
  // 코드 창은 위쪽 막대와 글 사이에 다 들어오게
  const [bar, room] = [nav.offsetHeight / H, at.codeTop - 0.03];
  at.codeD = fit(panes.code.W, 0.42, panes.code.H, room - bar);
  const half = panes.code.H / (at.codeD * 2 * tan) / 2;
  at.codeY = clamp(0.38, bar + half, Math.max(bar + half, room - half));
  // 창이 뜰 자리는 그 장면의 카메라에서 본 자리로 정합니다. 그래서 화면 비율이 달라도 구도가 지켜집니다
  aimAt(eyeAt(O + 0.4 * H));
  stage.aim();
  const small = Math.min(1, H / (stage.w * 0.54)); // 낮은 화면에서는 창도 작아집니다
  for (const [id, [x, y, f, yaw, pitch, ahead]] of Object.entries(SPREAD[+n])) {
    const p = panes[id];
    const wide = f * (n ? 1 : small);
    const far = read('d', O + 0.4 * H) - ahead;
    p.grow = far / reachOf(p.W, wide);
    const top = at.sky + (wide * stage.w * p.H) / p.W / H / 2 + 0.01; // 창의 윗변이 제목 아래에 오는 높이
    anchor(p.away, x, Math.max(top, n ? lerp(at.sky, 0.86, y) : y), far, yaw, pitch);
  }
  aimAt(eyeAt(P + 0.3 * H));
  stage.aim();
  const roomy = asp > 1.75; // 옆으로 긴 화면에서는 글과 부딪히지 않게 오른쪽으로 물립니다
  const tall = n ? Math.min(0.62, at.phoneTop - 0.15) : 0.78;
  anchor(panes.phone.away, n ? 0.5 : roomy ? 0.78 : 0.71, n ? 0.08 + tall / 2 : 0.5, fit(PHONE.w, 0.9, PHONE.h, tall), -17, 3);
}

/* ---------- 움직이는 값 ---------- */
let mac;
let artwork, desktop;
let fleet;
let wet;
const spin = new Spring(0, 60, 12);        // 손으로 돌린 각도
const tip = new Spring(0, 60, 12);
const peek = new Spring(0, 70, 13);        // 닫힌 덮개를 들추는 각도
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)]; // 손끝을 따라 고개를 조금 돌립니다
const bend = new Spring(0, 90, 15);        // 코드로 바꾼 덮개 각도와 원래 각도의 차이
const stoop = new Spring(0, 26, 9.4);      // 중력을 켜면 책상을 내려다봅니다
const face = new Spring(0, 70, 14);        // 코드로 바꾼 방향과 원래 방향의 차이
const pry = new Spring(0, 60, 14);         // 코드로 벌린 정도와 원래 정도의 차이
const thud = new Spring(0, 260, 13);       // 다 합쳐지는 순간의 떨림
const poke = [new Spring(0, 90, 16), new Spring(0, 90, 16), new Spring(0, 40, 11)]; // 떠오른 키캡 밑의 손끝: 자리와 세기
const scroll = new Spring(scrollY, 260, 32);
const cross = new Cross(stage, { come: 1.28, go: 1.15 }); // 빛 한 줄에서 열리고, 떠날 때는 다시 그 한 줄이 됩니다
const by = { lid: null, turn: null, apart: null };      // 코드에서 정한 값
const watch = new Watch();
let time = 0;
let wave = 0;                              // 떠오른 키캡이 일렁이는 때
let scene = '';
let fresh = false;                         // 그림이 바뀌어 다시 그려야 하는지
/* 벽지를 가로 넷, 세로 둘로 나눈 칸의 평균 빛깔 */
const WALL = [[0.1145, 0.0252, 0.0136], [0.1124, 0.0149, 0.0377], [0.0419, 0.0099, 0.0742], [0.0197, 0.0236, 0.1005], [0.0592, 0.01, 0.0084], [0.0545, 0.0089, 0.0462], [0.0195, 0.0105, 0.0707], [0.0033, 0.0106, 0.0338]].map((c) => new T.Color(...c).multiplyScalar(6));
const lamps = WALL.map(() => new T.Color());
/** 장면마다 창이 나왔다 들어가는 때. [나오기 시작, 다 나옴, 들어가기 시작, 다 들어감] */
const stagger = (a, b, i) => (s) => smooth(span(s, a + i * 0.1 * at.H, a + (0.6 + i * 0.1) * at.H)) * (1 - smooth(span(s, b + i * 0.05 * at.H, b + (0.5 + i * 0.05) * at.H)));
const outs = { photo: 0, music: 1, pages: 2, code: 3, finder: 4 };

/* ---------- 매 프레임 ---------- */
function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, D, W, O, P, C, A, E, fit } = at;
  if (!calm) time += dt;
  clock += dt * 1000;
  todo = todo.filter(([t, fn]) => { if (t > clock) return true; fn(); return false; });
  for (const x of [spin, tip, peek, bend, face, pry, thud, stoop, ...poke, ...look]) x.step(dt);
  if (raw > 40 && cross.in < 1) cross.settle();
  cross.step(dt);
  voices.step(dt);
  needles((i) => voices.at(i));

  const intro = at.product(s / at.start, calm);
  const now = intro ? 'product' : s < D - H * 0.5 ? 'shut' : s < W - H * 0.62 ? 'desk' : s < O - H * 0.62 ? 'type' : s < P - H * 0.62 ? 'out' : s < C - H * 0.62 ? 'phone' : s < A - H * 0.6 ? 'code' : s < E - H * 0.45 ? 'apart' : 'end';
  if (now !== scene) enter(now);
  // 칩이 화면을 가리는 동안 사진을 바꿔 두고 덮개가 닫힌 뒤에만 메뉴 막대를 돌려놓습니다.
  if (intro) {
    const screen = intro.photo ? artwork.canyon : artwork.hero;
    mac.show(screen.map, null, screen.width);
  }
  if (awake && Math.abs(raw - woke) > H * 0.16) near(null);

  // 덮개와 방
  const lid0 = intro?.lid ?? read('lid', s);
  if (by.lid !== null) bend.to = by.lid - lid0;
  // 선: 맥을 옆에서 본 덮개의 틈. 열릴 때와 떠날 때 모두 여기를 지납니다
  const edge = Math.max(1 - smoother(cross.in), smoother(span(cross.out, 0.08, 0.6)));
  const gasp = smooth(span(cross.out, 0, 0.2)) * (1 - smooth(span(cross.out, 0.24, 0.58)));   // 떠나기 전에 덮개가 한 번 들썩입니다
  const lid = lerp(clamp(lid0 + bend.v + peek.v, 0, 130), 0.16, edge) + 2.6 * gasp;
  mac.open(lid);
  // 벌어진 맥은 방을 밝히지 못합니다. 다 합쳐지는 순간 다시 새벽이 옵니다
  const apart0 = read('apart', s);
  if (by.apart !== null) pry.to = by.apart / 100 - apart0;
  const apart = clamp(apart0 + pry.v);
  if (!calm) wave += dt * (0.55 + 0.5 * voices.level);
  if (apart < 0.004 && mac.apart >= 0.004 && !calm) thud.s += 1;
  mac.split(apart < 0.004 ? 0 : apart, wave + apart0 * 1.5);
  mac.poke(poke[0].v, poke[1].v, poke[2].v);
  mac.root.position.y -= 0.0011 * thud.v;
  wet.foot(0, 0, BODY.w / 2, BODY.d / 2, mac.root.position.y);
  mac.update();
  const dusk = smooth(span(apart, 0.01, 0.3));
  const day = intro?.light ?? smooth(span(lid, 22, 74)) * (1 - dusk);
  const g = intro?.light ?? span(lid, 14, 84) * (1 - dusk);

  // 카메라
  const turn0 = read('az', s);
  if (by.turn !== null) face.to = -by.turn - turn0;
  const eye = intro ?? eyeAt(s);
  eye.az += face.v - spin.v - look[0].v * 2.4;
  eye.el = clamp(eye.el + tip.v + look[1].v * 1.5 + 15 * stoop.v, 1, 74);
  eye.d *= 1 - 0.05 * stoop.v;
  eye.cy -= 0.09 * stoop.v;
  const wide = smooth(clamp(pry.v)); // 코드로 벌리면 한 걸음 물러섭니다
  eye.d *= 1 + 0.26 * wide;
  eye.ty += 0.062 * wide;
  eye.cx += (narrow ? 0 : 0.02) * wide;
  if (edge > 0) {
    const { x, y, w } = cross.goal;
    const to = { az: 360 * Math.round(eye.az / 360), el: 0, d: fit(BODY.w, w / stage.w / 0.975) + BODY.d / 2, ty: SLIT, tz: 0, cx: x / stage.w, cy: (y + Math.max(0, raw - at.end)) / H };
    for (const k of CAM) eye[k] = lerp(eye[k], to[k], edge);
    cross.show(cross.out > 0 ? smooth(span(cross.out, 0.3, 0.58)) : 1 - smooth(span(cross.in, 0.1, 0.5)));
  }
  aimAt(eye);
  const [song, page] = [clamp((s - D) / H, 0, LAST), clamp((s - W) / H, 0, END)];
  const [fly, sink] = calm ? [0, 0] : [covers.dive(song), poster.dive(page)];
  at.dive = Math.max(fly, sink);
  Object.assign(stage.view, { q: null, near: 0.02, fov: FOV });
  if (fly) wander(fly, covers.view(song));
  if (sink) plunge(sink, panes.pages, poster.view(page));
  nav.classList.toggle('is-away', at.dive > 0.35);
  stage.aim();

  // 새벽: 화면에서 번져 나온 빛이 방을 다 채우면 종이가 됩니다
  const [cx, cy] = stage.project(0, 0.11, 0, mac.face);
  const far = Math.hypot(Math.max(cx, stage.w - cx), Math.max(cy, stage.h - cy));
  const wide0 = (g ** 1.7 * far * 1.04) / 0.58;
  const mode = intro ? 'product' : g >= 1 ? 'day' : g <= 0 ? 'night' : 'dawn';
  if (mode !== room.__m) { room.__m = mode; room.style.background = intro ? '' : mode === 'day' ? '#f5f5f7' : '#000'; }
  const opacity = intro && day < 1 ? String(Math.round(day * 1000) / 1000) : '';
  if (room.style.opacity !== opacity) room.style.opacity = opacity;
  dawn.set(cx, cy, mode === 'dawn' ? wide0 : 0, stage);
  const reach = 0.86 * wide0; // 이 안에서는 검은 글자가, 밖에서는 흰 글자가 읽힙니다
  const lit = (x, y) => mode === 'day' || (mode === 'dawn' && reach > Math.hypot(x - cx, y - cy));
  const bright = intro ? !intro.dark && day > .53 : lit(stage.w - 60, 26);
  ink(!bright);
  tint(bright ? '' : '#000');
  cut(mode === 'dawn' && PRINT[scene] ? PRINT[scene] : NONE, cx, cy, reach);
  const b = mode === 'dawn' && scene === 'end' && onward.getBoundingClientRect();
  show.classList.toggle('is-night', b ? !lit(b.left + b.width / 2, b.top + b.height / 2) : g < 0.62);

  // 글은 기기와 창에 묻히기 전에 물러나고, 마지막 말은 덮개가 거의 닫혀 밤이 온 뒤에 나옵니다
  for (const p of at.pins) {
    const o = p.end === null ? 1 - smooth(span(lid, 15, 34)) : 1 - smooth(span(raw, p.end - 0.04 * H, p.end + p.fade * H));
    if (o === p.v) continue;
    p.el.style.opacity = p.v = o;
    p.el.classList.toggle('is-away', o < 0.4);
  }

  // 빛
  const beat = voices.level * (0.5 * voices.at(0) + 0.3 * voices.at(2));
  const drift = calm ? 0 : 0.9 * Math.sin(time * 0.34);
  seam.uSeam.value.forEach((c, i) => sunset(c, i * 0.84 + 0.4 + drift));
  seam.uLeak.value = (intro ? 1 - day : 1) * smooth(span(lid, 0.15, 3)) * (1 - smooth(span(lid, 16, 52))) * (0.9 + 0.7 * beat + (calm ? 0 : 0.06 * Math.sin(time * 1.1)));
  const vivid = 1 - smooth(span(lid, 30, 70));
  lamps.forEach((c, i) => sunset(c, ((i % 4) + 0.5) * 1.3 + drift * 0.7).lerp(WALL[i], 1 - vivid));
  mac.shine(lamps, lerp(0.95 + 0.7 * beat, 0.05, day) * (1 + 7 * dusk), smooth(span(lid, 9, 15)));
  at.room = [day, (1 - day) * smooth(span(lid, 8, 24)), 0.34 * dusk];
  mac.room(...at.room);

  // 창
  panes.on = !intro && lid > 8;
  panes.dim = 0.07 + 0.93 * day;
  fleet.dim(panes.dim);
  for (const [id, i] of Object.entries(outs)) panes[id].out = stagger(O - 0.8 * H, P - 1.05 * H, i)(s);
  const p = panes.phone;
  p.out = smooth(span(s, P - 0.75 * H, P - 0.05 * H)) * (1 - smooth(span(s, C - 1.05 * H, C - 0.5 * H)));
  p.twist = 360 * RAD * p.out;
  if (scene === 'code') panes.code.pin = narrow ? anchor(panes.code.pin || pose(), 0.5, at.codeTop - 0.19, fit(panes.code.W, 0.92, panes.code.H, 0.32)) : anchor(panes.code.pin || pose(), 0.27, at.codeY, at.codeD, 13);
  if (awake) anchor(awake.pin, 0.5, 0.53, fit(awake.W * awake.size, narrow ? 0.94 : 0.8, awake.H * awake.size, 0.8));
  at.wet = 1 - smooth(span(g, 0.08, 0.45));   // 방이 밝아지면 바닥은 마릅니다
  mac.mist(stage.cam);
  const busy = [panes.step(dt, calm), editor.step(dt), prints.step(), panes.pages.show.to > 0 && poster.set(calm ? END : page, panes.pages.free), covers.set(calm || !panes.music.show.to ? 0 : song, stage.cam), fresh].some(Boolean);
  fresh = false;
  fleet.root.visible = panes.on && p.show.v > 0.02;
  fleet.matrices[0].copy(p.matrix);
  p.matrix.toArray(fleet.iMat.array, 0);
  fleet.uInv.value[0].copy(p.matrix).invert();
  fleet.commit();

  // 코드에는 늘 맥의 지금이 적힙니다
  editor.set('lid', lid);
  editor.set('apart', apart * 100);
  editor.set('turn', -(((eye.az + 180) % 360 + 360) % 360 - 180));

  const down = mac.step(dt);
  const v = stage.view;
  const moved3 = watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, lid, apart, thud.v, cross.in, cross.out, v.q ? v.q.x : 0, v.q ? v.q.z : 0]);
  const flowing = !calm && (seam.uLeak.value > 0.004 || apart > 0 || (day < 1 && voices.level > 0));
  return moved3 || busy || down || flowing || touched() ? true : false;
}
/** 젖은 바닥에 비칠 모습: 책상과 창은 빼고, 틈에 걸린 빛은 바닥 밑의 눈을 보고 섭니다 */
let kept;
function swap(on, eye) {
  const list = [mac.desk, panes.group, covers.group, fleet.root, dawn.mesh];
  if (on) kept = list.map((o) => o.visible);
  list.forEach((o, i) => { o.visible = on ? false : kept[i]; });
  mac.mist(on ? eye : stage.cam);
  mac.room(at.room[0], at.room[1], at.room[2] * (on ? 0.25 : 1));   // 바닥을 보는 쪽에는 조명이 들지 않습니다
}
/* 새벽의 가장자리가 글 위를 지나면, 글자도 그 선을 따라 검은 쪽과 흰 쪽으로 갈립니다 */
const NONE = [];
const PRINT = Object.fromEntries(['shut', 'code', 'apart', 'end'].map((k) => [k, [...document.querySelectorAll(`.s-${k} :is(.title > span, .headline, .lead), .nav__home, .nav nav a`)]]));
const onward = $('.s-end .btn');
let split = NONE;
function cut(list, x, y, r) {
  if (list !== split) { for (const n of split) n.classList.remove('is-split'); for (const n of list) n.classList.add('is-split'); split = list; }
  for (const n of list) { const b = n.getBoundingClientRect(); n.style.setProperty('--edge', `${r.toFixed(1)}px at ${(x - b.left).toFixed(1)}px ${(y - b.top).toFixed(1)}px`); }
}
let _touch = '';
const touched = () => { const t = shared.uTouch.value; const k = `${t.x.toFixed(4)},${t.y.toFixed(4)},${t.z.toFixed(2)}`; const hit = k !== _touch; _touch = k; return hit; };

/* ---------- 장면이 바뀔 때 ---------- */
const OPEN = { product: [], shut: [], desk: ['phone', 'music'], type: ['music', 'pages'], out: ['phone', 'pages', 'photo', 'code', 'finder', 'music'], phone: ['photo', 'music', 'phone'], code: ['photo', 'phone', 'music', 'code'], apart: [], end: [] };
/* 무대의 시계로 재는 예약. 탭을 가렸다 와도 차례가 뒤섞이지 않습니다 */
let clock = 0;
let todo = [];
const later = (ms, fn) => todo.push([clock + ms, fn]);
function enter(now) {
  const first = !scene;
  scene = now;
  const product = now === 'product';
  if (!product) mac.show(desktop);
  if (product) {
    for (const x of [spin, tip, peek, bend, face, pry, stoop, ...look]) x.jump(0);
    show.style.cursor = '';
  }
  todo = [];
  spin.to = tip.to = peek.to = 0;
  spin.v = ((spin.v + 180) % 360 + 360) % 360 - 180;
  if (now !== 'code') { by.lid = by.turn = by.apart = null; bend.to = face.to = pry.to = 0; }
  poke[2].to = 0;
  near(null);
  gravity(false);
  for (const p of panes.list) { p.loose = null; if (p !== panes.code || now !== 'code') p.pin = null; }
  const list = OPEN[now];
  panes.list.forEach((p) => { if (!list.includes(p.id) && p.show.to) hide(p.id); });
  // 창은 Dock에서 하나씩 튀어나옵니다
  const lead = list[list.length - 1];
  list.forEach((id, i) => { if (panes[id].show.to && id !== lead) return; if (first || reduced()) open(id, true); else later(60 + i * 130, () => open(id)); });
}

/* ---------- 창 다루기 ---------- */
/** 메뉴 막대는 맨 앞에 있는 앱의 것입니다 */
function menu(id) { if (id === front) return; front = id; mac.show(null, bars[id]); fresh = true; }
function open(id, instant) {
  const p = panes[id];
  if (!p.show.to) { p.from = spot(id); p.show.to = 1; p.off.set(0, 0, 0); if (instant) p.show.jump(1); }
  panes.raise(p);
  menu(id);
  if (panes.heavy) later(420, () => { if (panes.heavy && p.show.to) panes.drop(p, true); });
}
function hide(id) {
  const p = panes[id];
  if (awake === p) near(null);
  p.from = spot(id);
  p.show.to = 0;
  p.falling = false;
  p.loose = null;
  if (front !== id) return;
  const next = panes.list.filter((q) => q.show.to).sort((a, b) => b.lift - a.lift)[0];
  menu(next ? next.id : 'finder');
}
const heavy = $('#heavy');
function gravity(on) {
  if (panes.heavy === on) return;
  panes.gravity(on);
  stoop.to = on ? 1 : 0;
  show.classList.toggle('is-heavy', on);
  heavy.textContent = on ? '중력 끄기' : '중력 켜기';
  editor.set('gravity', on);
}
heavy.addEventListener('click', () => gravity(!panes.heavy));
chooseFinish((i) => { if (mac && i !== mac.black) paint([0, .104, -.12]); });
function paint(e) {
  const black = mac.black ? 0 : 1;
  editor.set('color', !!black);
  markFinish(black);
  fresh = true;
  mac.paint(black, reduced() ? null : e || [0, 0.0035, 0.066], new T.Color(black ? '#7a5cff' : '#ffb27a'));
}
/** 코드의 값이 바뀌면 */
function write(k, v) {
  if (k === 'lid') by.lid = v;
  if (k === 'apart') by.apart = v;
  if (k === 'turn') { spin.to = 0; by.turn = v; face.to = 0; }
  if (k === 'color') paint();
  if (k === 'gravity') gravity(!panes.heavy);
  if (k === 'play') { if (!player.playing) speaker = 'mac'; player.toggle(); }
}

/* ---------- 창 하나를 눈앞으로 ---------- */
let awake = null;
let woke = 0;
function near(p) {
  if (p === awake) return;
  const was = awake;
  awake = p;
  woke = scrollY;
  if (was) { was.pin = null; if (panes.heavy) panes.drop(was); }
  if (p) { panes.raise(p); menu(p.id); p.falling = false; p.pin = pose(); }
  show.classList.toggle('is-near', !!p);
}
const lidOpen = () => scene !== 'product' && mac && mac.angle > 60 && mac.apart < 0.02;
addEventListener('keydown', (e) => { if (e.key === 'Escape') near(null); });

/* ---------- 손: 창 끌기, 책상 돌리기, 3D 자판, 코드 속 숫자 ---------- */
let hand = null;
let moved = false;
const plane3 = { n: new T.Vector3(), p: new T.Vector3() };
/** 화면의 한 점이 평면(plane3)과 만나는 곳 */
function meet(x, y, out) {
  const r = stage.ray(x, y);
  const k = vA.copy(plane3.p).sub(r.origin).dot(plane3.n) / r.direction.dot(plane3.n);
  return k > 0 && k < 6 ? out.copy(r.origin).addScaledVector(r.direction, k) : null;
}
/** 화면의 한 점이 맥의 바탕 화면에서는 어디인지 (pt) */
function local(x, y) {
  plane3.n.set(0, 0, 1).transformDirection(mac.face);
  plane3.p.set(SCREEN.x, SCREEN.y, SCREEN.z).applyMatrix4(mac.face);
  if (!meet(x, y, vB)) return [-1e4, -1e4];
  vB.applyMatrix4(mI.copy(mac.face).invert());
  return [(vB.x - SCREEN.x) / U, (SCREEN.y - vB.y) / U];
}
const mI = new T.Matrix4();
const inScreen = (u, v, m = 0) => u > -m && u < PT.w + m && v > -m && v < PT.h + m;
function lay(p, x, y) { // 잡은 창이 손끝을 따라갑니다. 화면 안에서는 화면 위를 미끄러지고, 테두리를 넘으면 공중으로 나옵니다
  const h = hand;
  p.held = p.held || pose();
  if (h.flat) {
    const [u, v] = local(x, y);
    if (inScreen(u, v, 14)) { h.over = false; h.home = [h.home0[0] + u - h.u[0], h.home0[1] + v - h.u[1]]; p.dock(p.held.pos, p.held.rot, ...h.home, 0.005); return; }
    h.over = true;
    p.dock(vB, qA, u + h.home0[0] - h.u[0], v + h.home0[1] - h.u[1], 0.05);
    p.held.pos.copy(vB);
    p.held.rot.copy(qA).slerp(stage.cam.quaternion, 0.45);
    return;
  }
  if (!meet(x, y, vB)) return;
  p.held.pos.copy(vB).add(h.grip);
}
/** 손끝에 닿은 창. 화면을 떠나 떠 있는 창은 덮개를 접거나 몸통을 벌린 동안에도 만질 수 있습니다. 그래야 코드로 접은 덮개를 코드로 다시 엽니다 */
function hits(x, y) {
  const hit = at.dive ? null : panes.pick(stage.ray(x, y));
  return hit && (hit.p.free === 1 || lidOpen()) ? hit : null;
}
show.addEventListener('pointerdown', (e) => {
  moved = false;
  if (scene === 'product' || e.button || !mac || hand || e.target.closest('a, button')) return;
  const hit = hits(e.clientX, e.clientY);
  const p = hit && hit.p;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), spin: spin.v, tip: tip.v, key: -1, mouse: e.pointerType === 'mouse', p };
  if (p) {
    panes.raise(p);
    menu(p.id);
    hand.val = p === panes.code ? editor.at(hit.x, hit.y) : '';
    if (NUM[hand.val]) { hand.v0 = editor.roll[hand.val].to; editor.mark(hand.val); }
    hand.flat = p.home0 && /desk|type/.test(scene);
    hand.home0 = hand.home = p.home;
    if (hand.flat) hand.u = local(e.clientX, e.clientY);
    else { stage.cam.getWorldDirection(plane3.n); hand.n = plane3.n.clone(); plane3.p.copy(p.pos); const m = meet(e.clientX, e.clientY, vB); hand.grip = p.pos.clone().sub(m || p.pos); hand.o = p.pos.clone(); }
  } else {
    const i = mac.pickKey(stage.ray(e.clientX, e.clientY));
    if (i >= 0) { hand.key = i; mac.press(i, true); e.preventDefault(); }
  }
});
function drag(e) {
  const [dx, dy] = [e.clientX - hand.x, e.clientY - hand.y];
  if (!moved) {
    if (Math.hypot(dx, dy) < (hand.mouse ? 5 : 8)) return;
    if (!hand.mouse && !hand.armed && Math.abs(dy) > Math.abs(dx)) { hand = null; editor.mark(''); return; }
    moved = true;
    show.classList.add('is-turning');
  }
  if (NUM[hand.val]) { const [a, b, rate] = NUM[hand.val]; const v = Math.round(clamp(hand.v0 + dx * rate, a, b)); editor.set(hand.val, v); write(hand.val, v); return; }
  if (hand.p) {
    if (awake === hand.p) near(null);
    if (!hand.flat) { plane3.n.copy(hand.n); plane3.p.copy(hand.o); }
    lay(hand.p, e.clientX, e.clientY);
    return;
  }
  const soft = (x, m) => m * Math.tanh(x / m);
  spin.v = spin.to = hand.spin + soft(dx * 0.24, 70);
  if (hand.mouse) tip.v = tip.to = hand.tip + soft(dy * 0.12, 26);
  spin.s = tip.s = 0;
}
addEventListener('pointermove', (e) => {
  if (scene === 'product') return;
  if (hand && e.pointerId === hand.id && hand.key < 0) drag(e);
  if (!mac) return;
  if (mac.apart > 0.6) { // 떠오른 키캡은 손끝이 지나는 자리에서 더 솟습니다
    plane3.n.set(0, 1, 0);
    plane3.p.set(0, mac.root.position.y + 0.075, 0);
    const m = meet(e.clientX, e.clientY, vB);
    const on = m && Math.abs(m.x) < 0.19 && Math.abs(m.z) < 0.13;
    if (on) { const [x, z] = [m.x, m.z]; if (poke[2].v < 0.02) { poke[0].jump(x); poke[1].jump(z); } poke[0].to = x; poke[1].to = z; }
    poke[2].to = on ? 1 : 0;
  }
  if (e.pointerType !== 'mouse' || hand) return;
  const hit = e.target.closest?.('a, button') ? null : hits(e.clientX, e.clientY);
  const val = hit && hit.p === panes.code ? editor.at(hit.x, hit.y) : '';
  show.style.cursor = !hit ? '' : NUM[val] ? 'ew-resize' : val ? 'pointer' : 'grab';
  editor.mark(val);
  if (awake || reduced()) return;
  look[0].to = (e.clientX / stage.w - 0.5) * 2;
  look[1].to = (e.clientY / at.H - 0.5) * 2;
  if (scene === 'shut' || scene === 'end') { // 가까이 가면 덮개가 조금 들립니다
    const [x, y] = stage.project(0, 0.01, 0.05);
    peek.to = 5.5 * (1 - smooth(span(Math.hypot((e.clientX - x) * 0.7, e.clientY - y), 40, stage.w * 0.3)));
  }
});
// 손가락: 옆으로 끌거나 잠깐 눌렀다 끌면 창을 잡고, 곧장 위아래로 쓸면 페이지가 넘어갑니다
show.addEventListener('touchmove', (e) => {
  if (!hand || !hand.p || e.touches.length > 1) return;
  const t = e.touches[0];
  if (!hand.armed && !moved) hand.armed = performance.now() - hand.t > 170 || Math.abs(t.clientX - hand.x) > Math.abs(t.clientY - hand.y);
  if (hand.armed && e.cancelable) e.preventDefault();
}, { passive: false });
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  const { p, key, val, flat: flatly, over, home } = hand;
  if (key >= 0) mac.press(key, false);
  if (moved) {
    if (p && !NUM[val]) {
      if (p.held) {
        if (flatly && !over) { p.home = [clamp(home[0], 40 - p.w * 0.4, PT.w - 40 + p.w * 0.4), clamp(home[1], 40 + p.h / 2, PT.h - 60 + p.h / 2)]; p.loose = null; }
        else if (flatly || p.loose || p.out === 0) { p.loose = { pos: p.held.pos.clone().addScaledVector(p.vel, 0.12), rot: p.held.rot.clone() }; }
        else p.off.copy(p.held.pos).addScaledVector(p.vel, 0.12).sub(p.away.pos);
      }
      p.held = null;
      if (panes.heavy) panes.drop(p);
    } else spin.to = tip.to = 0;
    unclick(show);
    setTimeout(() => { moved = false; }, 60);
  } else if (e.type === 'pointerup' && key < 0) {
    if (val) { if (!NUM[val]) write(val); }
    else if (p && !(p === panes.code && scene === 'code') && !(p.phone && p.out === 1)) near(awake === p ? null : p);
    else if (awake) near(null);
    else if (/shut|end/.test(scene) && !hand.mouse) { peek.to = 9; later(700, () => { peek.to = 0; }); }
  }
  hand = null;
  editor.mark('');
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* 진짜 자판을 두드리면 3D 자판도 함께 눌립니다 */
const code0 = (e) => (e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code);
addEventListener('keydown', (e) => { if (lidOpen() && !e.repeat) mac.press(code0(e), true); });
addEventListener('keyup', (e) => { if (mac) mac.press(code0(e), false); });
addEventListener('blur', () => { if (mac) KEYS.forEach((k, i) => mac.press(i, false)); });

/* ---------- 노래 ---------- */
const pass = $('#pass');
const icon = { play: $('path', pass).getAttribute('d') };
function label() {
  const on = player.playing;
  $('span', pass).textContent = !on ? '맥에서 노래 틀기' : speaker === 'mac' ? 'iPhone으로 넘기기' : '맥으로 돌려보내기';
  $('path', pass).setAttribute('d', on ? 'M1 4.2h7.5V1.3L13.4 7l-4.9 5.7V9.8H1z' : icon.play);
  if (editor) editor.set('play', on);
}
show.addEventListener('app-play', label);
/** 듣던 마디 그대로 다른 기기로. 받은 쪽이 살짝 밀립니다 */
function handoff() {
  speaker = speaker === 'mac' ? 'phone' : 'mac';
  const to = speaker === 'mac' ? panes.music : panes.phone;
  if (!to.stuck && !reduced()) { to.vel.addScaledVector(to.facing(vA), -0.16); to.spin.x -= 0.9; }
  label();
}
pass.addEventListener('click', () => { if (player.playing) handoff(); else { speaker = 'mac'; player.start(); } });

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => { RES.value.set(w, h); if (wet) wet.size(w, h); };
stage.onresize = () => { if (mac) layout(); };
watchMotion(stage, at);
document.fonts.ready.then(() => { if (mac) layout(); });
function fallback() {
  stage.onresize = stage.onframe = null;
  mac = null;
  flatMac(show);
}
stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.start(async (s) => {
  const names = Object.keys(DOCK);
  const [m, f, e, wall, screen, background, canyon, ...maps] = await Promise.all([loadMac(), loadFleet(1), loadEditor(prints), prints.load('desk'), prints.load('phone', { srgb: true }),
    ...['mac/wall-m5.png', 'display/canyon.webp'].map((file) => picture('assets/' + file).then((img) => texture(img, false)).catch(() => null)),
    ...['pages', 'finder', 'photo', 'music', ...names.map((n) => `menu-${n}`)].map((n) => prints.load(n))]);
  editor = e;
  names.forEach((n, i) => { bars[n] = maps[4 + i]; });
  fleet = f;
  const sun = fleet.root.children.find((o) => o.isDirectionalLight);
  fleet.root.remove(sun, sun.target);
  fleet.paint(0, 'silver');
  fleet.screen(0, screen);
  const key = new T.DirectionalLight(0xffffff, 0.8);
  key.position.set(-0.4, 0.85, 0.7);
  mac = m;
  desktop = wall;
  // AR 모델 속 배경화면은 원래 UV 그대로, 가로로 긴 사진은 양쪽을 같은 폭만큼 덜어 냅니다.
  const hero = { map: background || mac.wall, width: 1 };
  artwork = { hero, canyon: canyon ? { map: canyon, width: (SCREEN.w / SCREEN.h) * canyon.image.height / canyon.image.width } : hero };
  panes = new Panes(stage, mac);
  const pics = { pages: maps[0], finder: maps[1], photo: maps[2], music: maps[3] };
  for (const [id, o] of Object.entries(SIZE)) panes.add({ id, ...o, ...(id === 'code' ? editor.pane : { map: pics[id] }), ...(id === 'pages' ? Poster.pane : id === 'music' ? Covers.pane : null) });
  panes.add({ id: 'phone', w: 375, h: 812, home: [1140, 404], phone: true, small: 0.86, W: PHONE.w, H: PHONE.h, R: 0.0118, base: PHONE.d / 2 });
  poster = await loadPoster(s, panes.pages, mac);
  covers = new Covers(s, panes.music, prints.page('music').slots);
  menu('finder');
  for (const p of panes.list) p.show.jump(0);
  wet = new Mirror({ y: BODY.foot, gain: 0.62 });
  wet.foot(0, 0, BODY.w / 2, BODY.d / 2, 0);
  s.onrender = (gl, cam) => { poster.draw(gl, cam); wet.draw(gl, cam, s.scene, at.wet, swap); };
  s.linger = 240;
  s.onwarm = (gl, cam) => { seam.uLeak.value = 1; covers.set(2.3, cam); covers.u = null; poster.set(0); poster.draw(gl, cam); wet.draw(gl, cam, s.scene, 1, swap); cut(PRINT.shut, 0, 0, 40); }; // 갈라지는 글자도 처음 그릴 때 멈추므로 미리 한 번 갈라 둡니다
  s.scene.add(dawn.mesh, mac.root, mac.desk, mac.haze, wet.mesh, panes.group, covers.group, fleet.root, key);
  layout();
  scroll.jump(scrollY);
  mac.open(read('lid', scrollY));
  mac.update();
  stage.aim();
  panes.eye.copy(stage.cam.matrixWorld);
  frame(0.001);
  panes.list.forEach((p) => p.jump());
  mac.root.updateMatrixWorld(true);
}).then((s) => {
  cross.start();
  if (!reduced()) covers.load();
  s.onframe = frame;
  label();
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.warn(e); fallback(); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, stage, prints, get poster() { return poster; }, get covers() { return covers; }, player, at, tr, by, spin, tip, peek, look, bend, face, pry, poke, scroll, cross, voices, open, hide, gravity, paint, write, near, handoff, layout, T, keys: KEYS, get panes() { return panes; }, get mac() { return mac; }, get wet() { return wet; }, get fleet() { return fleet; }, get scene() { return scene; }, get awake() { return awake; }, get editor() { return editor; } } });
