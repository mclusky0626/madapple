/* =====================================================================
   Mac mini 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → Mac mini → 위에서 본 12.7cm와 M1 모델 → M6와 M5 Pro → 체스판 렌더링(10.3배) → 글 위를 달리기(13.5배)
       → 앞의 포트 → 뒤의 포트 → 네 대를 쌓아 잇기 → 바닥으로 드나드는 공기 → 디스플레이 세 대 → 다시 한 대

   성능은 막대 대신 하는 일로 보입니다. 렌더링은 그린 장 수로, 긴 글은 달린 쪽 수로 배수를 옮깁니다.
   Mac mini와 디스플레이는 첫 페이지에 서는 Apple의 모델(js/family.js)이고, 나머지는 js/mac-mini-parts.js에 있습니다.
   ===================================================================== */
import './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced } from './stage.js';
import { Family } from './family.js';
import { older, again, pressed, cable, lane, easel, breeze, shade, OLD, TALL, SHOTS, PAGE } from './mac-mini-parts.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const READ = 13.5;                                       // Apple이 공개한 배수. 렌더링의 10.3은 js/mac-mini-parts.js에 있습니다
const NIGHT = [3.36, 3.78, 5.98, 6.42];                  // 방이 어두운 동안
const DRAW = [4.05, 5.72];                               // M1이 한 장을 그리는 동안
const RUN = [6.75, 8.5];                                 // M1이 한 쪽을 읽는 동안
const ROAD = [6.24, 6.62, 8.86, 9.2];                    // 길이 깔려 있는 동안
const STACK = [11.3, 12.05, 12.98, 13.42];               // 네 대가 쌓여 있는 동안
const AIR = [13.62, 14.1, 14.72, 15.02];                 // 바람이 부는 동안
const DESK = [15.3, 15.92, 16.46, 16.88];               // 디스플레이 세 대가 서 있는 동안
const captions = [
  ['.intro', -1, 0, .21, .57],
  ['.size', 1, 1.22, 1.68, 1.9],
  ['.silicon', 2.02, 2.34, 3.06, 3.5],
  ['.render', 3.86, 4.14, 5.82, 6.06],
  ['.read', 6.5, 6.78, 8.64, 8.88],
  ['.front', 9.3, 9.54, 10, 10.2],
  ['.back', 10.42, 10.66, 11.12, 11.34],
  ['.stack', 11.84, 12.1, 12.76, 13],
  ['.air', 13.72, 13.98, 14.62, 14.84],
  ['.desk', 15.68, 15.92, 16.3, 16.52],
  ['.finish', 17.1, 17.4, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);

const light = $('.light'), marks = [$('.mark--new'), $('.mark--old')];
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.3, go: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const tan = Math.tan(11 * RAD);
const W = .127, MID = TALL / 2;
const GAIN = .8;
let kin, road, fresh = 0;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const slow = (s, a, b, c, d) => smoother(span(s, a, b)) * (1 - smoother(span(s, c, d)));

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy).
   lift와 tip은 Mac mini가 떠오른 높이와 바닥을 보이며 기운 각도입니다 */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h });
  cross.measure();
  if (cross.goal) at.first = { ...cross.goal };
  /** 너비 a가 화면 너비의 p만큼, 높이 b가 화면 높이의 q만큼을 넘지 않게 담습니다 */
  const fit = (a, p, b, q) => Math.log(Math.max(a / (asp * p), b / q));
  const side = tall ? .5 : .7, low_ = tall ? .66 : .53;
  const first = { az: -29, el: 17, tall: fit(.176, tall ? .86 : .46, .1, tall ? .36 : .6), tx: 0, ty: MID, tz: 0, cx: tall ? .5 : .7, cy: ((tall ? .62 : .53) * low) / h, lift: 0, tip: 0 };
  const pair = { az: 0, el: 88.6, tall: fit(.37, tall ? .9 : .6, OLD.w, tall ? .4 : .5), tx: -.116, ty: .03, tz: 0, cx: .5, cy: tall ? .6 : .625 };
  const screen = { az: 0, el: 3, tall: fit(.64, tall ? .94 : .7, .5, tall ? .5 : .62), tx: -.2, ty: .245, tz: -.03, cx: .5, cy: tall ? .62 : .64 };
  const run = { az: tall ? -9 : -17, el: tall ? 13 : 33, tall: fit(.36, tall ? .9 : .5, .42, tall ? .5 : .72), tx: .03, ty: .02, tz: 0, cx: tall ? .46 : .665, cy: tall ? .74 : .7 };
  const ports = { az: 0, el: 5, tall: fit(W, tall ? .84 : .5, TALL, tall ? .3 : .42), tx: 0, ty: MID, tz: 0, cx: .5, cy: tall ? .58 : .62 };
  const pile = { az: 212, el: 9, tall: fit(.2, tall ? .84 : .46, 4 * TALL, tall ? .46 : .62), tx: 0, ty: 2 * TALL, tz: -.02, cx: side, cy: low_ };
  const gust = { az: 180, el: 0, tall: fit(.25, tall ? 1.02 : .56, .16, tall ? .4 : .6), tx: 0, ty: .15, tz: 0, cx: side, cy: tall ? .66 : .52, lift: .15 - MID, tip: 47 };
  const desk = { az: 360, el: 4, tall: fit(1.86, tall ? .98 : .9, .5, tall ? .4 : .52), tx: -.3, ty: .24, tz: -.1, cx: .5, cy: tall ? .6 : .65, lift: 0, tip: 0 };
  road = path([
    [0, first],
    [.25, { az: -33 }],
    [1.16, pair],
    [1.68, {}],
    // 로고를 비켜 알루미늄 위로 다가갑니다. 그 위에 두 칩이 떠오릅니다
    [2.24, { tall: Math.log(.03), tx: .044, tz: .04, cx: .5, cy: .5 }],
    [2.7, {}],
    [3.4, { az: -16, el: 9, tall: Math.log(.5), tx: -.12, ty: .16, tz: 0 }],
    [4.0, screen],
    [5.78, {}],
    [6.62, run],
    // 다 달리고 나면 눈높이를 낮춰, 길 끝에 남은 M1을 함께 봅니다
    [7.5, { az: -15 }],
    [8.5, { ...run, az: -5.5, el: 12.5, tx: .06, ty: .03, cx: tall ? .5 : .69, cy: tall ? .8 : .76 }],
    [8.7, {}],
    [9.46, { ...ports, az: -7 }],
    [10, { az: 5 }],
    [10.62, { az: 175 }],
    [11.12, { az: 186 }],
    [12.05, pile],
    [12.76, { az: 222 }],
    [13.3, { az: 205, el: 6 }],
    [13.98, gust],
    [14.68, { az: 186 }],
    // 카메라가 앞으로 돌아온 다음에 디스플레이가 나타나야 Mac mini를 가리지 않습니다
    [15.36, { ...desk, az: 336, el: 10, tall: fit(.3, tall ? .8 : .5, .16, tall ? .36 : .5), tx: -.03, ty: .07, tz: 0, cx: .54 }],
    [15.95, desk],
    [16.4, { el: 2.6 }],
    [17.4, { az: 391, el: 24, tall: fit(.176, tall ? .8 : .42, .12, tall ? .34 : .56), tx: 0, ty: MID, tz: 0, cx: tall ? .5 : .32, cy: tall ? .66 : .54 }],
    [18.2, { az: 398 }],
  ], first);
  watch.a.length = 0;
}

