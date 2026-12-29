/* A20 Pro에서 색상까지 같은 열두 대 중 첫 번째 iPhone을 당겨서 쓴다.
   마감을 고르면 그 몸체가 물결 속의 자기 자리로 미끄러진다. */
import { T, Spring, Watch, RAD, lerp, smooth, smoother, span } from './stage.js';
import { FINISH, PHONE } from './fleet.js';
import { loadScreen, FRAMES } from './a20-screen.js';
import { path } from './shots.js';
import { ink, tint } from './site.js';

const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const GAME = [3.62, 4.72];                             // 구슬이 언덕을 오르는 동안
const ZOOM = [6.32, 7.42];                             // 1배에서 8배까지
const captions = [
  ['.intro', -1, 0, .21, .57],
  ['.silicon', .79, 1.12, 3.02, 3.41],
  ['.chip', .85, 1.12, 1.88, 2.12],
  ['.speed', 2.12, 2.36, 3.03, 3.36],
  ['.game', 3.5, 3.72, 4.6, 4.86],
  ['.display', 5.16, 5.42, 5.76, 6],
  ['.zoom', 6.1, 6.3, 7.56, 7.8],
  ['.battery', 8.05, 8.32, 8.68, 8.92],
  ['.charge', 9.1, 9.34, 9.68, 9.92],
  ['.finish', 10.16, 10.42, 10.78, 11],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), shadow = $('.shadow');
const zoom = new Spring(0, 90, 19);                    // 배율의 log2
const watch = new Watch();
const at = {};
let stage, cross, fleet, screen, original, road, chosen = 0, picked = null;
// 중간 장면에서 열어도 첫 프레임에 앞부분의 글과 조명을 정리한다.
let active = null;

/* ---------- 고르는 단추 ---------- */
const press = (list, on) => list.forEach((b) => b.setAttribute('aria-pressed', b === on));
const models = all('.speed button'), lenses = all('.zoom button'), swatches = all('.swatches button');
const LENS = ['24mm · 48MP Fusion 메인', '48mm · 메인 카메라의 가운데 12MP', '100mm · 48MP Fusion 망원', '200mm · 망원 카메라의 가운데 12MP'];
models.forEach((b) => b.addEventListener('click', () => {
  press(models, b);
  $('#gpu').textContent = b.dataset.gpu;
  $('#cpu').textContent = b.dataset.cpu;
}));
lenses.forEach((b, i) => b.addEventListener('click', () => { picked = { zoom: i, from: scrollY }; stage.wake(); }));
swatches.forEach((b, i) => b.addEventListener('click', () => {
  press(swatches, b);
  $('#colour').textContent = b.getAttribute('aria-label');
  chosen = i;
  if (fleet && active) dress();
  watch.a.length = 0;
  stage.wake();
}));
function dress() {
  fleet.paint(0, FINISH[chosen]);
  fleet.paint(1, FINISH[chosen === 1 ? 0 : 1]);
}

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

function layout(height) {
  const { w, h, low } = stage;
  const tall = w <= h;
  const THIN = PHONE.w / PHONE.h;
  const mid = { x: w / 2, y: h / 2 };
  const hero = THIN * low * (tall ? .5 : .68);
  Object.assign(at, { w, h, tall, unit: height / h });
  at.first = cross.goal;

  // 누운 iPhone의 길이에서 너비를 얻습니다
  const wide = Math.min((tall ? .92 : .66) * w, 1.24 * h) * THIN;
  const near = (tall ? .56 : 1.18) * h * THIN;
  const watchIt = Math.min(tall ? .86 * w : .47 * w, .86 * h) * THIN;
  const port = Math.min((tall ? .78 : .5) * w, .72 * h);
  const back = THIN * h * (tall ? .52 : .7);

  const first = { x: (tall ? .5 : .73) * w, y: (tall ? .63 : .53) * low, px: hero, pitch: -4, yaw: -26, roll: 6 };
  const poses = [
    [0, first],
    [.24, { yaw: -20 }],
    [1.13, { ...mid, px: 1.5 * hero, pitch: 0, yaw: 0, roll: 0 }],
    // 칩 사진이 화면을 덮는 동안 가로로 눕습니다
    [1.2, { roll: 90, yaw: -10, pitch: 5, px: wide, x: .5 * w, y: (tall ? .6 : .635) * h }],
    [3.1, {}],
    [4.72, { yaw: 9, pitch: 3 }],
    [5.4, { x: (tall ? .5 : .69) * w, y: (tall ? .74 : .72) * h, px: near, roll: 0, yaw: -13, pitch: 0 }],
    [5.76, { yaw: -7 }],
    [6.3, { x: .5 * w, y: (tall ? .6 : .645) * h, px: wide, roll: 90, yaw: 0, pitch: 0 }],
    [7.56, {}],
    [8.3, { x: (tall ? .5 : .69) * w, y: (tall ? .62 : .52) * h, px: watchIt, yaw: -28, pitch: 12, roll: 94 }],
    [8.68, { yaw: -20 }],
    [9.34, { x: .5 * w, y: (tall ? .6 : .635) * h, px: port, yaw: 0, pitch: -77, roll: 0 }],
    [9.68, { pitch: -74 }],
    [10.4, { x: (tall ? .5 : .3) * w, y: (tall ? .64 : .53) * h, px: back, yaw: 158, pitch: -3, roll: -4 }],
    [10.92, { yaw: 168 }],
    [11.5, { x: w / 2, y: .55 * h, px: THIN * h * .55, yaw: 180, roll: 0, pitch: 0 }],
  ].map(([t, o]) => [t, 'px' in o ? { ...o, px: Math.log(o.px) } : o]);
  const go = path(poses, { ...first, px: 0 });
  // 너비는 배율로 이어야 다가가고 물러나는 빠르기가 고릅니다
  road = (s) => { const o = go(s); o.px = Math.exp(o.px); return o; };
  if (at.first) at.first = { ...at.first, px: at.first.w };
  watch.a.length = 0;
}

