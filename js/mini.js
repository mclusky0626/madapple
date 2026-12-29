/* iPad mini. 옆면에서 화면 속 A20 Pro로 다가가고, 불 꺼진 방의 물고기와 비를 지나 펜슬이 글씨를 다시 씁니다. */
import './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced, asset } from './stage.js';
import { loadMini, PAD, SCREEN, AIR, NIB, HUES } from './mini-body.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
/* [글, 나타나기 시작, 다 나타남, 사라지기 시작, 다 사라짐]. 스크롤 한 화면이 1입니다 */
const captions = [
  ['.intro', -1, 0, .04, .255],
  ['.profile', .91, 1.09, 1.52, 1.7],
  ['.size', 2.36, 2.6, 3.06, 3.26],
  ['.chip', 4.04, 4.3, 4.92, 5.14],
  ['.speed', 5.34, 5.6, 6.14, 6.36],
  ['.display', 7.4, 7.66, 8.2, 8.42],
  ['.water', 9.42, 9.66, 10.1, 10.32],
  ['.pencil', 10.86, 11.1, 12.94, 13.1],
  ['.finish', 13.56, 13.86, 15, 16],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), [sky, cream] = document.querySelectorAll('.sky'), shadow = $('.shadow');
const stage = new Stage($('#stage'), { lit: false });
stage.cam.far = 600;
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const finish = new Spring(0, 60, 15);      // 0 미드나이트, 1 스타라이트
const swatches = [...document.querySelectorAll('.swatches button')];
const view = 2 * Math.tan(11 * RAD);
const [NIGHT, CREAM] = HUES.map((c) => new T.Vector3(...c));
let kin, road, shot;

const ROOM = { sky: [0.62, 0.62, 0.63], even: [0.3, 0.3, 0.308], earth: [0.5, 0.5, 0.515], panels: [{ az: 0, el: 78, w: 1, h: 0.7, soft: 0.2, light: 1.5 }, { az: -88, el: 10, w: 0.4, h: 1.6, soft: 0.1, light: 1.9 }, { az: 92, el: 14, w: 0.26, h: 1.5, soft: 0.08, light: 1.7 }, { az: 20, el: 24, w: 0.9, h: 0.8, soft: 0.5, light: 0.5 }, { az: 180, el: 26, w: 0.9, h: 0.6, soft: 0.4, light: 0.7 }] };
function studio() {
  const { u, rig } = kin;
  u.uSky.value.setRGB(...ROOM.sky);
  u.uEven.value.setRGB(...ROOM.even);
  u.uEarth.value.setRGB(...ROOM.earth);
  ROOM.panels.forEach((p, i) => rig.panel(i, p));
  u.uSun.value.set(-.52, .75, .4).normalize();
  u.uSunC.value.set(.5, .5, .53);
}

