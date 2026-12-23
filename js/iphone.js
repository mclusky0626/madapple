/* =====================================================================
   iPhone 페이지. 휴대폰 열두 대가 스크롤을 따라 다섯 가지 대형으로 모입니다.

     물결 → 음악 앱(한 대가 앞으로) → 색 벽 앞의 두 대 → 렌즈 앞으로 → 둥글게

   대형 하나는 "i번째 휴대폰의 자리"를 돌려주는 함수입니다. 스크롤이 두 대형 사이에 있으면 자리를 섞습니다.
   ===================================================================== */
import { Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced, picture, texture } from './stage.js';
import { loadFleet, FINISH, RES, Shadows, PHONE, SCREEN, LENS, STOPS } from './fleet.js';
import { Lights } from './lights.js';
import { ink, sound, Voices } from './site.js';

const $ = (q, el = document) => el.querySelector(q);
const N = 12;
const LIVE = 0;   // 앱이 켜지는 휴대폰
const BACK = 4;   // 벽 앞에서 뒷면을 보이고, 렌즈 장면으로 이어지는 휴대폰
const show = $('#main');
const stage = new Stage($('#stage'));
stage.onratio = (w, h) => RES.value.set(w, h);

/* ---------- 화면 속 앱 ---------- */
const device = document.createElement('div');
device.className = 'device';
device.innerHTML = '<div class="device__app"></div><div class="device__casts" hidden></div><button class="device__wake" type="button" aria-label="음악 앱 켜기"></button>';
stage.back.append(device);
const wake = $('.device__wake', device);
const casts = $('.device__casts', device);
const app = window.MusicApp.mount($('.device__app', device), { full: false, start: 'home' });
app.el.inert = true;
const plane = stage.plane({ el: device, w: 375, h: 812, matrix: null, rect: SCREEN, on: false });
const voices = new Voices(app);
const bars = sound(app);
let awake = false;
function setAwake(on, x, y) {
  if (on === awake) return;
  awake = on;
  app.el.inert = !on;
  wake.hidden = on;
  if (on && x != null) {
    // 켜는 데 쓴 첫 누름도 그 자리의 단추에 전합니다
    const b = document.elementFromPoint(x, y)?.closest('button, input');
    if (b && app.el.contains(b)) b.click();
  } else if (on) app.el.querySelector('button, input')?.focus({ preventScroll: true }); // 자판으로 켰으면 초점도 앱 안으로
}
wake.addEventListener('click', (e) => { if (!moved) setAwake(true, e.detail ? e.clientX : null, e.clientY); });
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !awake) return;
  // 초점이 앱 밖에 있어도 앱이 먼저 받습니다. 열린 화면을 하나씩 닫고, 더 닫을 것이 없으면 여기까지 올라옵니다
  if (!app.el.contains(e.target)) { app.el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
  setAwake(false);
  wake.focus({ preventScroll: true });
});

