/* =====================================================================
   Mac 페이지. 덮개가 이 방의 조명 스위치입니다.

     닫힌 맥에서 새는 빛 → 열면 새벽 → 책상 → 자판에서 종이로 → 창이 화면 밖으로 → iPhone 꺼내기 → 코드로 맥 움직이기 → 벌리면 여덟 겹 → 덮으면 밤

   방의 밝기는 스크롤이 아니라 덮개의 각도에서 나옵니다. 그래서 코드에서 덮개를 닫아도 밤이 옵니다.
   창과 iPhone은 저마다 스프링으로 제자리를 찾아갑니다(js/panes.js). 스크롤은 어디로 갈지만 정합니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, reduced } from './stage.js';
import { loadMac, shared, seam, sunset, SCREEN, PT, BODY, KEYS } from './laptop.js';
import { Panes, U } from './panes.js';
import { Mirror } from './mirror.js';
import { loadFleet, RES, PHONE, SCREEN as GLASS } from './fleet.js';
import { Cross } from './cross.js';
import { ink, tint, sound, flat, Voices } from './site.js';
import { Desk } from '../apps/mac.js';
import { Finder } from '../apps/finder.js';
import { MacMusic } from '../apps/mac-music.js';
import { Pages } from '../apps/pages.js';
import { Photo } from '../apps/photo.js';
import { Code } from '../apps/code.js';

const $ = (q, el = document) => el.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const stage = new Stage($('#stage'));
const room = Object.assign(document.createElement('div'), { className: 'room', innerHTML: '<div class="dawn"></div>' });
const dawn = room.firstChild;
show.prepend(room);
const { TRACKS, ALBUMS } = Kit.data;

/* ---------- 창 여섯 개 ---------- */
const SIZE = {
  pages: { w: 900, h: 640, r: 24, home: [676, 420] },
  finder: { w: 720, h: 440, r: 24, home: [610, 566] },
  photo: { w: 800, h: 480, r: 24, home: [838, 500], dark: true },
  code: { w: 640, h: 488, r: 24, home: [676, 420], dark: true },
  music: { w: 960, h: 661, r: 15, home: [506, 390] },
};
const desk = new Desk({ act });
const deskPlane = stage.plane({ el: desk.el, w: PT.w, h: PT.h, matrix: null, rect: SCREEN, on: false });
const overPlane = stage.plane({ el: desk.over, w: PT.w, h: PT.h, matrix: null, rect: SCREEN, on: false });
stage.back.append(desk.el, desk.over);
desk.local = (e) => stage.local(overPlane, e.clientX, e.clientY);
const wins = Object.fromEntries(Object.entries(SIZE).map(([id, o]) => [id, desk.win(id, o)]));
let panes = {};
const music = new MacMusic(wins.music.body, { full, pass: () => { if (!panes.phone.show.to) open('phone'); handoff(); } });
music.queue = ['idol', 'irisout', 'lemon', 'mayonaka', 'nightdancer', 'value', 'kickback', 'gurenge', 'plastic', 'yorukake', 'bling', 'specialz'].filter((t) => TRACKS[t]);
music.at = 0;
music.showTrack();
/* 노래는 맥과 iPhone 가운데 마지막에 튼 쪽에서 납니다. 막대와 빛은 그쪽을 따라갑니다 */
let speaker = music;
const player = { el: show, get playing() { return speaker.playing; }, get track() { return speaker.track; }, get audio() { return speaker.audio; }, toggle: () => speaker.toggle() };
const song = () => { const t = TRACKS[player.track]; return { title: t.title, artist: t.artist, cover: Kit.cover(t.album) }; };
const apps = {
  music,
  pages: new Pages(wins.pages.body, { act, song }),
  finder: new Finder(wins.finder.body, { act, song: { title: TRACKS.idol.title, cover: Kit.cover(TRACKS.idol.album, true) } }),
  photo: new Photo(wins.photo.body),
  code: new Code(wins.code.body, { on: write }),
};
const { pages, code } = apps;
desk.apps = { ...apps, phone: { out: false } };

const device = Object.assign(document.createElement('div'), { className: 'device', innerHTML: '<div class="device__app"></div><button class="win__wake" type="button" aria-label="iPhone의 음악 앱 켜기"></button>' });
device.body = device.firstChild;
device.wake = device.lastChild;
const pocket = window.MusicApp.mount(device.body, { full: false, start: 'home' });
stage.back.append(...Object.values(wins), device);
for (const el of [...Object.values(wins), device]) el.body.inert = true;
desk.over.inert = true;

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
  vA.set(x * 2 - 1, 1 - (y * at.H * 2) / stage.h, 0.5).unproject(c).sub(c.position);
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
  v.sy = (o.cy - 0.5) * at.H - (stage.h - at.H) / 2 - Math.max(0, scrollY - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
}
const SLIT = 0.0038;                       // 덮은 맥에서 덮개와 몸통 사이의 높이
const CAM = ['az', 'el', 'd', 'ty', 'tz', 'cx', 'cy'];
const eyeAt = (s) => Object.fromEntries(CAM.map((k) => [k, read(k, s)]));