/** 선일 때: 앞에서 똑바로 본 채 납작해져 있습니다. 열릴 때는 이 페이지의 선에, 떠날 때는 다음 페이지의 선에 맞춥니다 */
function toLine(o, k, g, turn = 0) {
  if (!k || !g) return o;
  const to = { az: turn, el: 0, tall: Math.log((W * at.h) / g.w), tx: 0, ty: MID, tz: W / 2, cx: g.x / at.w, cy: g.y / at.h, lift: 0, tip: 0 };
  return Object.fromEntries(Object.keys(to).map((key) => [key, lerp(o[key], to[key], k)]));
}

/** 세 화면이 창처럼 한 장의 사진을 나누어 보입니다. 옆의 두 대는 돌아서 있으므로 편 자리로 셈합니다 */
function spread() {
  const { sds, maps: { giau } } = kin;
  if (!giau || kin.hung) return;
  kin.hung = true;
  const { w, h } = sds[0].face, wide = 3 * w + 2 * .05;
  const tall = Math.min(1, h / (wide * giau.image.height / giau.image.width));
  const k = wide / w;
  sds.forEach((d, i) => { d.show(giau); d.view.uCut.value.set(([1, 0, 2][i] * (w + .05)) / wide, (1 - tall) / 2, 1 / k, tall); });
}

