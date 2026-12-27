/* =====================================================================
   iPhone 18 Pro 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → iPhone 18 Pro → A20 Pro → 지난 iPhone과 견준 속도 → 게임 → 디스플레이 → 8배 줌 → 34시간 → 15분 → 네 가지 색 → 다시 선 → iphone.html

   3D는 iPhone 한 대뿐입니다. 장면마다 그 화면에 쓰는 모습을 띄웁니다(js/a20-screen.js).
   끝까지 스크롤하면 열두 대가 iphone.html의 첫 선으로 눕고, 끝에 닿으면 그 페이지로 넘어갑니다.

   카메라는 움직이지 않습니다. z = 0에서 화면의 한 픽셀이 늘 같은 길이(at.unit)라서, 자리와 크기를 모두 픽셀로 적습니다(layout).
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadFleet, lockScreen, FINISH, PHONE } from './fleet.js';
import { loadScreen, FRAMES } from './a20-screen.js';
import { path } from './shots.js';
import { Cross, ahead } from './cross.js';

const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const show = $('#main');
const nav = $('#nav');
const N = 12;
const GAME = [3.62, 4.72];                             // 구슬이 언덕을 오르는 동안
const ZOOM = [6.32, 7.42];                             // 1배에서 8배까지
const FOLD = [11, 11.9];                               // 열두 대가 선으로 눕는 자리
const NEXT = $('.finish .btn').href;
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
  ['.notes', 11.8, 12, 13, 13.2],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), shadow = $('.shadow');
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.3, go: .45 });
const scroll = new Spring(scrollY, 210, 29);
const zoom = new Spring(0, 90, 19);                    // 배율의 log2
const watch = new Watch();
const at = {};
const TALL = .24;                                      // 화면의 세로에 담기는 길이 (m)
const view = 2 * Math.tan(11 * RAD);
let kin, road, opened = Infinity, asked = false, chosen = 0, picked = null;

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
  if (kin) dress();
  watch.a.length = 0;
  stage.wake();
}));
/** 앞의 한 대가 고른 색을 입고, 그 색이던 iPhone은 버건디를 입습니다. 선으로 누울 때 색의 차례가 그대로입니다 */
function dress() { for (let i = 0; i < 4; i++) kin.fleet.paint(i, FINISH[i === 0 ? chosen : i === chosen ? 0 : i]); }

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/** iphone.html이 열릴 때의 선의 자리. 여는 선이 이미 사라졌으면 잠깐 세워서 잽니다 */
function goals() {
  const read = (name) => {
    const probe = Object.assign(document.createElement('div'), { className: `seam seam--${name} is-out` });
    probe.style.cssText = 'display: block !important; visibility: hidden';
    show.append(probe);
    const [r, s] = [probe.getBoundingClientRect(), stage.host.getBoundingClientRect()];
    probe.remove();
    return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, w: r.width };
  };
  at.first = read('iphone-pro');
  at.last = read('iphone');
}

function layout() {
  const { w, h, low } = stage;
  const tall = w <= h;
  const THIN = PHONE.w / PHONE.h;
  const mid = { x: w / 2, y: h / 2 };
  const hero = THIN * low * (tall ? .5 : .68);
  Object.assign(at, { w, h, tall, unit: TALL / h, end: show.offsetHeight - h });
  goals();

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
    [10.95, { yaw: 168 }],
  ].map(([t, o]) => [t, 'px' in o ? { ...o, px: Math.log(o.px) } : o]);
  const go = path(poses, { ...first, px: 0 });
  // 너비는 배율로 이어야 다가가고 물러나는 빠르기가 고릅니다
  road = (s) => { const o = go(s); o.px = Math.exp(o.px); return o; };
  at.first.px = at.first.w;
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
  kin.fleet.set(i, { ...p, scale });
}