function layout() {
  const H = innerHeight;
  const zero = show.getBoundingClientRect().top;
  const [D, W, O, P, C, A, E] = ['.s-desk', '.s-type', '.s-out', '.s-phone', '.s-code', '.s-apart', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, D, W, O, P, C, A, E, end: show.offsetHeight - H });
  // 글이 차지한 높이. 좁은 화면에서는 창과 iPhone이 이 사이에 섭니다
  const pad = (n, k) => parseFloat(getComputedStyle(n.closest('.pin'))[k]);
  const head = (q) => { const n = $(`${q} .text`); return 1 - (n.offsetHeight + pad(n, 'paddingBottom')) / H; };
  const words = $('.out__words');
  Object.assign(at, { sky: (words.offsetHeight + pad(words, 'paddingTop')) / H, phoneTop: head('.s-phone'), codeTop: head('.s-code') });
  narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  cross.measure();
  const asp = stage.w / stage.h;
  const vh = H / stage.h;
  // 너비 w가 화면의 fw만큼, 높이 h가 fh만큼을 넘지 않는 거리
  const fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * vh * 2 * tan));
  at.fit = fit;
  const n = narrow;
  const [w, z] = [BODY.w, 0.24];
  const { end } = at;
  Object.assign(tr, {
    lid: [[0.1 * H, 3.4], [0.42 * H, 14, (t) => t * t], [D - 0.05 * H, 107, (t) => 1 - (1 - t) ** 2.2], [A - 0.3 * H, 107], [A + 0.6 * H, 116], [E - 1.3 * H, 116], [E - 0.5 * H, 107], [E - 0.25 * H, 107], [end - 0.1 * H, 0, smoother]],
    apart: [[A - 0.62 * H, 0], [A + 0.75 * H, 1, (t) => t], [E - 1.75 * H, 1], [E - 0.5 * H, 0, (t) => t]],
    az: [[0, -19], [D - 0.1 * H, n ? 0 : 17, smoother], [D + 0.9 * H, n ? 0 : 12], [W, n ? 0 : -15, smoother], [O - 0.95 * H, n ? 0 : -10], [O, 0], [P - 0.9 * H, 0], [P, n ? 0 : -24, smoother], [C - 0.95 * H, n ? 0 : -18], [C, n ? -16 : 20, smoother], [A - 0.8 * H, n ? -16 : 20], [A + 0.55 * H, -24, smoother], [A + 1.35 * H, -58], [E - 1.1 * H, -30], [E - 0.2 * H, -12, smoother], [end, -19]],
    el: [[0, 9], [D, 9], [D + 0.9 * H, 9], [W, 31, smoother], [O - 0.95 * H, 31], [O, 11], [P - 0.9 * H, 11], [P, 13], [C, 14], [A - 0.8 * H, 14], [A + 0.55 * H, 24], [A + 1.35 * H, 12], [E - 1.1 * H, 22], [E - 0.2 * H, 13], [end, 9]],
    d: [[0, fit(w, n ? 0.78 : 0.6, 0.12, 0.5)], [0.5 * H, fit(w, n ? 0.8 : 0.56, 0.18, 0.5)], [D, fit(w, n ? 0.86 : 0.55, z, 0.62)], [D + 0.9 * H, fit(w, n ? 0.86 : 0.55, z, 0.62)], [W, fit(w, n ? 0.94 : 0.58, 0.33, n ? 0.56 : 0.79)], [O - 0.95 * H, fit(w, n ? 0.94 : 0.58, 0.33, n ? 0.56 : 0.79)], [O, fit(w, n ? 0.62 : 0.36, z, 0.42)], [P - 0.9 * H, fit(w, n ? 0.62 : 0.36, z, 0.42)], [P, fit(w, n ? 0.8 : 0.47, z, 0.54)], [C - 0.95 * H, fit(w, n ? 0.8 : 0.47, z, 0.54)], [C, fit(w, n ? 0.72 : 0.46, z, 0.54)], [A - 0.8 * H, fit(w, n ? 0.72 : 0.46, z, 0.54)], [A + 0.55 * H, n ? fit(0.44, 0.94) : fit(0.38, 0.62, 0.36, 0.82)], [E - 1.4 * H, n ? fit(0.44, 0.94) : fit(0.38, 0.62, 0.36, 0.82)], [E - 0.2 * H, fit(w, n ? 0.72 : 0.5, z, 0.54)], [end, fit(w, n ? 0.8 : 0.54, 0.12, 0.5)]],
    ty: [[0, 0], [0.4 * H, 0.03], [D, 0.092], [D + 0.9 * H, 0.092], [W, 0.075], [O - 0.95 * H, 0.075], [O, 0.092], [A - 0.6 * H, 0.092], [A + 0.55 * H, 0.158], [E - 1.4 * H, 0.158], [E - 0.4 * H, 0.092], [E - 0.2 * H, 0.092], [end, 0]],
    tz: [[0, 0], [D, -0.04], [D + 0.9 * H, -0.04], [W, 0], [O - 0.95 * H, 0], [O, -0.04], [E - 0.2 * H, -0.04], [end, 0]],
    cx: [[0, n ? 0.5 : 0.56], [D, n ? 0.5 : 0.65], [D + 0.9 * H, n ? 0.5 : 0.65], [W, n ? 0.5 : 0.655], [O - 0.95 * H, n ? 0.5 : 0.655], [O, 0.5], [P - 0.9 * H, 0.5], [P, n ? 0.5 : asp > 1.75 ? 0.6 : 0.53], [C - 0.95 * H, n ? 0.5 : asp > 1.75 ? 0.6 : 0.53], [C, n ? 0.5 : 0.7], [A - 0.8 * H, n ? 0.5 : 0.7], [A + 0.4 * H, n ? 0.5 : 0.62], [E - 1.0 * H, n ? 0.5 : 0.62], [end, 0.5]],
    cy: [[0, 0.6], [D, n ? 0.36 : 0.53], [D + 0.9 * H, n ? 0.36 : 0.53], [W, n ? 0.4 : 0.555], [O - 0.95 * H, n ? 0.4 : 0.555], [O, 0.66], [P - 0.9 * H, 0.66], [P, n ? 0.3 : 0.43], [C - 0.95 * H, n ? 0.3 : 0.43], [C, n ? 0.3 : 0.44], [A - 0.8 * H, n ? 0.3 : 0.44], [A + 0.55 * H, n ? 0.36 : 0.49], [E - 1.2 * H, n ? 0.36 : 0.49], [end, 0.72]],
  });
  // 좁은 화면에서는 글이 기기 위를 지나가지 않도록 장면마다, 넓은 화면에서는 코드 창 밑으로 들어가는 글만 먼저 거둡니다: 끝나는 자리와 사라지는 길이
  for (const p of at.pins || []) p.el.style.opacity = '';
  const leave = (q, stop, fade) => ({ el: $(`${q} .pin.over .text`), end: stop - H, fade, v: -1 });
  at.pins = [{ el: $('.s-end .text'), end: null, v: -1 }, leave('.s-code', A, 0.06), leave('.s-apart', E, 0.14)];
  if (n) at.pins.push(leave('.s-desk', W, 0.14), leave('.s-type', O, 0.14), leave('.s-out', P, 0.14), leave('.s-phone', C, 0.14));
  if (!panes.list) return;
  // 코드 창은 위쪽 막대와 글 사이에 다 들어오게
  const [bar, room] = [nav.offsetHeight / H, at.codeTop - 0.03];
  at.codeD = fit(panes.code.W, 0.42, panes.code.H, room - bar);
  const half = panes.code.H / (at.codeD * 2 * tan * vh) / 2;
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
let fleet;
let wet;
const spin = new Spring(0, 60, 12);        // 손으로 돌린 각도
const tip = new Spring(0, 60, 12);
const near = new Spring(0, 52, 15);        // 맥 가까이
const peek = new Spring(0, 70, 13);        // 닫힌 덮개를 들추는 각도
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)]; // 손끝을 따라 고개를 조금 돌립니다
const bend = new Spring(0, 90, 15);        // 코드로 바꾼 덮개 각도와 원래 각도의 차이
const stoop = new Spring(0, 26, 9.4);      // 중력을 켜면 책상을 내려다봅니다
const face = new Spring(0, 70, 14);        // 코드로 바꾼 방향과 원래 방향의 차이
const pry = new Spring(0, 60, 14);         // 코드로 벌린 정도와 원래 정도의 차이
const thud = new Spring(0, 260, 13);       // 다 합쳐지는 순간의 떨림
const poke = [new Spring(0, 90, 16), new Spring(0, 90, 16), new Spring(0, 40, 11)]; // 떠오른 키캡 밑의 손끝: 자리와 세기
const scroll = new Spring(scrollY, 260, 32);
const cross = new Cross(stage, { come: 1.9, go: 1.15 }); // 빛 한 줄에서 열리고, 떠날 때는 다시 그 한 줄이 됩니다
const flood = Object.assign(document.createElement('div'), { className: 'flood', hidden: true, ariaHidden: 'true', k: 0 }); // 떠날 때 틈에서 쏟아져 방을 채우는 빛
show.append(flood);
const by = { lid: null, turn: null, apart: null };      // 코드에서 정한 값
const watch = new Watch();
let time = 0;
let wave = 0;                              // 떠오른 키캡이 일렁이는 때
let scene = '';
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
  for (const x of [spin, tip, near, peek, bend, face, pry, thud, stoop, ...poke, ...look]) x.step(dt);
  cross.step(dt);
  voices.step(dt);
  needles((i) => voices.at(i));

  const now = s < D - H * 0.5 ? 'shut' : s < W - H * 0.62 ? 'desk' : s < O - H * 0.62 ? 'type' : s < P - H * 0.62 ? 'out' : s < C - H * 0.62 ? 'phone' : s < A - H * 0.6 ? 'code' : s < E - H * 0.45 ? 'apart' : 'end';
  if (now !== scene) enter(now);
  if (awake && Math.abs(raw - woke) > H * 0.16) setAwake(null);

  // 덮개와 방
  const lid0 = read('lid', s);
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
  const dusk = smooth(span(apart, 0.01, 0.3));
  const day = smooth(span(lid, 22, 74)) * (1 - dusk);
  const g = span(lid, 14, 84) * (1 - dusk);

  // 카메라
  const turn0 = read('az', s);
  if (by.turn !== null) face.to = -by.turn - turn0;
  const eye = eyeAt(s);
  eye.az += face.v - spin.v - look[0].v * 2.4;
  eye.el = clamp(eye.el + tip.v + look[1].v * 1.5 + 15 * stoop.v, 1, 74);
  eye.d *= 1 - 0.05 * stoop.v;
  eye.cy -= 0.09 * stoop.v;
  const wide = smooth(clamp(pry.v)); // 코드로 벌리면 한 걸음 물러섭니다
  eye.d *= 1 + 0.26 * wide;
  eye.ty += 0.062 * wide;
  eye.cx += (narrow ? 0 : 0.02) * wide;
  const n = smooth(near.v);
  if (n > 0) {
    vA.set(SCREEN.x + SCREEN.w / 2, SCREEN.y - SCREEN.h / 2, SCREEN.z).applyMatrix4(mac.face);
    const to = { az: 0, el: lid - 90, d: narrow ? fit(SCREEN.w * 0.54, 1) : fit(SCREEN.w, 0.985, SCREEN.h, 0.88), ty: vA.y, tz: vA.z, cx: 0.5, cy: narrow ? 0.5 : 0.53 };
    for (const k of CAM) eye[k] = lerp(eye[k], to[k], n);
  }
  if (edge > 0) {
    const { x, y, w } = cross.goal;
    const to = { az: 360 * Math.round(eye.az / 360), el: 0, d: fit(BODY.w, w / stage.w / 0.975) + BODY.d / 2, ty: SLIT, tz: 0, cx: x / stage.w, cy: (y + Math.max(0, raw - at.end)) / H };
    for (const k of CAM) eye[k] = lerp(eye[k], to[k], edge);
    cross.show(cross.out > 0 ? smooth(span(cross.out, 0.3, 0.58)) : 1 - smooth(span(cross.in, 0.1, 0.5)));
  }
  const pour = span(cross.out, 0.56, 1) ** 2.2;
  if (pour !== flood.k) { flood.k = pour; flood.hidden = !pour; flood.style.top = `${cross.goal.y}px`; flood.style.transform = `scaleY(${(pour * H * 0.042).toFixed(3)})`; }
  aimAt(eye);
  if (n > 0 && narrow) stage.view.sx += pan.v * n;
  stage.aim();

  // 새벽: 화면에서 번져 나온 빛이 방을 다 채우면 종이가 됩니다
  const [cx, cy] = stage.project(0, 0.11, 0, mac.face);
  const far = Math.hypot(Math.max(cx, stage.w - cx), Math.max(cy, stage.h - cy));
  const k = (g ** 1.7 * far * 1.04) / (0.58 * 450);
  const mode = g >= 1 ? 'day' : g <= 0 ? 'night' : 'dawn';
  if (mode !== room.__m) { room.__m = mode; room.style.background = mode === 'day' ? '#f5f5f7' : '#000'; dawn.style.visibility = mode === 'dawn' ? '' : 'hidden'; }
  if (mode === 'dawn') dawn.style.transform = `translate(${(cx - 450).toFixed(1)}px, ${(cy - 450).toFixed(1)}px) scale(${k.toFixed(4)})`;
  const reach = 0.86 * 450 * k; // 이 안에서는 검은 글자가, 밖에서는 흰 글자가 읽힙니다
  const lit = (x, y) => mode === 'day' || (mode === 'dawn' && reach > Math.hypot(x - cx, y - cy));
  const bright = lit(stage.w - 60, 26) || (pour > 0 && pour * H * 0.66 > cross.goal.y);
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
  seam.uLeak.value = smooth(span(lid, 0.15, 3)) * (1 - smooth(span(lid, 16, 52))) * (0.9 + 0.7 * beat + (calm ? 0 : 0.06 * Math.sin(time * 1.1)));
  const vivid = 1 - smooth(span(lid, 30, 70));
  lamps.forEach((c, i) => sunset(c, ((i % 4) + 0.5) * 1.3 + drift * 0.7).lerp(WALL[i], 1 - vivid));
  mac.shine(lamps, desk.light * lerp(0.95 + 0.7 * beat, 0.05, day) * (1 + 7 * dusk), smooth(span(lid, 9, 15)));
  at.room = [day, (1 - day) * smooth(span(lid, 8, 24)), 0.34 * dusk];
  mac.room(...at.room);

  // 창
  panes.on = deskPlane.on = overPlane.on = lid > 8;
  panes.dim = 0.07 + 0.93 * day;
  fleet.dim(panes.dim);
  for (const [id, i] of Object.entries(outs)) panes[id].out = stagger(O - 0.8 * H, P - 1.05 * H, i)(s);
  const p = panes.phone;
  p.out = smooth(span(s, P - 0.75 * H, P - 0.05 * H)) * (1 - smooth(span(s, C - 1.05 * H, C - 0.5 * H)));
  p.twist = 360 * RAD * p.out;
  if (scene === 'code' && awake !== panes.code) panes.code.pin = narrow ? anchor(panes.code.pin || pose(), 0.5, at.codeTop - 0.19, fit(panes.code.W, 0.92, panes.code.H, 0.32)) : anchor(panes.code.pin || pose(), 0.27, at.codeY, at.codeD, 13);
  if (awake && awake.id && awake.zoom) anchor(awake.pin, 0.5, 0.53, fit(awake.W * awake.size, narrow ? 0.94 : 0.8, awake.H * awake.size, 0.8));
  at.wet = 1 - smooth(span(g, 0.08, 0.45));   // 방이 밝아지면 바닥은 마릅니다
  mac.update();
  mac.mist(stage.cam);
  const busy = [panes.step(dt, calm), glide(dt), loft(dt), panes.open(tops(dt))].some(Boolean);
  panes.sort();
  frost();
  desk.apps.phone.out = p.show.to > 0 && p.real > 0.1;
  desk.ghost.classList.toggle('is-on', desk.apps.phone.out);
  fleet.root.visible = panes.on && p.show.v > 0.02;
  fleet.matrices[0].copy(p.matrix);
  p.matrix.toArray(fleet.iMat.array, 0);
  fleet.uInv.value[0].copy(p.matrix).invert();
  fleet.commit();

  // 코드에는 늘 맥의 지금이 적힙니다
  code.set('lid', lid);
  code.set('apart', apart * 100);
  code.set('turn', -(((eye.az + 180) % 360 + 360) % 360 - 180));

  const down = mac.step(dt);
  const v = stage.view;
  const moved3 = watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, lid, near.v, desk.light, apart, thud.v, cross.in, cross.out]);
  const flowing = !calm && (seam.uLeak.value > 0.004 || apart > 0 || (day < 1 && voices.level > 0));
  return moved3 || busy || down || flowing || touched() ? true : false;
}
/** 젖은 바닥에 비칠 모습: 책상과 창은 빼고, 틈에 걸린 빛은 바닥 밑의 눈을 보고 섭니다 */
let kept;
function swap(on, eye) {
  const list = [mac.desk, panes.group, fleet.root];
  if (on) kept = list.map((o) => o.visible);
  list.forEach((o, i) => { o.visible = on ? false : kept[i]; });
  mac.mist(on ? eye : stage.cam);
  mac.room(at.room[0], at.room[1], at.room[2] * (on ? 0.25 : 1));   // 바닥을 보는 쪽에는 조명이 들지 않습니다
}
/* 새벽의 가장자리가 글 위를 지나면, 글자도 그 선을 따라 검은 쪽과 흰 쪽으로 갈립니다 */
const NONE = [];
const PRINT = Object.fromEntries(['shut', 'code', 'apart', 'end'].map((k) => [k, [...document.querySelectorAll(`.s-${k} :is(.title, .headline, .lead), .nav__home, .nav nav a`)]]));
const onward = $('.s-end .btn');
let split = NONE;
function cut(list, x, y, r) {
  if (list !== split) { for (const n of split) n.classList.remove('is-split'); for (const n of list) n.classList.add('is-split'); split = list; }
  for (const n of list) { const b = n.getBoundingClientRect(); n.style.setProperty('--edge', `${r.toFixed(1)}px at ${(x - b.left).toFixed(1)}px ${(y - b.top).toFixed(1)}px`); }
}
let _touch = '';
const touched = () => { const t = shared.uTouch.value; const k = `${t.x.toFixed(4)},${t.y.toFixed(4)},${t.z.toFixed(2)}`; const hit = k !== _touch; _touch = k; return hit; };

