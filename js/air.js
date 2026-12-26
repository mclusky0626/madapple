/* =====================================================================
   iPad Air 페이지. 방의 불이 갑자기 꺼지고, 6.1mm 옆날이 지구의 지평선이 됩니다.

     흰 방 → 탁, 불이 꺼지고 → 옆날을 감싼 파란 선 → 해돋이 → 빛이 훑는 등판, 사과, 카메라 → 화면이 켜지고 → 화면 속 지구의 밤 → 네 겹 → 빛이 넘쳐 다시 흰 방

   스크롤은 카메라와 해의 자리를 정합니다. 불이 꺼지고 켜지는 순간만 시간이 정합니다.
   화면이 새까맣거나 새하얀 사이에 장면을 갈아 끼우므로, 카메라는 영화의 컷처럼 자리를 뛰어넘습니다. 길이는 cm입니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, track, picture, reduced } from './stage.js';
import { loadAir, PAD, SCREEN, LENS } from './air-body.js';
import { Sun } from './air-sun.js';
import { Film, Beam, Dust } from './air-film.js';
import { path } from './shots.js';
import { Cross } from './cross.js';
import { ink, tint, flat } from './site.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const stage = new Stage($('#stage'), { lit: false });
stage.cam.far = 600;
stage.fine = 1.5;
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);
const nav = $('#nav');
const says = $('#says');
const cross = new Cross(stage, { come: 1.7, go: 1 });
const scroll = new Spring(scrollY, 200, 29);
const look = [new Spring(0, 40, 13), new Spring(0, 40, 13)];
const watch = new Watch();
const at = {};
const cut = { scene: -1, dim: 1, veil: 0, white: 0, lit: 0, hold: 0 };   // 지금 걸린 장면(0 흰 방, 1 어둠, 2 아침)과 넘어가는 정도
let narrow = false;
let kin;
let sun;
let film;
let beam;
let dust;
let floor;
let days;
let nights;
let ends;
const tr = {};
const read = (k, s) => track(tr[k], s);

/** 영상의 시각(초)에 맞춘 자막 */
const LINES = [
  [0.3, 4.6, '불빛이 페르시아만의 해안선을 따라 늘어서 있습니다'],
  [6.9, 10.3, '주황색 선은 인도와 파키스탄의 국경입니다'],
  [10.7, 12.7, '하늘의 붉은 띠는 대기가 스스로 내는 빛입니다'],
  [13, 15.7, '푸른 번쩍임은 구름 속의 번개입니다'],
  [16.6, 18.9, '스리랑카를 지나면 바다입니다'],
];

/* ---------- 빛 ---------- */
const DAY = { sky: [0.62, 0.62, 0.625], even: [0.3, 0.3, 0.306], earth: [0.5, 0.5, 0.51], panels: [{ az: 0, el: 78, w: 1, h: 0.7, soft: 0.2, light: 1.5 }, { az: -88, el: 10, w: 0.4, h: 1.6, soft: 0.1, light: 1.9 }, { az: 92, el: 14, w: 0.26, h: 1.5, soft: 0.08, light: 1.7 }, { az: 20, el: 24, w: 0.9, h: 0.8, soft: 0.5, light: 0.5 }, { az: 180, el: 26, w: 0.9, h: 0.6, soft: 0.4, light: 0.7 }] };
/** 우주. 해 말고는 뒤에서 스치는 가는 빛뿐입니다. fill은 그 빛의 세기 */
const SPACE = [{ az: 180, el: 24, w: 1.1, h: 0.16, soft: 0.16, light: 1.3, wash: 0.25, color: [0.5, 0.74, 1] }, { az: -118, el: 12, w: 0.1, h: 1.5, soft: 0.06, light: 3.4, wash: 0.3, color: [0.62, 0.82, 1] }, { az: 122, el: 8, w: 0.08, h: 1.4, soft: 0.06, light: 2.8, wash: 0.3, color: [1, 0.86, 0.7] }, { az: -24, el: 62, w: 0.7, h: 0.3, soft: 0.3, light: 0.5, wash: 0.5, color: [0.7, 0.85, 1] }];
const tone = { r: 1, g: 1, b: 1 };
function light(day, az, fill, pure) {
  const u = kin.u;
  const put = (k, c, m = 1) => u[k].value.setRGB(c[0] * m, c[1] * m, c[2] * m);
  put('uSky', day ? DAY.sky : [0.006, 0.009, 0.016], day ? 1 : fill);
  put('uEven', day ? DAY.even : [0.002, 0.003, 0.006], day ? 1 : fill);
  put('uEarth', day ? DAY.earth : [0.001, 0.001, 0.002], day ? 1 : fill);
  const list = day ? DAY.panels : SPACE;
  for (let i = 0; i < 6; i++) {
    const p = list[i];
    if (!p) { kin.rig.panel(i, { light: 0 }); continue; }
    const [r, g, b] = (p.color || [1, 1, 1]).map((c) => lerp(c, 1, pure));
    Object.assign(tone, { r, g, b });
    kin.rig.panel(i, { ...p, az: p.az + (day ? 0 : az), light: p.light * (day ? 1 : fill), color: tone });
  }
}

