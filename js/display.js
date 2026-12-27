/* =====================================================================
   Display 페이지. 화면이 이 방의 하나뿐인 조명입니다.

     5K 작업 공간 → 색영역 → 단자 → 밝기 → 조명 한 줄 → 오로라 → 우주에 뜨는 해 → 한 판 조명과 칸 조명 → 다섯 겹으로 벌어지고 2,304칸이 켜짐 → 빛기둥 사이로 → 2,000니트의 한낮 → 스탠드 → 뒷면 → 다시 한 줄

   화면에는 풍경 사진 다섯 장과 우주 영상 한 편이 나옵니다. 어느 것을 보일지, 사진에 얼마나 다가갈지는 스크롤이 정합니다.
   조명판의 칸마다의 밝기는 그 순간의 그림을 64 × 36칸으로 줄인 것이라, 빛기둥도 바닥에 비친 빛도 그림을 따라갑니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, course, reduced } from './stage.js';
import { loadPanel, u, K, BODY, SCREEN, MID, ALL, ROWS } from './panel.js';
import { Reel, stills } from './reel.js';
import { Mirror } from './mirror.js';
import { Cross } from './cross.js';
import { Dawn } from './dawn.js';
import { ink, tint } from './site.js';
import { productPath, flatDisplay } from './display-product.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const stage = new Stage($('#stage'));
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);
const dawn = new Dawn();
const count = $('#count');
const headline = $('.line__words');

const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
const LINE = (-0.5 * SCREEN.h) / ROWS * K;                // 켜 두는 한 줄은 화면 한가운데에서 반 칸 아래에 있습니다
const at = {};
const tr = {};
let narrow = false;
let set;
let film;
let wet;
const read = (k, s) => track(tr[k], s);
const CAM = ['az', 'el', 'd', 'tx', 'ty', 'tz', 'cx', 'cy'];
const scroll = new Spring(scrollY, 260, 32);
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)];
const spin = new Spring(0, 60, 12);
const cross = new Cross(stage, { come: 2.2, go: 1.15 });
const watch = new Watch();

/* ---------- 빛기둥 사이로 ----------
   때, 보는 곳 x·y·z (화면 한가운데에서, cm), 거리 (cm), 방위각, 고도, 기울기, 화각 */
const FLY = [
  [0, -6, 0, 13, 84, -66, 9, 0, 26],
  [0.2, 0, 1, 11.6, 42, -86, 3, -3, 38],
  [0.42, 14, -1, 11.4, 26, -91, 1, -6, 54],
  [0.62, 22, 1.5, 11.6, 24, -88, -3, 2, 60],
  [0.82, -2, 1, 11.8, 38, -86, 2, 4, 44],
  [1, -6, 0, 13, 84, -66, 9, 0, 26],
];

