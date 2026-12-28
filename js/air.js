/* iPad Air. 옆면에서 M4로 다가가고, 그래픽에서 다시 두 화면과 액세서리, 카메라, 네 가지 색으로 물러납니다. */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced } from './stage.js';
import { loadAir, PAD, SCREEN, HUES, LENS } from './air-body.js';
import { loadAccessories } from './air-accessories.js';
import { Film } from './air-film.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const captions = [
  ['.intro', -1, 0, .04, .255],
  ['.profile', .91, 1.09, 1.55, 1.718],
  ['.chip', 2.34, 2.63, 3.33, 3.59],
  ['.speed', 3.78, 4.04, 4.6, 4.815],
  ['.graphics', 5.54, 5.74, 6.25, 6.434],
  ['.display', 6.92, 7.11, 7.61, 7.83],
  ['.keyboard', 8.25, 8.51, 9.05, 9.28],
  ['.pencil', 9.79, 10.14, 10.49, 10.68],
  ['.camera', 12.62, 12.9, 13.19, 13.45],
  ['.finish', 13.89, 14.23, 15, 16],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), sky = $('.sky'), spill = $('.spill'), shadow = $('.shadow');
const stage = new Stage($('#stage'), { lit: false });
stage.cam.far = 600;
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const colors = Object.values(HUES).map(rgb => new T.Vector3(...rgb));
const finishes = colors.map(color => color.clone());
const previous = colors.map(color => color.clone());
const fade = .46, stagger = .04;
const duration = fade + stagger * (colors.length - 1);
let elapsed = duration;
const swatches = [...document.querySelectorAll('.swatches button')];
const view = 2 * Math.tan(11 * RAD);
let kin, accessories, film, shot, selected = 0;

const DAY = { sky: [0.62, 0.62, 0.625], even: [0.3, 0.3, 0.306], earth: [0.5, 0.5, 0.51], panels: [{ az: 0, el: 78, w: 1, h: 0.7, soft: 0.2, light: 1.5 }, { az: -88, el: 10, w: 0.4, h: 1.6, soft: 0.1, light: 1.9 }, { az: 92, el: 14, w: 0.26, h: 1.5, soft: 0.08, light: 1.7 }, { az: 20, el: 24, w: 0.9, h: 0.8, soft: 0.5, light: 0.5 }, { az: 180, el: 26, w: 0.9, h: 0.6, soft: 0.4, light: 0.7 }] };

function studio() {
  const { u, rig } = kin;
  u.uSky.value.setRGB(...DAY.sky);
  u.uEven.value.setRGB(...DAY.even);
  u.uEarth.value.setRGB(...DAY.earth);
  DAY.panels.forEach((p, i) => rig.panel(i, p));
  u.uSun.value.set(-.52, .75, .4).normalize();
  u.uSunC.value.set(.45, .48, .55);
}