/* ---------- 유리 층 떼기 ---------- */
const lift = new Spring(0, 60, 15);
let float = null;
const APART = 0.03;
function split() {
  const f = document.createElement('div');
  f.className = 'float';
  f.inert = true;
  f.setAttribute('aria-hidden', 'true');
  f.setAttribute('data-kit', '');
  f.setAttribute('data-glass-root', '');
  f.__behind = () => app.screen;
  f.__frame = stage.host;
  const look = app.screen.__look;
  if (look) { f.dataset.tone = look.tone; f.style.setProperty('--tint', look.tint); f.style.setProperty('--accent', look.accent); }
  app.chrome.querySelectorAll('.mapp__nav, .mapp__bars').forEach((n) => {
    const c = n.cloneNode(true);
    c.querySelectorAll('.lg-mirror').forEach((k) => k.remove());
    f.append(c);
  });
  float = stage.plane({ el: f, w: 375, h: 812, matrix: plane.matrix, rect: SCREEN, depth: 0 });
  stage.front.append(f);
  const at = (el) => { let [x, y] = [0, 0]; for (let n = el; n && n !== f; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [x, y]; };
  casts.innerHTML = [...f.querySelectorAll('.gk')].filter((g) => g.offsetWidth && !g.closest('.tb__lens') && getComputedStyle(g).visibility !== 'hidden' && getComputedStyle(g).opacity !== '0').map((g) => {
    const [x, y] = at(g);
    return `<i style="left:${x}px;top:${y}px;width:${g.offsetWidth}px;height:${g.offsetHeight}px"></i>`;
  }).join('');
  casts.hidden = false;
  device.classList.add('is-apart');
}
function join() {
  float.el.querySelectorAll('.gk').forEach((g) => g.__glass && g.__glass.destroy());
  float.el.remove();
  stage.planes.splice(stage.planes.indexOf(float), 1);
  float = null;
  casts.hidden = true;
  device.classList.remove('is-apart');
}

/* ---------- 치수와 스크롤 자리 ---------- */
const at = {};            // 스크롤 위치 (px)
const v = {};             // 무대 치수 (미터)
const walls = [...document.querySelectorAll('.wall')];
function layout() {
  const H = innerHeight;
  const zero = show.getBoundingClientRect().top;
  const top = (q) => (typeof q === 'string' ? $(q) : q).getBoundingClientRect().top - zero;
  const w0 = top(walls[0]);
  Object.assign(at, { H, music: top('.music'), glass: top('#card-glass'), w0, w3: top(walls[3]), camera: top('.camera'), bloom: top('.bloom') });
  // 이음매: [스크롤 위치, 위쪽 색, 아래쪽 색]
  at.seams = [[w0, 'burgundy', 'burgundy'], ...walls.slice(1).map((w, i) => [top(w), walls[i].dataset.wall, w.dataset.wall]), [at.bloom, 'black', 'burgundy']];
  // 대형이 자리를 지키는 구간
  at.hold = [[-1, H * 0.22], [at.music - H * 0.08, w0 - H * 0.92], [w0 - H * 0.14, at.w3 + H * 0.12], [at.camera + H * 0.02, at.bloom - H * 1.02], [at.bloom - H * 0.2, Infinity]];
  v.W = stage.height(1) * (stage.w / stage.h);
  v.H = stage.height(1);
  v.up = (stage.h - H) / 2 / stage.h * v.H; // 주소창이 접히는 만큼 가운데를 올립니다
  v.narrow = stage.w <= 760 || stage.w / stage.h < 0.8;
  at.end = show.offsetHeight - H;
  // 글이 휴대폰 위를 지나가지 않도록, 휴대폰이 움직이기 전에 걷고 좁은 화면에서는 자리에 다 왔을 때만 보입니다: [요소, 나타나는 곳, 사라지는 곳]
  for (const [el] of at.words || []) el.style.opacity = '';
  const from = (n) => (v.narrow ? n : -Infinity);
  at.words = [[$('#card-app'), from(at.music), Infinity], [$('#card-glass'), from(at.glass), w0 - H * 1.02], [$('.camera__text'), -Infinity, v.narrow ? at.bloom - H : Infinity]];
}
const X = (f) => (f - 0.5) * v.W;
const Y = (f) => (0.5 - f) * v.H + v.up;

/* ---------- 움직이는 값 ---------- */
const flip = Array.from({ length: N }, () => new Spring(1, 46, 9.6));   // 물결: 0 뒷면, 1 앞면
const hop = Array.from({ length: N }, () => new Spring(0, 90, 9));      // 톡 튀기
const turn = new Spring(0, 70, 13);                                     // 손으로 돌린 각도
const wheel = { a: 0, speed: 0, held: false };
const iris = new Spring(0, 60, 14);                                     // 조리개 칸 0 – 3
let stopAt = 0;
let time = 0;

const FORM = [
  /* 물결: 비늘처럼 겹쳐 서서 위아래로 넘실거립니다 */
  (i) => {
    const sc = v.narrow ? 0.98 : Math.min(1.42, v.W * 2.5);
    const dx = Math.max(0.0315 * sc, v.W / 10.9);
    const a = i * 0.56 + time * 0.55;
    const f = flip[i].v;
    const beat = voices.at(i % 4, Math.floor(i / 4) * 0.09);
    return {
      x: (i - 5.5) * dx, y: Y(v.narrow ? 0.69 : 0.705) + 0.017 * sc * Math.sin(a) + (0.026 * beat + 0.03 * hop[i].v) * sc,
      z: 0.016 * Math.sin(Math.PI * clamp(f)), yaw: 218 + 104 * f - 9 * beat, pitch: 0, roll: 1.6 * Math.cos(a), scale: sc,
    };
  },
  /* 음악 앱: 한 대가 앞으로, 세 대가 뒤에서 박자를 맞춥니다 */
  (i) => {
    const sc = (v.narrow ? 0.555 : 0.84) * v.H / PHONE.h;
    const cx = v.narrow ? X(0.5) : X(0.7);
    const cy = v.narrow ? Y(0.7) : Y(0.515);
    if (i === LIVE) {
      const l = lift.v;
      return { x: cx, y: cy, z: 0, yaw: (awake ? 352 : 341) - 17 * l + turn.v, pitch: (awake ? 1.5 : 4) + 3 * l, roll: 0, scale: sc };
    }
    if (i < 4) {
      const beat = voices.at(i - 1, 0);
      const k = v.narrow ? 0.72 : 1;
      return {
        x: cx + [0, -0.082, 0.098, 0.182][i] * k * sc / 2.1, y: cy + ([0, 0.012, 0.02, -0.006][i] + 0.034 * beat) * sc / 2.1, z: [0, -0.13, -0.17, -0.27][i],
        yaw: [0, 206, 158, 160][i] + (i === 1 ? 5 : -5) * beat, pitch: 0, roll: [0, 5, -5, -8][i] + (i === 1 ? -4 : 4) * beat, scale: sc * 0.94,
      };
    }
    // 나머지는 위로 물러납니다
    const u = i - 7.5;
    return { x: u * 0.09, y: v.H * 0.98, z: -0.06, yaw: 218, pitch: 0, roll: u * -4, scale: sc * 0.7, shade: 0 };
  },
  /* 색 벽: 앞면과 뒷면이 나란히 */
  (i, k) => {
    const sc = (v.narrow ? 0.5 : 0.72) * v.H / PHONE.h;
    const cy = v.narrow ? Y(0.55) : Y(0.515);
    const sway = (k - 0.5) * 26;
    if (i === LIVE) return { x: X(0.5) + 0.037 * sc, y: cy - 0.006 * sc, z: -0.03, yaw: 338 + sway * 0.8 + turn.v, pitch: 3, roll: 5, scale: sc };
    if (i === BACK) return { x: X(0.5) - 0.036 * sc, y: cy + 0.006 * sc, z: 0.03, yaw: 203 + sway + turn.v, pitch: -3, roll: 5, scale: sc };
    const side = i % 2 ? -1 : 1;
    return { x: side * (v.W / 2 + 0.2), y: cy, z: -0.1, yaw: 180 + side * 40, pitch: 0, roll: side * 20, scale: sc * 0.7 };
  },
  /* 렌즈 앞으로 */
  (i, k) => {
    // 좁은 화면에서는 가로로 뉘어 위쪽만 차지하게 합니다
    const sc = v.narrow ? 4.6 * (v.W / 0.18) : 22.8 * v.H;
    if (i === BACK) return { ax: LENS.x, ay: LENS.y, az: LENS.z, x: v.narrow ? X(0.56) : X(0.765), y: v.narrow ? Y(0.215) : Y(0.5), z: 0.1, yaw: 190 - 14 * k + turn.v * 0.3, pitch: -5 + 6 * k, roll: v.narrow ? -90 : 0, scale: sc };
    return { x: (i % 2 ? -1 : 1) * (v.W / 2 + 0.3), y: Y(0.5), z: -0.1, yaw: 200, pitch: 0, roll: 0, scale: 1 };
  },
  /* 둥글게 */
  (i) => {
    const sc = Math.min(v.H * 0.465, v.W * (v.narrow ? 0.66 : 0.5)) / 0.2;
    const a = i * 30 + wheel.a;
    const beat = voices.at(i % 4, 0);
    const r = (0.125 + 0.012 * beat) * sc;
    return { x: r * Math.sin(a * RAD), y: Y(0.5) + r * Math.cos(a * RAD), z: 0, yaw: 209 + 6 * beat, pitch: 0, roll: -a, scale: sc * 0.86 };
  },
];
const WALL_Z = [-0.055, -0.36, -0.13, -0.3, -0.05];
const SHADE = [0.34, 0.3, 0.42, 0, 0.3];
const ORDER = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ((i * 5) % 12) / 11);
const KEYS = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'ax', 'ay', 'az'];