/* ---------- 장면이 바뀔 때 ---------- */
const OPEN = { shut: [], desk: ['phone', 'music'], type: ['music', 'pages'], out: ['phone', 'pages', 'photo', 'code', 'finder', 'music'], phone: ['photo', 'music', 'phone'], code: ['photo', 'phone', 'music', 'code'], apart: [], end: [] };
/* 무대의 시계로 재는 예약. 탭을 가렸다 와도 차례가 뒤섞이지 않습니다 */
let clock = 0;
let todo = [];
const later = (ms, fn) => todo.push([clock + ms, fn]);
function enter(now) {
  const first = !scene;
  scene = now;
  todo = [];
  spin.to = tip.to = peek.to = 0;
  spin.v = ((spin.v + 180) % 360 + 360) % 360 - 180;
  if (now !== 'code') { by.lid = by.turn = by.apart = null; bend.to = face.to = pry.to = 0; }
  poke[2].to = 0;
  if (awake) setAwake(null);
  music.closeNow(true);
  held = false;
  gravity(false);
  for (const p of panes.list) { p.loose = null; if (p !== panes.code || now !== 'code') p.pin = null; }
  const list = OPEN[now];
  panes.list.forEach((p) => { if (!list.includes(p.id) && p.show.to) hide(p.id); });
  // 창은 Dock에서 하나씩 튀어나옵니다
  const lead = list[list.length - 1];
  list.forEach((id, i) => { if (panes[id].show.to && id !== lead) return; if (first || reduced()) open(id, true, true); else later(60 + i * 130, () => open(id, false, true)); });
  if (now !== 'shut' && now !== 'desk') apps.photo.load();
  code.el.closest('.win').body.inert = now !== 'code';
  panes.code.el.wake.hidden = now === 'code';
}