const P = new T.Vector3();
/** 3D의 한 자리에 글을 붙입니다 */
function pin(node, x, y, z, o, dy = 0) {
  const [px, py] = stage.project(x, y, z);
  o *= smooth(span(py + dy, 56, 90));                      // 위쪽 막대에 닿기 전에 사라집니다
  node.style.opacity = o.toFixed(3);
  if (o <= 0) return;
  node.style.transform = `translate(${px.toFixed(1)}px, ${(py + dy).toFixed(1)}px) translateX(-50%)`;
}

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
  const open = 1 - smoother(span(cross.in, .08, 1));
  const gone = smoother(span(cross.out, 0, .8));
  if (!watch.moved([s, open, cross.in, cross.out, fresh])) return false;
  const { mini, old, sds, lanes, film, wind, floor, pile, unders, cables } = kin;

  const o = gone ? toLine(road(s), gone, cross.goal, 360) : toLine(road(s), open, at.first);
  const line = gone ? cross.goal : at.first;
  const far = Math.exp(o.tall) / (2 * tan);
  at.unit = Math.exp(o.tall) / h;
  const [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: Math.min(.04, far * .2),
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .72, .88)) : 1 - smooth(span(cross.in, .02, .12)));
  stage.canvas.style.opacity = cross.out > .8 ? 1 - ramp(cross.out, .8, .95) : '';

  // Mac mini. 선일 때는 가운데 높이를 지키며 납작해집니다
  const press = Math.max(open, gone);
  const squash = press && line ? lerp(1, (line.h / line.w) * (W / TALL), press) : 1;
  mini.root.scale.y = squash;
  mini.root.rotation.x = o.tip * RAD;
  // 기울 때는 몸의 한가운데를 축으로 삼습니다
  mini.root.position.set(0, o.lift + MID - Math.cos(o.tip * RAD) * MID * squash, -Math.sin(o.tip * RAD) * MID);
  const dark = within(s, ...NIGHT);
  const above = clamp((o.el - 40) / 45), under = clamp(o.tip / 47);
  mini.gain.value = lerp(lerp(lerp(GAIN, .56, above), .44, under), .3, dark);
  // 바닥을 보일 때는 검은 부품에 빛을 더해 통풍구와 새긴 이름이 보이게 합니다
  if (kin.under !== under) {
    kin.under = under;
    for (const k of [0, 1, 2, 18]) { const [r, g, b] = mini.mats[k], up = 1 + under * (k === 18 ? 6 : k === 2 ? 2 : 4.6); mini.table[k * 2].set(r * up, g * up, b * up, mini.mats[k][3]); }
  }

  // M1 모델: 옆에 놓였다가, 나중에 옆길에서 다시 달립니다
  const beside = slow(s, .62, 1.14, 1.72, 2.2), on = slow(s, ...ROAD);
  const run = span(s, ...RUN);
  old.visible = beside > 0 || on > 0;
  old.position.set(on > 0 ? .265 : -.197 - .4 * (1 - beside), 0, on > 0 ? (run - READ * run) * (PAGE.h + PAGE.gap) : 0);

  // 길
  lanes.forEach((l, i) => {
    l.visible = on > 0;
    l.show.value = on;
    l.way.value = READ * run;
    l.read.value = i ? run : READ * run;
  });

  // 체스판을 그리는 화면과, 나란히 선 세 대
  const draw = within(s, NIGHT[0], 3.8, NIGHT[2], NIGHT[3]), desk = slow(s, ...DESK);
  film.visible = draw > 0;
  film.done.value = SHOTS * span(s, ...DRAW);
  film.on.value = ramp(s, 3.6, 3.95) * (1 - ramp(s, 5.92, 6.2));
  sds.forEach((d, i) => {
    const g = [0, -1, 1][i];
    d.root.visible = desk > 0 || (i === 0 && draw > 0);
    if (!d.root.visible) return;
    const seen = desk > 0 ? smooth(span(desk, .1, .5)) : draw;
    d.fade.value = d.prop.value = seen;
    d.gain.value = lerp(.76, .2, dark);
    if (desk > 0) { d.root.position.set(-.3 + g * (.612 + .12 * (1 - desk)), 0, g ? -.09 : -.19); d.root.rotation.y = -g * 19 * RAD; } else { d.root.position.set(-.2, 0, -.075); d.root.rotation.y = 0; }
    d.view.uOn.value = desk > 0 ? smooth(span(desk, .3, .75)) : 0;
    d.glow.value.setRGB(.62, .42, .36).multiplyScalar(desk > 0 ? 0 : film.on.value);
    d.detail(at.unit / (stage._ratio || 1));
  });
  if (desk > 0) spread();

  // 쌓이는 세 대와 케이블
  pile.forEach((m, i) => {
    const k = smoother(span(s, STACK[0] + i * .15, STACK[0] + .5 + i * .15)) * (1 - smoother(span(s, STACK[2] + (2 - i) * .07, STACK[3] + (2 - i) * .07 - .1)));
    m.visible = k > 0;
    m.position.y = (i + 1) * TALL + .3 * (1 - k);
    const under = i ? pile[i - 1].position.y : 0;           // 바로 밑의 대. 멀어지면 그늘도 걷힙니다
    unders[i].dark.value = Math.exp(-Math.max(0, m.position.y - under - TALL) / .02) * (k > 0 ? 1 : 0);
    unders[i].position.y = under + TALL - m.position.y + .0002;
    cables[i].put(smoother(span(s, 11.98 + i * .1, 12.3 + i * .1)) * (1 - smoother(span(s, 12.82, 13))));
  });

  // 바람
  wind.show.value = within(s, ...AIR);
  wind.visible = wind.show.value > 0;
  wind.flow.value = (s - AIR[0]) * 2.6;

  const day = (1 - .55 * dark) * (1 - press) * (1 - ramp(o.lift, .02, .12));
  const reach = Math.max(squash, .01);
  floor.lay(0, 0, 0, .0555, .0555, .026, day * reach, o.lift);
  floor.lay(1, old.position.x, old.position.z, .0925, .0925, .03, old.visible ? (on > 0 ? on : beside) : 0);
  sds.forEach((d, i) => { const t = d.root.visible ? d.fade.value * (1 - dark) : 0; floor.lay(i + 2, d.root.position.x, d.root.position.z, .078, .084, .004, t); });
  stage.aim();
  marks.forEach((n) => n.classList.toggle('is-lit', draw > 0));
  if (draw > 0) {
    const seen = film.on.value * ramp(s, 3.9, 4.1), y = .152;
    pin(marks[0], -.2 - .277, y, -.04, seen);
    pin(marks[1], -.2 + .022, y, -.04, seen);
  } else if (on > 0) {
    pin(marks[0], 0, TALL, -.03, on * ramp(s, 6.6, 6.8), -h * .075);
    const z = old.position.z;
    pin(marks[1], old.position.x, OLD.h, z - .06, on * ramp(s, 6.6, 6.8), -h * .035);
  } else {
    pin(marks[0], 0, TALL, .0635, within(s, 1.04, 1.24, 1.66, 1.84), h * .032);
    pin(marks[1], -.197, OLD.h, .0985, within(s, 1.04, 1.24, 1.66, 1.84), h * .032);
  }

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - smooth(span(open, 0, .3))) * (1 - smooth(gone * 3));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-light', dark > .5);
  tint(dark > .5 ? '#000' : '');
  light.style.setProperty('--night', dark.toFixed(3));
  light.style.setProperty('--even', press.toFixed(3));
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다. 배수를 보이는 두 장면은 끝난 모습을 보입니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene === captions[0]) return 0;
  if (scene[0].matches('.finish')) return 17.8;
  return scene[0].matches('.render, .read, .stack') ? scene[3] - .06 : (scene[2] + scene[3]) / 2;
}