function mix(a, b, t) {
  const p = { show: 1, shade: lerp(a.shade ?? 1, b.shade ?? 1, t), scale: a.scale * Math.pow(b.scale / a.scale, t) };
  for (const k of KEYS) p[k] = lerp(a[k] || 0, b[k] || 0, t);
  return p;
}
// 돌아가는 길이 가까운 쪽이 되도록 맞춥니다
const near = (from, to) => to + 360 * Math.round((from - to) / 360);

/* ---------- 잠금 화면 ---------- */
async function lockScreen(name) {
  const img = await picture(`assets/iphone/wall-${name}.webp`);
  const c = document.createElement('canvas');
  [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const now = new Date();
  const k = c.width / 375;
  const face = getComputedStyle(document.body).fontFamily;
  x.textAlign = 'center';
  x.fillStyle = name === 'silver' ? 'rgba(40,40,42,.72)' : 'rgba(255,255,255,.88)';
  x.font = `600 ${21 * k}px ${face}`;
  x.fillText(new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', weekday: 'long' }).format(now), c.width / 2, 98 * k);
  x.font = `600 ${98 * k}px ${face}`;
  if ('letterSpacing' in x) x.letterSpacing = `${-3 * k}px`;
  x.fillText(`${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`, c.width / 2, 192 * k);
  return texture(c);
}

/* ---------- 매 프레임 ---------- */
let fleet;
let shadows;
let lights;
const lock = {};
const scroll = new Spring(scrollY, 260, 32);
const watch = new Watch();
let still = 0;

function frame(dt, t) {
  const calm = reduced();
  const raw = clamp(scrollY, 0, 1e7);
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > at.H * 2.5) scroll.jump(raw); else scroll.step(dt);
  const y = scroll.v;
  if (!calm) time += dt;

  // 어느 대형과 대형 사이인가
  let j = at.hold.findIndex(([, end]) => y <= end);
  const [start] = at.hold[j];
  const t01 = y < start ? 1 - (start - y) / (start - at.hold[j - 1][1]) : 1;
  if (t01 >= 1 && scene !== j) enter(j);
  const local = (n) => { const [a, b] = at.hold[n]; return clamp((y - a) / ((b === Infinity ? a + at.H : b) - a)); };

  // 손과 음악
  voices.step(dt);
  bars((i) => voices.at(i));
  for (const s of [...flip, ...hop, turn, iris]) s.step(dt);
  if (!wheel.held) { wheel.speed += ((calm ? 0 : 5) - wheel.speed) * Math.min(1, dt * 1.3); wheel.a += wheel.speed * dt; }
  lift.to = scene === 1 && !awake && !app.now && raw > at.glass - at.H * 0.42 && raw < at.w0 - at.H * 1.06 ? 1 : 0;
  if (raw > at.w0 - at.H) lift.jump(0); // 벽이 화면에 닿기 전에는 반드시 붙어 있습니다
  lift.step(dt);

  stage.view.sy = -Math.max(0, raw - at.end); // 바닥글이 올라오면 무대도 함께 밀려납니다
  for (const [el, come, go] of at.words) el.style.opacity = Math.min(1 - smooth(span(come - raw, at.H * 0.05, at.H * 0.24)), 1 - smooth(span(raw - go, 0, at.H * 0.2)));

  // 색과 이음매
  let [above, below, edge, seam] = ['burgundy', 'burgundy', -1, -1];
  at.seams.forEach(([top, a, b], n) => {
    const s = top - raw;
    if (s <= 0) { above = below = b; seam = n; } else if (s < stage.h) { above = a; below = b; edge = 1 - s / stage.h; seam = n - 0.5; }
  });
  ink(raw + 26 >= at.w3 && raw + 26 < at.bloom || (raw + 26 >= at.w0 && raw + 26 < at.seams[1][0]));

  const live = seam > -0.5 ? 0 : smooth(span(y, at.music - at.H * 0.42, at.music - at.H * 0.12));
  const wallLive = seam === -0.5 ? 1 : 0;
  plane.on = live > 0;
  device.classList.toggle('is-live', live === 1 && t01 >= 1);
  if (awake && (live < 1 || t01 < 1)) setAwake(false);

  for (let i = 0; i < N; i++) {
    let p = FORM[j](i, local(j));
    if (t01 < 1) {
      const d = i === LIVE || i === BACK ? 0 : ORDER[i] * 0.26;
      const k = smoother((t01 - d) / 0.74);
      const from = FORM[j - 1](i, 1);
      p.yaw = near(from.yaw, p.yaw);
      p.roll = near(from.roll, p.roll);
      p = mix(from, p, k);
    } else p.show = 1;
    fleet.set(i, p);
    const own = i === LIVE || i === BACK;
    const [a, b] = own ? [above, below] : [FINISH[i % 4], FINISH[i % 4]];
    fleet.paint(i, a, b, own ? edge : -1);
    fleet.screen(i, lock[a], lock[b], i === LIVE ? live : 0, i === LIVE && !wallLive ? live : 0);
    const shade = t01 < 1 ? lerp(SHADE[j - 1], SHADE[j], smooth(t01)) : SHADE[j];
    shadows.set(i, fleet.matrices[i], PHONE.w / 2, PHONE.h / 2, PHONE.d / 2, shade * (p.shade ?? 1));
  }
  shadows.z = t01 < 1 ? lerp(WALL_Z[j - 1], WALL_Z[j], smooth(t01)) : WALL_Z[j];

  // 조리개와 불빛
  const f = Math.exp(lerp(Math.log(STOPS[Math.floor(clamp(iris.v, 0, 2.999))]), Math.log(STOPS[Math.floor(clamp(iris.v, 0, 2.999)) + 1]), clamp(iris.v, 0, 3) - Math.floor(clamp(iris.v, 0, 2.999))));
  fleet.iris(BACK, f);
  const on = smooth(span(raw, at.camera - at.H * 0.75, at.camera - at.H * 0.05)) * (1 - span(raw, at.bloom - at.H, at.bloom - at.H * 0.55));
  lights.mesh.visible = on > 0;
  if (on > 0) {
    const u = lights.u;
    const box = v.narrow ? [stage.w * 0.15, at.H * 0.42, stage.w * 0.7, stage.w * 0.7 / 2.14] : [stage.w * 0.075, at.H * 0.13, stage.w * 0.37, stage.w * 0.37 / 2.14];
    u.uBox.value.set(...box);
    u.uView.value.set(stage.w, stage.h);
    u.uPix.value = stage.w / stage.canvas.width;
    u.uOpen.value = STOPS[0] / f;
    u.uR.value = box[2] * 0.1 * u.uOpen.value;
    u.uRound.value = 1 - smooth(span(iris.v, 0.1, 2.2));
    u.uTurn.value = iris.v * 0.16;
    u.uOn.value = on;
    u.uTime.value = calm ? 0 : time;
    u.uBeat.value.set(voices.at(0), voices.at(1), voices.at(2), voices.at(3));
  }

  // 떠오른 유리
  const up = lift.v > 0.003 && plane.front && !app.now;
  if (up && !float) split();
  if (!up && float) join();
  if (float) { float.depth = APART * lift.v; float.on = plane.on; casts.style.opacity = clamp(lift.v); casts.style.setProperty('--drop', `${(26 * lift.v).toFixed(1)}px`); }

  // 달라진 것이 없으면 그리지 않습니다
  const moving = watch.moved(fleet.iMat.array, fleet.iFin.array, [lift.v, live, on > 0 ? time : 0, f, stage.view.sy]);
  still = moving ? 0 : still + dt;
  stage.host.classList.toggle('is-moving', window.LiquidGlass.supported && still < 0.14 && !(scene === 1 && voices.level && t01 >= 1));
  if (!moving) return false;
  fleet.commit();
  shadows.commit();
  return true;
}

/* ---------- 장면이 바뀔 때 ---------- */
let scene = 0;
function enter(n) {
  scene = n;
  turn.to = 0;
  turn.v = ((turn.v + 180) % 360 + 360) % 360 - 180;
}
/** 물결이 왼쪽에서 오른쪽으로 지나며 모두 같은 면으로 돌아섭니다 */
function ripple(to, gap = 70) { flip.forEach((f, i) => setTimeout(() => { f.to = to; hop[i].s += 2.4; }, i * gap)); }

/* ---------- 손 ---------- */
let hand = null;
let moved = false;
const pickAt = (x, y) => { const r = stage.host.getBoundingClientRect(); return fleet ? fleet.pick(stage, x - r.left, y - r.top) : -1; };
function face(i, to) { if (flip[i].to !== to) { flip[i].to = to; hop[i].s += 2; } }
const other = (i) => (flip[i].to > 0.5 ? 0 : 1);
show.addEventListener('pointerdown', (e) => {
  moved = false;
  if (e.button || !fleet || e.target.closest('a, button:not(.device__wake), input') || (awake && device.contains(e.target))) return;
  const i = pickAt(e.clientX, e.clientY);
  if (i < 0 && scene !== 4) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, i, turn: turn.v, px: e.clientX, py: e.clientY, t: e.timeStamp };
});
addEventListener('pointermove', (e) => {
  if (!hand || e.pointerId !== hand.id) return;
  const dx = e.clientX - hand.x;
  if (!moved) {
    if (Math.hypot(dx, e.clientY - hand.y) < 7) return;
    if (e.pointerType !== 'mouse' && Math.abs(e.clientY - hand.y) > Math.abs(dx) && scene !== 4) { hand = null; return; }
    moved = true;
    show.classList.add('is-turning');
    if (scene === 0) { hand.to = other(hand.i); hand.dir = Math.sign(dx) || 1; hand.far = e.clientX; }
    if (scene === 4) wheel.held = true;
  }
  if (scene === 0) {
    // 스팽글처럼 한 방향으로 쓸면 모두 같은 면으로, 되돌아 쓸면 반대 면으로 넘어갑니다
    if ((e.clientX - hand.far) * hand.dir > 0) hand.far = e.clientX;
    else if (Math.abs(e.clientX - hand.far) > 26) { hand.dir *= -1; hand.far = e.clientX; hand.to = 1 - hand.to; }
    // 빠르게 쓸면 두 점 사이가 벌어집니다. 그 사이에 선 휴대폰도 빠짐없이 넘깁니다
    const n = Math.max(1, Math.ceil(Math.hypot(e.clientX - hand.px, e.clientY - hand.py) / 18));
    for (let k = 1; k <= n; k++) {
      const i = pickAt(lerp(hand.px, e.clientX, k / n), lerp(hand.py, e.clientY, k / n));
      if (i >= 0) face(i, hand.to);
    }
  } else if (scene === 4) {
    const c = stage.project(0, Y(0.5), 0);
    const r = stage.host.getBoundingClientRect();
    const ang = (x, y) => Math.atan2(y - r.top - c[1], x - r.left - c[0]) / RAD;
    let d = ang(e.clientX, e.clientY) - ang(hand.px, hand.py);
    d = ((d + 540) % 360) - 180;
    wheel.a += d;
    const dt = Math.max(4, e.timeStamp - hand.t) / 1000;
    wheel.speed = lerp(wheel.speed, clamp(d / dt, -900, 900), 0.5);
  } else {
    turn.v = turn.to = hand.turn + dx * (scene === 3 ? 0.08 : 0.55);
    turn.s = 0;
  }
  [hand.px, hand.py, hand.t] = [e.clientX, e.clientY, e.timeStamp];
});
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  if (moved) {
    if (scene === 4 && e.timeStamp - hand.t > 90) wheel.speed = 0;
    if (scene === 2) turn.to = 180 * Math.round(turn.v / 180); else if (scene !== 0) turn.to = 0;
    addEventListener('click', (c) => { if (show.contains(c.target)) { c.stopPropagation(); c.preventDefault(); } }, { capture: true, once: true });
    setTimeout(() => { moved = false; }, 60);
  } else if (scene === 0 && e.type === 'pointerup') face(hand.i, other(hand.i));
  wheel.held = false;
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

