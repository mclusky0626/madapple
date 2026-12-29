/* =====================================================================
   AirPods Max 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → 눈꺼풀처럼 열리는 어두운 승강장 → 먼 등부터 불이 켜짐 → 열차가 지나감 → 단추
       → [노이즈 캔슬링] 고요가 번져 눈밭 → 마이크, H2 칩, 정반대의 소리 → 노래와 오로라
       → [주변음 허용] 승강장이 돌아옴 → 직접 눌러 보기 → 승강장에 나란히 선 다섯 가지 색 → 불이 꺼짐

   스크롤은 카메라를 정하고, 순간은 시간이 정합니다. 단추의 문턱을 넘으면 음이 울리고, 헤드폰에서 물결이 번지고,
   바깥 소리가 닫히고, 위아래를 가리던 띠가 열리는 일이 모두 같은 때에서 나옵니다.
   헤드폰은 처음부터 끝까지 원점에 떠 있습니다. 길이는 cm이고, 쓴 사람은 -z를 봅니다(az 180이 얼굴 앞).
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, asset, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { loadWorld, EYE } from './max-world.js';
import { loadStation } from './max-station.js';
import { loadMax } from './max.js';
import { BUTTON } from './max-parts.js';
import { flakes, strands, ears, MICS, POINTS, REACH } from './max-air.js';
import { Platform } from './max-sound.js';
import { path } from './shots.js';
import { tint } from './site.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main'), nav = $('#nav'), loud = $('#loud'), bell = $('#sound');
const PRESS = 4.75, AGAIN = 13.85;                         // 단추를 누르는 두 문턱
const LIT = [0.5, 1.5];                                    // 먼 등부터 켜져 오는 동안
const COME = 1.55;                                         // 열차가 다가오기 시작하는 자리
const WORK = [6.75, 10.35];                                // 소리를 실로 그려 보이는 동안
const TUNE = 10.05;                                        // 노래가 들리기 시작하는 자리
const HANDS = [15.5, 17.12];                               // 직접 눌러 보는 동안
const ROW = [17.12, 17.5];                                 // 다섯 가지 색이 줄지어 선 자리까지
const LINE = [16.98, 17.74];                               // 나머지 네 색이 줄에 들어서는 동안
const DUSK = [18.55, 19.35];                               // 불이 꺼지는 동안
const captions = [
  ['.intro', -1, 0, 0.34, 0.66],
  ['.late', 1.02, 1.24, 1.74, 1.94],
  ['.rush', 2.34, 2.56, 3.36, 3.56],
  ['.knob', 3.96, 4.18, 4.62, PRESS],
  ['.hush', PRESS - 0.02, PRESS, 6.3, 6.6],
  ['.mics', 7.02, 7.24, 7.86, 8.04],
  ['.chip', 8.1, 8.3, 8.94, 9.12],
  ['.gone', 9.18, 9.4, 9.98, 10.16],
  ['.music', 10.7, 10.96, 11.74, 11.98],
  ['.hours', 12.08, 12.34, 13.02, 13.26],
  ['.back', AGAIN - 0.02, AGAIN, 15.16, 15.42],
  ['.hands', 15.72, 15.96, 16.74, 16.96],
  ['.five', 17.5, 17.76, 18.34, 18.56],
  ['.finish', 18.84, 19.12, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
const modes = [...document.querySelectorAll('.modes button')], names = [...document.querySelectorAll('.names li')];

const stage = new Stage($('#stage'), { lit: false, fov: 26 });
stage.fine = 1.4;
stage.cam.far = 20000;
const cross = new Cross(stage, { come: 1.9, go: 1.05 });
const score = new Platform();
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const at = { s: 0 };
let kin, roads;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/* ---------- 카메라의 길 ----------
   az 옆으로 돈 각도, el 내려다보는 각도, nod 헤드폰이 카메라 쪽으로 숙인 각도, tall 화면의 세로에 담기는 길이(cm)의 로그, 보는 곳(x y z)이 놓이는 화면의 자리(cx cy).
   승강장에서는 카메라의 자리를 따로 정합니다: face 선로 쪽으로 돌린 각도, tip 고개를 더 숙인 각도, (px py pz) 승강장에서의 자리(m), haze 배경의 초점이 나간 정도.
   헤드폰은 떠 있으므로 승강장이 가장 잘 보이는 자리에 카메라를 두고, 헤드폰을 그 앞에 데려다 놓습니다.
   길은 셋입니다: 누르기 전, 고요한 동안, 다시 누른 뒤. 문턱을 넘으면 시간이 앞의 길에서 뒤의 길로 옮겨 태웁니다 */
