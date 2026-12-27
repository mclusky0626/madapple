/* =====================================================================
   iPad Pro 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → iPad Pro → M5의 코어 → M1과 나란히 그리기 → 세 가지 작업 → 두 장의 OLED → 두 가지 색 → 다시 선 → ipad.html

   단추는 없습니다. 스크롤을 계속하면 두 iPad가 ipad.html의 첫 선으로 눕고, 끝에 닿으면 그 페이지로 넘어갑니다.

   카메라는 언제나 앞에서 봅니다. 움직이는 것은 기기이고, 자리와 크기는 모두 화면의 픽셀로 적습니다(layout).
   견주는 배수는 Apple이 공개한 값입니다. 스크롤이 시간이고, M5는 그만큼 빨리 그립니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadTablet, tabletFiles, PAD, BODY } from './tablet.js';
import { loadChip } from './pro-chip.js';
import { loadPaint } from './pro-race.js';
import { loadTasks } from './pro-tasks.js';
import { path } from './shots.js';
import { Cross, ahead } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const FASTER = 6.7;                                   // 레이 트레이싱 렌더링, M1 대비
const TASKS = [9, 12.5];                              // 세 가지 작업이 이어지는 동안. 그 뒤의 장면은 MORE만큼 늦게 옵니다
const MORE = 2.6;
const RACE = [5.7, 7.6];                             // 그리기 시작하고 M1이 한 장을 마치는 자리
const FOLD = [13.75, 14.6];                            // 두 iPad가 선으로 눕는 자리
const NEXT = $('.finish .btn').href;
const [LAVA, GREEN, VIOLET, SAND] = [[.42, .085, .03], [.07, .27, .15], [.23, .12, .40], [.40, .16, .05]];   // 화면에서 벽으로 번지는 빛
const CHIP = 0.03;                                    // 화면 위에 띄운 칩의 크기 (m)
const captions = [
  ['.intro', -1, 0, .1, .5],
  ['.chip--m5', 1.72, 1.94, 2.18, 2.34],
  ['.chip--cpu', 2.44, 2.62, 3.0, 3.14],
  ['.chip--gpu', 3.24, 3.42, 3.8, 3.94],
  ['.chip--neural', 4.04, 4.22, 4.55, 4.72],
  ['.race:not(.race--end)', 5.42, 5.62, 7.3, 7.46],
  ['.race--end', 7.5, 7.68, 8.2, 8.4],
  ['.pair', 5.52, 5.66, 8.2, 8.4],
  ['.task--video', 9.0, 9.2, 9.95, 10.12],
  ['.task--image', 10.2, 10.4, 11.15, 11.32],
  ['.task--sharp', 11.4, 11.6, 12.35, 12.5],
  ['.tandem', 12.9, 13.15, 13.8, 13.96],
  ['.black', 14.06, 14.24, 14.6, 14.76],
  ['.finish', 15.35, 15.65, 16.1, 16.35],
  ['.notes', 17.1, 17.3, 18.1, 18.35],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), shadow = $('.shadow');
const [score1, score5] = ['.pair__m1', '.pair__m5'].map((q) => $(q));
const stage = new Stage($('#stage'));
stage.fine = 1.4;
stage.cam.far = 40;
const cross = new Cross(stage, { come: 1.3, go: .45 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const view = 2 * Math.tan(11 * RAD);
let kin, shot, opened = Infinity, asked = false;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/** ipad.html이 열릴 때의 선의 자리. 여는 선이 이미 사라졌으면 잠깐 세워서 잽니다 */
function goal() {
  const probe = !cross.line && Object.assign(document.createElement('div'), { className: 'seam seam--ipad is-out' });
  if (probe) { probe.style.cssText = 'display: block !important; visibility: hidden'; show.append(probe); cross.line = probe; }
  cross.measure();
  if (probe) { probe.remove(); cross.line = null; }
}