function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const [start, Z, A, F, N, S, B, E] = ['.s-line', '.s-zone', '.s-apart', '.s-through', '.s-noon', '.s-stand', '.s-back', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  Object.assign(at, { H, start, Z, A, F, N, S, B, E, end: show.offsetHeight - H });
  const asp = stage.w / H;
  const n = narrow = stage.w <= 760 || asp < 0.8;
  cross.measure();
  const fit = (w, fw, h = 0, fh = 1) => Math.max(w / (fw * 2 * tan * asp), h / (fh * 2 * tan));
  at.fit = fit;
  const { w, h } = BODY;
  const all = 0.265;                                     // 받침까지의 높이
  const front = fit(w, n ? 0.9 : 0.6, all, 0.62);
  const wide = fit(0.36, n ? 1 : 0.7, 0.28, n ? 0.6 : 0.84);
  const side = fit(0.2, n ? 0.62 : 0.4, 0.3, n ? 0.52 : 0.74);
  const back = fit(w, n ? 0.88 : 0.56, all, n ? 0.5 : 0.72);
  const x1 = n ? 0.5 : 0.655;
  const y1 = n ? 0.36 : 0.5;
  const { end } = at;
  Object.assign(tr, {
    az: [[0, n ? 0 : -13], [start + 0.5 * H, n ? 0 : -13], [Z - 0.1 * H, 0, smoother], [A - 0.5 * H, 0], [A + 0.7 * H, -47, smoother], [F - 0.4 * H, -56], [N - 0.9 * H, -52], [N, 0, smoother], [S - 0.9 * H, 0], [S + 0.1 * H, 66, smoother], [S + 1.5 * H, 80], [B - 1.2 * H, 80], [B - 0.1 * H, 207, smoother], [E - 0.75 * H, 214], [E + 0.15 * H, 360, smoother], [end, 360]],
    el: [[start, 4], [Z, 3], [A - 0.5 * H, 3], [A + 0.7 * H, 15], [F, 11], [N - 0.9 * H, 10], [N, 3], [S - 0.9 * H, 3], [S + 0.1 * H, 7], [B - 1.2 * H, 7], [B - 0.1 * H, 12], [E - 0.7 * H, 12], [E + 0.1 * H, 4], [end, 4]],
    d: [[0, front], [start + 0.6 * H, front], [Z - 0.05 * H, fit(w, n ? 0.94 : 0.6, h, 0.7)], [A - 0.5 * H, fit(w, n ? 0.94 : 0.6, h, 0.7)], [A + 0.7 * H, wide], [N - 0.8 * H, wide], [N + 0.05 * H, front], [S - 0.9 * H, front], [S + 0.1 * H, side], [B - 1.15 * H, side], [B - 0.1 * H, back], [E - 0.7 * H, back], [E + 0.15 * H, fit(w, n ? 0.8 : 0.5, all, 0.56)], [end, fit(w, n ? 0.8 : 0.5, all, 0.56)]],
    tx: [[0, 0], [A - 0.5 * H, 0], [A + 0.7 * H, 0.02], [N - 0.9 * H, 0.02], [N, 0]],
    ty: [[0, 0.14], [start + 0.6 * H, 0.14], [Z - 0.05 * H, MID], [A - 0.5 * H, MID], [A + 0.7 * H, 0.152], [N - 0.9 * H, 0.152], [N, 0.135], [end, 0.135]],
    tz: [[0, 0], [A - 0.5 * H, 0], [A + 0.7 * H, 0.085], [N - 0.9 * H, 0.085], [N, 0], [S - 0.9 * H, 0], [S + 0.1 * H, -0.025], [B - 1.15 * H, -0.025], [B - 0.1 * H, 0]],
    cx: [[0, n ? 0.5 : 0.62], [start + 0.6 * H, n ? 0.5 : 0.62], [Z - 0.05 * H, n ? 0.5 : 0.665], [B - 0.1 * H, x1], [E - 0.7 * H, x1], [E + 0.1 * H, 0.5], [end, 0.5]],
    cy: [[0, n ? 0.56 : 0.55], [start + 0.6 * H, n ? 0.56 : 0.55], [Z - 0.05 * H, n ? 0.34 : 0.47], [A - 0.5 * H, n ? 0.34 : 0.47], [A + 0.7 * H, y1], [E - 0.7 * H, y1], [E + 0.1 * H, 0.38], [end, 0.38]],
    apart: [[A - 0.45 * H, 0], [A + 1.05 * H, 1, (t) => t], [N - 1.0 * H, 1], [N - 0.2 * H, 0, (t) => t]],
    count: [[A - 0.45 * H, ALL], [A - 0.1 * H, 0, (t) => t], [A + 0.95 * H, 0], [F - 1.25 * H, ALL, (t) => t ** 1.8]],
    fly: [[F - 0.55 * H, 0], [F + 0.25 * H, 1], [N - 2.0 * H, 1], [N - 1.3 * H, 0]],
    white: [[N + 0.02 * H, 0], [N + 0.75 * H, 1, (t) => t * t], [N + 1.12 * H, 1], [N + 1.5 * H, 0]],
    dawn: [[N + 0.42 * H, 0], [N + 1.15 * H, 1, (t) => t]],
    // 오로라, 우주, 번개, 해파리, 협곡, 호수. 번개로는 조명이 다 꺼진 사이에, 호수로는 화면이 하얗게 찬 사이에 갈아 끼웁니다
    reel: [[start + 0.62 * H, 0], [Z - 0.45 * H, 1], [A - 0.08 * H, 1], [A - 0.07 * H, 2], [F - 1.75 * H, 2], [F - 1.35 * H, 3], [F + 1.3 * H, 3], [F + 1.9 * H, 4], [N + 0.9 * H, 4], [N + 0.91 * H, 5]],
    near: [[start, 0], [Z - 0.8 * H, 1, (t) => t], [Z - 0.35 * H, 0], [A - 0.08 * H, 0], [F - 1.75 * H, 0.7, (t) => t], [F + 1.3 * H, 0.1, (t) => t], [N, 1, (t) => t], [N + 0.9 * H, 1], [N + 0.91 * H, 0], [S + 1.5 * H, 1, (t) => t]],
    lift: [[0, 0.5], [S + 0.2 * H, 0.5], [S + 0.55 * H, 0], [S + 1.15 * H, 1], [B - 0.9 * H, 1], [B - 0.2 * H, 0.5], [end, 0.5]],
    tilt: [[S + 1.15 * H, 0], [S + 1.35 * H, -5], [S + 1.85 * H, 25], [B - 1.0 * H, 25], [B - 0.2 * H, 4], [E - 0.6 * H, 4], [E, 0]],
  });
  const line = Object.fromEntries(CAM.map((k) => [k, read(k, start)]));
  at.product = productPath(stage, fit, line);
  for (const p of at.pins || []) p.el.style.opacity = '';
  const words = (q, stop, from, fade = 0.14) => ({ el: $(`${q} .pin.over .text`), end: stop - H, from, fade, v: -1 });
  at.pins = [
    { el: headline, from: start - .06 * H, end: start + .95 * H, fade: .16, v: -1 },
    { el: $('.line__lead span'), end: start + .08 * H, from: start, fade: .16, v: -1 },
    words('.s-zone', A), words('.s-apart', F, A + 0.1 * H),
    words('.s-through', N, reduced() ? undefined : N - 1.5 * H),
    words('.s-noon', S), words('.s-stand', B), words('.s-back', E), words('.s-end', 1e7, E - 0.15 * H),
  ];
}