/* ---------- 구도 ---------- */
const FIRST = { az: 0, el: 0, d: 1, x: 0, y: 0, z: 0, fov: 22, cx: 0.5, cy: 0.5, yaw: 0, pitch: 0, roll: 0, sa: 0, sb: -20, sun: 0, limb: 0, warm: 0, low: 0, fill: 0 };
function layout() {
  const H = stage.h;
  const zero = show.getBoundingClientRect().top;
  const [L, B, N, F, C, E] = ['.s-rise', '.s-back', '.s-night', '.s-film', '.s-four', '.s-end'].map((q) => $(q).getBoundingClientRect().top - zero);
  const asp = stage.w / H;
  const n = narrow = stage.w <= 760 || asp < 0.8;
  Object.assign(at, { H, L, B, N, F, C, E, end: show.offsetHeight - H, off: 0.62 * H, on: E - 0.5 * H });
  cross.measure();
  const see = (o) => { const k = 2 * Math.tan((o.fov * RAD) / 2); return Math.log(Math.max(o.w / (k * asp), o.h / k)); };
  const way = (list) => { let last = { ...FIRST, w: 40, h: 30 }; return path(list.map(([s, o]) => { last = { ...last, ...o }; return [s, { ...last, d: see(last) }]; }), FIRST); };
  // 흰 방. 등을 보이며 떠 있습니다
  days = way([
    [0, { az: 0, el: 3, w: n ? 33 : 54, h: n ? 62 : 36, cx: n ? 0.5 : 0.64, cy: n ? 0.56 : 0.47, yaw: 148, pitch: -7, roll: -5 }],
    [at.off + 0.5 * H, { yaw: 172, pitch: -3, roll: -2, w: n ? 32 : 47, h: n ? 60 : 30 }],
  ]);
  const lens = { x: LENS[0], y: 0.3, z: LENS[1] };
  nights = way([
    // 옆날이 지평선이 됩니다. 등을 위로 하고 누워, 위쪽 가장자리가 앞을 봅니다
    [at.off, { pitch: 90, az: 13, el: 0.4, x: n ? 9 : 5.5, y: 0, z: 10.6, w: n ? 13 : 25, h: 8, fov: 20, cy: 0.56, sa: n ? 1 : 2, sb: 0.1, sun: 0, limb: 0.75, warm: 0.1, low: 1 }],
    [L + 0.5 * H, { az: 9, el: 0.7, sb: 0.15, sun: 0.35, limb: 1, warm: 0.6 }],
    [L + 1.15 * H, { az: 4, el: 1.2, sb: 0.72, sun: 0.8, limb: 1.15, warm: 1, low: 0.9 }],
    [L + 1.75 * H, { az: 0, el: 3.2, x: n ? 4 : 2.5, z: 7, w: n ? 20 : 33, sa: 1, sb: 2.4, sun: 0.9, limb: 0.85, warm: 0.85, low: 0.6 }],
    // 등판 위로 떠오릅니다. 해는 먼 가장자리 너머에 낮게 걸려 있습니다
    [B - 0.1 * H, { az: -14, el: 13, x: 0, z: 1, w: n ? 30 : 38, h: 20, cx: n ? 0.5 : 0.58, cy: n ? 0.42 : 0.55, fov: 24, sa: 3, sb: 8, sun: 0.85, limb: 0.4, warm: 0.6, low: 0, fill: 0.3 }],
    [B + 0.85 * H, { az: 10, el: 21, x: -0.3, z: 0.4, w: n ? 9 : 15, h: 9, cx: n ? 0.5 : 0.6, cy: 0.5, sa: -6, sb: 24, sun: 0.9, warm: 0.45 }],
    [B + 1.35 * H, { az: 17, el: 22, w: n ? 8.4 : 13.6, sa: 5, sb: 24 }],
    [B + 2.35 * H, { ...lens, az: -34, el: 18, w: n ? 4.6 : 7.4, h: 4.6, cx: n ? 0.5 : 0.6, sa: 20, sb: 26, sun: 0.9 }],
    [B + 2.85 * H, { az: -52, el: 21, w: n ? 4.2 : 6.6, sa: 34, sb: 25 }],
    // 일어서며 화면을 보입니다
    [N - 0.45 * H, { x: 0, y: 0, z: 0, az: -30, el: 9, w: n ? 40 : 60, h: 36, cx: n ? 0.5 : 0.6, cy: n ? 0.42 : 0.5, fov: 26, pitch: 38, sa: 46, sb: 12, sun: 0.6, limb: 0.3, fill: 1.2 }],
    [N + 0.15 * H, { az: -33, el: 6, w: n ? 34 : 54, h: 32, cx: n ? 0.5 : 0.62, pitch: 4, sa: 70, sb: 8, sun: 0, limb: 0, warm: 0, fill: 1 }],
    [N + 1.15 * H, { az: -20, el: 3, w: n ? 33 : 49, h: 30, pitch: 0 }],
    [F + 0.45 * H, { az: 0, el: 0, w: SCREEN.w - 0.1, h: 0.1, cx: 0.5, cy: 0.5, fill: 0 }],
    [F + 2.45 * H, { w: SCREEN.w - 0.1 }],
    // 물러나며 눕고, 네 겹이 됩니다
    [C - 0.15 * H, { az: 20, el: 4, w: n ? 37 : 60, h: 34, cx: n ? 0.5 : 0.62, cy: n ? 0.4 : 0.5, pitch: 40, fill: 0.9, sa: -4, sb: -9, warm: 0.4 }],
    [C + 0.65 * H, { az: 27, el: 8, h: 31, pitch: 90, fill: 1.5, sun: 0, limb: 0.6, sa: -3, sb: -7, w: n ? 40 : 58 }],
    [C + 1.75 * H, { az: 12, el: 7, w: n ? 39 : 54, h: 29, sun: 0.75, limb: 0.8, sa: -4, sb: 0.4, warm: 1 }],
    [at.on, { az: 2, el: 6, w: n ? 38 : 51, h: 28, sun: 1.3, limb: 1, sa: -3, sb: 6.4, warm: 0.7 }],
  ]);
  ends = way([
    [at.on - 0.2 * H, { az: 0, el: 3, w: n ? 33 : 46, h: n ? 62 : 31, cx: 0.5, cy: n ? 0.42 : 0.41, yaw: -24, pitch: -4, roll: 2 }],
    [at.end, { yaw: -9, pitch: -3, roll: 0 }],
  ]);
  // 자막은 영상 밑의 검은 띠 한가운데에. 띠가 얇으면 영상 안으로 올립니다
  const bar = H / 2 - (stage.w * 9) / 32;
  const line = says.offsetHeight || 33;
  says.parentNode.style.paddingBottom = `${Math.round(bar > line + 14 ? Math.min((bar - line) / 2, bar - line - 14) : Math.max(0, bar) + 22)}px`;
  Object.assign(tr, {
    on: [[N - 0.55 * H, 0], [N + 0.05 * H, 1], [F + 2.7 * H, 1], [C + 0.2 * H, 0]],
    beam: [[N - 0.45 * H, 0], [N + 0.45 * H, 1], [F - 0.85 * H, 1], [F - 0.2 * H, 0], [F + 2.5 * H, 0], [F + 2.75 * H, 0.7], [C + 0.1 * H, 0]],
    fit: [[F - 0.75 * H, 0], [F + 0.45 * H, 1, smoother], [F + 2.45 * H, 1], [C - 0.1 * H, 0]],
    apart: [[C - 0.2 * H, 0], [C + 0.8 * H, 1, smoother]],
    says: [[F + 0.3 * H, 0], [F + 0.5 * H, 1], [F + 2.4 * H, 1], [F + 2.55 * H, 0]],
  });
  for (const p of at.words || []) p.el.style.opacity = '';
  const words = (q, from, end) => ({ el: $(`${q} .text`), from, end, v: -1 });
  at.words = [{ el: $('.s-hero'), from: -1e5, end: at.off + 0.1 * H, v: -1 }, words('.s-rise', L + 0.7 * H, B - 0.75 * H), words('.s-back', B + 0.1 * H, B + 1.6 * H), words('.s-night', N + 0.05 * H, F - 0.7 * H), words('.s-four', C + 0.35 * H, at.on - 0.5 * H), words('.s-end', at.on, 1e7)];
}

