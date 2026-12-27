/* =====================================================================
   iPhone 18 Pro 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → iPhone 18 Pro → 메모리가 비켜선 A20 Pro → 베이퍼 챔버 → 17 Pro와 나란히 그리기 → 세대마다의 기둥 → 34시간 → 15분 → 네 가지 색 → 다시 선 → iphone.html

   단추는 없습니다. 스크롤을 계속하면 열두 대가 iphone.html의 첫 선으로 눕고, 끝에 닿으면 그 페이지로 넘어갑니다.

   카메라는 움직이지 않습니다. z = 0에서 화면의 한 픽셀이 늘 같은 길이(at.unit)라서, 자리와 크기를 모두 픽셀로 적습니다(layout).
   견주는 배수는 Apple이 공개한 값입니다. 스크롤이 시간이고, 18 Pro는 17 Pro가 다섯 장을 그리는 동안 일곱 장을 그립니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadFleet, lockScreen, FINISH, PHONE } from './fleet.js';
import { loadChip, Plate } from './a20-chip.js';
import { loadArt, Steps, Orbit, MOMENTS, ASPECT, RISE } from './a20-parts.js';
import { path } from './shots.js';
import { Cross, ahead } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const N = 12;
const [NEW, OLD] = [0, 2];                             // 버건디가 18 Pro, 실버가 17 Pro의 대역입니다
const FRAMES = { [OLD]: 5, [NEW]: 7 };                 // 같은 시간에 그리는 장면의 수. 7 ÷ 5 = 1.4
const RACE = [6.15, 7.65];
const STEPS = [1 / 2.8, 1 / 2.1, 1 / 1.8, 1 / 1.4, 1]; // 14 Pro, 15 Pro, 16 Pro, 17 Pro, 18 Pro의 GPU
const HOURS = [34, 31];                               // 동영상 재생 시간: 18 Pro, 17 Pro
const PLAY = [10.12, 10.98];                          // 자정부터 배터리가 다할 때까지
const FOLD = [13.75, 14.6];                            // 열두 대가 선으로 눕는 자리
const NEXT = $('.finish .btn').href;
const captions = [
  ['.intro', -1, 0, .1, .45],
  ['.stacked', 1.55, 1.75, 2.12, 2.28],
  ['.beside', 2.66, 2.86, 3.42, 3.58],
  ['.wide', 3.96, 4.14, 4.72, 4.86],
  ['.steady', 4.94, 5.1, 5.45, 5.6],
  ['.race:not(.race--end)', 5.86, 6.05, 7.4, 7.56],
  ['.race--end', 7.62, 7.78, 8.2, 8.36],
  ['.pair', 6, 6.14, 8.2, 8.36],
  ['.steps', 8.72, 8.95, 9.55, 9.72],
  ['.battery', 9.98, 10.18, 11.32, 11.48],
  ['.charge', 11.72, 11.9, 12.38, 12.54],
  ['.level', 11.72, 11.9, 12.38, 12.54],
  ['.finish', 12.9, 13.15, 13.5, 13.75],
  ['.notes', 14.5, 14.7, 15.5, 15.75],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), shadow = $('.shadow');
const scores = { [OLD]: $('.pair__old'), [NEW]: $('.pair__new') };
const labels = [...document.querySelectorAll('.steps li')];
const [hours, level] = [$('#hours'), $('.level b')];
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.3, go: .45 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = {};
const TALL = .24;                                      // 화면의 세로에 담기는 길이 (m)
const view = 2 * Math.tan(11 * RAD);
let kin, road, opened = Infinity, asked = false;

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

  // 나란히 그리기. 한 줄에 한 대씩, 다 그린 장면은 오른쪽으로 늘어섭니다
  const run = tall ? .27 * h : .335 * h;                 // 줄에 선 iPhone의 키
  const px = run * THIN;
  const left = tall ? .08 * w : Math.max(.07 * w, .5 * w - 1.12 * h);
  const cols = tall ? 4 : 7;
  const from = left + px + (tall ? .035 : .028) * w;
  const gap = tall ? 5 : .009 * w;
  const card = Math.min((w - left - from + gap) / cols - gap, (run * (tall ? .44 : .86)) / ASPECT);
  at.rows = { [OLD]: tall ? .4 * h : .39 * h, [NEW]: tall ? .73 * h : .765 * h };
  at.race = { x: left + px / 2, px, from, gap, card, cols };
  for (const i of [OLD, NEW]) Object.assign(scores[i].style, { left: `${from}px`, top: `${at.rows[i] - run / 2 - (tall ? 6 : 0)}px` });

  // 세대마다의 기둥
  const wide = (tall ? .13 : .1) * w;
  const step = (tall ? .18 : .174) * w;
  at.steps = { x: (i) => (tall ? .14 : .142) * w + step * i, y: (tall ? .88 : .9) * h, tall: (tall ? .3 : .355) * h, wide };
  labels.forEach((li, i) => Object.assign(li.style, { left: `${at.steps.x(i)}px`, top: `${i < 4 ? at.steps.y - at.steps.tall * STEPS[i] - .008 * h : at.steps.y + .014 * h}px` }));
  const stand = (tall ? .24 : .35) * h;

  const long = Math.min(tall ? .62 * w : .37 * w, .62 * h);
  const play = { x: (tall ? .5 : .675) * w, y: (tall ? .68 : .5) * h };
  at.orbit = { ...play, r: .66 * long };
  const cup = (tall ? .5 : .7) * h;
  const power = { x: (tall ? .5 : .32) * w, y: (tall ? .68 : .52) * h };
  Object.assign($('.level').style, { left: `${power.x}px`, top: `${power.y - cup * .17}px` });
  const back = THIN * h * (tall ? .4 : .53);
  at.fan = { x: (tall ? .5 : .72) * w, y: (tall ? .66 : .52) * h, gap: Math.min(back * (tall ? .5 : .56), .11 * w) };

  const first = { x: (tall ? .5 : .73) * w, y: (tall ? .63 : .53) * low, px: hero, pitch: -4, yaw: -26, roll: 6 };
  const top = at.steps.y - at.steps.tall * Math.cos(8 * RAD) - stand / 2;
  const poses = [
    [0, first],
    [.14, {}],
    [.78, { ...mid, px: 1.12 * hero, pitch: 0, yaw: 180, roll: 0 }],
    [1.3, { px: 3.1 * hero, y: .62 * h }],
    // 칩과 베이퍼 챔버가 나오는 동안에는 보이지 않습니다
    [5.5, { x: -.25 * w, y: at.rows[NEW], px, yaw: 300 }],
    [5.98, { x: at.race.x, yaw: 360 }],
    [8.2, {}],
    [8.8, { x: at.steps.x(4), y: top, px: stand * THIN, yaw: 338 }],
    [9.55, { yaw: 350 }],
    [10.05, { ...play, px: long * THIN, yaw: 352, pitch: 4, roll: 90 }],
    [11.35, { yaw: 368 }],
    [11.85, { ...power, px: cup * THIN, yaw: 372, pitch: 0, roll: 0 }],
    [12.4, { yaw: 366 }],
    [13, { x: at.fan.x - 1.5 * at.fan.gap, y: at.fan.y, px: back, yaw: 526, pitch: -3, roll: 5 }],
    [13.6, { yaw: 522 }],
  ].map(([t, o]) => [t, 'px' in o ? { ...o, px: Math.log(o.px) } : o]);
  const go = path(poses, { ...first, px: 0 });
  // 너비는 배율로 이어야 다가가고 물러나는 빠르기가 고릅니다
  road = (s) => { const o = go(s); o.px = Math.exp(o.px); return o; };
  at.first.px = at.first.w;
  watch.a.length = 0;
}

const X = (x) => (x - at.w / 2) * at.unit;
const Y = (y) => (at.h / 2 - y) * at.unit;
const [Q1, Q2, P1, P2, S1] = [new T.Quaternion(), new T.Quaternion(), new T.Vector3(), new T.Vector3(), new T.Vector3()];
const E = new T.Euler(0, 0, 0, 'YXZ');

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

/** 다 그린 장면이 화면에서 떨어져 나와 제 줄의 k번째 자리로 갑니다 */
function deal(card, i, k, t) {
  const { race, unit } = at;
  card.visible = t > 0 && at.cards > 0;
  if (!card.visible) return;
  const go = smoother(t);
  kin.fleet.matrices[i].decompose(P1, Q1, S1);
  const size = race.px * .94;
  P1.addScaledVector(P2.set(0, 0, 1).applyQuaternion(Q1), PHONE.d * S1.x * .56);
  const x = race.from + (race.card + race.gap) * (k % race.cols) + race.card / 2;
  const line = at.tall ? (Math.floor(k / race.cols) - .5) * (race.card * ASPECT + 8) + 10 : .035 * at.h;
  P2.set(X(x), Y(at.rows[i] + line), 0);
  Q2.identity();
  card.quaternion.slerpQuaternions(Q1, Q2, go).multiply(Q1.setFromEuler(E.set(0, .8 * Math.sin(Math.PI * go), 0)));
  card.position.lerpVectors(P1, P2, go);
  card.position.z += .022 * Math.sin(Math.PI * go);
  card.scale.setScalar(lerp(size, race.card, go) * unit);
  card.material.uniforms.uShow.value = ramp(t, 0, .08) * at.cards;
}