const FIRST = { az: 151, el: 2, nod: 0, tall: 0, x: 0, y: 4.1, z: 0, fov: 26, cx: 0.5, cy: 0.5, face: 9, tip: 0, px: 0, py: 0, pz: 0.95, haze: 0.4 };
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, up = w <= h, k = low / h;
  const band = clamp(w / 2.2, 0.62 * low, 0.8 * low), mid = 0.47 * low;
  Object.assign(at, { w, h, up, band, mid, end: show.offsetHeight - h });
  show.style.setProperty('--sill', `${Math.round(h - mid - band / 2)}px`);
  cross.measure();
  if (cross.goal) at.first = { ...cross.goal };
  /** 너비 a가 화면 너비의 p만큼, 높이 b가 화면 높이의 q만큼을 넘지 않게 담습니다 */
  const fit = (a, p, b, q) => Math.log(Math.max(a / (asp * p), b / q));
  const b = band / h, c = mid / h;                         // 띠의 높이와 가운데
  const roof = (nav.offsetHeight + 0.012 * h) / h, text = (q) => { const n = $(q); return [n.offsetTop / h, (n.offsetTop + n.offsetHeight) / h]; };      // 막대 아래와, 글의 위아래 (화면의 높이를 1로)
  const right = up ? 0.5 : 0.68;
  const hero = { az: 151, el: 2, tall: fit(17, up ? 0.78 : 0.4, 19, (up ? 0.5 : 0.78) * b), y: 4.1, cx: right, cy: up ? c - 0.09 * k : c };
  const button = { az: 137, el: 5, nod: 23, tall: fit(8.8, up ? 0.8 : 0.46, 6.8, 0.8 * b), x: 7.3, y: 3, z: -1.2, fov: 30, cx: 0.5, cy: c };
  const wide = { az: 150, el: 2.5, tall: fit(17, up ? 0.4 : 0.2, 19, 0.155), x: 0, y: 4.1, z: 0, fov: 34, cx: 0.5, cy: 0.7 };
  const front = { az: 180, el: 1, tall: fit(27, up ? 0.94 : 0.5, 19, up ? 0.3 : 0.47), x: 0, y: 3.4, z: 0, fov: 26, cx: 0.5, cy: up ? 0.42 : 0.4 };
  const gap = { az: 180, el: 0, tall: fit(20.4, up ? 0.96 : 0.6, 15.4, up ? 0.4 : 0.62), x: 0, y: -0.2, z: 0, fov: 26, cx: 0.5, cy: up ? 0.42 : 0.4 };
  gap.cy = Math.min(gap.cy, text('.chip')[0] - 0.03 - 5.4 / Math.exp(gap.tall));
  front.cy = Math.min(front.cy, text('.mics')[0] - 0.03 - 9.2 / Math.exp(front.tall));
  const sky = { az: 184, el: -7, tall: fit(17, up ? 0.4 : 0.2, 19, up ? 0.17 : 0.215), x: 0, y: 4.1, z: 0, fov: 50, cx: 0.5, cy: up ? 0.76 : 0.755 };
  const back = { az: 200, el: 1, tall: fit(17, up ? 0.7 : 0.36, 19, up ? 0.36 : 0.6), x: 0, y: 4.1, z: 0, fov: 32, cx: right, cy: up ? 0.6 : 0.52 };
  const floor = text('.hands')[0] - 0.035, hands = { az: 143, el: 5, tall: fit(17, up ? 0.74 : 0.4, 20.4, Math.min(floor - roof, up ? 0.45 : 0.62)), x: 0, y: 4.1, z: 0, fov: 30, cx: 0.5, cy: up ? lerp(roof, floor, 0.58) : (roof + floor) / 2 };
  // 다섯 가지 색. 넓은 화면에서는 승강장을 따라 멀어지는 한 줄로, 좁은 화면에서는 주사위의 다섯처럼 둡니다. [가운데에서 옆으로, 위로 (화면의 너비와 높이를 1로), 크기]
  const spots = up ? [[-0.24, 0.215, 0.98], [0.24, 0.215, 0.98], [0, 0, 1], [-0.24, -0.215, 1.02], [0.24, -0.215, 1.02]] : [[-0.312, 0, 0.785], [-0.166, 0, 0.885], [0, 0, 1], [0.185, 0, 1.13], [0.392, 0, 1.3]];
  const row = { az: up ? 212 : 209, el: up ? 0 : 2, tall: Math.log(up ? Math.max(17 / 0.37 / asp, 19 / 0.2) : 17 / 0.138 / asp), x: 0, y: 4.1, z: 0, fov: 30, cx: up ? 0.5 : 0.44, cy: up ? 0.545 : 0.53 };
  if (kin) {
    const d = Math.exp(row.tall) / (2 * Math.tan(15 * RAD)), [a, e] = [row.az * RAD, row.el * RAD];
    spots.forEach(([x, y, size], i) => {
      const z = d / size, u = x * Math.exp(row.tall) * asp / size, v = y * Math.exp(row.tall) / size, k = d - z;      // 카메라에서 z만큼 떨어진 자리
      kin.row[i].home = [Math.cos(a) * u - Math.sin(a) * Math.sin(e) * v + Math.sin(a) * Math.cos(e) * k, Math.cos(e) * v + Math.sin(e) * k, -Math.sin(a) * u - Math.cos(a) * Math.sin(e) * v + Math.cos(a) * Math.cos(e) * k];
    });
  }
  roads = [
    path([
      [0, hero],
      [0.5, { az: 148, face: 9.5 }],
      [1.5, { az: 141, el: 1, tall: hero.tall + 0.16, cx: up ? 0.5 : 0.64, face: 10.5, pz: 0.99, haze: 0.2 }],
      [2.6, { az: 132, el: 0, tall: hero.tall + 0.4, fov: 32, cx: up ? 0.5 : 0.6, face: 14, px: -0.06, pz: 1.06, haze: 0.1 }],
      [3.5, { az: 122, el: 0, tall: hero.tall + 0.46, cx: up ? 0.5 : 0.56, cy: c, face: 17, pz: 1 }],
      [4.28, { ...button, az: 131, nod: 19, tall: button.tall + 0.14, face: 21, pz: 0.78, haze: 2 }],
      [PRESS, { ...button, face: 22, pz: 0.7, haze: 2.3 }],
    ], FIRST),
    path([
      [PRESS, { ...wide, face: 14, pz: 1.22, haze: 0.6 }],
      [6.2, { az: 153, tall: wide.tall - 0.1 }],
      [7.15, front],
      [7.85, { az: 176 }],
      [8.45, gap],
      [9.2, { az: 182.5, tall: gap.tall - 0.05 }],
      [10.1, { az: 180, tall: gap.tall - 0.02 }],
      [11.2, sky],
      [12.9, { az: 190, el: -8, tall: sky.tall + 0.1 }],
      [13.5, { ...button, az: 148, nod: 20, tall: button.tall + 0.16, cy: 0.52, face: 20, pz: 0.75, haze: 2.2 }],
      [AGAIN, { ...button, tall: button.tall + 0.04, cy: 0.52, face: 21 }],
    ], { ...FIRST, ...wide }),
    path([
      [AGAIN, { ...back, face: 13, pz: 0.9, haze: 0.2 }],
      [15.3, { az: 194, tall: back.tall - 0.05, face: 15, pz: 0.98 }],
      [15.95, { ...hands, face: 19, pz: 0.92, haze: 0.4 }],
      [16.9, { az: 143, face: 19.6 }],
      [ROW[1] + 0.2, { ...row, face: up ? 23 : 18.5, tip: 4, px: -0.12, pz: 1.22, haze: 0.1 }],
      [18.5, { az: row.az - 3, tall: row.tall + 0.02, face: up ? 22 : 17.8 }],
      [19.3, { az: row.az - 5, tall: row.tall + (up ? 0.12 : 0.04), cy: up ? 0.4 : 0.46, face: up ? 19 : 16, tip: 1, pz: 1.1 }],
      [20, { az: row.az - 6, face: up ? 17.4 : 15 }],
    ], { ...FIRST, ...back }),
  ];
  watch.a.length = 0;
}
const mixed = (a, b, t) => { if (t <= 0) return a; if (t >= 1) return b; const o = {}; for (const k in a) o[k] = lerp(a[k], k === 'az' ? b.az + 360 * Math.round((a.az - b.az) / 360) : b[k], t); return o; };