// 스크롤 한 화면을 한 단위로 씁니다. 카메라의 거리는 화면에 보일 기기의 너비로 정합니다.
function layout() {
  const { w, h, low } = stage;
  const tall = w <= h;
  const hero = Math.min(tall ? .716 * w : .428 * w, low * (tall ? .48 : .67));
  const back = Math.min(tall ? .628 * w : .386 * w, h * (tall ? .424 : .62));
  const compare = Math.min(tall ? .665 * w : .424 * w, h * (tall ? .487 : .655));
  const graphics = Math.min(tall ? .856 * w : .50 * w, h * (tall ? .526 : .76));
  const inside = Math.max(w * 1.62, h * 2.06);
  const chip = Math.min(w * (tall ? .5 : .29), h * (tall ? .265 : .485));
  const distance = (px) => h * PAD.w / (px * view);
  const glass = (px) => h * SCREEN.w / (px * view) + SCREEN.z;
  const badge = chip * SCREEN.w / inside;
  const final = { x: (tall ? .657 : .79) * w, y: (tall ? .69 : .56) * h, d: distance(back), pitch: 180, yaw: -16, roll: 90 };
  const first = { x: (tall ? .412 : .651) * w, y: (tall ? .627 : .54) * low, d: distance(hero), pitch: -10, yaw: -20, roll: 11, badge, focus: 0, spread: 0, desk: 0, pen: 0 };
  const flat = { x: .5 * w, y: .62 * h, d: distance(Math.min(.86 * w, 1.48 * h)) + PAD.h / 2, pitch: 90, yaw: 0, roll: 0 };
  const wide = { x: w / 2 + compare * (tall ? .167 : .46), y: h * (tall ? .565 : h < 550 ? .683 : .62), d: distance(compare), pitch: 0, yaw: 0, roll: 0, spread: 1 };
  const keyboard = { x: w * (tall ? .5 : .692), y: h * (tall ? .639 : .494), d: distance(Math.min(w * (tall ? .635 : .378), h * (tall ? .396 : .578))), pitch: -7, yaw: 32, desk: 1 };
  const pencil = { x: .5 * w, y: (tall ? .555 : .613) * h, d: distance(Math.min(1.39 * w, 2.15 * h)), pitch: 43, yaw: 5, pen: 1 };
  const together = { x: .5 * w, y: .493 * h, d: distance(Math.min(.643 * w, .647 * h)), pitch: -9, yaw: -26, pen: 0 };
  const lens = { x: w * (tall ? .365 : .71), y: h * (tall ? .674 : .406), d: distance(Math.min(2.66 * w, 4.3 * h)), pitch: 180, yaw: -16, roll: tall ? 80 : 97, focus: 1 };
  Object.assign(at, { h, tall, end: show.offsetHeight - h });
  cross.measure();
  shot = path([
    [0, first],
    [.55, { x: .5 * w, y: .535 * h, d: distance(Math.min(w * .76, h * 1.04)), pitch: 23, yaw: -10, roll: 6 }],
    [1.1, flat],
    [1.55, {}],
    [2.01, { d: distance(Math.min(w * 1.02, h * 1.17)), pitch: 16, y: .5 * h }],
    [2.56, { d: glass(inside), pitch: 0, x: w * (tall ? .5 : .277), y: h * (tall ? .249 : .508) }],
    [3.32, {}],
    [4.07, { x: .5 * w, y: h * (tall ? .235 : .28), badge: Math.min(.264 * w, .244 * h) * SCREEN.w / inside }],
    [4.61, {}],
    [5.18, { x: .5 * w, y: .515 * h, d: distance(Math.min(.885 * w, h * 1.04)), badge: 9.1 }],
    [5.75, { x: w * (tall ? .5 : .698), y: h * (tall ? .688 : .529), d: distance(graphics), pitch: -7, yaw: -13, roll: 6 }],
    [6.25, {}],
    [6.68, { x: .5 * w, y: .526 * h, d: distance(Math.min(w * .91, h * 1.03)), pitch: 0, yaw: 0, roll: 0 }],
    [7.13, wide],
    [7.61, {}],
    // 11인치가 뒤로 다 들어간 다음 13인치만 키보드 쪽으로 돌립니다.
    [7.88, { x: .5 * w, y: .55 * h, d: distance(Math.min(.74 * w, .732 * h)), spread: 0 }],
    [8.19, { x: w * (tall ? .5 : .554), y: h * .49, yaw: 55, pitch: -16, desk: .45, d: distance(Math.min(.633 * w, .583 * h)) }],
    [8.52, keyboard],
    [9.05, { yaw: 26 }],
    [9.43, { x: w / 2, y: .55 * h, d: distance(Math.min(.88 * w, 1.08 * h)), yaw: 11, pitch: 19, pen: .61 }],
    [9.81, pencil],
    [10.49, { yaw: -3 }],
    [11.12, together],
    [11.48, { yaw: -41, pitch: -13 }],
    [12, { x: .5 * w, y: h * .53, pitch: 18, yaw: 0, desk: 0, d: distance(Math.min(.8 * w, 1.01 * h)) }],
    [12.19, { x: .5 * w, y: h * .55, pitch: 80, yaw: -10, roll: 6, d: distance(Math.min(.81 * w, 1.14 * h)) }],
    [12.4, { pitch: 166, yaw: -23, roll: 68, x: .55 * w, y: h * .55, d: distance(Math.min(.67 * w, .9 * h)) }],
    [12.92, lens],
    [13.18, { yaw: -9 }],
    [13.78, { ...final, x: w * .5, y: h * .52, d: distance(Math.min(.73 * w, .725 * h)), focus: 0 }],
    [14.26, final],
  ], first);
  watch.a.length = 0;
}

