/* =====================================================================
   MacBook Neo 시네마틱 페이지. 스크롤 한 화면을 1로 셉니다.

     어둠 속의 닫힌 한 대 → 열림 → 물러나면 천 대가 넘는 Neo가 잠든 밭 → 해가 뜨며 색이 드러남 → 먼 줄부터 한꺼번에 열림
       → 꼭 한 자리에서 화면들이 튤립밭 한 장으로 이어짐 → 비켜서면 다시 조각남 → 앞줄부터 덮임 → mac.html

   맨 앞의 한 대는 진짜 모델(js/family.js)이고 나머지는 js/meadow.js가 그립니다. 모든 것이 스크롤한 만큼만 움직입니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, course, reduced, picture, texture } from './stage.js';
import { Family } from './family.js';
import { Meadow } from './meadow.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const captions = [
  ['.intro', -1, 0, .5, .9],
  ['.asleep', 2.1, 2.45, 2.95, 3.25],
  ['.whole', 6.35, 6.6, 7.25, 7.5],
  ['.end', 9.55, 9.9, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
const stage = new Stage($('#stage'));
stage.fine = 1.3;
stage.cam.far = 90;
const cross = new Cross(stage, { come: 1.3, go: 1 });
const scroll = new Spring(scrollY, 150, 25);
const watch = new Watch();
const at = {};
const tan = (deg) => Math.tan((deg / 2) * RAD);
const LENS = 30;
const SPOT = [0, .74, 2.35];                           // 사진이 하나로 이어지는 자리
const SHEET = { ratio: 1.5, skyline: .5315, middle: .52 };   // 사진의 비율과 지평선의 높이, 이랑이 모이는 자리
let kin, road;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

function layout() {
  const { w, h } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h });
  const probe = Object.assign(document.createElement('div'), { className: 'seam seam--neo-morning is-out' });
  probe.style.cssText = 'display: block !important; visibility: hidden';
  show.append(probe);
  const [r, o] = [probe.getBoundingClientRect(), stage.host.getBoundingClientRect()];
  probe.remove();
  // 첫 장면: 닫힌 Neo의 앞모서리가 여는 선과 너비도 높이도 같습니다
  const near = (.2968 * h) / r.width / (2 * tan(22)) + .1402;
  const rise = ((r.top + r.height / 2 - o.top) / h - .5) * (near - .1402) * 2 * tan(22);
  /** 너비 a와 높이 b가 다 담기는 거리 */
  const fit = (a, b, lens = 22) => Math.max(b / (2 * tan(lens)), a / (2 * tan(lens) * asp));
  const one = fit(tall ? .36 : .52, tall ? .5 : .38);
  // 이어지는 자리: 지평선을 화면의 sky에 둡니다
  const sky = tall ? .4 : .42;
  const [x, y, z] = SPOT;
  const dip = (.5 - sky) * 2 * tan(LENS);
  const spot = [x, y, z, x, y - dip * 3, z - 3, LENS];
  const big = Math.max(1 / SHEET.ratio * asp, sky / SHEET.skyline, (1 - sky) / (1 - SHEET.skyline)) * 1.01;   // 화면 높이를 1로 센 사진의 높이
  const wide = big * SHEET.ratio / asp;
  at.window = [clamp(.5 - SHEET.middle * wide, 1 - wide, 0), sky - SHEET.skyline * big, wide, big];
  // 스크롤, 카메라의 자리, 보는 곳, 화각
  road = [
    [0, 0, .0066 + rise, near, 0, .0066 + rise, 0, 22],
    [.2, 0, .012 + rise, near, 0, .0066 + rise, 0, 22],
    [1.05, 0, .17, one, 0, tall ? .1 : .088, 0, 22],
    [1.4, .02, .2, one * 1.05, 0, .085, 0, 22],
    [2.6, -.5, 1.55, 2.6, 0, .02, -1.3, 34],
    [3.7, -1.1, 1.35, .6, -.1, -.2, -3.4, 38],
    [4.7, -1.5, .95, .9, -.2, .1, -3.6, 36],
    [5.6, -1.25, .82, 2, -.1, .5, -2.4, 32],
    [6.5, ...spot],
    [7.3, ...spot],
    [8.2, 1.15, 1.1, 2.2, .1, .33, -1.6, 32],
    [9.3, .6, .5, 1.6, .02, .2, -.35, 30],
    [10.2, .42, .4, tall ? 1.9 : 1.35, 0, .225, -.35, 30],
  ];
  // 사진을 비출 카메라
  const eye = at.eye ||= new T.PerspectiveCamera();
  Object.assign(eye, { fov: LENS, aspect: asp, near: .1, far: 100 });
  eye.position.set(x, y, z);
  eye.lookAt(...spot.slice(3, 6));
  eye.updateProjectionMatrix();
  eye.updateMatrixWorld();
  if (kin) { kin.field.sow(Math.max(asp, 1.3), tan(LENS), z); kin.field.aim(eye, at.window); }
  watch.a.length = 0;
}