/* ---------- 누르는 순간 ----------
   to는 헤드폰에서 번져 나오는 곳(1 눈밭, 0 승강장)이고 t는 번지기 시작한 지 몇 초인지입니다. 번지는 중에 마음을 바꾸면 거꾸로 걷힙니다 */
const DONE = 2.5;
const wave = { to: 0, t: DONE };
const push = { t: 9 };
const ride = [0, 0];                                       // 첫 번째 길에서 두 번째로, 두 번째에서 세 번째로 옮겨 탄 시간
let asked = 0, mine = 0;
const reach = (t) => (t >= DONE ? 100 : t <= 0 ? 0 : 1.2 * (t / 0.45) ** 2.6 * (1 + 4 * Math.max(0, t - 0.95) ** 2));
function steer(dt, s, leap) {
  const hands = s > HANDS[0] && s < HANDS[1];
  if (!hands && mine) mine = 0;
  const want = s < PRESS ? 0 : s < AGAIN ? 1 : hands ? mine : 0;
  [s >= PRESS, s >= AGAIN].forEach((on, i) => { ride[i] = leap ? (on ? 3 : 0) : clamp(ride[i] + (on ? dt : -dt * 1.7), 0, 3); });
  if (want !== asked) {
    asked = want;
    modes.forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.mode === 'quiet') === !!want)));
    if (!leap) { push.t = 0; if (want) score.tone('quiet', 0.22, 0.9); else score.tone('open', 0.05); }
    if (want) depart(hands);
  }
  push.t += dt;
  if (leap) { wave.to = want; wave.t = DONE; push.t = 9; return; }
  if (wave.to === want) wave.t = Math.min(DONE, wave.t + dt);
  else if (wave.t >= DONE) { wave.to = want; wave.t = 0; } else { wave.t -= dt * 1.8; if (wave.t <= 0) { wave.to = want; wave.t = DONE; } }
}
/** 눈밭에 있는 정도. 헤드폰 바로 곁에서 먼저 바뀝니다 */
const inside = () => { const k = smooth(span(wave.t, 0, 0.55)); return wave.to ? k : 1 - k; };
/** 바깥 소리가 들리는 정도. 닫힐 때는 전환음이 가리지 않게 눈 깜짝할 사이에, 열릴 때는 전환음을 먼저 들려주고 물이 들어오듯 */
const opened = () => (wave.to ? (1 - span(wave.t, 0.02, 0.62)) ** 1.8 : smooth(span(wave.t, 0.12, 1.5)));

/* ---------- 바깥 ----------
   자리마다 들리는 열차가 다릅니다. 들리는 열차가 곧 보이는 열차입니다 */
const mass = { rush: 0, station: 0 };
const din = new Float32Array(4);
const GONE = 38, NEXT = 39.6;                              // 서 있던 열차가 다 떠난 때, 다음 열차가 들어오기 시작하는 때 (station의 시계)
let zone = '';
let empty = false;                                         // 마지막 열차까지 떠나 선로가 비었는지
let rumble = 0;
function outdoors(dt, s, leap) {
  const now = s < COME ? 'far' : s < WORK[1] ? 'pass' : s < AGAIN ? 'none' : s < HANDS[0] ? 'stop' : s < HANDS[1] ? 'hands' : 'row';
  const { rush, station } = score, start = (line, t) => { line.hush(0.7); line.play(t); };
  if (now !== zone) {
    const was = zone, left = empty || !station.live;
    zone = now;
    if (now === 'far') { if (!rush.live || was !== 'pass') start(rush, 6); }
    if (now === 'pass') { if (was === 'far' && !leap) start(rush, 0); else if (!rush.live || was !== 'far') start(rush, 4); }
    if (now === 'stop' && (left || leap)) start(station, was === 'hands' && !leap ? NEXT : 1.7);
    if (now === 'hands') { if (left || leap) start(station, was === 'row' && !leap ? NEXT : 14); else if (station.t > 5 && station.t < 17.4) start(station, 17.4); }      // 곧 문을 닫고 떠납니다
    empty = now === 'row' && (left || leap);
  }
  if (now === 'row') {
    // 다섯 색 앞에서는 서 있던 열차가 떠나고, 다음 열차는 오지 않습니다. 빈 승강장에는 웅성거림만 남습니다
    const { t } = station;
    if (!empty && t > GONE && t < NEXT) empty = true;
    if (empty) { if (!station.live || t < 5 || t > 12.6) start(station, 5.4); } else if (t < 3) start(station, 21); else if (t > 5 && t < 18.4) start(station, 18.4);
  }
  const to = { rush: { far: 0.4, pass: 1 }[now] || 0, station: now === 'stop' || now === 'hands' || now === 'row' ? 1 : 0 };
  const open = opened();
  for (const k in mass) {
    const line = score[k];
    mass[k] = leap ? to[k] : mass[k] + (to[k] - mass[k]) * (1 - Math.exp(-dt * (to[k] > mass[k] ? 2.6 : 1.9)));
    if (mass[k] < 0.004 && !to[k]) { mass[k] = 0; if (line.live) line.stop(0.3); }
    score.shut(line, mass[k], zone === 'far' ? open * 0.5 : open);
  }
  score.outside(din);
  const loudness = Math.min(1, din[0] * 0.8 + din[1] * 0.35) * (zone === 'far' ? 0.25 : 1);
  rumble += (loudness - rumble) * (1 - Math.exp(-dt * 7));
}
/* ---------- 선로 ----------
   들리는 열차가 곧 보이는 열차입니다. 자리와 빠르기는 소리의 시계(js/max-sound.js)가 정합니다 */