function devices(s, o, open, fold) {
  const { fleet, glass, chip, plate, cards, steps, orbit } = kin;
  const { w, h, unit, tall } = at;
  const lie = Math.max(open, fold);
  const line = fold > 0 ? at.last : at.first;
  const slot = (n) => ({ x: at.last.x + (n - 5.5) * (at.last.w / N), y: at.last.y, px: at.last.w / N });

  // iPhone 열두 대. 앞의 네 대가 색을 보이고, 나머지는 선이 될 때 양옆에서 들어옵니다
  const body = 1 - within(s, 1.02, 1.3, 5.5, 5.6);
  phone(NEW, o, body, lie, fold > 0 ? slot(4) : line);
  const fan = ramp(s, 12.55, 13.1);
  const pair = (1 - ramp(s, .05, .5)) * (1 - ramp(open, 0, .2));   // 앞의 iPhone이 거의 다 선 다음에 뒤에서 나옵니다
  for (let i = 1; i < 4; i++) {
    const spread = { ...o, x: o.x + i * at.fan.gap * fan, z: -.014 * i };
    if (i === OLD && s > 5 && s < 9) {
      const [come, leave] = [smoother(span(s, 5.4, 5.88)), smoother(span(s, 8.2, 8.62))];
      phone(i, { x: lerp(-.25 * w, at.race.x, come) - .5 * w * leave, y: at.rows[OLD], px: at.race.px, pitch: 0, yaw: -60 * (1 - come) - 40 * leave, roll: 0 }, 1);
    } else if (i === 1 && s < .6) {
      phone(i, { x: o.x - (tall ? .15 : .115) * w * pair, y: o.y - .02 * h * pair, z: -.035 - .1 * open, px: o.px * .97, pitch: -3, yaw: 158 + 20 * (1 - pair), roll: -7 * pair }, pair > .004 ? smooth(pair * 3) : 0);
    } else phone(i, spread, fan > 0 ? smooth(fan * 2) : 0, fold, fold > 0 ? slot(4 + i) : null);
  }
  for (let i = 4; i < N; i++) {
    const n = i < 8 ? i - 4 : i;                         // 0–3번 자리와 8–11번 자리. 색의 차례가 iphone.html의 선과 같습니다
    const to = slot(n);
    to.x += (n < 6 ? -1 : 1) * .5 * w * (1 - smoother(span(fold, .25, 1)));
    phone(i, { ...to, pitch: -90, yaw: 180, roll: 0 }, +(fold > 0), +(fold > 0), to);
  }

  // A20 Pro. 어두워진 iPhone 속에서 떠올라 메모리를 옆으로 보냅니다
  const born = within(s, 1.12, 1.4, 3.78, 3.97);
  chip.set({ aside: span(s, 2.26, 2.8), heat: ramp(s, 1.35, 1.75) * (1 + .5 * within(s, 3.45, 3.7, 3.9, 4.05)), show: born });
  if (born) {
    const turn = smoother(span(s, 1.3, 1.9));
    const near = smoother(span(s, 3.5, 3.95));            // 위에서 내려다보며 베이퍼 챔버의 자리로 갑니다
    const size = lerp(lerp(.2 * h, Math.min(tall ? .285 * w : .176 * w, .3 * h), turn), .2 * h, near);
    const c = { x: lerp(lerp(.5, tall ? .5 : .675, turn), tall ? .5 : .7, near) * w, y: lerp(lerp(.5, tall ? .7 : .52, turn), tall ? .67 : .5, near) * h };
    chip.root.scale.setScalar(size * unit);
    chip.root.rotation.set(lerp(lerp(0, -52, turn), 0, near) * RAD, 0, lerp(lerp(0, 24 - 14 * span(s, 1.9, 3.5), turn), 0, near) * RAD, 'XYZ');
    // 메모리가 비켜서기 전에는 칩이, 비켜선 다음에는 둘이 함께 가운데에 옵니다
    P1.set(lerp(.2 * (1 - smoother(span(s, 2.3, 2.8))), .6, near), 0, 0).applyEuler(chip.root.rotation).multiplyScalar(size * unit);
    chip.root.position.set(X(c.x), Y(c.y), .012 + .03 * near).add(P1);   // 뒤에 나타날 베이퍼 챔버를 뚫지 않게 앞으로 나옵니다
  }

  // 베이퍼 챔버. 한 칸이 세 칸으로 벌어지는 동안 열이 끝까지 퍼집니다
  const cool = within(s, 3.93, 4.08, 5.46, 5.62);
  plate.set({ open: span(s, 4.2, 4.72), heat: ramp(s, 3.92, 4.12), show: cool, flow: s - 4.2 });
  if (cool) {
    const wide = Math.min((tall ? .46 : .27) * w, (.8 * h) / 2.5) * (tall ? .8 : 1);
    plate.root.scale.setScalar(wide * unit);
    plate.root.position.set(X((tall ? .5 : .7) * w), Y((tall ? .67 : .5) * h), 0);
    plate.root.rotation.set(-9 * RAD, lerp(-26, -10, ramp(s, 4, 5.5)) * RAD, 2 * RAD, 'YXZ');
  }

  // 나란히 그리기
  const p = span(s, ...RACE);
  at.cards = 1 - ramp(s, 8.2, 8.5);
  for (const i of [OLD, NEW]) {
    const n = FRAMES[i];
    const done = n * p;
    const k = Math.min(n - 1, Math.floor(done + 1e-6));
    const u = glass[i];
    u.uRace.value = i === OLD ? 1 : s > 4 ? 1 - ramp(s, 8.25, 8.6) : 0;
    u.uNow.value = MOMENTS.indexOf((35 / n) * (k + 1));
    u.uLast.value = k ? MOMENTS.indexOf((35 / n) * k) : -1;
    u.uScan.value = p < 1 ? done - k : 1;
    const late = p < 1 ? 0 : .6 * span(s, RACE[1], RACE[1] + .14);
    cards[i].forEach((c, j) => deal(c, i, j, s > 6 && s < 8.6 ? span(done + late, j + 1, j + 1.6) : 0));
    const count = Math.min(n, Math.floor(done + 1e-6));
    if (at[`count${i}`] !== count) scores[i].querySelector('b').textContent = at[`count${i}`] = count;
  }

  // 세대마다의 기둥
  const built = within(s, 8.45, 8.7, 9.6, 9.8);
  steps.root.visible = built > 0;
  if (built) steps.all.forEach((m, i) => {
    const grow = i === 4 ? smoother(span(s, 8.42, 8.8)) : smoother(span(s, 8.5 + .07 * i, 8.84 + .07 * i));
    const tallest = at.steps.tall * m.userData.tall * grow;
    m.scale.set(at.steps.wide * unit, Math.max(1, tallest) * unit, at.steps.wide * unit);
    m.position.set(X(at.steps.x(i)), Y(at.steps.y), 0);
    m.rotation.x = 8 * RAD;
    m.material.uniforms.uShow.value = built;
    m.material.uniforms.uTall.value = tallest / at.steps.wide;
  });

  // 자정부터 34시간
  const [u, v] = [glass[NEW], span(s, ...PLAY)];
  const day = within(s, 9.75, 10, 11.42, 11.68);
  u.uDay.value = day;
  u.uHour.value = HOURS[0] * v;
  orbit.root.visible = day > 0;
  orbit.u.uShow.value = day;
  orbit.u.uHour.value = HOURS[0] * v;
  if (day) {
    orbit.root.scale.setScalar(at.orbit.r * unit * lerp(.86, 1, smoother(span(s, 9.75, 10.2))));
    orbit.root.rotation.set(30 * RAD, 0, -5 * RAD, 'ZXY');
    orbit.root.position.set(X(at.orbit.x), Y(at.orbit.y), 0).add(P1.set(0, -RISE * .7, 0).multiplyScalar(at.orbit.r * unit));
  }
  const hour = Math.round(HOURS[0] * v);
  if (at.hour !== hour) hours.textContent = at.hour = hour;

  // 15분 충전
  const fill = .5 * smooth(span(s, 11.8, 12.16));
  u.uCharge.value = within(s, 11.55, 11.8, 12.5, 12.7);
  u.uFill.value = fill;
  const full = Math.round(100 * fill);
  if (at.full !== full) level.textContent = at.full = full;

  // 화면의 밝기와 방의 빛
  u.uLight.value = 1 - ramp(s, 12.5, 12.8);
  u.uSheen.value = lerp(1, .4, at.dark);
  glass[OLD].uSheen.value = u.uSheen.value;
  glass[OLD].uLight.value = s < 9 ? 1 : 0;
  fleet.dim(lerp(1, .5, at.dark) * (1 - .75 * within(s, .85, 1.25, 5, 5.4)));
  fleet.commit();
}