function devices(s, o, open, fold) {
  const { fleet, u } = kin;
  const { w, tall } = at;
  const line = fold > 0 ? at.last : at.first;
  const slot = (n) => ({ x: at.last.x + (n - 5.5) * (at.last.w / N), y: at.last.y, px: at.last.w / N });
  const mine = 4 + chosen;

  // 앞의 한 대가 모든 장면을 지나갑니다. 나머지는 선이 될 때 양옆에서 들어옵니다
  phone(0, o, 1, Math.max(open, fold), fold > 0 ? slot(mine) : line);
  const pair = (1 - ramp(s, .3, .85)) * (1 - ramp(open, 0, .2));   // 앞의 iPhone이 거의 다 선 다음에 뒤에서 나옵니다
  for (let i = 1; i < N; i++) {
    if (i === 1 && s < 1) {
      phone(1, { x: o.x - (tall ? .15 : .115) * w * pair, y: o.y - .02 * at.h * pair, z: -.035 - .1 * open, px: o.px * .97, pitch: -3, yaw: 158 + 20 * (1 - pair), roll: -7 * pair }, pair > .004 ? smooth(pair * 3) : 0);
      continue;
    }
    const n = i < 4 ? (i === chosen ? 4 : 4 + i) : i < 8 ? i - 4 : i;   // 색의 차례가 iphone.html의 선과 같습니다
    const to = slot(n);
    to.x += (n < mine ? -1 : 1) * w * (1 - smoother(span(fold, .25, 1)));
    phone(i, { ...to, pitch: -90, yaw: 180, roll: 0 }, +(fold > 0), +(fold > 0), to);
  }

  u.uPic.value = s < 1 || s > 10.1 ? 0 : 1 + ramp(s, 4.86, 5.2) + ramp(s, 5.86, 6.16) + ramp(s, 7.72, 8.1);
  u.uFrame.value = Math.round(span(s, ...GAME) * (FRAMES - 1));
  u.uZoom.value = 2 ** zoom.v;
  fleet.commit();
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  const scene = captions.find(([n, , , end, leave]) => !n.matches('.silicon') && s < (end + leave) / 2) ?? captions.at(-1);
  return clamp(scene[3], 0, 12.6) * (scene[0] !== captions[0][0]);
}

/** 끝에 닿으면 다음 페이지로 넘어갑니다. 뒤로 가기나 새로 고침으로 끝에서 열렸으면 네 가지 색으로 물러나 둡니다 */
function follow(raw, s) {
  if (s > 9 && !asked) { asked = true; ahead(NEXT); }
  if (raw < at.end - 4 || cross.way > 0) return;
  if (performance.now() - opened < 900) rewind();
  else if (reduced() || s * at.h > at.end - .03 * at.h) {
    if (reduced()) location.href = NEXT;
    else cross.leave({ dataset: { cross: 'iphone' }, href: NEXT });
  }
}
function rewind() {
  scrollTo({ top: 10.6 * at.h, behavior: 'instant' });
  scroll.jump(scrollY);
}
addEventListener('pageshow', (e) => { if (e.persisted && kin) { opened = performance.now(); rewind(); stage.wake(); } });

function frame(dt) {
  const { w, h } = stage;
  const raw = clamp(scrollY, 0, at.end);
  const calm = reduced();
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  const open = 1 - smoother(span(cross.in, .1, 1));
  const fold = Math.max(smoother(span(cross.out, 0, .62)), smoother(span(s, ...FOLD)));
  follow(raw, s);
  // 단추로 고른 배율은 다시 스크롤할 때까지 남습니다
  if (picked && Math.abs(scrollY - picked.from) > .06 * h) picked = null;
  zoom.to = picked ? picked.zoom : 3 * smooth(span(s, ...ZOOM));
  if (calm || !picked && Math.abs(zoom.to - zoom.v) < .02) zoom.jump(zoom.to);
  else zoom.step(dt);
  if (!watch.moved([s, open, fold, cross.in, cross.out, zoom.v])) return false;

  const o = road(s);
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .5, .72)) : 1 - smooth(span(cross.in, .02, .13)));
  stage.canvas.style.opacity = cross.out > .66 ? 1 - ramp(cross.out, .66, .92) : '';
  Object.assign(stage.view, { z: TALL / view, near: .02 });
  const dark = at.dark = within(s, .79, 1.12, 3.02, 3.41);
  devices(s, o, open, fold);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (s > 11.5 ? 1 : 1 - Math.max(open, fold));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  const stop = Math.min(3, Math.floor(zoom.v + .02));
  if (at.stop !== stop) { at.stop = stop; press(lenses, lenses[stop]); $('#lens').textContent = LENS[stop]; }
  nav.classList.toggle('is-light', dark > .5);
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

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  $('#colour').textContent = swatches.map((b) => b.getAttribute('aria-label')).join(' · ');
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [fleet, wall] = await Promise.all([loadFleet(N), lockScreen('burgundy')]);
  wall.colorSpace = T.NoColorSpace;
  wall.needsUpdate = true;
  fleet.screens[0].material = await loadScreen(wall);
  for (let i = 0; i < N; i++) fleet.paint(i, FINISH[i % 4]);
  st.scene.add(fleet.root);
  kin = { fleet, u: fleet.screens[0].material.userData.u };
  dress();
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  opened = performance.now();
  watch.a.length = 0;
  stage.onframe = frame;
  stage.onaim = () => kin.fleet.cast(stage.cam);
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