const UNIT = 30.51;                                        // 두 량을 이은 한 대의 길이 (m)
const run = { near: 0, far: 0, speed: 0, way: 1, open: 0, on: 0, since: 0 };
function trains(dt, s, calm) {
  let t = zone === 'pass' ? score.passing() : zone === 'stop' || zone === 'hands' || (zone === 'row' && !empty) ? score.standing() : null;
  if (calm) t = zone === 'pass' ? { near: -60, far: 150, speed: 15, way: -1, open: 0 } : zone === 'stop' || zone === 'hands' ? { near: -8.06, far: 114, speed: 0, way: 1, open: 1 } : null;      // 동작 줄이기에서는 한 장의 사진처럼 멈춰 있습니다
  if (t) Object.assign(run, t);
  run.since = t ? run.since + dt : 0;
  run.on = t ? (calm ? 1 : smooth(run.since / 0.5)) : 0;
  const { uRun, uBlur, uBeam, uGleam } = kin.world.u;
  uRun.value.set(run.near, run.far, run.open, run.on);
  const fast = calm && run.speed ? 1 : smooth(span(run.speed, 2, 5));
  uBlur.value.set(Math.max(0.3, run.speed / 24), run.near % UNIT, UNIT, run.on * fast);
  // 전조등은 열차의 머리에 있습니다. 이쪽으로 올 때만 눈에 들어오고, 저편으로 갈 때는 앞의 벽만 비춥니다
  const head = run.way < 0 ? run.near : run.far, [x, y, z] = kin.station.spot(head, 0.95);
  uBeam.value.set(x, y, z, run.on * (run.way < 0 ? smooth(span(head, -1, 4)) : -smooth(span(head, 0, 6))) * smooth(span(run.speed, 0.2, 3)));
  uGleam.value.y = run.on * (zone === 'pass' ? 1 : 0.3);
  uGleam.value.z = run.on * lerp(0.7, 1, run.open);
  uGleam.value.w = run.on * lerp(zone === 'pass' ? 0.7 : 0.3, 0.16, ramp(s, 16.9, ROW[1]));
  kin.station.ride(run, fast, Math.max(0, uBeam.value.w));
}
/** 천장 등 여덟 무리의 밝기. 저편부터 차례로 켜지고, 떠날 때는 가까운 곳부터 꺼집니다 */
const banks = new Float32Array(8);
function lamps(s) {
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const on = lerp(LIT[0], LIT[1] - 0.08, (7 - i) / 7), off = lerp(DUSK[0], DUSK[1] - 0.1, i / 7);
    sum += banks[i] = s < 3 ? ramp(s, on, on + 0.08) : 1 - ramp(s, off, off + 0.1);
  }
  const [a, b] = kin.world.u.uBank.value;
  a.fromArray(banks, 0); b.fromArray(banks, 4);
  kin.world.u.uGleam.value.x = lerp(2.6, 1, smooth(sum / 5));      // 어두워지면 눈이 익어, 남은 불이 더 밝아 보입니다
}

/* 눈밭 저편의 열차. 고요가 번진 다음 화면의 한쪽에서 나타나 소리 없이 지나갑니다. 눈밭을 빙 둘러 세 대가 돕니다 */
const FAR = { from: -0.9, t: 0 };
const rail = (calm) => FAR.from + (calm ? 0.16 : FAR.t * 0.05);
function depart(hands) { FAR.t = 0; FAR.from = hands ? HAND_VIEW : -1.42; }
const HAND_VIEW = -(143 - 130) * RAD - 0.42;

/* ---------- 빛 ----------
   풍경은 금속에 그대로 비치고, 어두운 곳에서 윤곽을 세우는 가는 조명만 따로 둡니다. az는 카메라를 따라 돕니다 */
const NONE = { az: 0, el: 0, w: 0.1, h: 0.1, soft: 0.1, light: 0, wash: 1, color: [1, 1, 1] };
const LAMPS = {
  dark: { cast: [1, 1, 1], panels: [{ az: 158, el: 30, w: 0.42, h: 0.8, soft: 0.12, light: 2.4 }, { az: -137, el: 18, w: 0.1, h: 1.4, soft: 0.05, light: 7 }, { az: 96, el: 40, w: 0.1, h: 0.9, soft: 0.06, light: 1.4 }] },
  hall: { cast: [1.18, 1.02, 1.04], panels: [{ az: 148, el: 22, w: 0.12, h: 1.4, soft: 0.06, light: 4.6 }, { az: -76, el: 36, w: 0.46, h: 0.8, soft: 0.14, light: 1.5 }, { az: 62, el: 14, w: 0.1, h: 1.1, soft: 0.08, light: 0.9 }] },
  close: { cast: [1.16, 1, 1.02], panels: [{ az: 156, el: 40, w: 0.34, h: 0.5, soft: 0.12, light: 3 }, { az: -64, el: 52, w: 0.5, h: 0.42, soft: 0.16, light: 1.8 }, { az: 70, el: 22, w: 0.1, h: 1, soft: 0.07, light: 1.5 }] },
  row: { cast: [1.14, 1.08, 1.14], panels: [{ az: 150, el: 26, w: 0.12, h: 1.4, soft: 0.06, light: 5 }, { az: -48, el: 44, w: 0.6, h: 0.7, soft: 0.18, light: 2.1 }, { az: 66, el: 12, w: 0.12, h: 1.2, soft: 0.08, light: 1.4 }] },
  end: { cast: [1, 1, 1], panels: [{ az: 156, el: 34, w: 0.3, h: 0.9, soft: 0.1, light: 3.4 }, { az: -118, el: 16, w: 0.1, h: 1.5, soft: 0.05, light: 7 }, { az: 112, el: 24, w: 0.08, h: 1.3, soft: 0.05, light: 4.4 }] },
  snow: { cast: [1.3, 0.9, 0.72], panels: [{ az: 126, el: 20, w: 0.12, h: 1.4, soft: 0.06, light: 3, color: [0.7, 0.85, 1] }, { az: -78, el: 18, w: 0.6, h: 0.8, soft: 0.22, light: 2.5, color: [1, 0.74, 0.5] }] },
  night: { cast: [1.2, 0.98, 0.74], panels: [{ az: 130, el: 34, w: 0.16, h: 1.2, soft: 0.08, light: 3, color: [0.55, 1, 0.8] }, { az: -80, el: 24, w: 0.5, h: 0.8, soft: 0.22, light: 1.5, color: [1, 0.86, 0.7] }, { az: 176, el: 66, w: 0.9, h: 0.3, soft: 0.2, light: 1.4, color: [0.6, 0.9, 1] }] },
};
function light(a, b, t) {
  const A = LAMPS[a], B = LAMPS[b];
  return { cast: A.cast.map((v, i) => lerp(v, B.cast[i], t)), panels: [0, 1, 2].map((i) => { let x = { ...NONE, ...A.panels[i] }, y = { ...NONE, ...B.panels[i] }; if (!x.light) x = { ...y, light: 0 }; else if (!y.light) y = { ...x, light: 0 }; return blend(x, y, t); }) };
}
const blend = (x, y, t) => { const o = {}; for (const k in NONE) o[k] = k === 'color' ? x.color.map((v, i) => lerp(v, y.color[i], t)) : lerp(x[k], k === 'az' ? y.az + 360 * Math.round((x.az - y.az) / 360) : y[k], t); return o; };
function shine(s, az, snow) {
  const hall = s < 4.2 ? light('dark', 'hall', ramp(s, 0.9, 1.6)) : s < 6 ? light('hall', 'close', ramp(s, 3.9, 4.4)) : s < 18 ? light('hall', 'row', ramp(s, 17, 17.5)) : light('row', 'end', ramp(s, ...DUSK));
  const field = s < 12 ? light('snow', 'night', ramp(s, 9.6, 10.9)) : light('night', 'snow', ramp(s, 14.6, 15.4));
  const panels = hall.panels.map((p, i) => blend(p, field.panels[i], snow));
  panels.forEach((p, i) => kin.max.rig.panel(i, { ...p, az: p.az + az, round: 0.2, color: { r: p.color[0], g: p.color[1], b: p.color[2] } }));
  for (const m of kin.row) m.own.uCast.value.set(...hall.cast.map((v, i) => lerp(v, field.cast[i], snow)));
}