/* ---------- 컷 ---------- */
function clap(want, dt, calm) {
  const c = cut;
  if (c.scene < 0 || calm) { if (c.scene !== want || calm) Object.assign(c, { scene: want, dim: 1, veil: 0, white: 0, lit: 1, hold: 0 }); return; }
  const to = (v, goal, sec) => (v < goal ? Math.min(goal, v + dt / sec) : Math.max(goal, v - dt / sec));
  if (want !== c.scene) {
    if (c.scene === 1 && want === 2) { c.white = to(c.white, 1, 0.7); if (c.white === 1) Object.assign(c, { scene: 2, veil: 1, white: 0, dim: 1 }); return; }
    c.dim = to(c.dim, 0, 0.07);
    if (!c.dim) Object.assign(c, { hold: want === 1 && c.scene === 0 ? 0.42 : 0.08, lit: c.scene === 2 ? 0.6 : 0, scene: want, veil: 0, white: 0 });
    return;
  }
  c.white = to(c.white, 0, 0.25);
  c.veil = to(c.veil, 0, 0.9);
  if (c.hold > 0) { c.hold -= dt; return; }
  c.dim = to(c.dim, 1, want === 1 ? 0.01 : 0.3);
  c.lit = to(c.lit, want === 1 ? 1 : 0, want === 1 ? 2 : 0.1);
}