/* ---------- 창 다루기 ---------- */
function open(id, instant, quiet) {
  const p = panes[id];
  if (!p.show.to) { p.from = desk.spot(id); p.show.to = 1; p.off.set(0, 0, 0); if (instant) p.show.jump(1); }
  panes.raise(p);
  desk.show(id, true);
  desk.front(id);
  if (id === 'photo') apps.photo.load();
  if (!quiet && awake && awake !== 'desk' && awake !== p) setAwake(p); // 한 창만 보고 있었으면 새로 연 창으로 옮겨 갑니다
  if (panes.heavy) later(420, () => { if (panes.heavy && p.show.to) panes.drop(p, true); });
}
function hide(id) {
  const p = panes[id];
  if (awake === p) setAwake(null);
  if (id === 'music') music.closeNow(true);
  p.from = desk.spot(id);
  p.show.to = 0;
  p.falling = false;
  p.loose = null;
  desk.show(id, false);
  if (desk.app !== id) return;
  const next = panes.list.filter((q) => q.show.to).sort((a, b) => b.lift - a.lift)[0];
  desk.front(next ? next.id : 'finder');
}
/** iPhone을 화면 밖으로 꺼내거나, 다시 집어넣습니다 */
function pull() {
  const p = panes.phone;
  if (p.loose) { p.loose = null; return; }
  open('phone');
  p.loose = pose();
  p.dock(p.loose.pos, p.loose.rot, p.home[0] - 30, p.home[1] + 14, 0.07);
  p.loose.rot.multiply(qA.setFromEuler(eA.set(0.04, -0.34, 0.03)));
}
/* Dock, 메뉴, 제어 센터, Finder, 신호등이 모두 act로 옵니다. '앱:일' 꼴은 그 앱에 건넵니다 */
const DO = {
  open, hide, pull,
  run: (id) => desk.run(id),
  near: (id) => { if (!panes[id].show.to) open(id); setAwake(awake === panes[id] ? null : panes[id]); },
  only: (id) => panes.list.forEach((p) => { if (p.id !== id && p.show.to) hide(p.id); }),
  gravity: () => gravity(!panes.heavy),
  paint: () => paint(),
  spill: () => spill(!desk.state.out),
  shut: () => { setAwake(null); scrollTo({ top: at.end, behavior: reduced() ? 'auto' : 'smooth' }); },
  toggle: () => speaker.toggle(),
  volume: (v) => music.volume(v),
  link: (href) => window.open(href, '_blank', 'noopener'),
};
const QUIET = /^(toggle|prev|next|shuffle|repeat|fav|radio|store)$/; // 창을 앞으로 부르지 않아도 되는 일
function act(name, v) {
  if (!mac) return;
  const [app, thing] = name.split(':');
  if (!thing) { if (DO[name]) DO[name](v); return; }
  if (speaker === pocket && /^(prev|next)$/.test(thing)) { pocket.step(thing === 'next' ? 1 : -1); return; }
  if (!QUIET.test(thing)) open(app);
  apps[app].act(thing, v);
}
/** 음악의 전체 화면 플레이어. 맥 앞에 앉아 있으면 맥 화면을 다 쓰고, 공중에 뜬 창이면 그 창만 채웁니다 */
let cover = null;
function full(el, on) {
  const p = panes.music;
  if (!on || awake !== 'desk' || !p.stuck) { if (cover) cover.left = 0.15; desk.full(false); return null; }
  desk.over.append(el);
  desk.full(true);
  cover = { el, t: 0, left: 1 };
  return [p.home[0] - p.w / 2, p.home[1] - p.h / 2 - 37, p.w / PT.w, p.h / (PT.h - 37)];
}
/** 창보다 위에 떠 있는 것들의 자리. 3D 캔버스가 그만큼 비켜 줍니다 */
function tops(dt) {
  const list = desk.tops();
  if (!cover) return list;
  cover.t += dt;
  if (cover.left < 1 && (cover.left -= dt) < 0) { cover = null; return list; }
  if (cover.t > 0.6) return [[0, 0, PT.w, PT.h, 0], ...list];
  const m = new DOMMatrix(getComputedStyle(cover.el).transform); // 커지는 동안에는 지금 크기를 따라갑니다
  return [[m.e, 37 + m.f, PT.w * m.a, (PT.h - 37) * m.d, 15], ...list];
}
/* 흐린 유리는 제자리에 멈춰 선 맨 앞 창에만 켭니다. 움직이는 동안에는 무겁습니다 */
let glass = null;
function frost() {
  const p = awake === 'desk' ? panes[desk.app] : awake;
  const el = p && !hand && near.still && p.vel.length() < 0.01 ? p.el : null;
  if (el === glass) return;
  if (glass) glass.classList.remove('is-live');
  if (el) el.classList.add('is-live');
  glass = el;
}
/** 화면에 열려 있던 창을 앞으로 쏟아 냅니다 */
function spill(on) {
  desk.state.out = on;
  const list = panes.list.filter((p) => p.show.to && !p.pin);
  list.forEach((p, i) => { if (!on) { p.loose = null; return; } p.loose = pose(); p.dock(p.loose.pos, p.loose.rot, p.home[0] + (p.home[0] - 676) * 0.18, p.home[1], 0.035 + i * 0.016); });
}
const heavy = $('#heavy');
function gravity(on) {
  if (panes.heavy === on) return;
  panes.gravity(on);
  desk.state.heavy = on;
  stoop.to = on ? 1 : 0;
  show.classList.toggle('is-heavy', on);
  heavy.textContent = on ? '중력 끄기' : '중력 켜기';
  code.set('gravity', on);
}
heavy.addEventListener('click', () => gravity(!panes.heavy));
function paint(e) {
  const black = desk.state.black = mac.black ? 0 : 1;
  code.set('color', black ? 'space black' : 'silver');
  mac.paint(black, reduced() ? null : e || [0, 0.0035, 0.066], new T.Color(black ? '#7a5cff' : '#ffb27a'));
}
/** 코드의 값이 바뀌면 */
function write(k, v) {
  if (!mac) return;
  if (k === 'lid') by.lid = v === null ? by.lid : v;
  if (k === 'apart') by.apart = v === null ? by.apart : v;
  if (k === 'turn') { if (v !== null) { spin.to = 0; by.turn = v; face.to = 0; } }
  if (k === 'color') paint();
  if (k === 'gravity') gravity(!panes.heavy);
  if (k === 'play') { if (player.playing) speaker.pause(); else { speaker = music; if (music.track === 'idol') music.start(); else music.play('idol'); } }
}