/* ---------- 소리의 실 ----------
   바깥에서 온 소리는 가운데로 달려오며 거칠게 떨고, 두 이어컵 사이에서는 정반대의 물결을 만나 곧게 펴집니다 */
const hash = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
const rough = (x) => { const i = Math.floor(x), f = x - i; return lerp(hash(i), hash(i + 1), f * f * (3 - 2 * f)) * 2 - 1; };
const PACE = 13, KNOTS = 26;                               // 소리가 실을 타고 달려오는 빠르기 (cm/s)
const heard = Array.from({ length: KNOTS }, () => new Float32Array(4));
const tune = new Float32Array(4);
const trail = new Float32Array(32 * 4);
let flow = 0;                                              // 실을 따라 흐른 시간
const LEVEL = -0.4;                                        // 실이 놓인 높이
function weave(s, calm) {
  const on = within(s, WORK[0], 7.1, 11.2, 11.8), { line } = kin.strands;
  kin.strands.visible = on > 0.004;
  kin.ears.visible = on > 0.004 && s < 8.3;
  if (on <= 0.004) return;
  const { rush } = score, t = calm ? 3.2 : rush.t - rush.lead, run = calm ? 4 : flow;
  for (let i = 0; i < KNOTS; i++) rush.bands.read((((t - (i / (KNOTS - 1)) * (REACH / PACE)) % rush.loop) + rush.loop) % rush.loop, heard[i]);
  if (score.song && score.song.bands && !calm) score.song.bands.read(score.song.t, tune); else tune.fill(calm ? 0.35 : 0);
  const come = ramp(s, WORK[0], 7.35), inner = ramp(s, 7.95, 8.3), turn = ramp(s, 8.2, 8.8), meet = ramp(s, 9.12, 9.62), leave = 1 - ramp(s, 9.95, 10.45), sing = ramp(s, 10.05, 10.7);
  const W = POINTS * 4;
  for (let i = 0; i < POINTS; i++) {
    const x = lerp(-REACH, REACH, i / (POINTS - 1)), far = Math.abs(x), seed = x < 0 ? 0 : 317, k = i * 4;
    const q = (far / REACH) * (KNOTS - 1), j = Math.min(KNOTS - 2, Math.floor(q)), f = q - j, A = heard[j], B = heard[j + 1];
    const u = far + run * PACE + seed, deep = 1 - smooth(span(far, 3.2, 6.2));                  // 이어컵 사이
    const [a0, a1, a2, a3] = [0, 1, 2, 3].map((c) => 0.12 + lerp(A[c], B[c], f));
    const swell = 0.42 + 0.8 * smooth(span(far, 6, 30));
    // 이어컵 사이에는 또렷한 물결 하나와, 그것을 뒤집은 물결 하나만 둡니다
    const near = Math.sqrt(x * x + 0.9), pure = (1.05 + 0.75 * heard[0][0]) * Math.sin(near * 1.18 + run * 7.5) * (0.72 + 0.28 * Math.sin(near * 0.5 + run * 2.3)) * (1 - meet);
    // 여덟 가닥은 마디를 함께 나누는 한 묶음의 물결입니다. 가닥마다 휘는 크기가 조금씩 달라 얇은 천처럼 겹쳐 보이고, 높은 소리는 그 위에 잔물결로 얹힙니다
    const turn_ = u * 0.5 + 2.4 * rough(u * 0.055 + 5), sway = 1.5 * a0 * rough(u * 0.052 + 90), big = (2.5 * a0 + 1.3 * a1) * (0.5 + 0.5 * rough(u * 0.09 + 40)) + 0.5 * a1;
    for (let r = 0; r < 8; r++) {
      const c = 1 - (r / 7) * 1.62;
      const v = (sway + big * c * Math.sin(turn_) + 0.62 * a2 * Math.sin(turn_ * 2.6 + r * 0.22) * (1 - r * 0.09) + 0.2 * a3 * Math.sin(turn_ * 6.7 + r * 0.5) * rough(u * 0.2 + 7)) * swell;
      line[k + (r >> 2) * W + (r & 3)] = LEVEL + lerp(v, pure, deep);
      if (r < 3) line[k + 2 * W + r] = LEVEL - pure;                                  // 정반대의 소리
    }
    // 고요한 한 줄에서 노래가 일어납니다
    const swing = Math.sin(x * 0.42 - run * 2.1) * tune[0] * 1.5 + Math.sin(x * 0.95 + run * 3.7) * tune[1] * 0.95 + Math.sin(x * 2.1 - run * 6.2) * tune[2] * 0.45;
    line[k + 2 * W + 3] = LEVEL + swing * sing * (1 - 0.35 * smooth(span(far, 5, 40)));
    const edge = 1 - smooth(span(far, REACH - 14, REACH)), outside = on * leave * (1 - deep) * edge * smooth(span(come * 1.3, 1 - far / REACH, 1.3 - far / REACH)), within_ = on * leave * inner * deep * (1 - 0.8 * meet) * 0.62;
    line[k + 3 * W] = outside + within_;
    line[k + 3 * W + 1] = outside;
    line[k + 3 * W + 2] = on * leave * deep * (1 - 0.8 * meet) * smooth(span(turn * 8, 4.6 - far, 7.6 - far));
    line[k + 3 * W + 3] = on * Math.max(meet * leave * deep, sing * edge * (1 - smooth(span(far, 4 + sing * 46, 10 + sing * 58))));
  }
  kin.strands.data.needsUpdate = true;
  kin.strands.u.uWide.value = Math.max(1, stage._ratio || 1) * clamp(at.h / 900, 0.8, 1.4);
  // 마이크마다 닿은 소리의 고리
  const { ears: e, max: m } = kin, { spots } = e, body = m.hero;
  body.root.updateMatrixWorld();
  MICS.forEach((p, i) => {
    const cup = p[0] > 0 ? body.right : body.left;
    P.fromArray(p).sub(cup.position); cup.localToWorld(P);
    spots.setXYZW(i, P.x, P.y, P.z, calm ? 0.4 : (run * 0.9 + hash(i + 3)) % 1);
  });
  spots.needsUpdate = true;
  e.u.uOn.value = within(s, 7.05, 7.3, 7.9, 8.2);
  e.u.uSize.value = 1.5;
}
/** 노래의 지난 3초를 오로라에 넘깁니다 */
function sing(calm) {
  const l = score.song;
  for (let i = 0; i < 32; i++) if (l && l.bands && !calm) l.bands.read(l.t - i * 0.1, trail, i * 4); else trail.fill(calm ? 0.4 : 0, i * 4, i * 4 + 4);
}

