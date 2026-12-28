/* 일반 iPad. 스크롤 한 화면이 1. Pages에서 그린 별이 뜨고 기기 위에 입체 엽서가 열린다. */
import { T, Stage, RAD, Spring, Watch, picture, smooth, span, lerp, reduced } from './stage.js';
import { Family } from './family.js';
import { Cross } from './cross.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { chip } from './basic-chip.js';
import { pencil } from './basic-pencil.js';
import { folio } from './basic-folio.js';
import { pages } from './basic-pages.js';
import { postcard } from './basic-postcard.js';

const $ = q => document.querySelector(q);
const nav = $('#nav');
const captions = [
  ['.intro', -1, 0, .28, .68],
  ['.cpu', 1.22, 1.56, 2.31, 2.61],
  ['.display', 2.94, 3.24, 4.09, 4.38],
  ['.keyboard', 4.84, 5.14, 5.78, 6.01],
  ['.pencil', 7.13, 7.52, 8.17, 8.4],
  ['.story', 8.45, 8.65, 16.12, 16.45],
  ['.end', 17, 17.52, 19, 20],
].map(([name, ...t], i) => {
  const node = $(name);
  node.inert = i > 0;
  return [node, ...t];
});
const stage = new Stage($('#stage'));
const cross = new Cross(stage, { come: 1.36, go: .95 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const at = {};
let kin, road;
stage.fine = 1.32;
stage.view.z = 1 / (2 * Math.tan(11 * RAD));

const finishes = [
  ['pink', [.843, .093, .163], [255, 215, 227]],
  ['blue', [.125, .345, .596], [194, 226, 252]],
  ['yellow', [.94, .62, .06], [255, 238, 164]],
  ['silver', [.59, .6, .62], [223, 228, 237]],
];
const paints = finishes.map((_, i) => new Spring(+(i === 0), 92, 19.2));
const darken = new Spring(0, 108, 21);
const cloud = $('.cloud'), sunset = $('.sunset'), evening = $('.evening'), studio = $('.studio'), shade = $('.shadow'), dark = $('.dark');
function buttons(parent, choose) {
  const group = [...$(parent).querySelectorAll('button')];
  function press(n) {
    group.forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  }
  group.forEach((b, i) => b.addEventListener('click', () => { press(i); choose(i); stage.wake(); }));
  return press;
}
buttons('.swatches', n => paints.forEach((p, i) => { p.to = +(n === i); }));
let selected;
const lightSwitch = buttons('.switch', n => { selected = n; });

function finish(pad, weights) {
  const mix = (row, channel) => finishes.reduce((sum, f, i) => sum + f[row][channel] * weights[i], 0);
  const base = [0, 1, 2].map(i => mix(1, i));
  for (const i of [4, 6, 7, 12, 13, 14]) {
    const depth = [4, 13].includes(i) ? .23 : i === 12 ? .7 : .96;
    const color = base.map(c => c * depth + (i === 7 ? .044 : 0));
    pad.table[2 * i].set(...color, pad.mats[i][3]);
  }
  studio.style.setProperty('--wash', 'rgb(' + [0, 1, 2].map(i => Math.round(mix(2, i))).join(',') + ')');
}

function layout() {
  const { w, h, low } = stage, a = w / h, tall = a <= 1;
  const compact = h <= 660 && tall;
  const fit = (x, y) => Math.min(x * a, y);
  Object.assign(at, { tall, a, h });
  const hero = { x: tall ? .646 : .737, y: tall ? .668 * low / h : .54,
    size: tall ? fit(.656, .47 * low / h) : fit(.475, .706), pitch: -6, yaw: -12, roll: 80 };
  const screen = { x: tall ? .5 : .718, y: compact ? .711 : tall ? .672 : .53, size: tall ? fit(.88, .58) : fit(.5, .84) };
  const documentSize = fit(.92, 1.15);
  road = path([
    [0, hero],
    [.34, { yaw: 1, roll: 86 }],
    [.99, { x: .5, y: .5, yaw: 151, pitch: 13, roll: 95, size: fit(1.5, 1.65) }],
    [1.15, { yaw: 181, pitch: 0, roll: 90, size: Math.min(2.8, 2.1*a) }],
    [2.63, { x: .5, y: .5, size: Math.min(3.6, Math.max(1.8, 1.55*a)), pitch: 0, yaw: 0, roll: 0 }],
    [3.25, { ...screen, pitch: -5, yaw: -14, roll: 5 }],
    [4.08, { yaw: 6, pitch: -3, roll: -4 }],
    [4.52, { x: .5, y: .5, size: fit(.79,.97), pitch: -14, yaw: 18, roll: 0 }],
    [5.09, { x: tall ? .475 : .25, y: compact ? .575 : tall ? .605 : .415, size: tall ? fit(.681, .39) : fit(.38, .601), pitch: 11, yaw: 16 }],
    [5.75, { yaw: 6, pitch: 6 }],
    [6.47, { x: .5, y: .54, size: fit(.94, 1.23), pitch: -3, yaw: -3 }],
    [6.82, { x: tall ? .68 : .518, y: tall ? .51 : .54, size: tall ? fit(1.46, 1.24) : fit(.966, 1.31), pitch: -4, yaw: 0 }],
    [7.58, { ...screen, yaw: -8, pitch: -14, roll: 4 }],
    [8.23, { pitch: -8, yaw: 0 }],
    [8.93, { x: .5, y: .5, size: documentSize, pitch: 0, yaw: 0, roll: 0 }],
    [9, {}],
    [9.6, { pitch: -31, roll: -11, size: fit(.87,1.08) }],
    [10.42, { pitch: -52, roll: -20, y: tall ? .513 : .544, size: fit(.76,1.1) }],
    [11.54, { pitch: -58, roll: -14, y: tall ? .525 : .562, size: fit(.82,1.14) }],
    [12.19, { pitch: -70, roll: -26, x: tall ? .874 : .712, y: tall ? .549 : .636, size: fit(2.43,2.59) }],
    [12.89, { pitch: -78, roll: -8, x: tall ? .458 : .53, y: tall ? .566 : .69, size: fit(3.48,3.35) }],
    [13.55, { pitch: -69, roll: 19, x: tall ? .117 : .28, y: tall ? .56 : .66, size: fit(2.42,2.42) }],
    [14.26, { pitch: -60, roll: 19, x: .5, y: tall ? .59 : .666, size: fit(.824,1.066) }],
    [15.51, { pitch: -69, roll: 3, y: tall ? .616 : .722, size: fit(.897,1.043) }],
    [16.42, { pitch: -11, roll: -6, y: .5, size: fit(.87,1.08) }],
    [16.73, { size: fit(.8, .95), pitch: -4, yaw: 10, roll: -3 }],
    [17.25, { size: fit(.62,.74), x: tall ? .5 : .68, y: tall ? .675 : .53, pitch: 4, yaw: 54, roll: 49 }],
    [17.8, { ...hero, y: tall ? .67 : hero.y }],
  ], hero);
  cross.measure();
  watch.a.length = 0;
  stage.wake();
}

function buildTablet(pad) {
  const group = new T.Group();
  // 여기서부터 iPad의 긴 변이 한 단위. 원점은 가로 화면의 유리 한가운데다.
  pad.root.rotation.z = -Math.PI / 2;
  pad.root.scale.setScalar(1 / .2489);
  pad.root.position.set(-.12426/.2489, -.000205/.2489, -.00457/.2489);
  group.add(pad.root);
  const rear = new T.Group(), model = new T.Group();
  for (const key of ['body', 'glass:body']) {
    const part = pad.part[key];
    model.add(new T.Mesh(part.geometry, part.material));
  }
  model.position.copy(pad.root.position);
  model.rotation.copy(pad.root.rotation);
  model.scale.copy(pad.root.scale);
  rear.add(model);
  return { group, rear };
}

function camera(s, turn, dusk, weights) {
  const { pad, group, rear, cpu, keys, book, trip, sun } = kin;
  const { w, h } = stage, { a, tall } = at;
  const p = road(s);
  const line = 1 - smooth(cross.in) + smooth(cross.out);
  if (line && cross.goal) {
    const g = cross.goal;
    p.size = lerp(p.size, g.w / h, line);
    p.x = lerp(p.x, g.x / w, line);
    p.y = lerp(p.y, g.y / h, line);
    p.pitch = lerp(p.pitch, -90, line);
    p.yaw *= 1 - line;
    p.roll *= 1 - line;
    cross.show(ramp(line, .94, 1));
  }
  const night = within(s, .74, 1.16, 2.54, 3.04);
  const chipOn = within(s, 1.12, 1.44, 2.38, 2.65);
  group.visible = s <= 1.12 || s >= 2.65;
  cpu.visible = chipOn > 0;
  dark.style.opacity = Math.max(night, ramp(cross.out, .16, .85));
  cloud.style.opacity = within(s, 8.9, 10.44, 15.98, 16.65);
  sunset.style.opacity = within(s,13,13.72,14,14.65);
  evening.style.opacity = within(s,13.65,14.47,15.98,16.65);
  studio.style.opacity = (1 - ramp(s, .75, 1.13) + ramp(s, 16.6, 17.4)) * (1 - cross.out);
  stage.canvas.style.opacity = (1 - ramp(line, .93, 1)) * (cpu.visible ? chipOn : 1 - within(s, .87, 1.12, 2.65, 2.92));
  let cx = p.x, cy = p.y;
  if (cpu.visible) {
    cx = tall ? .5 : .265;
    cy = tall ? .675 : .52;
    const size = tall ? Math.min(a * .66, .366) : Math.min(a * .374, .58);
    cpu.scale.setScalar(size * (1 + .5 * (1 - chipOn)));
    cpu.rotation.set((s - 2.4)*.43, (s - 2.06)*.57, (s - 2.76)*.2);
  }
  Object.assign(stage.view, { sx: (cx - .5) * w, sy: (cy - .5) * h });
  const open = within(s, 4.34, 5.07, 6.19, 6.65);
  // 엽서를 볼 때는 수평선을 유지한 채 기기의 법선 축을 중심으로 돈다.
  group.rotation.set(p.pitch * RAD, p.yaw * RAD + turn * .165, p.roll * RAD, s>9 && s<16.6 ? 'XYZ' : 'ZYX');
  group.scale.setScalar(p.size);
  keys.open(open);
  keys.type(span(s, 5.02, 6.24));
  const pair = (1 - ramp(s, .28, .88) + ramp(s, 17.25, 17.83)) * ramp(1 - line, .28, 1);
  rear.visible = pair > 0;
  if (pair > 0) {
    rear.scale.setScalar(p.size * (.01 + pair * 1.06));
    rear.position.set(-.483 * p.size * pair, .038 * p.size, -.53 * p.size);
    rear.rotation.set(.04, Math.PI + .15 - turn * .18, -1.76, 'ZYX');
  }
  book.show(s, dusk, weights);
  trip.update(s,a,cy);
  sun.intensity = 1.25 - within(s,13.34,14.62,15.98,16.65);
  sun.position.set(-2 + Math.sin(s * .9), 3, 3.1);
  const city = within(s,9.08,10.48,15.9,16.65) * (1-within(s,11.63,12.18,13.63,14.19));
  const rest = city + (pair + open) * (1 - ramp(s, 5.87, 6.29) + ramp(s, 16,17));
  const breadth = p.size * (open ? 1.75 : 1.4);
  shade.style.opacity = rest * .74;
  shade.style.width = breadth * h + 'px';
  shade.style.height = p.size * .13 * h + 'px';
  shade.style.transform = `translate(${cx*w-(breadth*.5+p.size*pair*.2)*h}px,${(cy+p.size*(open ? .764 : city ? .28 : .5))*h}px)`;
  nav.classList.toggle('is-light', night > .54 || cross.out > .54 || s > 14.47 && s < 16.5);
  nav.classList.toggle('is-away', s > 5.95 && s < 7.17 || s > 8.5 && s < 16.72);
  tint(night > .55 || s > 14.45 && s < 16.42 ? '#090c12' : s > 2 && s < 17 ? '#e3eff7' : '');
}

// 동작 줄이기에서는 각 장의 정지 구도를 보여 주고 색상과 사진 단추는 그대로 둔다.
const still = [0, 1.89, 3.58, 5.44, 6.76, 8.21, 8.98, 10.5, 11.55, 12.85, 13.66, 15.51, 16.72, 18];
function frame(dt) {
  const quiet = reduced();
  const y = Math.max(0, scrollY);
  if (quiet || Math.abs(y - scroll.v) > at.h * 2.5) scroll.jump(y);
  scroll.to = y;
  let s = Math.min(18, scroll.step(dt) / at.h);
  if (quiet) s = still.find((v,i) => s < (v + still[i+1]) / 2) ?? 18;
  if (s > .08 && cross.in < 1) cross.settle();
  cross.step(dt);
  const step = p => quiet ? p.jump(p.to).v : p.step(dt);
  const weights = paints.map(step);
  if (s < 2.8 || s > 4.86) selected = undefined;
  darken.to = s > 14 ? 1 : s > 4.86 ? 0 : selected ?? ramp(s, 3.5, 4.05);
  const dusk = step(darken);
  if (!watch.moved([s, cross.in, cross.out, dusk], weights)) return false;
  at.s = s;
  lightSwitch(+(darken.to > .5));
  finish(kin.pad, weights);
  const turn = 1 - weights.reduce((sum, x) => sum + x*x, 0);
  camera(s, turn, dusk, weights);
  for (const [el, ...times] of captions) {
    const opacity = within(s, ...times);
    el.style.opacity = opacity;
    el.inert = opacity < .002;
  }
  return true;
}

function fallback(err) {
  if (err instanceof Error) console.warn(err);
  stage.onframe = stage.onresize = null;
  nav.classList.remove('is-away', 'is-light');
  tint('');
  for (const [el] of captions) { el.inert = false; el.style.opacity = ''; }
  readStory();
}
stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) { layout(); frame(.001); } };
stage.start(async st => {
  const family = new Family();
  const names = [...finishes.map(([name]) => name), 'letter', 'day', 'night', 'draw', 'edit'];
  const [images, icon] = await Promise.all([
    Promise.all(names.map(async n => [n, await picture('assets/basic/' + n + '.webp')])),
    picture('assets/basic/a16.png'), family.load('ipad'),
  ]);
  const all = Object.fromEntries(images);
  const pad = family.of.ipad;
  const { group, rear } = buildTablet(pad);
  const keys = folio(), pen = pencil(), cpu = chip(icon);
  const book = pages(pad, all, Object.fromEntries(images.slice(0, finishes.length)), pen);
  const trip = postcard(st.scene, group, book);
  group.add(keys.root, pen);
  const sun = new T.DirectionalLight();
  st.scene.add(group, rear, cpu, sun);
  kin = { group, rear, keys, pad, book, trip, cpu, sun };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  // 오래 걸린 프레임은 실제 경과 시간으로 따라잡는다. 탭을 다시 열었을 때는 한 번에 건너뛰지 않는다.
  let last = performance.now();
  stage.onframe = dt => {
    const now = performance.now();
    const frameTime = Math.min(.23, Math.max(dt, (now - last) / 1000));
    last = now;
    return frame(frameTime);
  };
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1/60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { stage, at, cross, scroll, tick, frame, get kin() { return kin; } };