const X = (x) => (x - at.w / 2) * at.unit;
const Y = (y) => (at.h / 2 - y) * at.unit;

/** 픽셀로 적은 자세로 휴대폰을 놓습니다. lie는 가로선 위에 옆으로 누운 정도이고, 선은 눈에 가까운 모서리가 닿는 자리입니다 */
function phone(i, o, visible, lie = 0, line = null) {
  let scale = (o.px * at.unit) / PHONE.w;
  const p = { x: X(o.x), y: Y(o.y), z: o.z || 0, pitch: o.pitch, yaw: o.yaw, roll: o.roll, show: visible };
  if (lie) {
    const to = (line.px * at.unit) / PHONE.w;
    scale = lerp(scale, to, lie);
    p.x = lerp(p.x, X(line.x), lie);
    p.y = lerp(p.y, Y(line.y), lie);
    p.z = lerp(p.z, (-PHONE.h / 2) * to, lie);
    p.pitch = lerp(p.pitch, -90, lie);
    p.yaw = lerp(p.yaw, 180 * Math.round(p.yaw / 180), lie);
    p.roll *= 1 - lie;
  }
  fleet.set(i, { ...p, scale });
}

function devices(s, o, open) {
  const { w, tall } = at;
  const u = screen.userData.u;
  phone(0, o, 1, open, at.first);
  const pair = (1 - ramp(s, .3, .85)) * (1 - ramp(open, 0, .2));
  phone(1, { x: o.x - (tall ? .15 : .115) * w * pair, y: o.y - .02 * at.h * pair, z: -.064 - .16 * open,
    px: o.px * .97, pitch: -3, yaw: 158 + 20 * (1 - pair), roll: -7 * pair }, pair > .004 ? smooth(pair * 3) : 0);
  u.uPic.value = s < 1 || s > 10.1 ? 0 : 1 + ramp(s, 4.86, 5.2) + ramp(s, 5.86, 6.16) + ramp(s, 7.72, 8.1);
  u.uFrame.value = Math.round(span(s, ...GAME) * (FRAMES - 1));
  u.uZoom.value = 2 ** zoom.v;
  fleet.commit();
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  const scene = captions.find(([n, , , end, leave]) => !n.matches('.silicon') && s < (end + leave) / 2) ?? captions.at(-1);
  return scene[3] * (scene[0] !== captions[0][0]);
}

function draw(dt, position, calm) {
  const { w, h } = stage;
  const s = at.s = calm ? still(position) : position;
  const open = 1 - smoother(span(cross.in, .1, 1));
  const fold = smoother(span(s, 10.92, 11.5));
  // 단추로 고른 배율은 다시 스크롤할 때까지 남습니다
  if (picked && Math.abs(scrollY - picked.from) > .06 * h) picked = null;
  zoom.to = picked ? picked.zoom : 3 * smooth(span(s, ...ZOOM));
  if (calm || !picked && Math.abs(zoom.to - zoom.v) < .02) zoom.jump(zoom.to);
  else zoom.step(dt);
  if (!watch.moved([s, open, fold, cross.in, cross.out, zoom.v])) return false;

  const o = road(s);
  if (cross.line) cross.show(1 - smooth(span(cross.in, .02, .13)));
  const dark = at.dark = within(s, .79, 1.12, 3.02, 3.41);
  devices(s, o, open);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - Math.max(open, fold));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  const stop = Math.min(3, Math.floor(zoom.v + .02));
  if (at.stop !== stop) { at.stop = stop; press(lenses, lenses[stop]); $('#lens').textContent = LENS[stop]; }
  ink(dark > .5);
  tint(dark > .5 ? '#000' : '', stage.host);
  light.style.setProperty('--even', Math.max(open, s > 10 ? fold : 0).toFixed(3));
  // 바닥에 드리운 그림자. 누우면 넓어집니다
  const turn = Math.abs(Math.sin(o.roll * RAD)), long = o.px * (PHONE.h / PHONE.w);
  const [wide, high] = [lerp(o.px * 1.5, long * 1.02, turn), lerp(long, o.px, turn)];
  const flat = Math.abs(Math.sin(o.pitch * RAD));
  const day = (1 - Math.max(open, fold)) * (1 - dark) * (1 - .4 * flat);
  shadow.style.opacity = day.toFixed(3);
  if (day) shadow.style.transform = `translate(${o.x - w / 2}px, ${o.y - h / 2 + high * lerp(.545, .11, flat) + .012 * h}px) scale(${wide / w}, ${lerp(.045, .07, turn)})`;
  return true;
}

async function load(st, transition, phones, wall) {
  stage = st;
  cross = transition;
  fleet = phones;
  original = fleet.screens[0].material;
  const image = wall.clone();
  image.colorSpace = T.NoColorSpace;
  image.needsUpdate = true;
  screen = await loadScreen(image);
}

function toggle(on) {
  active = on;
  fleet.screens[0].material = on ? screen : original;
  watch.a.length = 0;
  if (on) {
    dress();
    for (let i = 2; i < fleet.count; i++) fleet.set(i, { x: 0, y: 0, z: 0, pitch: 0, roll: 0, yaw: 0, show: 0 });
  } else {
    for (const [node] of captions) node.inert = true;
    light.style.setProperty('--even', 1);
    shadow.style.opacity = 0;
  }
}

export const intro = { load, layout, toggle, draw, at, get chosen() { return chosen; }, get active() { return active; } };