const E = new T.Euler(0, 0, 0, 'YXZ');
const [V, D] = [new T.Vector3(), new T.Vector3()];
const mark = {};
function frame(dt) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const s = at.s = scroll.v;
  const { H } = at;
  for (const x of look) x.step(dt);
  if (cross.on && cross.in < 1 && raw > 0.12 * H) cross.t += dt * 6;
  cross.step(dt);
  clap(s < at.off ? 0 : s < at.on ? 1 : 2, dt, calm);
  const { scene, dim, veil, white, hold } = cut;
  const night = scene === 1;
  const lit = smooth(cut.lit);
  const o = (night ? nights : scene ? ends : days)(s);

  // 선: 옆에서 본 iPad. 열릴 때 일어서고, 떠날 때 다시 눕습니다
  const edge = Math.max(1 - smoother(span(cross.in, 0.1, 1)), smoother(span(cross.out, 0, 0.62)));
  if (edge > 0 && !night) {
    const { x, y, w } = cross.goal;
    const side = scene ? 90 : -90;
    Object.assign(o, { az: lerp(o.az, 0, edge), el: lerp(o.el, 0, edge), yaw: lerp(o.yaw, scene ? 0 : 180, edge), pitch: lerp(o.pitch, side, edge), roll: lerp(o.roll, 0, edge) });
    o.d = lerp(o.d, Math.log(PAD.w / ((w / stage.w) * 2 * Math.tan((o.fov * RAD) / 2) * (stage.w / H)) + PAD.h / 2), edge);
    o.cx = lerp(o.cx, x / stage.w, edge);
    o.cy = lerp(o.cy, (y + Math.max(0, raw - at.end)) / H, edge);
    cross.show(cross.out > 0 ? smooth(span(cross.out, 0.5, 0.72)) : 1 - smooth(span(cross.in, 0.02, 0.13)));
  }
  stage.canvas.style.opacity = cross.out > 0.66 ? 1 - smooth(span(cross.out, 0.66, 0.92)) : '';

  // 기기
  const float = night || calm ? 0 : (1 - edge) * Math.sin(stage.time * 0.9) * 0.28;
  const apart = night ? read('apart', s) : 0;
  kin.pads.forEach((p, i) => {
    p.root.visible = !i || apart > 0.001;
    p.root.rotation.copy(E.set(o.pitch * RAD, (o.yaw - (night ? 0 : look[0].v * 3 * (1 - edge)) + apart * [0, 7, -5, 4][i]) * RAD, o.roll * RAD));
    p.root.position.set(apart * [0, 1.4, -1.2, 0.6][i], float + apart * (1.5 - i) * 4.7, 0);
  });
  kin.update();

  // 카메라
  const v = stage.view;
  const d = Math.exp(o.d);
  const sway = night ? 1 - read('fit', s) : 0;
  const [az, el] = [(o.az - look[0].v * 2.2 * sway) * RAD, (o.el + look[1].v * 0.9 * sway * smooth(span(o.el, 1, 6))) * RAD];
  Object.assign(v, { tx: o.x, ty: o.y, tz: o.z, x: o.x + d * Math.sin(az) * Math.cos(el), y: o.y + d * Math.sin(el), z: o.z + d * Math.cos(az) * Math.cos(el), near: Math.max(0.2, d * 0.05), fov: o.fov, sx: (o.cx - 0.5) * stage.w, sy: (o.cy - 0.5) * H - Math.max(0, raw - at.end) });
  stage.aim();

  // 해. 카메라가 보는 쪽에서 오른쪽으로 sa도, 위로 sb도
  D.set(Math.sin(o.sa * RAD) * Math.cos(o.sb * RAD), Math.sin(o.sb * RAD), -Math.cos(o.sa * RAD) * Math.cos(o.sb * RAD)).applyQuaternion(stage.cam.quaternion);
  const [px, py] = stage.project(...V.copy(stage.cam.position).addScaledVector(D, 200).toArray());
  const power = night ? o.sun * lit : 0;
  const seen = 1 - smooth(span(Math.abs(o.sa), 26, 46));
  sun.set({ x: px / stage.w, y: 1 - py / H, light: power * seen, limb: night ? o.limb * smooth(span(cut.lit, 0, 0.7)) * seen : 0, warm: o.warm, low: o.low, white });
  const { u } = kin;
  u.uSun.value.copy(D);
  const heat = [1, lerp(0.96, 0.8, o.warm), lerp(0.92, 0.6, o.warm)];
  u.uSunC.value.set(...heat).multiplyScalar(power * 1.5);
  light(!night, o.az, o.fill * lit, apart);
  u.uDeep.value = night ? 0.35 + 0.65 * apart : 0;

  // 화면
  const on = night ? read('on', s) * lit : 1;
  const fit = night ? read('fit', s) : 0;
  film.dawn(night ? 0 : 1);
  film.play(night && on > 0);
  film.look();
  if (night) film.load();
  u.uOn.value = on * (scene === 0 ? 0 : 1);
  u.uFit.value = fit;
  u.uCoat.value = night ? 1 - 0.9 * fit : 0.35;
  u.uDim.value = night ? (hold > 0 ? 0 : dim) : dim * (1 - smooth(span(cross.out, 0.2, 0.75)));
  u.uVeil.value = veil;
  const glow = night ? read('beam', s) * lit * (calm ? 0.8 : 1) : 0;
  u.uSpill.value.set(0.035, 0.03, 0.03).multiplyScalar(night ? on * (1 - fit) : 0);
  beam.visible = glow > 0;
  beam.u.uBeam.value = glow;
  const main = kin.pads[0].root;
  beam.matrix.copy(main.matrixWorld);
  dust.u.uIn.value.copy(main.matrixWorld).invert();
  beam.u.uEye.value.copy(stage.cam.position).applyMatrix4(dust.u.uIn.value);
  const time = calm ? 0 : stage.time;
  beam.u.uTime.value = dust.u.uTime.value = time;
  dust.visible = night && fit < 0.98;
  Object.assign(mark, { span: clamp(d * 1.05, 7, 70) });
  dust.u.uSpan.value = mark.span;
  dust.u.uFocus.value = d;
  dust.u.uMid.value.set(v.x, v.y, v.z).lerp(V.set(v.tx, v.ty, v.tz), 0.55);
  dust.u.uSun.value.copy(D);
  dust.u.uSunC.value.set(...heat).multiplyScalar(power);
  dust.u.uBeam.value = glow;
  dust.u.uH.value = H;

  // 방
  const gone = 1 - smooth(span(cross.out, 0.12, 0.72));       // 맥의 방은 밤이라, 떠나며 불을 끕니다
  const back = night ? 0 : dim * gone;
  const tint_ = night ? '#000' : back < 1 ? `rgb(${[245, 245, 247].map((c) => Math.round(c * back)).join(' ')})` : '';
  if (tint_ !== mark.room) { mark.room = tint_; room.style.background = tint_; }
  floor.visible = !night;
  floor.material.uniforms.uOn.value = dim * (1 - edge) * (1 - veil);
  floor.position.y = -PAD.h / 2 - 3.6;
  const black = night && white < 0.6;
  const dark = black || dim * gone < 0.5;
  ink(dark);
  tint(dark ? '#000' : '');
  show.classList.toggle('is-night', dark);
  nav.classList.toggle('is-away', fit > 0.6);

  // 글
  for (const p of at.words) {
    const mine = p.end > 1e6 ? scene === 2 ? 1 - veil : 0 : p.from < 0 ? (scene === 0 ? dim : 0) : night ? 1 : 0;
    const k = mine * (p.from < 0 ? 1 : p.end > 1e6 ? 1 : smooth(span(raw, p.from - 0.15 * H, p.from + 0.12 * H))) * (1 - smooth(span(raw, p.end, p.end + 0.2 * H))) * (1 - white);
    if (k === p.v) continue;
    p.el.style.opacity = p.v = k;
    p.el.classList.toggle('is-away', k < 0.4);
  }
  const talk = night ? read('says', s) : 0;
  const line = LINES.find(([a, b]) => film.time >= a && film.time < b);
  if (line && says.textContent !== line[2]) says.textContent = line[2];
  says.style.opacity = (line ? talk * Math.min(1, (film.time - line[0]) * 4, (line[1] - film.time) * 4) : 0).toFixed(3);

  const moved = watch.moved([v.x, v.y, v.z, v.tx, v.ty, v.tz, v.sx, v.sy, v.fov, o.yaw, o.pitch, o.roll, float, apart, cut.lit, dim, veil, white, hold, scene, power, o.limb, on, fit, glow, film.turn, cross.in, cross.out, edge]);
  return moved || (dust.visible && !calm && (power > 0.02 || glow > 0));
}