function fallback(e) {
  if (e instanceof Error) console.warn(e);
  stage.onframe = stage.onresize = stage.onrender = null;
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  tint('');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

/** 나중에 나오는 그림은 페이지가 열린 다음 차례로 받습니다 */
async function rest() {
  const { gl } = stage;
  for (const [name, use] of [['chess', (t) => { kin.film.material.uniforms.uMap.value = t; }], ['pages', (t) => { for (const l of kin.lanes) l.material.uniforms.uMap.value = t; }], ['giau', (t) => { kin.maps.giau = t; }]]) {
    try {
      const map = texture(await picture(`assets/macmini/${name}.webp`), name === 'giau');
      if (name === 'pages') map.format = 1028;            // 글은 흑백이라 한 칸(RED)이면 됩니다. 메모리가 4분의 1로 줄어듭니다
      if (name === 'pages') map.anisotropy = 16;
      gl.initTexture(map);
      use(map);
      fresh++;
    } catch { /* 글은 그대로 읽을 수 있습니다 */ }
  }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [home, ...sets] = Array.from({ length: 4 }, () => new Family());
  await Promise.all([home.load('mini', 'assets/macmini'), ...sets.map((f) => f.load('sd', 'assets/macmini'))]);
  const mini = home.of.macmini, sds = sets.map((f) => f.of.sd);
  const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.needsUpdate = true;
  const old = older(mini);
  const pile = [0, 1, 2].map(() => again(mini));
  const unders = pile.map((m) => { const o = pressed(); m.add(o); return o; });
  const skin = new T.MeshStandardMaterial({ color: 0x1a1a1c, roughness: .62 });
  const cables = [0, 1, 2].map((i) => cable(i, skin));
  const lanes = [lane(blank), lane(blank)];
  lanes[1].position.x = .265;
  const film = easel(blank, sds[0].face), wind = breeze(), floor = shade();
  sds[0].root.add(film);
  mini.root.add(wind);
  st.scene.add(home.root, ...sets.map((f) => f.root), old, ...pile, ...cables, ...lanes, floor);
  kin = { mini, old, sds, lanes, film, wind, floor, pile, unders, cables, maps: {} };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  rest().then(() => { window.__full = true; });
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