function place(root, x, y, z, pitch, yaw, roll) {
  root.position.set(x, y, z);
  root.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ');
}
const lensCenter = new T.Vector3();
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

function devices(s, o, edge) {
  const { pads, u } = kin;
  const model = pads[0].root;
  place(model, 0, 0, 0, o.pitch, o.yaw, o.roll);
  // 근접 장면은 렌즈 한가운데를 기준으로 돕니다. 커지는 동안에도 렌즈가 화면에서 벗어나지 않습니다.
  if (o.focus) {
    lensCenter.set(LENS[0], LENS[1], -.55).applyEuler(model.rotation);
    model.position.copy(lensCenter).multiplyScalar(-o.focus);
  }
  accessories(s, o);
  const pair = (1 - ramp(s, .02, .48)) * (1 - edge);
  const fan = ramp(s, 13.77, 14.32) * (1 - edge);
  const blend = ramp(s, 13.3, 13.84);
  for (const [i, pad] of pads.entries()) {
    // 맨 앞 기기에서 시작해 뒤쪽으로 색이 차례로 번집니다.
    const t = smooth((elapsed - i * stagger) / fade);
    finishes[i].lerpVectors(previous[i], colors[(i + selected) % colors.length], t);
    pad.hue.lerpVectors(colors[0], finishes[i], blend);
    if (!i) continue;
    const root = pad.root;
    root.visible = false;
    root.scale.set(1, 1, 1);
    if (i === 1 && pair > 0) {
      root.visible = true;
      place(root, 8 * pair, 6.3 * pair, -16, 9, 180 - 19 * pair, 9 * pair);
    } else if (i === 1 && o.spread > 0) {
      // 11인치는 실제 가로세로를 따르고 13인치와 두께는 같습니다.
      root.visible = true;
      pad.hue.copy(colors[1]);
      root.scale.set(24.76 / PAD.w, 17.85 / PAD.h, 1);
      // 앞 기기 기준으로 평행하게 움직여 두 화면 사이의 깊이를 일정하게 둡니다.
      root.quaternion.copy(model.quaternion);
      root.position.set((at.tall ? -11.2 : -28.3) * o.spread, (at.tall ? -13.4 : -1.82) * o.spread, -1.1)
        .applyQuaternion(model.quaternion).add(model.position);
    } else if (fan > 0) {
      root.visible = true;
      place(root, -5.95 * i * fan, 1.1 * i * fan, -4 * i, o.pitch, o.yaw, o.roll);
    }
  }
  u.uDim.value = 1 - ramp(cross.out, .2, .75);
  u.uDeep.value = .36;
  kin.update();
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  if (s >= 10.6 && s < 12.28) return 11.12;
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
  const s = calm ? still(raw / h) : scroll.v / h;
  const edge = Math.max(1 - smoother(span(cross.in, .1, 1)), smoother(span(cross.out, 0, .62)));
  const motion = within(s, 4.98, 5.26, 6.54, 6.88);
  if (s > 3.85 && s < 7.55) film.load();
  const image = film.step(motion > 0 && !edge);
  elapsed = calm ? duration : Math.min(duration, elapsed + dt);
  if (!watch.moved([s, edge, cross.in, cross.out, selected, elapsed, motion ? film.frame : 0])) return false;

  const o = shot(s);
  if (edge && cross.goal) {
    const { x, y, w } = cross.goal;
    o.d = lerp(o.d, PAD.w * h / (w * view) + PAD.h / 2, edge);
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

  const { u } = kin;
  u.uFilm.value = image ?? u.uWall.value;
  u.uSilicon.value = within(s, 1.54, 1.87, 4.98, 5.26);
  u.uBadge.value = o.badge;
  u.uMotion.value = image ? motion : 0;
  u.uCoat.value = .26 * (1 - u.uSilicon.value);
  u.uSpill.value.fromArray(film.tint).multiplyScalar(.0007 * motion);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - edge);
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  const dark = within(s, 1.53, 2.05, 5.03, 5.61);
  const flying = (s > 9.22 && s < 9.68) || (s > 11.53 && s < 11.96);
  nav.classList.toggle('is-away', flying || (s > 1.89 && s < 2.4) || (s > 4.85 && s < 5.26));
  nav.classList.toggle('is-light', dark > .56);
  light.style.opacity = 1 - dark;
  light.style.backgroundColor = cross.out ? `rgb(${250 + 5 * cross.out} ${251 - 34 * cross.out} ${253 - 27 * cross.out})` : '';
  sky.style.opacity = (1 - cross.out) * (1 - .8 * ramp(s, 5, 5.7) + .41 * within(s, 6.5, 7.75, 13.28, 14.33) + .39 * o.pen);
  spill.style.opacity = .65 * motion;
  spill.style.transform = `translate(${o.x - w / 2}px, ${o.y - h / 2}px)`;
  const scale = PAD.w * h / (o.d * view);
  const side = within(s, .55, 1.1, 1.55, 2.1);
  const dx = o.x - w / 2 - .24 * scale * ramp(s, 13.77, 14.32);
  const dy = o.y - h / 2 + scale * (.52 - .4 * side);
  shadow.style.opacity = (1 - edge) * (1 - within(s, 6.63, 7, 13.46, 13.84));
  shadow.style.transform = `translate(${dx}px, ${dy}px) scale(${scale / w}, .047)`;
  return true;
}