/** 진짜 모델의 화면에도 이어진 사진의 제 몫을 겁니다 */
const V = new T.Vector3();
function share(neo) {
  const { o, v, w, h } = neo.face;
  const see = (u, t) => {
    V.set(o[0] + u * w, o[1] + v[1] * h * t, o[2] + v[2] * h * t).project(at.eye);
    const [wx, wy, ww, wh] = at.window;
    return [((V.x + 1) / 2 - wx) / ww, ((1 - V.y) / 2 - wy) / wh];
  };
  const [a, b, c] = [see(.5, 0), see(.5, 1), see(1, .5)], l = see(0, .5);
  neo.view.uCut.value.set(l[0], a[1], c[0] - l[0], b[1] - a[1]);
}

function frame(dt) {
  const { h } = stage;
  const raw = clamp(scrollY, 0, at.end);
  const calm = reduced();
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  if (!watch.moved([s, cross.in, cross.out])) return false;

  const [x, y, z, tx, ty, tz, fov] = course(road, s);
  Object.assign(stage.view, { x, y, z, tx, ty, tz, fov, near: .05 });
  const { neo, field, sun, rim, walls, photo } = kin;
  const leave = ramp(cross.out, .1, .8);
  if (cross.line) cross.show(cross.out > 0 ? ramp(cross.out, .5, .8) : 1 - ramp(cross.in, .1, .3));
  stage.canvas.style.opacity = 1 - ramp(cross.out, .5, .9);

  const dawn = lerp(.0, 1, smoother(span(s, 2.3, 5.6)));
  const wake = ramp(s, 1.15, 2.3);
  const whole = smoother(span(s, 5.1, 6.1)) * (1 - ramp(s, 8.3, 8.8));
  const { u } = field;
  u.uDawn.value = dawn;
  u.uOpen.value = span(s, 3.7, 5.5);
  u.uShut.value = span(s, 8.1, 9.6);
  u.uWhole.value = whole;
  u.uFade.value = lerp(.0, 1, ramp(s, .75, 1.8));
  field.root.visible = s > .7;

  const lid = smoother(span(s, .12, 1.02));
  neo.open(lerp(0, 108, lid));
  const own = whole < .5;
  if (at.own !== own) { at.own = own; neo.show(own ? walls : photo); if (!own) share(neo); }
  const swap = 1 - Math.sin(Math.PI * clamp((whole - .3) / .4)) * .9;     // 제 배경과 이어진 사진을 갈아 거는 동안 잠깐 어두워집니다
  neo.view.uOn.value = ramp(lid, .02, .3) * swap;
  neo.glow.value.setRGB(.62, .74, .2).multiplyScalar(1.5 * lid * (1 - .85 * dawn));
  u.uPool.value = lid * (1 - dawn);
  neo.glare.value = lerp(.25, .5, dawn) * (1 - whole);
  neo.gain.value = lerp(1, .82, dawn);

  sun.intensity = 1.15 * ramp(dawn, .1, .9);
  sun.color.setRGB(1, lerp(.55, .93, dawn), lerp(.35, .86, dawn));
  rim.intensity = (.55 * smooth(cross.in) * (1 - wake) + .2 * wake) * (1 - dawn) * (1 - leave);
  stage.scene.environmentIntensity = lerp(lerp(.05, .085, wake) * smooth(cross.in), .44, dawn) + .0001;

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (node.matches('.intro') ? ramp(cross.in, .45, 1) : 1) * (1 - ramp(cross.out, 0, .3));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-light', s < 4.3);
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
function still(s) {
  const c = captions.find(([, , , e, l]) => s < (e + l) / 2) ?? captions.at(-1);
  return c === captions[0] ? .95 : c === captions.at(-1) ? 10.2 : (c[2] + c[3]) / 2;
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.add('nav--flat');
  show.className = 'flat is-dark';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) { layout(); cross.measure(); } };
stage.start(async (st) => {
  const family = new Family();
  const [paint, all, wall, tulips] = await Promise.all([...['paint', 'walls', 'wall-0', 'tulips'].map((n) => picture(`assets/neo/${n}.webp`)), family.load('neo', 'assets/neo')]);
  const smoothly = (t) => { t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t; };
  const photo = smoothly(texture(tulips, false));
  const field = new Meadow({ paint: smoothly(texture(paint)), walls: smoothly(texture(all, false)), photo });
  const { neo } = family.of;
  const sun = new T.DirectionalLight(0xffffff, 0), rim = new T.DirectionalLight(0xdfe6ff, 0);
  sun.position.set(-.35, .62, -1);
  rim.position.set(-.5, .9, .25);
  st.scene.add(family.root, field.root, sun, rim);
  neo.gain.value = 1;
  kin = { neo, field, sun, rim, walls: texture(wall), photo: texture(tulips) };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