function layout() {
  const { w, h, low } = stage;
  const tall = w <= h;
  const hero = Math.min(tall ? .74 * w : .46 * w, low * (tall ? .5 : .72));
  const chip = Math.min(w * (tall ? .56 : .37), h * (tall ? .32 : .56));
  const dive = (chip * BODY.w) / CHIP;
  const P = at.P = Math.min(.43 * w, .452 * h);                // 나란히 선 iPad 하나의 너비
  const gap = Math.min(.09 * w, .3 * P);
  const row = at.row = tall ? .55 * h : .678 * h;
  const side = (P + gap) / 2;
  const back = Math.min(tall ? .64 * w : .4 * w, h * (tall ? .43 : .64));
  const wide = Math.min(tall ? .8 * w : .45 * w, h * (tall ? .48 : .76));
  const home = { x: (tall ? .5 : .715) * w, y: (tall ? .66 : .53) * h };
  const final = { x: (tall ? .6 : .765) * w, y: (tall ? .68 : .55) * h, px: back, pitch: 180, yaw: -16, roll: 90 };
  const mid = { x: w / 2, y: h / 2 };
  const first = { x: (tall ? .5 : .7) * w, y: (tall ? .62 : .53) * low, px: hero, pitch: -8, yaw: -24, roll: 7, ax: 0, ay: 0, bx: -side, by: 0, turn: 0, tilt: 0, spin: 0 };
  Object.assign(at, { h, tall, end: show.offsetHeight - h, side });
  goal();
  const road = path([
    [0, first],
    [.18, {}],
    [.86, { ...mid, px: Math.min(.82 * w, 1.06 * h), pitch: 0, yaw: 0, roll: 0 }],
    [1.12, {}],
    [1.86, { x: w * (tall ? .5 : .32), y: h * (tall ? .33 : .5), px: dive, tilt: -8, spin: 0 }],
    [2.2, { tilt: -30, spin: 16 }],
    [2.8, { tilt: -46, spin: 30 }],
    [3.6, { tilt: -48, spin: -6 }],
    [4.4, { tilt: -46, spin: -32 }],
    [4.75, { tilt: -20, spin: -10 }],
    [4.98, { tilt: 0, spin: 0, px: .8 * dive }],
    // 칩이 화면 속으로 돌아가고, 왼쪽에서 M1이 들어옵니다
    [5.48, { x: w / 2, y: row, px: P, ax: side, bx: -side, yaw: -9, turn: 9 }],
    [8.24, {}],
    // M1은 물러나고, 남은 M5가 다음 작업을 이어받습니다
    [8.9, { ...home, px: .84 * wide, ax: 0, bx: -1.6 * side, by: 1.3 * h, pitch: 3, yaw: -17, turn: 34, roll: 0 }],
    [9.24, { yaw: -9 }],
    [9.4, { px: wide, yaw: -30, pitch: -6, roll: 2 }],
    [9.56, { yaw: -25 }],
    [9.68, { yaw: 6, pitch: -2, roll: 0, px: 1.04 * wide }],
    [9.82, { yaw: -4 }],
    [9.94, { yaw: -26, pitch: -8, roll: 3, px: wide }],
    [10.44, { yaw: -47, pitch: -7, roll: 3 }],
    [10.8, { yaw: -42 }],
    [11.3, { yaw: -20, pitch: -5, roll: 2 }],
    [11.75, { yaw: -9, pitch: -2, roll: 0 }],
    [12.1, { yaw: -6 }],
    [12.52, { x: .56 * w, y: h / 2, px: Math.min(.6 * w, .72 * h), pitch: 92, yaw: -16, roll: 40 }],
    [13.06, final],
  ].map(([t, o]) => [t, 'px' in o ? { ...o, px: Math.log(o.px) } : o]), { ...first, px: 0 });
  // 너비는 배율로 이어야 다가가고 물러나는 빠르기가 고릅니다
  shot = (s) => { const o = road(s); o.px = Math.exp(o.px); return o; };
  // 글을 3D의 자리에 맞춥니다
  const foot = row + P * .384 + (tall ? 16 : .022 * h);
  Object.assign(score1.style, { left: `${w / 2 - side}px`, top: `${foot}px` });
  Object.assign(score5.style, { left: `${w / 2 + side}px`, top: `${foot}px` });
  watch.a.length = 0;
}