// 동작 줄이기에서는 회전과 줌 없이 각 장면의 정지 구도로 바로 건너갑니다.
function still(s) {
  const scene = captions.find(([n, , , end, leave]) => !n.matches('.pair, .level') && s < (end + leave) / 2) ?? captions.at(-1);
  if (scene[0].matches('.race:not(.race--end)')) return 6.97;   // 그림이 날아가는 도중이 아닌, 두 장과 세 장이 놓인 때
  return clamp(scene[3], 0, 15.2) * (scene[0] !== captions[0][0]);
}

/** 끝에 닿으면 다음 페이지로 넘어갑니다. 뒤로 가기나 새로 고침으로 끝에서 열렸으면 네 가지 색으로 물러나 둡니다 */
function follow(raw, s) {
  if (s > 11 && !asked) { asked = true; ahead(NEXT); }
  if (raw < at.end - 4 || cross.way > 0) return;
  if (performance.now() - opened < 900) rewind();
  else if (reduced() || s * at.h > at.end - .03 * at.h) {
    if (reduced()) location.href = NEXT;
    else cross.leave({ dataset: { cross: 'iphone' }, href: NEXT });
  }
}
function rewind() {
  scrollTo({ top: 13.3 * at.h, behavior: 'instant' });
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
  if (!watch.moved([s, open, fold, cross.in, cross.out])) return false;

  const o = road(s);
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .5, .72)) : 1 - smooth(span(cross.in, .02, .13)));
  stage.canvas.style.opacity = cross.out > .66 ? 1 - ramp(cross.out, .66, .92) : '';
  Object.assign(stage.view, { z: TALL / view, near: .02 });
  const dark = at.dark = within(s, .66, 1.08, 12.42, 12.85);
  devices(s, o, open, fold);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (s > 14 ? 1 : 1 - Math.max(open, fold));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-away', s > .9 && s < 1.35);
  nav.classList.toggle('is-light', dark > .5);
  light.style.opacity = 1 - dark;
  light.style.setProperty('--even', s > 13 ? fold.toFixed(3) : 0);
  const day = (1 - Math.max(open, fold)) * (1 - dark) * (s < 6 ? 1 - ramp(s, .3, .8) : ramp(s, 12.8, 13.2));
  shadow.style.opacity = day;
  if (day) {
    const wide = s < 6 ? 2.1 * o.px : 2 * o.px + 3 * at.fan.gap;
    shadow.style.transform = `translate(${o.x - w / 2 - (s < 6 ? .2 * o.px : -1.5 * at.fan.gap)}px, ${o.y - h / 2 + o.px * 1.09}px) scale(${wide / w}, .045)`;
  }
  return true;
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  hours.textContent = HOURS[0];
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [fleet, chip, art, ...walls] = await Promise.all([loadFleet(N), loadChip(), loadArt(), lockScreen('burgundy'), lockScreen('silver')]);
  const glass = {};
  [NEW, OLD].forEach((i, n) => {
    walls[n].colorSpace = T.NoColorSpace;
    walls[n].needsUpdate = true;
    fleet.screens[i].material = art.glass(walls[n]);
    glass[i] = fleet.screens[i].material.userData.u;
  });
  for (let i = 0; i < N; i++) fleet.paint(i, FINISH[i % 4]);
  const plate = new Plate();
  const steps = new Steps(STEPS);
  const orbit = new Orbit(...HOURS);
  const cards = {};
  for (const i of [OLD, NEW]) cards[i] = Array.from({ length: FRAMES[i] }, (_, k) => { const c = art.card(); c.material.uniforms.uNow.value = MOMENTS.indexOf((35 / FRAMES[i]) * (k + 1)); st.scene.add(c); return c; });
  st.scene.add(fleet.root, chip.root, plate.root, steps.root, orbit.root);
  kin = { fleet, glass, chip, plate, cards, steps, orbit };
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
