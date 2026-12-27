/* iPad Air. 두 대의 기기에서 화면 안으로, 옆면을 지나 네 가지 색의 뒷면으로. */
import { Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, reduced } from './stage.js';
import { loadAir, PAD, SCREEN, HUES } from './air-body.js';
import { Film } from './air-film.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const intro = $('.intro'), cinema = $('.cinema'), profile = $('.profile'), finish = $('.finish');
const light = $('.light'), sky = $('.sky'), spill = $('.spill'), shadow = $('.shadow');
const stage = new Stage($('#stage'), { lit: false });
stage.cam.far = 600;
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const colors = Object.values(HUES);
const swatches = [...document.querySelectorAll('.swatches button')];
const view = 2 * Math.tan(11 * RAD);
let kin, film, shot, selected = 0, focusPlayer = false;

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

/* 1단위는 화면 한 장. 정면에 도착한 뒤에만 4:3 유리에서 16:9 영상으로 엽니다. */
function layout() {
  const { w, h, low } = stage;
  const tall = w <= h;
  const width = Math.min(w * (tall ? .92 : .84), Math.max(120, Math.min(h * .68, h - (h < 550 ? 164 : 224))) * 16 / 9);
  const cy = h * .53;
  const hero = Math.min(tall ? .716 * w : .428 * w, low * (tall ? .474 : .67));
  const back = Math.min(tall ? .628 * w : .386 * w, h * (tall ? .424 : .62));
  const distance = (size) => h * PAD.w / (size * view);
  const screen = (size) => h * SCREEN.w / (size * view) + SCREEN.z;
  Object.assign(at, { h, width, cy, end: show.offsetHeight - h, radius: parseFloat(getComputedStyle($('#film')).borderRadius) });
  cinema.style.setProperty('--width', width + 'px');
  cinema.style.setProperty('--cy', cy + 'px');
  cross.measure();
  const start = { x: (tall ? .412 : .651) * w, y: (tall ? .65 : .557) * low, d: distance(hero), pitch: -10, yaw: -20, roll: 11 };
  shot = path([
    [0, start],
    [.72, { x: .5 * w, y: cy, d: screen(width * .79), pitch: 0, yaw: 0, roll: 0 }],
    [1.15, { d: screen(width) }],
    [1.95, {}],
    [2.32, { d: screen(width * .83) }],
    [2.98, { y: .62 * h, d: distance(Math.min(.84 * w, 1.46 * h)) + PAD.h / 2, pitch: 90 }],
    [3.2, {}],
    [4.22, { x: (tall ? .657 : .79) * w, y: (tall ? .69 : .56) * h, d: distance(back), pitch: 180, yaw: -16, roll: 90 }],
  ], start);
  watch.a.length = 0;
}

function reveal(node, opacity) {
  node.style.opacity = opacity.toFixed(3);
  node.inert = opacity < .02;
}

function place(root, x, y, z, pitch, yaw, roll) {
  root.position.set(x, y, z);
  root.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ');
}

function devices(s, o, edge) {
  const { pads, u } = kin;
  place(pads[0].root, 0, 0, 0, o.pitch, o.yaw, o.roll);
  const pair = (1 - smooth(span(s, 0, .7))) * (1 - edge);
  const fan = smooth(span(s, 3.51, 4.26)) * (1 - edge);
  const blend = smooth(span(s, 3.15, 3.5));
  for (const [i, pad] of pads.entries()) {
    const start = colors[i === 0 ? 1 : 0];
    const end = colors[(i + selected) % colors.length];
    pad.hue.set(lerp(start[0], end[0], blend), lerp(start[1], end[1], blend), lerp(start[2], end[2], blend));
    if (!i) continue;
    const root = pad.root;
    root.visible = false;
    if (i === 1 && pair > 0) {
      root.visible = true;
      place(root, 8 * pair, 6.3 * pair, -16, 9, 180 - 19 * pair, 9 * pair);
    } else if (fan > 0) {
      root.visible = true;
      place(root, -5.95 * i * fan, 1.1 * i * fan, -4 * i, o.pitch, o.yaw, o.roll);
    }
  }
  u.uDim.value = 1 - smooth(span(cross.out, .2, .75));
  u.uDeep.value = .36;
  kin.update();
}