const M = new T.Matrix4(), N = new T.Matrix4(), E = new T.Euler(0, 0, 0, 'YXZ');
const [Q1, Q2, P1, P2, S1, S2] = [new T.Quaternion(), new T.Quaternion(), new T.Vector3(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
function place(o, x, y, z, pitch, yaw, roll) {
  o.position.set(x, y, z);
  o.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'YXZ');
}

/** 다 그린 그림이 화면에서 떨어져 나와 그 iPad 위의 i번째 자리로 갑니다 */
function deal(card, pad, i, t, cx, unit) {
  card.visible = t > 0;
  if (!card.visible) return;
  const k = smoother(t);
  const small = .315 * at.P;
  pad.updateMatrix();
  M.copy(pad.matrix).multiply(N.makeTranslation(0, 0, .0006)).decompose(P1, Q1, S1);
  const x = cx + (i % 3 - 1) * .342 * at.P;
  const y = -(.384 * at.P + .028 * at.h + small * (.752 * (i < 3 ? 1.5 : .5) + (i < 3 ? .085 : 0)));
  P2.set(x * unit, -y * unit, 0);
  Q2.setFromEuler(E.set(0, 0, 0));
  card.quaternion.slerpQuaternions(Q1, Q2, k).multiply(Q1.setFromEuler(E.set(-.9 * Math.sin(Math.PI * k), 0, 0)));
  card.position.lerpVectors(P1, P2, k);
  card.position.z += .075 * Math.sin(Math.PI * k);
  const size = lerp(1, (small * unit) / PAD.w, k);
  card.scale.set(size, size, size);
  card.material.uniforms.uShow.value = ramp(t, 0, .06) * at.cards;
}

function devices(s, S, o, edge) {
  const { a, b, chip, films, five, one, tasks, glow } = kin;
  const { w, h } = stage;
  const unit = BODY.w / o.px;                               // 화면의 한 픽셀이 몇 미터인지
  const dark = at.dark;
  // iPad 두 대
  const lift = edge * BODY.d / 2;
  place(a.pad, o.ax * unit, -o.ay * unit + lift, 0, o.pitch, o.yaw, o.roll);
  const deep = s > 1.98 && s < 4.7;
  a.pad.visible = !deep;
  const twin = ramp(s, 12.55, 13.1) * (1 - edge);
  b.pad.visible = (s > 5.1 && s < 8.9) || (twin > 0);
  if (twin > 0) {
    // 누울 때는 조금 작아지며 검은 iPad 속으로 겹쳐 들어가, 선에는 한 대만 남습니다
    b.pad.scale.setScalar(1 - .06 * edge);
    place(b.pad, a.pad.position.x - .07 * twin, a.pad.position.y + .012 * twin, -.045 * (1 - ramp(edge, .6, .95)), o.pitch, o.yaw, o.roll);
  } else {
    b.pad.scale.set(1, 1, 1.25);                                  // M1 모델의 두께는 6.4mm입니다
    const come = smoother(span(s, 5.3, 5.62));                // 앞의 iPad가 제 크기로 물러난 다음에 들어옵니다
    place(b.pad, lerp(-1.2 * o.px - .6 * w, o.bx, come) * unit, -o.by * unit, 0, o.pitch, o.turn, 0);
  }

  // M5. 화면이 꺼지면 한가운데에서 떠오릅니다
  const born = within(s, 1.0, 1.34, 4.88, 5.2);
  chip.show(born);
  if (born) {
    place(chip.root, 0, 0, .0012 + .006 * ramp(s, 1.7, 2.1) * (1 - ramp(s, 4.6, 4.9)), o.tilt, 0, 0);
    chip.root.rotation.set(o.tilt * RAD, 0, o.spin * RAD, 'XYZ');
    chip.root.scale.setScalar(CHIP);
    chip.set({
      cpu: span(s, 2.36, 2.8) * (1 - .62 * ramp(s, 3.12, 3.3)) * (1 - ramp(s, 4.5, 4.8)),
      gpu: span(s, 3.16, 3.6) * (1 - .62 * ramp(s, 3.92, 4.1)) * (1 - ramp(s, 4.5, 4.8)),
      neural: span(s, 3.96, 4.4) * (1 - ramp(s, 4.5, 4.8)),
      rest: lerp(1, .5, within(s, 2.3, 2.6, 4.5, 4.8)),
    });
  }

  // 나란히 그리기
  const p = at.p = span(s, ...RACE);
  const [ga, gb] = [a.screen.material.uniforms, b.screen.material.uniforms];
  const racing = s > 4.6 && s < 9;
  const on = ramp(s, 5.2, 5.5);
  const done = FASTER * p;
  const count = Math.min(6, Math.floor(done + 1e-6));
  ga.uRace.value = racing ? 1 : 0;
  gb.uRace.value = 1;
  ga.uDone.value = done - count;
  gb.uDone.value = p;
  at.cards = 1 - ramp(s, 8.24, 8.6);
  five.forEach((c, i) => deal(c, a.pad, i, racing ? span(done, i + 1, i + 1.62) : 0, at.side, unit));
  deal(one, b.pad, 0, racing ? span(s, RACE[1], RACE[1] + .17) : 0, -at.side, unit);
  if (at.count !== count) { score5.querySelector('b').textContent = at.count = count; }
  if (at.first !== +(p >= 1)) score1.querySelector('b').textContent = at.first = +(p >= 1);

  // 세 가지 작업. 화면은 다음 작업의 그림으로 겹쳐 넘어갑니다
  const video = within(S, 8.72, 9.0, 10.08, 10.3), image = within(S, 10.08, 10.3, 11.3, 11.46), sharp = within(S, 11.3, 11.46, 12.36, 12.52);
  tasks.set({
    film: video, image, sharp,
    frame: (S - 8.7) * 9,
    head: 1.1 * smoother(span(S, 8.9, 9.35)), tail: 1.1 * smoother(span(S, 9.86, 10.24)),
    dream: span(S, 10.34, 11.1),
    wipe: span(S, 11.6, 12.3), zoom: lerp(.62, .5, span(S, 11.3, 12.5)),
  });
  tasks.film.position.copy(a.pad.position);
  tasks.film.rotation.set(.2, -.3 + .5 * span(S, 8.9, 10.24), -.1);

  // 두 장의 OLED. 빛의 막 두 장이 벌어졌다가 화면 위에서 하나로 겹칩니다
  const lava = within(s, 9.92, 10.2, 12.14, 12.36);
  const apart = 1 - smoother(span(s, 10.72, 11.24));
  films.forEach((f, i) => {
    f.visible = lava > 0;
    f.position.z = .0007 + (i ? .092 : .034) * apart;
    f.material.uniforms.uLight.value = lava * lerp(.4, .56, ramp(s, 11.12, 11.34));
    f.material.uniforms.uRim.value = lava * smooth(span(apart, 0, .3)) * .9;
  });
  const work = video + image + sharp;
  glow.visible = lava + work > 0;
  glow.material.uniforms.uK.value = Math.max(lava * lerp(.25, 1, ramp(s, 11.0, 11.34)), .62 * work);
  glow.material.uniforms.uTint.value.setRGB(...[0, 1, 2].map((i) => (LAVA[i] * lava + GREEN[i] * video + VIOLET[i] * image * span(S, 10.3, 11) + SAND[i] * sharp) / Math.max(lava + work, .001)));
  if (glow.visible) { glow.position.copy(a.pad.position); glow.position.z -= .05; }

  // 화면의 밝기와 방의 빛
  const lit = 1 - ramp(s, .84, 1.12);
  const black = within(s, 11.36, 11.62, 12.1, 12.34);
  ga.uLight.value = racing ? on * at.cards : lit;
  gb.uLight.value = racing ? on * at.cards : 0;
  ga.uSheen.value = lerp(1, .35, dark) * (1 - black) * (1 - within(s, 1, 1.3, 4.7, 5.2));
  gb.uSheen.value = ga.uSheen.value;
  a.room(lerp(1, s > 9 ? .6 : 1.7, dark) * (1 - .985 * black) * (1 - ramp(cross.out, .2, .75) * .2), 0);
  kin.root.updateMatrixWorld(true);
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  const scene = captions.find(([n, , , end, leave]) => n !== captions[7][0] && s < (end + leave) / 2) ?? captions.at(-1);
  return clamp(scene[3], 0, 15.2 + MORE) * (scene[0] !== captions[0][0]);
}

/** 끝에 닿으면 다음 페이지로 넘어갑니다. 뒤로 가기나 새로 고침으로 끝에서 열렸으면 두 가지 색으로 물러나 둡니다 */
function follow(raw, s) {
  if (s > 11 && !asked) { asked = true; ahead(NEXT); }
  if (raw < at.end - 4 || cross.way > 0) return;
  if (performance.now() - opened < 900) rewind();
  else if (reduced() || s * at.h > at.end - .03 * at.h) {
    if (reduced()) location.href = NEXT;
    else cross.leave({ dataset: { cross: 'ipad' }, href: NEXT });
  }
}
function rewind() {
  scrollTo({ top: (13.25 + MORE) * at.h, behavior: 'instant' });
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
  const S = at.s = calm ? still(raw / h) : scroll.v / h;
  // 세 가지 작업을 지나는 동안에는 다른 장면의 시계가 천천히 갑니다
  const s = S < TASKS[0] ? S : S < TASKS[1] ? lerp(TASKS[0], TASKS[1] - MORE, span(S, ...TASKS)) : S - MORE;
  const edge = Math.max(1 - smoother(span(cross.in, .1, 1)), smoother(span(cross.out, 0, .62)), smoother(span(s, ...FOLD)));
  follow(raw, S);
  if (!watch.moved([S, edge, cross.in, cross.out])) return false;

  const o = shot(s);
  if (edge && cross.goal) {
    const goal = cross.goal;
    const front = PAD.h / 2 + .009;                          // 누운 iPad의 앞쪽 옆날까지
    // 앞날의 너비가 선에 맞도록 거리를 다시 잽니다
    const d = (BODY.w * h) / (goal.w * view) + front;
    o.px = lerp(o.px, (h * BODY.w) / (d * view), edge);
    o.x = lerp(o.x, goal.x, edge);
    o.y = lerp(o.y, goal.y, edge);
    o.pitch = lerp(o.pitch, o.pitch > 90 ? 270 : -90, edge);
    o.yaw *= 1 - edge;
    o.roll *= 1 - edge;
    if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .5, .72)) : 1 - smooth(span(cross.in, .02, .13)));
  }
  stage.canvas.style.opacity = cross.out > .66 ? 1 - ramp(cross.out, .66, .92) : '';
  const d = (h * BODY.w) / (o.px * view);
  Object.assign(stage.view, { z: d, near: d * .05, sx: o.x - w / 2, sy: o.y - h / 2 });
  const dark = at.dark = within(s, .72, 1.12, 12.16, 12.56);
  devices(s, S, o, edge);

  for (const [node, ...times] of captions) {
    const opacity = within(S, ...times) * (s > 14 ? 1 : 1 - edge);
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-away', (s > 1.2 && s < 1.7) || (s > 4.7 && s < 5.2));
  nav.classList.toggle('is-light', dark > .5);
  light.style.opacity = 1 - dark;
  light.style.setProperty('--even', s > 13 ? edge.toFixed(3) : 0);
  const day = (1 - edge) * (1 - dark) * (s < 6 ? 1 - ramp(s, .3, .8) : ramp(s, 12.6, 13));
  shadow.style.opacity = day;
  if (day) shadow.style.transform = `translate(${o.x - w / 2 - (s > 6 ? .1 * o.px : 0)}px, ${o.y - h / 2 + o.px * (s > 6 ? .53 : .5)}px) scale(${o.px * 1.1 / w}, .05)`;
  return true;
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

/** 두 번째 iPad는 실버입니다. 알루미늄의 그림을 걷고 빛깔만 입힙니다 */
function silver(set) {
  set.pad.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m.map || !/back|frame/.test(o.name)) return;
    m.map = null;
    m.color.setRGB(.5, .505, .515);
    m.needsUpdate = true;
  });
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [[model, ...walls], chip, paint, tasks] = await Promise.all([tabletFiles(), loadChip(), loadPaint(), loadTasks()]);
  const twin = { scene: model.scene.clone(true) };
  const [a, b] = await Promise.all([model, twin].map((m) => loadTablet({ files: Promise.resolve([m, ...walls]) })));
  silver(b);
  const root = new T.Group();
  for (const set of [a, b]) {
    const wall = set.walls.landscape.clone();
    wall.colorSpace = T.NoColorSpace;
    wall.needsUpdate = true;
    set.screen.material = paint.glass(wall);
    set.pad.traverse((o) => { if (o.isMesh && o.material.envMapIntensity !== undefined && o.material.envMapIntensity !== 1) o.material.envMap = st.scene.environment; });
    root.add(set.pad);
  }
  const card = () => { const c = paint.card(PAD.w, PAD.h); root.add(c); return c; };
  const five = Array.from({ length: 6 }, card);
  const one = card();
  const films = [0, 1].map((i) => { const f = paint.film(PAD.w, PAD.h); f.renderOrder = 3 + i; f.frustumCulled = false; a.pad.add(f); return f; });
  const glow = new T.Mesh(new T.PlaneGeometry(1, .8), new T.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uTint: { value: new T.Color() } }, transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: 'varying vec2 vP; void main() { vP = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform float uK; uniform vec3 uTint; varying vec2 vP; void main() { float k = smoothstep(1., 0., length(vP)); k *= k; float n = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 128.; gl_FragColor = vec4(max(uTint * k * uK + n * step(.004, k * uK), 0.), 0.); }',
  }));
  glow.renderOrder = -3;
  a.pad.add(tasks.glass);
  const lamp = new T.DirectionalLight(0xffffff, .8);
  lamp.position.set(-.4, .85, .7);
  root.add(chip.root, tasks.film, glow);
  st.scene.add(root, lamp);
  kin = { root, a, b, chip, five, one, films, tasks, glow };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  opened = performance.now();
  watch.a.length = 0;
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