// 카메라의 거리는 화면에 보일 기기의 너비(px)로 정합니다.
function layout() {
  const { w, h, low } = stage;
  const tall = w <= h;
  const distance = (px) => h * PAD.w / (px * view);
  const wide = (tallW, wideW, k) => distance(Math.min(tall ? tallW * w : wideW * w, k * h));
  const inside = Math.max(w * 1.62, h * 2.2);
  const chip = Math.min(w * (tall ? .5 : .29), h * (tall ? .265 : .485));
  const badge = (px) => px * SCREEN.w / inside;
  const first = { x: (tall ? .42 : .66) * w, y: (tall ? .635 : .545) * low, d: distance(Math.min(tall ? .66 * w : .435 * w, low * (tall ? .5 : .7))), pitch: -9, yaw: -21, roll: 9, badge: badge(chip), air: 0, pen: 0 };
  const flat = { x: .5 * w, y: .62 * h, d: distance(Math.min(.8 * w, 1.36 * h)) + PAD.h / 2, pitch: 90, yaw: 0, roll: 0 };
  const size = { x: (tall ? .5 : .665) * w, y: (tall ? .665 : .56) * h, d: wide(.62, .375, tall ? .5 : .62), pitch: -4, yaw: -17, roll: 0, air: 1 };
  const core = { x: w * (tall ? .5 : .277), y: h * (tall ? .249 : .508), d: distance(inside) + SCREEN.z, pitch: 0, yaw: 0, roll: 0, air: 0 };
  const room = { x: (tall ? .5 : .685) * w, y: (tall ? .66 : .52) * h, d: wide(.86, .52, .86), pitch: -5, yaw: -16, roll: 0 };
  const rain = { x: (tall ? .5 : .69) * w, y: (tall ? .67 : .52) * h, d: wide(1.06, .585, .92), pitch: -24, yaw: -22, roll: 5 };
  const desk = { x: .5 * w, y: (tall ? .56 : .635) * h, d: wide(.9, .62, .98), pitch: -37, yaw: 0, roll: 0, pen: 1 };
  const rest = { x: .5 * w, y: (tall ? .56 : .63) * h, d: wide(.78, .6, .9), pitch: -13, yaw: -14, roll: 0 };
  // 마지막 두 대의 바깥 모서리까지 메뉴와 출처 사이에 둔다. 세로 화면에서는 글 아래로 내려온다.
  const pairWidth = tall ? Math.min(.8 * w, .46 * h) : Math.min(.505 * w, h * clamp(1 - 118 / h, .5, .76));
  const last = { x: tall ? w / 2 + .2 * pairWidth : .738 * w, y: (tall ? .666 : .518) * h, d: distance(pairWidth), pitch: 180, yaw: -20, roll: 90, pen: 0 };
  Object.assign(at, { h, tall, end: show.offsetHeight - h });
  cross.measure();
  shot = path([
    [0, first],
    [.55, { x: .5 * w, y: .535 * h, d: distance(Math.min(w * .76, h * 1.02)), pitch: 23, yaw: -10, roll: 5 }],
    [1.1, flat],
    [1.52, {}],
    [2.06, { pitch: 20, y: .54 * h, d: wide(.7, .5, .7) }],
    [2.62, size],
    [3.06, { yaw: -13 }],
    [3.5, { x: .5 * w, y: .5 * h, d: wide(1, .8, 1.1), pitch: 0, yaw: -4, air: 0 }],
    [4.24, core],
    [4.92, {}],
    [5.62, { x: .5 * w, y: h * (tall ? .22 : .29), badge: badge(Math.min(.27 * w, .25 * h)) }],
    [6.14, {}],
    [6.9, { x: .5 * w, y: .5 * h, badge: badge(chip) * .2, d: distance(inside * .82) }],
    [7.62, room],
    [8.2, { yaw: -11 }],
    // 물방울 가까이에서 시작해 기기가 다 보일 때까지 물러납니다.
    [8.86, { x: .5 * w, y: .56 * h, d: distance(Math.max(1.5 * w, 1.9 * h)), pitch: -52, yaw: -26, roll: 9 }],
    [9.12, { pitch: -46, yaw: -22 }],
    [9.72, rain],
    [10.1, { yaw: -18, pitch: -20 }],
    [10.78, { ...desk, pen: 0, pitch: -26, d: wide(.86, .6, 1) }],
    [11.1, desk],
    [11.9, { pitch: -31 }],
    [12.5, rest],
    [12.94, { yaw: -9 }],
    [13.4, { x: .52 * w, y: .53 * h, pitch: 96, yaw: -18, roll: 44, d: wide(.8, .58, .8) }],
    [13.9, last],
    [14, {}],
  ], first);
  watch.a.length = 0;
}