const [tP, vA] = [new T.Vector3(), new T.Vector3()];
const qP = new T.Quaternion();
const eA = new T.Euler(0, 0, 0, 'YXZ');
function aimAt(o, raw) {
  const [az, el] = [o.az * RAD, o.el * RAD];
  const v = stage.view;
  Object.assign(v, { tx: o.tx, ty: o.ty, tz: o.tz, q: null, near: 0.02, fov: FOV });
  v.x = v.tx + o.d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + o.d * Math.sin(el);
  v.z = v.tz + o.d * Math.cos(az) * Math.cos(el);
  v.sx = (o.cx - 0.5) * stage.w;
  v.sy = (o.cy - 0.5) * stage.h - Math.max(0, raw - at.end);
}
function fly(k, t) {
  const [x, y, z, d, az, el, roll, fov] = course(FLY, t, [4]);
  tP.set(x, y, z).applyMatrix4(set.face);
  qP.setFromEuler(eA.set(-(el + look[1].v * 2) * RAD, (az - look[0].v * 4) * RAD, roll * RAD));
  const asp = stage.w / stage.h;
  const open = Math.tan((fov * RAD) / 2) * (asp < 1 ? Math.min(1.4, asp ** -0.5) : 1);
  stage.rush(k, tP, qP, 2 * d * K * open * asp, (2 * Math.atan(open)) / RAD, 0.01);
}