/* ---------- 가까이 가기 ---------- */
const leave = $('#leave');
const pan = new Spring(0, 90, 18);
let awake = null;     // null, 'desk', 또는 창 하나
let woke = 0;
function setAwake(to, x, y) {
  if (to === awake) return;
  const was = awake;
  awake = to;
  woke = scrollY;
  if (was && was.id) { was.el.body.inert = true; was.el.wake.hidden = false; if (was.zoom) { was.pin = null; was.zoom = false; if (panes.heavy) panes.drop(was); } }
  const inside = to === 'desk';
  near.to = inside ? 1 : 0;
  if (reduced()) near.jump(near.to);
  spin.to = tip.to = 0;
  desk.wake.hidden = inside;
  desk.over.inert = !inside;
  if (!inside) desk.shut();
  for (const p of panes.list) {
    const live = inside || p === to || (p === panes.code && scene === 'code');
    p.el.body.inert = !live;
    p.el.wake.hidden = live;
  }
  if (to && to.id && !(to.phone && to.out === 1)) { to.zoom = true; to.pin = pose(); anchor(to.pin, 0.5, 0.53, at.fit(to.W * to.size, narrow ? 0.94 : 0.8, to.H * to.size, 0.8)); }
  const zoom = inside || !!(to && to.zoom);
  leave.hidden = !zoom;
  show.classList.toggle('is-near', zoom);
  if (!to) { if (stage.back.contains(document.activeElement)) document.activeElement.blur(); return; }
  if (to.id) desk.front(to.id);
  if (inside && narrow) pan.jump(0);
  if (x == null) return;
  // 멀리서 Dock이나 메뉴 막대를 눌렀으면 그 단추까지 이어서 누릅니다. 창은 macOS처럼 첫 누름에 앞으로 나오기만 합니다
  const hit = document.elementFromPoint(x, y);
  const b = hit && desk.over.contains(hit) && hit.closest('button');
  if (b) b.click();
}
desk.wake.addEventListener('click', (e) => { if (!moved && lidOpen()) setAwake('desk', e.detail ? e.clientX : null, e.clientY); });
const lidOpen = () => mac && mac.angle > 60 && mac.apart < 0.02;
for (const el of [...Object.values(wins), device]) el.wake.addEventListener('click', (e) => {
  if (moved || !lidOpen()) return;
  const p = panes.list.find((q) => q.el === el);
  panes.raise(p);
  desk.front(p.id);
  setAwake(p.stuck && /desk|type/.test(scene) ? 'desk' : p);
});
leave.addEventListener('click', () => { setAwake(null); desk.wake.focus({ preventScroll: true }); });