function place(root, x, y, z, pitch, yaw, roll) {
  root.position.set(x, y, z);
  root.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ');
}
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/* ---------- Apple Pencil Pro ---------- */
const WRITE = [11.08, 12.2];                                               // 글씨를 쓰는 동안
const LEAN = new T.Vector3(.58, -.62, .53).normalize();                     // 쓰는 손에서 몸통이 뻗은 쪽
const held = new T.Quaternion().setFromUnitVectors(new T.Vector3(-1, 0, 0), LEAN);
const docked = new T.Quaternion();
const spot = new T.Vector3(), nib = new T.Vector3();
function nibAt(t) {
  let a = 0, b = road.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (road[m][0] <= t) a = m; else b = m; }
  const [p, q] = [road[a], road[b]];
  const k = span(t, p[0], q[0]);
  const jump = Math.hypot(q[1] - p[1], q[2] - p[2]) > 1.2 ? Math.sin(Math.PI * k) : 0;    // 점을 찍으러 갈 때는 심을 듭니다
  return nib.set(lerp(p[1], q[1], jump ? smooth(k) : k), lerp(p[2], q[2], jump ? smooth(k) : k), SCREEN.z + jump * .9);
}
function pencil(s, model) {
  const { pencil: pen, u } = kin;
  const come = ramp(s, 10.62, 11.06), ink = span(s, ...WRITE), away = smoother(span(s, 12.2, 12.52));
  const gone = ramp(s, 13.06, 13.4);
  pen.root.visible = come > 0 && gone < 1;
  u.uInk.value = ink * 1.003 - .01 * (1 - ramp(s, 11.05, 11.14));    // 심이 닿기 전에는 첫 점도 없습니다
  u.uPen.value = s > 10.5 && s < 13.4 ? 1 : 0;
  u.uNib.value.set(0, 0, 0, 0);
  if (!pen.root.visible) return;
  nibAt(ink);
  const lift = (1 - come) * 9 + Math.sin(Math.PI * away) * 3.2;
  spot.copy(LEAN).multiplyScalar(NIB).add(nib).addScaledVector(LEAN, (1 - come) * 14);
  spot.lerp(new T.Vector3(0, PAD.h / 2 + .43, 0), away);
  spot.z += lift;
  spot.y += gone * 20;                                                      // 마지막 장면으로 돌기 전에 위로 빠집니다
  if (away < .4 && come > 0) {
    const k = (1 - smooth(span(away, 0, .3))) * smooth(span(come, .55, 1));
    u.uNib.value.set(nib.x + .1 * (1 - k), nib.y - .1 * (1 - k), LEAN.x, LEAN.y);
    if (k < 1) u.uNib.value.x += 40 * (1 - k);                               // 멀어진 그늘은 화면 밖으로 치웁니다
  }
  pen.root.quaternion.copy(model.quaternion).multiply(held.clone().slerp(docked, away));
  pen.root.position.copy(spot).applyQuaternion(model.quaternion).add(model.position);
}