/* ---------- 단추 ---------- */
const perform = $('#perform');
perform.addEventListener('click', () => {
  if (app.playing && app.track === 'american') { app.pause(); return; }
  if (app.track !== 'american') app.play('american'); else app.start();
  ripple(flip[0].to > 0.5 ? 0 : 1, 85);
});
const picks = [...document.querySelectorAll('.pick')];
for (const b of picks) b.addEventListener('click', () => { if (app.playing && app.track === b.dataset.track) app.pause(); else if (app.track === b.dataset.track) app.start(); else app.play(b.dataset.track); });
app.el.addEventListener('app-play', (e) => {
  const { playing, track } = e.detail;
  $('span', perform).textContent = playing && track === 'american' ? '멈추기' : '연주 시작';
  $('path', perform).setAttribute('d', playing && track === 'american' ? 'M3 1h2.6v12H3zM8.4 1H11v12H8.4z' : 'M2.5 1.2v11.6a.8.8 0 0 0 1.2.7l9-5.8a.8.8 0 0 0 0-1.4l-9-5.8a.8.8 0 0 0-1.2.7z');
  for (const b of picks) { b.classList.toggle('is-on', playing && b.dataset.track === track); b.setAttribute('aria-pressed', playing && b.dataset.track === track); }
});

const slider = $('#stop');
const marks = [...document.querySelectorAll('[data-stop]')];
function setStop(n, snap) {
  stopAt = n;
  iris.to = n;
  if (snap || document.activeElement !== slider) slider.value = n;
  const at = Math.round(n);
  marks.forEach((m, i) => m.classList.toggle('is-on', i === at));
  slider.setAttribute('aria-valuetext', marks[at].textContent);
}
slider.addEventListener('input', () => { setStop(+slider.value); });
slider.addEventListener('change', () => setStop(Math.round(+slider.value), true));
slider.addEventListener('keydown', (e) => {
  const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (d) { e.preventDefault(); setStop(clamp(Math.round(stopAt) + d, 0, 3), true); }
});
marks.forEach((m, i) => m.addEventListener('click', () => setStop(i, true)));

/* ---------- 시작 ---------- */
stage.onresize = () => { if (fleet) layout(); };
addEventListener('resize', layout);
document.fonts.ready.then(layout);
stage.start(async (s) => {
  fleet = await loadFleet(N);
  await Promise.all(FINISH.map(async (f) => { lock[f] = await lockScreen(f); }));
  shadows = new Shadows(N);
  lights = new Lights();
  s.scene.add(fleet.root, shadows.mesh, lights.mesh);
  plane.matrix = fleet.matrices[LIVE];
  layout();
  lights.mesh.visible = true;
  scroll.jump(scrollY);
  frame(0.001, 0);
}).then((s) => {
  s.onframe = frame;
  if (reduced()) flip.forEach((f) => f.jump(0)); else setTimeout(() => ripple(0, 80), 350);
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); show.classList.add('is-flat'); });
Object.assign(window, { __page: { stage, app, flip, turn, lift, wheel, iris, setStop, at, v, voices, get fleet() { return fleet; }, get scene() { return scene; } } });