/* ---------- 손: 창 끌기, 책상 돌리기, 3D 자판 ---------- */
let hand = null;
let moved = false;
const plane3 = { n: new T.Vector3(), p: new T.Vector3() };
/** 화면의 한 점이 평면(plane3)과 만나는 곳 */
function meet(x, y, out) {
  const r = stage.ray(x, y);
  const k = vA.copy(plane3.p).sub(r.origin).dot(plane3.n) / r.direction.dot(plane3.n);
  return k > 0 && k < 6 ? out.copy(r.origin).addScaledVector(r.direction, k) : null;
}
const inScreen = (u, v, m = 0) => u > -m && u < PT.w + m && v > -m && v < PT.h + m;
function lay(p, x, y) { // 잡은 창이 손끝을 따라갑니다. 화면 안에서는 화면 위를 미끄러지고, 테두리를 넘으면 공중으로 나옵니다
  const h = hand;
  p.held = p.held || pose();
  if (h.flat) {
    const [u, v] = stage.local(deskPlane, x, y);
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
show.addEventListener('pointerdown', (e) => {
  moved = false;
  if (e.button || !mac || hand) return;
  const el = e.target.closest('.win, .device');
  const p = el && panes.list.find((q) => q.el === el);
  const free = p && (e.target === el.wake || (e.target.closest('[data-grab]') && !e.target.closest('button')));
  if (p && awake === 'desk') { panes.raise(p); desk.front(p.id); }
  if (p ? !free : e.target.closest('a, input, .desk--over') || (e.target.closest('button') && e.target !== desk.wake)) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), spin: spin.v, tip: tip.v, key: -1, mouse: e.pointerType === 'mouse', p: null, pan: pan.v };
  if (free && lidOpen()) {
    hand.p = p;
    hand.flat = p.stuck || (p.home0 && /desk|type/.test(scene));
    hand.home0 = hand.home = p.home;
    if (hand.flat) hand.u = stage.local(deskPlane, e.clientX, e.clientY);
    else { stage.cam.getWorldDirection(plane3.n); plane3.p.copy(p.pos); const m = meet(e.clientX, e.clientY, vB); hand.grip = p.pos.clone().sub(m || p.pos); }
  } else if (!p && e.target !== desk.wake) {
    const i = mac.pickKey(stage.ray(e.clientX, e.clientY));
    if (i >= 0) { hand.key = i; mac.press(i, true); type(KEYS[i][0]); e.preventDefault(); }
  }
});
function drag(e) {
  const [dx, dy] = [e.clientX - hand.x, e.clientY - hand.y];
  if (!moved) {
    if (Math.hypot(dx, dy) < (hand.mouse ? 5 : 8)) return;
    if (!hand.mouse && !hand.armed && Math.abs(dy) > Math.abs(dx)) { hand = null; return; }
    moved = true;
    show.classList.add('is-turning');
  }
  if (hand.p) { lay(hand.p, e.clientX, e.clientY); return; }
  if (awake === 'desk') { if (narrow) { pan.jump(clamp(hand.pan + dx, -stage.w * 0.46, stage.w * 0.46)); } return; }
  const soft = (x, m) => m * Math.tanh(x / m);
  spin.v = spin.to = hand.spin + soft(dx * 0.24, 70);
  if (hand.mouse) tip.v = tip.to = hand.tip + soft(dy * 0.12, 26);
  spin.s = tip.s = 0;
}
addEventListener('pointermove', (e) => {
  if (hand && e.pointerId === hand.id && hand.key < 0) drag(e);
  if (!mac) return;
  if (awake === 'desk' && deskPlane.m) { // 3D 트랙패드 위의 손끝
    const [u, v] = stage.local(deskPlane, e.clientX, e.clientY);
    if (inScreen(u, v)) mac.touch((u / PT.w - 0.5) * 0.118, 0.0645 + (v / PT.h - 0.5) * 0.07, 1, e.buttons > 0); else mac.touch(0, 0.06, 0, false);
  }
  if (mac.apart > 0.6 && !awake) { // 떠오른 키캡은 손끝이 지나는 자리에서 더 솟습니다
    plane3.n.set(0, 1, 0);
    plane3.p.set(0, mac.root.position.y + 0.075, 0);
    const m = meet(e.clientX, e.clientY, vB);
    const on = m && Math.abs(m.x) < 0.19 && Math.abs(m.z) < 0.13;
    if (on) { const [x, z] = [m.x, m.z]; if (poke[2].v < 0.02) { poke[0].jump(x); poke[1].jump(z); } poke[0].to = x; poke[1].to = z; }
    poke[2].to = on ? 1 : 0;
  }
  if (e.pointerType === 'mouse' && !hand && !awake && !reduced()) {
    look[0].to = (e.clientX / stage.w - 0.5) * 2;
    look[1].to = (e.clientY / at.H - 0.5) * 2;
    if (scene === 'shut' || scene === 'end') { // 가까이 가면 덮개가 조금 들립니다
      const [x, y] = stage.project(0, 0.01, 0.05);
      peek.to = 5.5 * (1 - smooth(span(Math.hypot((e.clientX - x) * 0.7, e.clientY - y), 40, stage.w * 0.3)));
    }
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
  const { p, key, flat: flatly, over, home } = hand;
  if (key >= 0) mac.press(key, false);
  if (moved) {
    if (p) {
      if (flatly && !over) { p.home = [clamp(home[0], 40 - p.w * p.k * 0.4, PT.w - 40 + p.w * p.k * 0.4), clamp(home[1], 40 + (p.h * p.k) / 2, PT.h - 60 + (p.h * p.k) / 2)]; p.loose = null; } else if (flatly || p.loose || p.out === 0) { p.loose = { pos: p.held.pos.clone().addScaledVector(p.vel, 0.12), rot: p.held.rot.clone() }; } else p.off.copy(p.held.pos).addScaledVector(p.vel, 0.12).sub(p.away.pos);
      p.held = null;
      if (panes.heavy) panes.drop(p);
    } else { spin.to = tip.to = 0; pan.to = pan.v; }
    addEventListener('click', (c) => { if (show.contains(c.target)) { c.stopPropagation(); c.preventDefault(); } }, { capture: true, once: true });
    setTimeout(() => { moved = false; }, 60);
  } else if (/shut|end/.test(scene) && !p && key < 0 && !hand.mouse) { peek.to = 9; later(700, () => { peek.to = 0; }); }
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* ---------- 자판: 진짜 자판과 3D 자판이 같은 곳으로 갑니다 ---------- */
const LETTER = /^(Key[A-Z]|Digit\d|Numpad\d|Minus|Equal|Bracket\w+|Backslash|Semicolon|Quote|Backquote|Comma|Period|Slash)$/;
let held = false;    // 3D 자판의 Shift는 한 번 누르면 다음 글자까지 갑니다
let script = '';     // 쓰던 입력 언어를 따라갑니다
/** 누른 자판 하나를 맨 앞의 앱에 보냅니다. e가 없으면 3D 자판을 누른 것입니다. 앱이 받았으면 true */
function type(c, e) {
  const id = awake && awake !== 'desk' ? awake.id : desk.app;
  if (!panes[id] || !panes[id].show.to) return false;
  if (id === 'music') return music.key({ code: c });
  if (id !== 'pages') return false;
  if (!awake && !pages.open && LETTER.test(c)) { // 글자가 먼저 오면 고르던 종이를 폅니다. 빈 종이라면 첫 줄을 큼직한 제목으로
    const blank = pages.pick === 'blank';
    pages.make();
    if (blank) { pages.format('style', 'title'); pages.act('zoom', 125); }
  }
  const shift = e ? e.shiftKey : held;
  const done = pages.key({ code: c, shift, meta: !!e && (e.metaKey || e.ctrlKey), caps: !!e && e.getModifierState('CapsLock') });
  if (!e) held = /^Shift/.test(c) && !held;
  if (done && !awake && pages.glyph) lift(c, pages.glyph);
  return done;
}
addEventListener('keydown', (e) => {
  if (!mac || e.isComposing) return;
  const c = e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code;
  if (lidOpen() && !e.repeat) mac.press(c, true);
  const on = e.target.closest ? e.target : document.body;
  if (c === 'Escape' && awake) {
    const app = apps[awake === 'desk' ? desk.app : awake.id];
    if (!(awake === 'desk' && desk.shut()) && !(app && app.escape && app.escape())) { setAwake(null); desk.wake.focus({ preventScroll: true }); }
    e.preventDefault();
    return;
  }
  if (on.closest('input:not([type="range"]), textarea, [role="slider"], [contenteditable="true"]')) return;
  if (on.closest('button, a') && (c === 'Space' || c === 'Enter')) return;
  const meta = e.metaKey || e.ctrlKey || e.altKey;
  if (!awake && (scene !== 'type' || desk.app !== 'pages' || meta || !(LETTER.test(c) || (pages.open && /^(Space|Enter|Backspace)$/.test(c))))) return;
  const kind = /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(e.key) ? 'ko' : /^[a-z]$/i.test(e.key) ? 'en' : '';
  if (kind && kind !== script && !meta) { script = kind; if (kind !== pages.lang) pages.key({ code: 'CapsLock' }); }
  if (type(c, e) || (awake && !meta && /^(Space|Arrow|Page|Home|End)/.test(c))) e.preventDefault(); // 가까이 있는 동안에는 자판이 페이지를 넘기지 않습니다
});
addEventListener('keyup', (e) => { if (mac) mac.press(e.key === 'HangulMode' || e.code === 'Lang1' ? 'CapsLock' : e.code, false); });
addEventListener('blur', () => { if (mac) KEYS.forEach((k, i) => mac.press(i, false)); });

/* ---------- 노래 ---------- */
const pass = $('#pass');
const icon = { play: $('path', pass).getAttribute('d') };
function label() {
  const on = player.playing;
  $('span', pass).textContent = !on ? '맥에서 노래 틀기' : speaker === music ? 'iPhone으로 넘기기' : '맥으로 돌려보내기';
  $('path', pass).setAttribute('d', on ? 'M1 4.2h7.5V1.3L13.4 7l-4.9 5.7V9.8H1z' : icon.play);
  code.set('play', on);
}
show.addEventListener('app-play', (e) => {
  const from = device.contains(e.target) ? pocket : music;
  if (e.detail.playing && speaker !== from) { const other = speaker; speaker = from; if (other.playing) other.pause(); }
  tell();
});
show.addEventListener('app-track', tell);
show.addEventListener('app-volume', (e) => { pocket.audio.volume = e.detail; desk.sync({ volume: e.detail }); });
/** 지금 들리는 노래를 제어 센터와 Pages의 포스터, 본문의 단추에 알립니다 */
function tell() {
  const t = TRACKS[player.track];
  desk.sync({ title: t.title, artist: t.artist, cover: Kit.cover(t.album, true), playing: player.playing });
  pages.tune();
  label();
}
/** 듣던 마디부터 다른 기기로 */
function handoff() {
  const [from, to] = speaker === music ? [music, pocket] : [pocket, music];
  const t = from.audio.currentTime;
  const id = from.track;
  from.pause();
  to.play(id);
  const seek = () => { try { to.audio.currentTime = t; } catch (_) { /* 아직 길이를 모릅니다 */ } };
  if (to.audio.readyState > 0) seek(); else to.audio.addEventListener('loadedmetadata', seek, { once: true });
  fly(from === music, id);
}
/* 노래가 건너갈 때 앨범 표지가 막대에서 떨어져 나와 저쪽 막대에 안깁니다 */
const tile = Object.assign(new Image(), { className: 'tile', alt: '' });
stage.front.append(tile);
const tilePlane = stage.plane({ el: tile, w: 120, h: 120, matrix: new T.Matrix4(), rect: { x: -0.5, y: 0.5, z: 0, w: 1, h: 1 }, on: false });
let flight = null;
/** 창 속 한 요소의 한가운데가 3D의 어디인지, 너비는 몇 미터인지 */
function seat(p, el) {
  let [x, y] = [el.offsetWidth / 2, el.offsetHeight / 2];
  for (let n = el; n && n !== p.el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
  const r = p.plane.rect;
  const m = p.matrix;
  return { pos: new T.Vector3(r.x + (x / p.w) * r.w, r.y - (y / p.h) * r.h, r.z + 0.002).applyMatrix4(m), rot: p.rot.clone(), size: ((el.offsetWidth * r.w) / p.w) * vA.setFromMatrixColumn(m, 0).length() };
}
function fly(out, id) {
  if (reduced() || !panes.phone.show.to) return;
  const mine = panes.music.show.to ? seat(panes.music, $('.mm__bar .what img', music.el)) : { ...seat(panes.phone, $('.mp__art', device)), pos: mac.face && new T.Vector3(SCREEN.x + desk.spot('music')[0] * U, SCREEN.y - desk.spot('music')[1] * U, SCREEN.z).applyMatrix4(mac.face) };
  const its = seat(panes.phone, $('.mp__art', device));
  tile.src = Kit.cover(TRACKS[id].album, true);
  flight = { t: 0, a: out ? mine : its, b: out ? its : mine, to: out ? panes.phone : panes.music };
}
function glide(dt) {
  if (!flight) return false;
  const { a, b, to } = flight;
  flight.t += dt / 0.86;
  const t = clamp(flight.t);
  const k = smoother(t);
  const up = Math.sin(Math.PI * t);
  vB.copy(a.pos).lerp(b.pos, k);
  vB.y += 0.07 * up;
  vB.add(vA.copy(stage.cam.position).sub(vB).multiplyScalar(0.16 * up));
  qA.copy(a.rot).slerp(b.rot, k).multiply(new T.Quaternion().setFromEuler(eA.set(0.25 * up, -0.9 * up, 0.5 * up)));
  const w = lerp(a.size, b.size, k) + 0.045 * up; // 날아가는 동안에는 진짜 앨범만큼 커집니다
  tilePlane.matrix.compose(vB, qA, vA.setScalar(w));
  tilePlane.on = t < 1;
  if (t >= 1) { flight = null; if (!to.stuck) { to.vel.addScaledVector(to.facing(vA), -0.16); to.spin.x -= 0.9; } } // 받은 쪽이 살짝 밀립니다
  return true;
}
pass.addEventListener('click', () => { if (player.playing) handoff(); else { speaker = music; music.start(); } });

/* ---------- 글자가 자판을 떠나 종이에 내려앉습니다 ---------- */
const letters = Array.from({ length: 16 }, () => {
  const el = Object.assign(document.createElement('b'), { className: 'letter' });
  stage.front.append(el);
  return { el, t: 1, a: new T.Vector3(), b: new T.Vector3(), plane: stage.plane({ el, w: 100, h: 100, matrix: new T.Matrix4(), rect: { x: -0.5, y: 0.5, z: 0, w: 1, h: 1 }, on: false }) };
});
const FLAT = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
let turn = 0;
function lift(c, glyph) {
  const [p, k] = [panes.pages, KEYS[mac.key(c)]];
  if (reduced() || !k || !p.stuck || !p.show.still || !glyph.trim()) return;
  const r = pages.caret.getBoundingClientRect();
  const [u, v] = stage.local(p.plane, r.left + r.width / 2, r.top + r.height / 2);
  const box = p.plane.rect;
  const l = letters[turn++ % letters.length];
  l.el.textContent = glyph;
  l.ink = getComputedStyle(pages.caret).color.match(/\d+/g).slice(0, 3).map(Number);
  l.t = 0;
  l.a.set(k[1], BODY.deck + 0.002, k[2]).applyMatrix4(mac.root.matrixWorld);
  l.b.set(box.x + (clamp(u, 0, p.w) / p.w) * box.w, box.y - (clamp(v, 0, p.h) / p.h) * box.h, box.z + 0.001).applyMatrix4(p.matrix);
  l.size = parseFloat(getComputedStyle(pages.caret).fontSize) * 0.8 * (pages.zoom / 100) * U;
}
function loft(dt) {
  let busy = false;
  for (const l of letters) {
    if (l.t >= 1 && !l.plane.on) continue;
    busy = true;
    l.t += dt / 0.62;
    l.plane.on = l.t < 1;
    if (l.t >= 1) continue;
    const up = Math.sin(Math.PI * l.t);
    const k = smoother(l.t);
    vB.copy(l.a).lerp(l.b, k);
    vB.y += 0.034 * up;
    vB.z += 0.03 * up;
    qA.copy(FLAT).slerp(panes.pages.rot, smooth(l.t * 1.35));
    l.plane.matrix.compose(vB, qA, vA.setScalar(lerp(0.011, l.size, k) + 0.012 * up));
    l.el.style.color = `rgb(${l.ink.map((n) => Math.round(lerp(255, n, span(l.t, 0.3, 0.62)))).join()})`;
    l.el.style.opacity = Math.min(1, l.t * 9, (1 - l.t) * 5).toFixed(2);
  }
  return busy;
}

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => { RES.value.set(w, h); if (wet) wet.size(w, h); };
stage.onresize = () => { if (mac) layout(); };
addEventListener('resize', () => { if (mac) layout(); });
document.fonts.ready.then(() => { if (mac) layout(); });
stage.start(async (s) => {
  const [m, f] = await Promise.all([loadMac(), loadFleet(1)]);
  fleet = f;
  const sun = fleet.root.children.find((o) => o.isDirectionalLight);
  fleet.root.remove(sun, sun.target);
  fleet.paint(0, 'silver');
  fleet.screen(0, null, 1);
  const key = new T.DirectionalLight(0xffffff, 0.8);
  key.position.set(-0.4, 0.85, 0.7);
  mac = m;
  panes = new Panes(stage, mac);
  for (const [id, o] of Object.entries(SIZE)) panes.add({ id, el: wins[id], ...o });
  panes.add({ id: 'phone', el: device, w: 375, h: 812, home: [1140, 404], phone: true, small: 0.86, W: PHONE.w, H: PHONE.h, R: 0.0118, base: PHONE.d / 2, rect: GLASS });
  panes.top = desk.over;
  for (const p of panes.list) p.show.jump(0);
  wet = new Mirror({ y: BODY.foot, gain: 0.62 });
  wet.foot(0, 0, BODY.w / 2, BODY.d / 2, 0);
  s.onrender = (gl, cam) => wet.draw(gl, cam, s.scene, at.wet, swap);
  s.scene.add(mac.root, mac.desk, mac.haze, wet.mesh, panes.group, fleet.root, key);
  deskPlane.matrix = overPlane.matrix = mac.face;
  layout();
  scroll.jump(scrollY);
  mac.open(read('lid', scrollY));
  mac.update();
  stage.aim();
  panes.eye.copy(stage.cam.matrixWorld);
  frame(0.001);
  panes.list.forEach((p) => p.jump());
  mac.root.updateMatrixWorld(true);
  for (const o of [mac.haze, mac.beams, mac.halo, mac.belly, wet.mesh, fleet.root, ...panes.list.map((p) => p.group)]) o.visible = true; // 셰이더를 미리 만들도록 모두 켭니다
}).then((s) => {
  cross.start();
  s.onframe = frame;
  $('[data-slide="volume"]', desk.center).closest('.cc').hidden = !music.loud; // iPhone과 iPad에서는 웹이 음량을 바꿀 수 없습니다
  desk.sync({ volume: 1 });
  tell();
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); flat(show, 'mac', 1400, 616); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, stage, desk, apps, pocket, at, tr, by, spin, tip, near, peek, look, bend, face, pry, poke, scroll, cross, voices, open, hide, gravity, paint, write, setAwake, act, handoff, layout, T, keys: KEYS, get panes() { return panes; }, get mac() { return mac; }, get wet() { return wet; }, get fleet() { return fleet; }, get scene() { return scene; }, get awake() { return awake; }, get speaker() { return speaker; } } });