function devices(s, o, edge) {
  const { pads, air, u } = kin;
  const [front, other] = pads;
  const model = front.root;
  const c = finish.v * ramp(s, 13.1, 13.5);
  place(model, 0, 0, 0, o.pitch, o.yaw, o.roll);
  front.hue.lerpVectors(NIGHT, CREAM, c);
  front.tint.value = clamp(c);
  // 첫 장면에서는 뒷모습으로, 마지막 장면에서는 다른 색으로 곁에 섭니다
  const pair = (1 - ramp(s, .02, .48)) * (1 - edge), fan = smoother(span(s, 13.44, 13.96)) * (1 - edge);
  other.root.visible = pair > 0 || fan > 0;
  other.hue.lerpVectors(CREAM, NIGHT, fan > 0 ? clamp(finish.v) : 1);
  other.tint.value = fan > 0 ? clamp(1 - finish.v) : 0;
  if (pair > 0) place(other.root, 6.6 * pair, 5 * pair, -12, lerp(8, 90, edge), 180 - 20 * pair, 8 * pair);
  else if (fan > 0) place(other.root, -9.6, 1.4 - 34 * (1 - fan), -8, 0, -24, -90);
  air.root.visible = o.air > 0;
  if (o.air > 0) {
    air.root.quaternion.copy(model.quaternion);
    air.root.position.set(1.6 * o.air, 2.3 * o.air, -1.4 - 26 * (1 - o.air)).applyQuaternion(model.quaternion);
  }
  pencil(s, model);
  kin.update();
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  return Math.max(0, scene[2]);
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
  if (calm) finish.jump(finish.to); else finish.step(dt);
  const s = calm ? still(raw / h) : scroll.v / h;
  const edge = Math.max(1 - smoother(span(cross.in, .1, 1)), smoother(span(cross.out, 0, .62)));
  if (!watch.moved([s, edge, cross.in, cross.out, finish.v])) return false;

  const o = shot(s);
  if (edge && cross.goal) {
    const { x, y, w: line } = cross.goal;
    o.d = lerp(o.d, PAD.w * h / (line * view) + PAD.h / 2, edge);
    o.x = lerp(o.x, x, edge);
    o.y = lerp(o.y, y, edge);
    o.pitch = lerp(o.pitch, 90, edge);
    o.yaw *= 1 - edge;
    o.roll *= 1 - edge;
    cross.show(cross.out > 0 ? smooth(span(cross.out, .5, .72)) : 1 - smooth(span(cross.in, .02, .13)));
  }
  stage.canvas.style.opacity = cross.out > .66 ? 1 - ramp(cross.out, .66, .92) : '';
  Object.assign(stage.view, { z: o.d, near: o.d * .05, sx: o.x - w / 2, sy: o.y - h / 2 });
  devices(s, o, edge);

  const { u, rig } = kin;
  const last = ramp(s, 13.1, 13.8);
  const dark = within(s, 3.3, 3.95, 8.44, 8.8);
  u.uSilicon.value = within(s, 3.34, 3.86, 6.4, 6.8);
  u.uSea.value = within(s, 6.62, 7.24, 8.26, 8.5);
  u.uSway.value = s;
  u.uBadge.value = o.badge;
  u.uWet.value = s > 8.4 && s < 10.9 ? 1.5 * ramp(s, 8.5, 9.06) : 0;
  u.uRun.value = s > 10.02 && s < 10.9 ? smooth(span(s, 10.06, 10.72)) : 0;
  u.uRoom.value = 1 - dark;
  // 등을 보일 때는 앞의 넓은 조명을 올려, 색이 위에서 아래로 옅어지게 합니다
  rig.panel(3, { ...ROOM.panels[3], az: lerp(20, -34, last), el: lerp(24, 38, last), light: lerp(.5, .8 + .9 * finish.v, last) });
  u.uRim.value = .8 * within(s, 7.3, 7.95, 8.4, 8.8);
  u.uDim.value = 1 - ramp(cross.out, .2, .75);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - edge);
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-away', (s > 3.2 && s < 3.9) || (s > 8.5 && s < 9.3));
  nav.classList.toggle('is-light', dark > .56);
  light.style.opacity = 1 - dark;
  sky.style.opacity = 1 - .75 * ramp(cross.out, .1, .8);
  cream.style.opacity = finish.v * ramp(s, 13.1, 13.6) * (1 - cross.out);
  const scale = PAD.w * h / (o.d * view);
  const side = within(s, .55, 1.1, 1.52, 2.1);
  const dx = o.x - w / 2 - .2 * scale * ramp(s, 13.42, 13.9);
  const dy = o.y - h / 2 + scale * (.48 - .37 * side + .16 * o.air + .1 * ramp(s, 13.4, 13.9));
  shadow.style.opacity = (1 - edge) * (1 - within(s, 8.3, 8.8, 9.3, 9.8)) * (1 - within(s, 13.06, 13.3, 13.4, 13.8));
  shadow.style.transform = `translate(${dx}px, ${dy}px) scale(${scale / w * (1 + .2 * o.air)}, .047)`;
  return true;
}

swatches.forEach((button, i) => button.addEventListener('click', () => {
  finish.to = i;
  swatches.forEach((b) => b.setAttribute('aria-pressed', b === button));
  $('#color').textContent = button.getAttribute('aria-label');
}));

function fallback() {
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  for (const [section, file] of [['intro', 'midnight.webp'], ['display', 'fish.webp']]) {
    picture('assets/mini/' + file).then(() => $('.' + section).classList.add('illustrated')).catch(() => {});
  }
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
  $('#color').textContent = swatches.map((b) => b.getAttribute('aria-label')).join(' · ');
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async () => {
  const files = { uNight: 'mini/midnight.webp', uCream: 'mini/starlight.webp', uNightBare: 'mini/midnight-bare.png', uCreamBare: 'mini/starlight-bare.png', uStroke: 'mini/stroke.png', uFish: 'mini/fish.webp', uNear: 'mini/air.webp', uChip: 'a20/chip.webp' };
  const [track, ...maps] = await Promise.all([
    fetch(asset('assets/mini/stroke.json')).then((r) => r.json()),
    ...Object.entries(files).map(async ([k, f]) => [k, texture(await picture('assets/' + f), false)]),
  ]);
  const kit = Object.fromEntries(maps);
  // 때를 적은 그림은 이웃과 섞이면 다른 때가 되므로 섞지 않습니다
  kit.uStroke.minFilter = kit.uStroke.magFilter = T.NearestFilter;
  kit.uStroke.generateMipmaps = false;
  road = track.road.map(([t, x, y]) => [t, (x / track.w - .5) * SCREEN.w, (.5 - y / track.h) * SCREEN.h]);
  kin = await loadMini(kit);
  studio();
  stage.scene.add(kin.root);
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, finish, get kin() { return kin; } };