/** 떠 있는 iPad가 바닥에 드리운 그늘 */
function shadow() {
  const m = new T.Mesh(new T.PlaneGeometry(90, 50), new T.ShaderMaterial({ uniforms: { uOn: { value: 1 } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uOn; void main() { vec2 q = max(abs(vP) - vec2(6., .2), 0.); float a = .1 * exp(-dot(q, q) * .02) + .1 * exp(-dot(q, q) * .07); a += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; gl_FragColor = vec4(0., 0., 0., max(a, 0.) * uOn); }` }));
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = -2;
  m.frustumCulled = false;
  return m;
}

addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !reduced()) { look[0].to = (e.clientX / innerWidth) * 2 - 1; look[1].to = (e.clientY / innerHeight) * 2 - 1; } });

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => { if (sun) sun.size(w, h); };
stage.onresize = () => { if (kin) layout(); };
document.fonts.ready.then(() => { if (kin) layout(); });
stage.start(async (s) => {
  film = new Film(await picture('assets/air/night.webp'));
  kin = await loadAir(film.map);
  sun = new Sun(kin.cut);
  beam = Beam(film.map);
  beam.matrixAutoUpdate = false;
  dust = Dust(film.map);
  floor = shadow();
  s.scene.add(floor, kin.root, sun.behind, beam, dust, sun.front, sun.flood);
  s.onrender = (gl, cam) => { film.render(gl); sun.draw(gl, cam); };
  s.onwarm = (gl, cam) => { film.stale = true; film.render(gl); const { on } = sun; sun.on = true; sun.draw(gl, cam); sun.on = on; };
  layout();
  scroll.jump(scrollY);
  frame(0.001);
}).then((s) => {
  cross.start();
  s.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
  picture('assets/air/dawn.webp').then((img) => { film.sunrise(img); s.gl.initTexture(film.u.uB.value); watch.a.length = 0; s.wake(); }, () => {});
}).catch((e) => { console.error(e); flat(show, 'air', 1400, 900); });
/** 살펴볼 때: 그리지 않고 시간을 앞으로 돌립니다 */
const tick = (n = 60, h = 1 / 60) => { for (let i = 0; i < n; i++) frame(h); stage.draw(); };
Object.assign(window, { __page: { tick, frame, stage, at, tr, cut, scroll, cross, layout, get kin() { return kin; }, get sun() { return sun; }, get film() { return film; }, get nights() { return nights; } } });