function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H, start, F, N, fit } = at;
  for (const x of [...look, spin]) x.step(dt);
  if (cross.on && cross.in < 1 && raw > 0.12 * H) cross.t += raw > H ? cross.come : dt * 6;          // 열리는 도중에 넘기면 서둘러 다 폅니다. 한 줄과 다음 장면이 섞이지 않습니다
  cross.step(dt);
  const intro = at.product(s / start, calm, cross.in, dt);
  const open = Math.min(cross.in, intro?.open ?? 1);
  const studio = intro?.day ?? 0;
  u.uFrame.value = intro?.frame ?? 0;

  // 선: 켜진 한 줄. 열릴 때는 위아래로 번지고, 떠날 때는 다시 한 줄로 모입니다
  const born = smoother(span(open, 0.16, 0.86));
  const gone = smoother(span(cross.out, 0.04, 0.5));
  const edge = Math.max(1 - smoother(span(open, 0.22, 1)), gone);
  const alone = Math.min(born, 1 - gone);
  const beads = Math.max(1 - smooth(span(open, 0.4, 0.95)), smooth(span(cross.out, 0, 0.3)));

  // 기기
  set.lift(lerp(read('lift', s), 0.5, gone));
  set.tilt(lerp(read('tilt', s), 0, gone));
  const apart = read('apart', s);
  set.split(apart < 0.002 ? 0 : apart);
  const lamps = Math.round(read('count', s));
  set.light(lamps);
  set.rows(alone, beads);
  if (lamps !== at.lamps) { at.lamps = lamps; count.textContent = lamps.toLocaleString('en-US'); }
  u.uWhite.value = read('white', s) * (1 - gone);
  // 액정은 뒤의 조명이 꺼지면 함께 어두워집니다
  u.uFade.value = apart > 0 || lamps < ALL ? Math.max(0.004, lamps / ALL) : 1;
  const wipe = span(s, at.Z - 0.35 * H, at.Z + 0.1 * H) * (1 - span(s, at.A - 0.75 * H, at.A - 0.5 * H));
  u.uFlat.value.set(lerp(0.12, 0.8, 0.5 - 0.5 * Math.cos(Math.PI * 2 * span(s, at.Z - 0.35 * H, at.A - 0.5 * H))), smooth(wipe));

  // 방
  const g = read('dawn', s);
  const day = Math.max(studio, smooth(span(g, 0.45, 1)));
  set.room(day);
  stage.scene.environmentIntensity = lerp(0.75, 1, day);
  if (intro) film.set(intro.reel, intro.near);
  else film.set(read('reel', s), read('near', s));
  film.play(true);
  film.look();
  if (s > start + 0.05 * H) film.ready();

  // 카메라
  const eye = intro?.eye || Object.fromEntries(CAM.map((k) => [k, read(k, s)]));
  eye.az += spin.v - look[0].v * 2.4;
  eye.el = clamp(eye.el + look[1].v * 1.5, 0.6, 60);
  if (edge > 0) {
    // 화면을 돌렸다면 첫 로딩 때 잰 선 대신 지금 보이는 화면에 조명 한 줄을 맞춥니다.
    const { x, y, w } = intro?.open < 1 ? { x: stage.w / 2, y: H * .56, w: stage.w * .82 } : cross.goal;
    const to = { az: 360 * Math.round(eye.az / 360), el: 0, d: fit(SCREEN.w * K, w / stage.w) + SCREEN.z * K, tx: 0, ty: MID + LINE, tz: 0, cx: x / stage.w, cy: (y + Math.max(0, raw - at.end)) / H };
    for (const k of CAM) eye[k] = lerp(eye[k], to[k], edge);
    cross.show(cross.out > 0 ? smooth(span(cross.out, 0.42, 0.56)) : 1 - smooth(span(cross.in, 0.02, 0.12)));
  }
  aimAt(eye, raw);
  const dive = calm ? 0 : read('fly', s);
  if (dive) fly(dive, span(s, F - 0.55 * H, N - 1.3 * H));
  u.uInside.value = dive;                  // 줄지은 기둥 속에서는 빛이 겹겹이 쌓이므로 하나하나는 옅게 둡니다
  nav.classList.toggle('is-away', dive > 0.35);
  stage.aim();

  // 가장 밝은 화면에서 번져 나온 빛이 방을 채우면 낮이 됩니다
  const [cx, cy] = stage.project(0, 0, 0, set.face);
  const far = Math.hypot(Math.max(cx, stage.w - cx), Math.max(cy, stage.h - cy));
  const r = (g ** 1.5 * far * 1.04) / 0.58;
  const mode = g >= 1 ? 'day' : g <= 0 ? 'night' : 'dawn';
  if (studio !== at.studio) room.style.setProperty('--studio', at.studio = studio);
  if (mode !== room.__m) { room.__m = mode; room.style.background = mode === 'day' ? '#f5f5f7' : '#000'; }
  dawn.set(cx, cy, mode === 'dawn' ? r : 0, stage);
  const lit = (x, y) => mode === 'day' || (mode === 'dawn' && 0.76 * r > Math.hypot(x - cx, y - cy));
  const pour = span(cross.out, 0.5, 1) ** 2.2;
  dawn.pour(pour && cross.goal.y, 2.1 * pour * H, stage);
  const bright = studio > .55 || lit(stage.w - 60, 26);
  ink(!bright);
  tint(bright ? '#f5f5f7' : '#000');
  show.classList.toggle('is-night', !lit(stage.w * (narrow ? 0.5 : 0.16), H * (narrow ? 0.92 : 0.86)));

  // 첫 제목이 제품 설명 위로 먼저 올라오지 않게, 조명 한 줄이 펴질 때까지 제자리에 둡니다.
  const shift = raw < start ? `translateY(${Math.max(-H, raw - start)}px)` : '';
  if (headline.style.transform !== shift) headline.style.transform = shift;
  for (const p of at.pins) {
    const o = (p.from === undefined ? 1 : smooth(span(raw, p.from - 0.25 * H, p.from + 0.05 * H))) * (1 - smooth(span(raw, p.end - 0.04 * H, p.end + p.fade * H)));
    if (o === p.v) continue;
    p.el.style.opacity = p.v = o;
    p.el.classList.toggle('is-away', o < 0.4);
  }

  at.wet = (1 - studio) * (1 - smooth(span(g, 0.02, 0.3)));
  set.floor.material.uniforms.uPool.value = at.wet;
  const v = stage.view;
  return watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, v.fov, v.q ? v.q.x : 0, v.q ? v.q.y : 0, v.q ? v.q.z : 0, s, cross.in, cross.out, film.turn, u.uFrame.value]);
}
/** 젖은 바닥에는 기기만 비칩니다 */
let kept;
function swap(on) {
  const list = [set.floor, dawn.mesh, set.pane, set.beams];
  if (on) kept = list.map((o) => o.visible);
  list.forEach((o, i) => { o.visible = on ? false : kept[i]; });
}