/* ---------- 매 프레임 ---------- */
const P = new T.Vector3(), OUT = new T.Vector3(), AXIS = new T.Vector3(), BOW = new T.Quaternion(), SWAY = new T.Euler();
const hover = { x: 0, y: 0, on: false };                   // 손끝. 직접 눌러 보는 장면에서만 헤드폰이 조금 따라 돕니다
const lean = [new Spring(0, 60, 14), new Spring(0, 60, 14)];
let clock = 0, seedling = 0;

function frame(dt) {
  const calm = reduced(), { w, h } = at;
  scroll.to = clamp(scrollY, 0, 1e7);
  const leap = calm || !stage.ready || Math.abs(scroll.to - scroll.v) > h * 2.5;
  if (leap) scroll.jump(scroll.to); else scroll.step(dt);
  const s = at.s = calm ? still(scroll.v / h) : scroll.v / h;
  cross.step(dt);
  score.step(dt);
  clock += dt;
  if (!calm) { flow += dt; FAR.t += dt; }
  steer(dt, s, leap);
  outdoors(dt, s, leap);
  const track = s > TUNE - 0.05 && s < HANDS[0] - 0.05 ? 'firstlove' : null;
  if (!score.song || score.song.track !== track) score.choose(track, 1.2, 0);
  if (score.song) { const duck = 1 - 0.72 * ramp(ride[1], 0, 0.8); score.song.set(ramp(s, TUNE - 0.05, TUNE + 0.35) * duck * (1 - ramp(s, 14.9, 15.4)), 20000, 0.12); }

  const snow = inside(), open = opened(), r = reach(wave.t);
  const { world, station, max, row, snowfall } = kin, U = world.u, hero = max.hero;

  // 카메라
  const [a, b] = ride.map((t) => smoother(span(t, 0.1, 2.5)));
  const o = mixed(mixed(roads[0](s), roads[1](s), a), roads[2](s), b);
  const play = s > HANDS[0] && s < HANDS[1] && !calm;
  lean[0].to = play && hover.on ? hover.x * 9 : 0;
  lean[1].to = play && hover.on ? hover.y * 5 : 0;
  lean.forEach((l) => l.step(dt));
  const az = (o.az - lean[0].v) * RAD, el = (o.el + lean[1].v) * RAD, d = Math.exp(o.tall) / (2 * Math.tan((o.fov * RAD) / 2));
  const v = stage.view;
  // 열차가 지나가면 카메라도 떨립니다
  const shake = calm ? 0 : rumble * open * (1 - snow) * Math.exp(o.tall) * 0.0011;
  const jolt = (k) => shake * (rough(clock * 11 + k * 40) + 0.5 * rough(clock * 27 + k * 90));
  // 단추를 보일 때는 헤드폰이 카메라 쪽으로 고개를 숙입니다. 카메라는 눈높이에 머물러 뒤의 승강장이 그대로 보입니다
  BOW.setFromAxisAngle(AXIS.set(Math.cos(az), 0, -Math.sin(az)), o.nod * RAD);
  P.set(o.x, o.y, o.z).applyQuaternion(BOW);
  Object.assign(v, { fov: o.fov, near: 8, tx: P.x + jolt(1), ty: P.y + jolt(2), tz: P.z + jolt(3) });
  v.x = v.tx + d * Math.sin(az) * Math.cos(el);
  v.y = v.ty + d * Math.sin(el);
  v.z = v.tz + d * Math.cos(az) * Math.cos(el);
  v.sx = (o.cx - 0.5) * w;
  v.sy = (o.cy - 0.5) * h;
  stage.aim();

  // 띠. 가로선에서 눈을 뜨듯 열리고, 고요가 오면 화면 끝까지 넓어지고, 떠날 때는 다음 페이지의 선으로 감깁니다
  const px = stage.canvas.height / h, wide = smoother(span(ride[0], 0.3, 1.7)), eyelid = smoother(span(cross.in, 0.1, 1)), fold = smoother(span(cross.out, 0, 0.86));
  const line = cross.goal || at.first || { y: at.mid, h: 2 };
  let tall = lerp(at.band, 2 * Math.max(at.mid, h - at.mid) + 4, wide), mid = at.mid;
  if (cross.in < 1) { tall = lerp(line.h, tall, eyelid); mid = lerp(line.y, mid, eyelid); }
  if (cross.out > 0) { tall = lerp(tall, line.h, fold); mid = lerp(mid, line.y, fold); }
  U.uBand.value.set((h - mid - tall / 2) * px, (h - mid + tall / 2) * px, stage.canvas.width, stage.canvas.height);
  if (cross.in < 1 && cross.line && cross.on) cross.line.style.setProperty('--open', `${((tall - line.h) / 2).toFixed(2)}px`);
  cross.show(cross.in < 1 ? 1 - ramp(cross.in, 0.34, 0.66) : ramp(cross.out, 0.62, 0.84));

  // 두 곳
  lamps(s);
  U.uWave.value.set(wave.to ? r : r >= 100 ? 0 : r, 0.55, calm ? 0 : 0.11, wave.to);
  if (!wave.to && r >= 100) U.uWave.value.set(0, 0.55, 0, 1);
  // 눈밭의 하늘. 노래가 나오면 밤이 되고, 스무 시간을 듣는 동안 날이 밝았다가 다시 저물어 갑니다
  const dusk = s < 11.95 ? lerp(0.36, 0.6, ramp(s, 6.4, 7.2)) + 0.4 * ramp(s, 9.8, 10.9) : s < 14.8 ? 1 - ramp(s, 11.95, 12.42) + 0.5 * ramp(s, 12.92, 13.36) : 0.4;
  const noon = s < 14.8 ? within(s, 12.22, 12.56, 12.72, 13.12) : 0;
  const glow = (calm ? ramp(s, 10, 11) : ramp(s, 10.1, 11.1)) * (s < 14.8 ? 1 - ramp(s, 11.95, 12.3) : 0);
  U.uNight.value.set(dusk, glow, ramp(dusk, 0.5, 1), noon);
  const hours = span(s, 11.7, 13.3) * 300 * RAD;
  U.uRail.value.set(rail(calm), s < 14.8 ? 1 - ramp(s, 6.8, 7.4) : 1, Math.cos(hours), Math.sin(hours));
  trains(dt, s, calm);
  // 승강장은 카메라에 매여 있습니다. 헤드폰의 둘레를 돌아도 카메라는 승강장의 정해진 자리에서 정해진 쪽을 봅니다
  const quake = calm ? 0 : rumble * open * 0.05, look = o.face + quake * rough(clock * 9 + 3), dip = el / RAD + o.tip + quake * rough(clock * 11 + 57);
  station.place(stage.cam, look, dip, o.px, o.py, o.pz, d, stage.canvas.height);
  station.u.uSoft.value = o.haze;
  station.u.uHood.value.set(0.62 * wide, lerp(0.84, 0.62, within(s, 17.3, 17.7, 18.4, 18.8)));      // 다섯 가지 색의 제목 뒤로는 열차의 밝은 문이 지나갑니다
  station.group.visible = wave.to ? r <= 90 : true;
  station.hush(!!wave.to || r < 100);
  world.wall.visible = wave.to ? r > 0 : r <= 90;
  world.turn(-look - az / RAD, lerp(-92, -130, ramp(s, 6.2, 7.2)));
  if (glow > 0) sing(calm);
  const soft = s < 12 ? lerp(-2, -1.45, within(s, 6.6, 7.1, 10.2, 10.9)) : lerp(-2, -0.7, ramp(s, 13, 13.5));
  world.own.uSoft.value = soft;
  if (!calm) seedling = (seedling + dt * 60) % 977;
  U.uFilm.value.set(1, lerp(0.3, 0.2, snow), 0.018, Math.floor(seedling) * 0.37);

  // 헤드폰. 열차가 지나가면 바람에 흔들리고, 고요 속에서는 가만히 떠 있습니다
  const upright = Math.max(within(s, 6.4, 7.2, 12.9, 13.4), ramp(s, 15.4, 16)), t = push.t;
  const wind = calm ? 0 : rumble * open * (1 - snow);
  hero.tilt(-20 * upright);
  hero.root.quaternion.setFromEuler(SWAY.set(wind * 0.016 * rough(clock * 1.9), wind * 0.02 * rough(clock * 1.3 + 7), wind * 0.018 * rough(clock * 2.3 + 19))).premultiply(BOW);
  hero.root.position.y = calm ? 0 : 0.35 * Math.sin(clock * 0.9) * (1 - ramp(s, 6.6, 7.1) * (1 - ramp(s, 10.6, 11.2))) * (1 - o.nod / 23);
  hero.press(t < 0.09 ? smooth(t / 0.09) : 1 - smooth(span(t, 0.2, 0.42)));
  hero.root.updateMatrixWorld();

  // 단추에서 부풀어 나오는 막과, 눌린 자리의 빛
  OUT.fromArray(BUTTON.out).transformDirection(hero.right.matrixWorld);
  P.fromArray(BUTTON.at).sub(hero.right.position).applyMatrix4(hero.right.matrixWorld);
  const spot = stage.project(P.x, P.y, P.z);
  world.own.uBead.value.set(spot[0] * px, (h - spot[1]) * px, h * px * (0.02 + 1.6 * span(t, 0.05, 0.85) ** 1.4), calm ? 0 : ramp(t, 0.04, 0.12) * (1 - ramp(t, 0.3, 0.8)));
  const touch = calm ? 0 : ramp(t, 0.02, 0.1) * (1 - ramp(t, 0.18, 0.9)) * 1.5;
  const ready = calm ? 0 : Math.max(within(s, 4.1, 4.5, 4.7, PRESS), within(s, 13.3, 13.6, 13.8, AGAIN)) * (0.3 + 0.2 * Math.sin(clock * 3.4));
  max.shared.uTouch.value.set(P.x + OUT.x * 0.3, P.y + OUT.y * 0.3, P.z + OUT.z * 0.3, Math.max(touch, ready));
  const lined = s > LINE[0], apart = 1 + 13 * (1 - smoother(span(s, ...LINE))) ** 2;                   // 줄을 따라 멀리서 미끄러져 와 제자리에 섭니다
  row.forEach((m) => { if (m !== hero) { m.root.visible = lined; m.root.position.fromArray(m.home).multiplyScalar(apart); m.tilt(-20); } });
  shine(s, az / RAD, snow);

  // 공기
  snowfall.visible = wave.to ? r > 0.2 : r < 99;
  if (snowfall.visible) {
    if (!calm) snowfall.u.uTime.value += dt;
    snowfall.u.uEye.value.set(v.x, v.y, v.z);
    snowfall.u.uFocus.value = d;
    snowfall.u.uReach.value.set(wave.to ? -99 : r * EYE, wave.to ? r * EYE : 1e6);
    snowfall.u.uHue.value.setRGB(lerp(0.74, 0.2, dusk) + noon * 0.3, lerp(0.82, 0.27, dusk) + noon * 0.25, lerp(1, 0.42, dusk) + noon * 0.2);
    snowfall.u.uScale.value.x = (h * px) / (2 * Math.tan((o.fov * RAD) / 2));
  }
  weave(s, calm);

  // 색의 이름은 저마다의 헤드폰 밑에 붙어 다닙니다
  if (lined) names.forEach((n, i) => {
    const [x, y] = stage.project(row[i].home[0], row[i].home[1] - 7.6, row[i].home[2]);
    n.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, 0)`;
  });

  // 글
  captions.forEach(([node, ...times]) => {
    let k = within(s, ...times);
    if (node.matches('.intro')) k *= ramp(cross.in, 0.5, 1);
    if (node.matches('.hush')) k = s < PRESS - 0.02 ? 0 : (1 - ramp(s, times[2], times[3])) * ramp(ride[0], 1.5, 2.3);
    if (node.matches('.back')) k = s < AGAIN - 0.02 ? 0 : (1 - ramp(s, times[2], times[3])) * ramp(ride[1], 1.1, 1.9);
    if (k === node.k) return;
    node.k = k;
    node.style.opacity = k.toFixed(3);
    node.inert = k < 0.02;
  });
  if (!at.dark) { at.dark = true; nav.classList.add('is-light'); tint('#000'); }

  // 위쪽 막대의 소리 단추는 지금 귀에 들리는 만큼 섭니다
  if (score.on) meter(open);

  const moving = [...Object.values(o), lean[0].v, lean[1].v, wave.t, wave.to, a, b, cross.in, cross.out, ...banks, soft, dusk, glow, Math.min(t, 1), ready, hero.root.position.y, scrollY > at.end ? 1 : 0];
  const live = !calm && (snowfall.visible || (snow < 1 && ((run.on && (run.speed > 0 || (run.open > 0 && run.open < 1))) || wind > 0.02)) || glow > 0);
  if (!watch.moved(moving) && !live) return false;
  return true;
}
const bars = [...bell.querySelectorAll('b')];
const level = new Float32Array(4);
function meter(open) {
  if (score.song && score.song.bands) score.song.bands.read(score.song.t, tune); else tune.fill(0);
  const k = score.song ? score.song.level : 0;
  bars.forEach((n, i) => { const to = clamp(Math.max(din[i] * open * (zone === 'far' ? 0.4 : 1), tune[i] * k)); level[i] += (to - level[i]) * 0.3; const v = (0.14 + 0.86 * level[i]).toFixed(2); if (v !== n.v) n.style.setProperty('--v', n.v = v); });
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene === captions[0]) return 0;
  if (scene[0].matches('.finish')) return 19.4;
  return scene[0].matches('.hush') ? 5.6 : scene[0].matches('.back') ? 14.8 : (scene[2] + scene[3]) / 2;
}

// 3D를 켤 수 없으면 글은 그대로 두고, 장면 셋을 그림으로 보입니다 (tools/airpods-max/still.mjs)
const STILLS = [['.intro', 'station', 558, '열차가 지나가는 지하철 승강장에 떠 있는 오렌지색 AirPods Max'], ['.hush', 'snow', 468, '해가 진 뒤의 눈밭에 떠 있는 AirPods Max. 멀리 열차가 소리 없이 지나갑니다'], ['.five', 'colors', 558, '승강장에 나란히 선 다섯 가지 색의 AirPods Max']];
function fallback(e) {
  if (e instanceof Error) console.warn(e);
  if (show.className === 'flat') return;
  stage.onframe = stage.onresize = stage.onrender = null;
  for (const [q, name, height, alt] of STILLS) $(q).append(Object.assign(new Image(1200, height), { src: `assets/airpods-max/still/${name}.webp`, alt }));
  nav.classList.add('is-light', 'nav--flat');
  tint('#000');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  bell.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

/* ---------- 누르기 ---------- */
async function voice(on) {
  if (on) { if (!(await score.enable())) return; } else score.disable();
  bell.setAttribute('aria-pressed', String(score.on));
  bell.setAttribute('aria-label', score.on ? '소리 끄기' : '소리 켜기');
  if (score.on && document.activeElement === loud) bell.focus({ preventScroll: true });
  loud.hidden = score.on;
  if (!score.on) bars.forEach((n) => n.style.removeProperty('--v'));
}
for (const b of [loud, bell]) b.addEventListener('click', () => voice(!score.on));
document.addEventListener('visibilitychange', () => score.rest(document.hidden));
const switched = (to) => { mine = to; stage.wake(); };
modes.forEach((b) => b.addEventListener('click', () => switched(b.dataset.mode === 'quiet' ? 1 : 0)));
/** 헤드폰을 눌렀는지. 단추만 겨누기는 어려우므로 헤드폰 어디든 좋습니다 */
const touched = (e) => { if (!kin || at.s < HANDS[0] + 0.15 || at.s > HANDS[1] - 0.05 || e.target.closest('a, button')) return false; const ray = stage.ray(e.clientX, e.clientY); return ray.distanceSqToPoint(P.set(0, 4.1, 0)) < 105; };
show.addEventListener('click', (e) => { if (touched(e)) switched(mine ? 0 : 1); });
show.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  Object.assign(hover, { x: (e.clientX / at.w) * 2 - 1, y: (e.clientY / at.h) * 2 - 1, on: true });
  show.classList.toggle('is-pointing', touched(e));
});
document.documentElement.addEventListener('pointerleave', () => { hover.on = false; });

/* ---------- 차리기 ---------- */
const ORDER = [0, 2, 4, 1, 3];                             // 미드나이트, 블루, 오렌지, 스타라이트, 퍼플
stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [world, , music] = await Promise.all([loadWorld(), score.load(), fetch(asset('assets/music/bands.json')).then((r) => r.json()).catch(() => null)]);
  if (music) score.bands('firstlove', music.firstlove);
  const [max, station] = await Promise.all([loadMax(world.u), loadStation(world)]);
  const row = ORDER.map((f) => max.make(f));
  max.hero = row[2];
  row.forEach((m, i) => { m.root.visible = i === 2; st.scene.add(m.root); });
  const snowfall = flakes(4200), line = strands(), e = ears();
  for (const u of [snowfall.u]) { u.uFilm = snowfall.material.uniforms.uFilm = world.u.uFilm; u.uBand = snowfall.material.uniforms.uBand = world.u.uBand; }
  st.scene.add(world.wall, station.group, snowfall, line, e);
  st.gl.setClearColor(0x000000, 1);
  st.onrender = (gl) => { if (kin && kin.world.u.uNight.value.y > 0) world.aurora.draw(gl, clock, trail); };
  st.onwarm = (gl) => { world.aurora.draw(gl, 0, trail); return []; };
  kin = { world, station, max, row, snowfall, strands: line, ears: e };
  layout();
  scroll.jump(scrollY);
  frame(0.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, score, wave, ride, layout, voice, get kin() { return kin; } };