function frame(dt) {
  const { w, h } = stage;
  const calm = reduced();
  const raw = clamp(scrollY, 0, at.end);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  let s = scroll.v / h;
  if (calm) s = s < .65 ? 0 : s < 2.36 ? 1.5 : s < 3.66 ? 3 : 4.3;
  const edge = Math.max(1 - smoother(span(cross.in, .1, 1)), smoother(span(cross.out, 0, .62)));
  const fit = smooth(span(s, .72, 1.15)) * (1 - smooth(span(s, 1.95, 2.32)));
  const open = fit === 1;
  const active = s > .43 && s < 2.64 && !edge;
  film.enter(active);
  film.sample();
  const live = film.video.readyState >= 2 && (!film.video.paused || film.video.currentTime > 0) && !film.video.error;
  if (!watch.moved([s, edge, cross.in, cross.out, selected, live && !open ? film.time ?? -1 : -1])) return false;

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
  stage.canvas.style.opacity = cross.out > .66 ? 1 - smooth(span(cross.out, .66, .92)) : '';
  Object.assign(stage.view, { z: o.d, near: o.d * .05, sx: o.x - w / 2, sy: o.y - h / 2 });
  devices(s, o, edge);

  // HTML video와 유리의 실측 너비를 맞춥니다. 재생 중에는 3D를 매 프레임 그리지 않습니다.
  const { u } = kin;
  kin.root.visible = !open;
  u.uFilm.value = live ? film.live : film.still;
  u.uFit.value = fit;
  u.uMotion.value = live ? smooth(span(s, .46, .82)) : 0;
  u.uCoat.value = .29 * (1 - fit);
  u.uSpill.value.fromArray(film.tint).multiplyScalar(.00065 * (1 - fit) * (1 - smooth(span(s, 2.3, 3))));
  cinema.classList.toggle('on', open);
  if (fit > 0) {
    const half = SCREEN.w * h / (2 * view * (o.d - SCREEN.z));
    const rim = (1 - fit) * half * (PAD.w / SCREEN.w - 1);
    const radius = lerp(half * .084, at.radius, fit);
    const x = w / 2 - half - rim;
    const y = half * lerp(SCREEN.h / SCREEN.w, 9 / 16, fit) + rim;
    stage.canvas.style.clipPath = `inset(${o.y - y}px ${x}px ${h - o.y - y}px round ${radius}px)`;
  } else stage.canvas.style.clipPath = '';

  const away = smooth(span(s, .03, .31));
  reveal(intro, (1 - away) * (1 - edge));
  reveal(cinema, smooth(span(fit, .68, 1)));
  reveal(profile, smooth(span(s, 2.72, 2.99)) * (1 - smooth(span(s, 3.2, 3.47))));
  reveal(finish, smooth(span(s, 3.89, 4.23)) * (1 - edge));
  if (focusPlayer && open) {
    requestAnimationFrame(() => { if (!cinema.inert) film.toggle.focus({ preventScroll: true }); });
    focusPlayer = false;
  }

  const depth = smooth(span(s, 2.24, 2.95));
  const opacity = (1 - edge) * (1 - fit);
  sky.style.opacity = (1 - fit * .83) * (1 - smooth(span(s, 3.26, 4.22)) * .76);
  spill.style.opacity = (1 - edge) * (1 - depth) * (.38 + .28 * fit);
  spill.style.transform = `translate(${o.x - w / 2}px, ${o.y - h / 2}px)`;
  shadow.style.opacity = opacity;
  const scale = PAD.w * h / (o.d * view);
  const under = depth * (1 - smooth(span(s, 3.2, 4.2)));
  const dx = o.x - w / 2 - .24 * scale * smooth(span(s, 3.55, 4.22));
  const dy = o.y - h / 2 + scale * (.52 - .4 * under);
  shadow.style.transform = `translate(${dx}px, ${dy}px) scale(${scale / w}, .047)`;
  light.style.opacity = 1 - cross.out;
  show.style.backgroundColor = cross.out ? `rgb(${Math.round(250 * (1 - cross.out))} ${Math.round(251 * (1 - cross.out))} ${Math.round(253 * (1 - cross.out))})` : '';
  return true;
}

$('#watch').addEventListener('click', () => {
  film.manual = true;
  film.play(true);
  focusPlayer = true;
  window.scrollTo({ top: 1.42 * stage.h, behavior: reduced() ? 'instant' : 'smooth' });
});
swatches.forEach((button, i) => button.addEventListener('click', () => {
  selected = i;
  swatches.forEach((b) => b.setAttribute('aria-pressed', b === button));
  $('#color').textContent = button.getAttribute('aria-label');
}));

function fallback() {
  const title = $('h1'), video = $('#film'), next = $('.finish a');
  title.className = 'title';
  video.controls = true;
  show.className = 'flat';
  const note = document.createElement('p');
  note.textContent = '13인치 화면, 6.1mm 두께. 블루, 퍼플, 스타라이트, 스페이스 그레이.';
  show.replaceChildren(title, $('.intro p'), video, note, next);
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async () => {
  film = new Film(await picture('assets/air/pop-in-2.webp'), cinema, spill);
  kin = await loadAir(film.still);
  studio();
  stage.scene.add(kin.root);
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  stage.onframe = frame;
  $('#watch').disabled = false;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; }, get film() { return film; } };