swatches.forEach((button, i) => button.addEventListener('click', () => {
  if (i === selected) return;
  // 전환 도중 다시 고르면 직전 프레임의 색에서 이어갑니다.
  finishes.forEach((color, j) => previous[j].copy(color));
  selected = i;
  elapsed = 0;
  button.parentElement.style.setProperty('--selected', i);
  swatches.forEach((b) => b.setAttribute('aria-pressed', b === button));
  $('#color').textContent = button.getAttribute('aria-label');
}));

function fallback() {
  film?.step(false);
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  const chip = $('.chip img');
  const hideBrokenChip = () => { if (!chip.naturalWidth) chip.remove(); };
  if (chip.complete) hideBrokenChip();
  else chip.addEventListener('error', hideBrokenChip, { once: true });
  for (const [section, file] of [['intro', 'wallpaper.jpg'], ['graphics', 'graphics.webp']]) {
    picture('assets/air/' + file).then(() => $('.' + section).classList.add('illustrated')).catch(() => {});
  }
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
  $('#color').textContent = swatches.map((b) => b.getAttribute('aria-label')).join(' · ');
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async () => {
  film = new Film(spill);
  const chip = $('.chip img');
  const [wall, , mount] = await Promise.all([picture('assets/air/wallpaper.jpg'), chip.decode(), loadAccessories()]);
  const badge = texture(chip, false);
  badge.flipY = true;
  kin = await loadAir(texture(wall, false), badge);
  accessories = mount(kin);
  studio();
  stage.scene.add(kin.root);
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  stage.onframe = frame;
  picture('assets/air/wallpaper-purple.jpg').then((img) => {
    kin.pads[1].wall.value = texture(img, false);
    watch.a.length = 0;
  }).catch(() => {});
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; }, get film() { return film; } };