/* ---------- 손: 옆으로 끌면 조금 돌아보고, 놓으면 돌아옵니다 ---------- */
let hand = null;
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && !reduced()) { look[0].to = (e.clientX / innerWidth) * 2 - 1; look[1].to = (e.clientY / innerHeight) * 2 - 1; }
  if (!hand || e.pointerId !== hand.id) return;
  if (!hand.on) {
    const [dx, dy] = [Math.abs(e.clientX - hand.x), Math.abs(e.clientY - hand.y)];
    if (Math.max(dx, dy) < 7) return;
    if (dy > dx && e.pointerType !== 'mouse') { hand = null; return; }
    hand.on = true;
    show.classList.add('is-turning');
  }
  spin.to = clamp((-(e.clientX - hand.x) / stage.w) * 110, -50, 50);
});
show.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('a, button')) hand = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => { if (hand && e.pointerId === hand.id) { hand = null; spin.to = 0; show.classList.remove('is-turning'); } });

/* ---------- 시작 ---------- */
const nav = $('#nav');
function fallback() {
  stage.onframe = stage.onrender = stage.onresize = null;
  film?.play(false);
  flatDisplay(show);
}
stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onratio = (w, h) => { if (wet) wet.size(w, h); };
stage.onresize = () => { if (set) layout(); };
document.fonts.ready.then(() => { if (set && stage.onresize) layout(); });
stage.start(async (s) => {
  film = new Reel(await stills());
  set = await loadPanel(film.map);
  wet = new Mirror({ y: 0, gain: 0.8 });
  wet.foot(0, -0.0348, 0.038, 0.0535, 0);
  s.onrender = (gl, cam) => { film.render(gl); wet.draw(gl, cam, s.scene, at.wet, swap); };
  s.onwarm = (gl, cam) => { film.play(false); for (let i = 0; i < 5; i++) { film.set(i + 0.5, 0); film.render(gl); } wet.draw(gl, cam, s.scene, 1, swap); };
  s.scene.add(dawn.mesh, wet.mesh, set.floor, set.root);
  layout();
  scroll.jump(scrollY);
  frame(0.001);
}).then((s) => {
  cross.start();
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.warn(e); fallback(); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, at, tr, u, scroll, cross, layout, FLY, get set() { return set; }, get film() { return film; }, get wet() { return wet; } } });
