/* =====================================================================
   첫 페이지. 닫힌 맥 위에 iPad, iPad 위에 iPhone 네 대가 오르골처럼 서서 돕니다.

   돌리는 빠르기 하나가 모두를 움직입니다. 느리면 밝은 방의 포스터이고, 빨라질수록
   휴대폰이 꽃잎처럼 벌어지고 방의 불이 꺼지면서 배경화면의 빛이 그 사이로 솟고,
   맥의 덮개가 들리면서 틈으로 빛이 새어 바닥을 훑습니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, span, reduced } from './stage.js';
import { loadFleet, lockScreen, FINISH, RES, PHONE } from './fleet.js';
import { loadTablet, PAD, BODY } from './tablet.js';
import { loadMac, sunset, seam, shared as light } from './laptop.js';
import { Aurora } from './aurora.js';
import { ink, tint, flat } from './site.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const stage = new Stage($('#stage'));
const room = Object.assign(document.createElement('div'), { className: 'room' });
show.prepend(room);

const N = 4;
const RING = 0.064;      // 휴대폰이 선 자리의 반지름
const TWIST = 24;         // 바람개비처럼 비튼 각도
const IDLE = 8;           // 가만히 두면 1초에 도는 각도
const PULL = 3.6;         // 떨어지는 빠르기
const DROP = -0.0132;     // 맥의 높이. 덮개의 윗면이 iPad의 등에 닿습니다
const HINGE = [0, DROP - 0.0009, -0.1078];
const wheel = { a: 31, w: 0, held: false };
const bloom = new Spring(0, 16, 7);    // 0 닫힘 – 1 활짝
const crack = new Spring(0, 60, 9);    // 맥의 덮개가 들린 각도
const legs = FINISH.map(() => ({ y: 0.34, v: 0, wait: Infinity, new: true }));
const seat = legs.map((_, i) => [RING * Math.sin(i * 90 * RAD), -RING * Math.cos(i * 90 * RAD)]); // iPad 화면 위의 자리
const watch = new Watch();
let fleet;
let set;
let aurora;
let mac;
let sparks;
let mirror;
let time = 0;
let nth = 0;

/* ---------- 이름 조판 ----------
   작게 찍힌 글자를 제자리로 보냅니다. 여덟 글자를 두 자씩, 휴대폰 네 대가 내려앉는 박자에 맞춥니다.
   아직 차례가 안 온 글자는 작은 채로 뒤에 바짝 따라붙습니다 */
const name = $('.home__name');
const keys = [...name.querySelectorAll('.key:not(.key--start)')];
const typed = Promise.all((name.getAnimations ? name.getAnimations({ subtree: true }) : []).filter((a) => a.animationName === 'strike').map((a) => a.finished)).catch(() => {});
let types = null;
function stamp(pair) {
  if (reduced()) { name.classList.add('is-set'); return; }
  if (!types) {
    const from = keys.map((k) => k.getBoundingClientRect());
    name.classList.add('is-set');
    types = keys.map((el, i) => {
      const [a, b] = [from[i], el.getBoundingClientRect()];
      const t = { el, a, b, x: new Spring(0, 400, 21), y: new Spring(0, 400, 21), s: new Spring(1, 400, 21) };
      t.x.jump(t.dx = a.x + a.width / 2 - b.x - b.width / 2);
      t.y.jump(a.y + a.height / 2 - b.y - b.height / 2);
      t.s.jump(a.width / b.width || 1);
      return t;
    });
    typeset(0); // 큰 자리로 옮긴 그 순간에도 작은 모습 그대로 보이게 합니다
  }
  const last = pair * 2 + 1;
  types.forEach((t, i) => {
    if (i <= last) { t.x.to = t.y.to = 0; t.s.to = 1; return; }
    const head = types[last];
    if (Math.abs(t.b.y - head.b.y) < 4) t.x.to = t.dx + head.b.right + (types[last + 1].a.x - head.a.right) - types[last + 1].a.x;
  });
}
function typeset(dt) {
  if (!types) return;
  for (const t of types) t.el.style.transform = `translate(${t.x.step(dt).toFixed(2)}px, ${t.y.step(dt).toFixed(2)}px) scale(${t.s.step(dt).toFixed(4)})`;
  if (types.every((t) => t.s.to === 1 && t.x.still && t.y.still && t.s.still)) { for (const t of types) t.el.style.transform = ''; types = null; }
}

/* ---------- 물결 ---------- */
function drip(x, y, power) {
  set.screen.material.userData.u.uDrops.value[nth++ % 8].set((x - PAD.x) / PAD.w, (PAD.y - y) / PAD.h, 0, power);
}

/* ---------- 카메라 ---------- */
const at = { d: 1, cy: 0.5, narrow: false };
function layout() {
  const asp = stage.w / stage.h;
  const tan = Math.tan((stage.view.fov / 2) * RAD);
  at.narrow = stage.w <= 760 || asp < 0.8;
  const low = at.narrow ? 0 : span(asp, 1.5, 1.95); // 낮고 넓은 창에서는 조금 물러나 아래쪽이 잘리지 않게 합니다
  at.d = Math.max(0.37 / ((at.narrow ? 0.96 : 0.66) * asp), at.narrow ? 0.39 : lerp(0.39, 0.372, low)) / (2 * tan);
  at.cy = lerp(at.narrow ? 0.55 : 0.54, 0.51, low) - (stage.h - innerHeight) / 2 / stage.h;
}

/* ---------- 매 프레임 ---------- */
const e1 = new T.Euler(0, 0, 0, 'YXZ');
const q1 = new T.Quaternion();
const p1 = new T.Vector3();
const ONE = new T.Vector3(1, 1, 1);
const tilt = new T.Matrix4();   // 덮개가 들리면 그 위의 것이 모두 경첩을 축으로 함께 기웁니다
const m1 = new T.Matrix4();
const lamps = Array.from({ length: 8 }, () => new T.Color());
function frame(dt) {
  const calm = reduced();
  if (!calm) time += dt;
  typeset(dt);
  if (!wheel.held) {
    wheel.w += ((calm ? 0 : IDLE) - wheel.w) * Math.min(1, dt * (calm ? 6 : 0.85));
    wheel.a += wheel.w * dt;
  }
  const fast = calm ? 0 : smooth(span(Math.abs(wheel.w), 80, 420));
  bloom.to = fast;
  [bloom.k, bloom.d] = fast > bloom.v ? [34, 10] : [5, 4.6]; // 금세 벌어지고 천천히 오므립니다
  const g = clamp(bloom.step(dt), 0, 1.06);
  const dark = smooth(span(g, 0.12, 0.8));

  // 방의 불
  const c = `rgb(${[245, 245, 247].map((v) => Math.round(v * (1 - dark) ** 1.6)).join()})`;
  if (c !== room.__c) room.style.background = room.__c = c;
  ink(dark > 0.4);
  tint(dark > 0.5 ? '#000' : '');
  show.classList.toggle('is-dark', dark > 0.4);
  stage.scene.environmentIntensity = lerp(1, 0.28, dark);
  sparks.key.intensity = lerp(0.8, 0.12, dark);
  fleet.sun.intensity = lerp(1.1, 0.25, dark);
  sparks.a.intensity = sparks.b.intensity = 0.09 * dark;
  set.room(lerp(1, 0.45, dark), 0);
  mac.room(1 - dark);
  light.uDim.value = lerp(1, 0.4, dark);
  set.show(0, false, lerp(1, 0.5, dark));
  aurora.u.uOn.value = dark * 0.9;
  aurora.u.uT.value = time;

  // 맨 밑의 맥. 가리키면 덮개가 조금 들리고, 세게 돌리면 더 들려 빛이 샙니다
  crack.to = Math.max(over === 'mac' || hint ? 2 : 0, 2.8 * smooth(g));
  if (calm) crack.jump(crack.to); else crack.step(dt);
  const lid = Math.max(0, crack.v);
  mac.root.rotation.y = wheel.a * RAD;
  mac.open(lid);
  const leak = smooth(span(lid, 0.1, 2.4));
  const drift = 0.9 * Math.sin(time * 0.5);
  seam.uSeam.value.forEach((c, i) => sunset(c, i * 0.84 + 0.4 + drift));
  seam.uLeak.value = leak * lerp(0.6, 1.15, dark);
  lamps.forEach((c, i) => sunset(c, ((i % 4) + 0.5) * 1.3 + drift * 0.7));
  mac.shine(lamps, leak);
  mac.update();
  tilt.makeRotationY(wheel.a * RAD).multiply(m1.makeTranslation(...HINGE)).multiply(m1.makeRotationX(-lid * RAD)).multiply(m1.makeTranslation(0, -HINGE[1], -HINGE[2])).multiply(m1.makeRotationY(-wheel.a * RAD));

  // iPad와 그 위의 네 대
  set.pad.matrix.compose(p1.set(0, 0, 0), q1.setFromEuler(e1.set(-90 * RAD, wheel.a * RAD, 0)), ONE).premultiply(tilt);
  light.uPlate.value[2].copy(set.pad.matrix).multiply(m1.makeTranslation(0, 0, -BODY.d / 2)).invert();
  for (const k of set.screen.material.userData.u.uDrops.value) k.z += dt;
  let wet = false;
  legs.forEach((b, i) => {
    if (calm) { b.y = b.v = b.wait = 0; if (b.new) { b.new = false; stamp(i); } }
    b.wait -= dt;
    if (b.wait <= 0 && (b.y > 0 || b.v > 0)) {
      b.v -= PULL * dt;
      b.y += b.v * dt;
      if (b.y <= 0) {
        const hit = -b.v;
        if (hit > 0.12) drip(...seat[i], clamp(hit / 1.3, 0.2, 1));
        if (b.new) { b.new = false; stamp(i); }
        [b.y, b.v] = [0, hit > 0.3 ? hit * 0.3 : 0];
      }
    }
    const a = wheel.a + i * 90;
    const r = RING + 0.01 * g;
    fleet.set(i, { x: r * Math.sin(a * RAD), y: b.y, z: r * Math.cos(a * RAD), yaw: a + 180 + TWIST, pitch: -27 * g, roll: 0, ax: 0, ay: -PHONE.h / 2, az: 0, scale: 1, show: 1 }, tilt);
    light.uPlate.value[3 + i].copy(fleet.uInv.value[i]);
  });
  for (const k of set.screen.material.userData.u.uDrops.value) wet ||= k.z < 2.4;
  for (const [l, x] of [[sparks.a, -0.17], [sparks.b, 0.17]]) l.position.set(x, -0.03, 0.06).applyMatrix4(set.pad.matrix);

  // 빨라질수록 위에서 들여다봅니다
  const el = lerp(at.narrow ? 23 : 19, at.narrow ? 36 : 33, g) * RAD;
  const d = at.d * lerp(1, 1.11, g);
  const v = stage.view;
  Object.assign(v, { tx: 0, ty: 0.058, tz: 0, x: 0, y: 0.058 + d * Math.sin(el), z: d * Math.cos(el) });
  v.sy = (at.cy - 0.5) * stage.h - Math.max(0, scrollY - (show.offsetHeight - innerHeight));
  stage.aim();
  mac.mist(stage.cam);

  if (!watch.moved(fleet.iMat.array, [v.y, v.z, v.sy, dark, wheel.a, lid]) && !wet && !(dark > 0)) return false;
  set.root.updateMatrixWorld(true);
  fleet.commit();
  return true;
}

/* ---------- 비침: 유리에 비친 휴대폰을 뒤집어서 먼저 그려 둡니다 ---------- */
const FLIP = new T.Matrix4().makeScale(1, -1, 1);
const flip = new T.Matrix4();
function reflect(gl, cam) {
  flip.copy(tilt).multiply(FLIP).multiply(m1.copy(tilt).invert());
  const hide = stage.scene.children.filter((o) => o !== fleet.root && o.visible);
  hide.forEach((o) => { o.visible = false; });
  fleet.root.matrix.copy(flip);
  fleet.root.updateMatrixWorld(true);
  fleet.screens.forEach((m, i) => { m.matrixWorld = m.userData.flip ||= new T.Matrix4(); m.matrixWorld.multiplyMatrices(flip, fleet.matrices[i]); });
  gl.setRenderTarget(mirror);
  gl.clear();
  gl.render(stage.scene, cam);
  gl.setRenderTarget(null);
  fleet.screens.forEach((m, i) => { m.matrixWorld = fleet.matrices[i]; });
  fleet.root.matrix.identity();
  fleet.root.updateMatrixWorld(true);
  hide.forEach((o) => { o.visible = true; });
}

/* ---------- 손 ---------- */
let hand = null;
let over = '';
let hint = false;      // 맥으로 가는 단추를 가리키는 동안
const inv = new T.Matrix4();
const CASE = new T.Box3(new T.Vector3(-0.156, -0.0094, -0.1108), new T.Vector3(0.156, 0.0078, 0.1108));
/** 화면의 한 점이 iPad 화면에 닿는 자리 */
function touch(x, y) {
  const r = stage.ray(x, y).clone().applyMatrix4(inv.copy(set.pad.matrix).invert());
  return r.direction.z < 0 ? r.at(-r.origin.z / r.direction.z, new T.Vector3()) : null;
}
/** 그 점에 있는 것: 휴대폰 번호, 'ipad', 'mac', 없으면 '' */
function pick(x, y) {
  if (!fleet) return '';
  const r = stage.host.getBoundingClientRect();
  const i = fleet.pick(stage, x - r.left, y - r.top);
  if (i >= 0) return i;
  const p = touch(x, y);
  if (p && Math.abs(p.x) < BODY.w / 2 && Math.abs(p.y) < BODY.h / 2) return 'ipad';
  return stage.ray(x, y).clone().applyMatrix4(inv.copy(mac.root.matrixWorld).invert()).intersectsBox(CASE) ? 'mac' : '';
}
const buttons = Object.fromEntries([...document.querySelectorAll('[data-go]')].map((b) => [b.dataset.go, b]));
function point(what) {
  if (what === over) return;
  over = what;
  const page = typeof what === 'number' ? 'iphone' : what;
  for (const [k, b] of Object.entries(buttons)) b.classList.toggle('is-on', k === page);
  show.classList.toggle('is-over', !!page);
  if (page === 'iphone' && legs[what].y === 0 && !reduced()) legs[what].v = 0.42; // 가리키면 폴짝 뛰고, 내려앉으며 물결을 남깁니다
}
function go(what, x, y) {
  if (what === '') return;
  if (what === 'mac') hint = true;
  else if (what === 'ipad') { const p = touch(x, y); drip(p.x, p.y, 1); }
  else if (!reduced()) legs[what].v = 1.1;
  setTimeout(() => { hint = false; buttons[typeof what === 'number' ? 'iphone' : what].click(); }, reduced() ? 0 : 300);
}
show.addEventListener('pointerdown', (e) => {
  if (e.button || !fleet || e.target.closest('a, button')) return;
  hand = { id: e.pointerId, x: e.clientX, y: e.clientY, px: e.clientX, t: e.timeStamp, what: pick(e.clientX, e.clientY), moved: false };
});
addEventListener('pointermove', (e) => {
  if (!hand) { if (e.pointerType === 'mouse') point(e.target.closest?.('#main') && !e.target.closest('a, button') ? pick(e.clientX, e.clientY) : ''); return; }
  if (e.pointerId !== hand.id) return;
  if (!hand.moved) {
    if (Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < 7) return;
    if (e.pointerType !== 'mouse' && Math.abs(e.clientY - hand.y) > Math.abs(e.clientX - hand.x)) { hand = null; return; }
    hand.moved = wheel.held = true;
    point('');
    show.classList.add('is-turning');
  }
  const turn = ((e.clientX - hand.px) / Math.min(stage.w, stage.h)) * 230; // 화면 높이만큼 끌면 230도
  const dt = Math.max(4, e.timeStamp - hand.t) / 1000;
  wheel.a += turn;
  wheel.w = lerp(wheel.w, clamp(turn / dt, -1100, 1100), 0.4);
  [hand.px, hand.t] = [e.clientX, e.timeStamp];
});
function release(e) {
  if (!hand || e.pointerId !== hand.id) return;
  if (hand.moved && e.timeStamp - hand.t > 120) wheel.w = 0;
  if (!hand.moved && e.type === 'pointerup') go(hand.what, e.clientX, e.clientY);
  wheel.held = false;
  hand = null;
  show.classList.remove('is-turning');
}
addEventListener('pointerup', release);
addEventListener('pointercancel', release);
const nod = {
  iphone: () => legs.forEach((l, i) => { if (l.y === 0) { l.wait = i * 0.07; l.v = 0.4; } }),
  ipad: () => drip(0, 0, 0.8),
  mac: () => { hint = true; },
};
for (const [k, b] of Object.entries(buttons)) {
  for (const n of ['pointerenter', 'focus']) b.addEventListener(n, () => { if (set && !reduced()) nod[k](); });
  for (const n of ['pointerleave', 'blur']) b.addEventListener(n, () => { hint = false; });
}

/* ---------- 시작 ---------- */
stage.onratio = (w, h) => {
  RES.value.set(w, h);
  if (aurora) aurora.size(w, h);
  if (mirror) mirror.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
};
stage.onresize = () => { if (fleet) layout(); };
addEventListener('resize', () => { if (fleet) layout(); });
stage.start(async (s) => {
  [fleet, set, mac] = await Promise.all([loadFleet(N), loadTablet({ pond: true }), loadMac({ shut: true })]);
  const locks = await Promise.all(FINISH.map(lockScreen));
  FINISH.forEach((f, i) => { fleet.paint(i, f); fleet.screen(i, locks[i]); });
  set.pad.matrixAutoUpdate = false;
  set.kit.visible = set.pencil.visible = false;
  set.root.traverse((o) => { if (o.isMesh && o.material.envMapIntensity !== undefined && o.material.envMapIntensity !== 1) o.material.envMap = s.scene.environment; });
  aurora = new Aurora(set.walls.landscape, N, [PHONE.w / 2, PHONE.h / 2, PHONE.d / 2]);
  mirror = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  set.screen.material.userData.u.uMirror.value = mirror.texture;
  fleet.root.matrixAutoUpdate = false;
  mac.root.position.y = DROP;
  mac.root.add(mac.desk);
  light.uSize.value[2].set(BODY.w / 2, BODY.h / 2, 0.012, 0.7);
  for (let i = 0; i < N; i++) light.uSize.value[3 + i].set(PHONE.w / 2, PHONE.h / 2, 0.0118, 0.55);
  sparks = { key: new T.DirectionalLight(0xffffff, 0.8), a: new T.PointLight('#ff7a2a', 0, 0.5), b: new T.PointLight('#38b4ff', 0, 0.5) };
  sparks.key.position.set(-0.4, 0.85, 0.7);
  fleet.sun = fleet.root.children.find((o) => o.isDirectionalLight);
  s.scene.add(set.root, fleet.root, mac.root, mac.haze, aurora.mesh, sparks.key, sparks.a, sparks.b);
  s.onrender = (gl, cam) => {
    reflect(gl, cam);
    aurora.render(gl, cam, set.pad.matrixWorld, fleet.matrices);
  };
  layout();
  if (!reduced()) wheel.w = 210;
  frame(0.001);
  set.root.updateMatrixWorld(true);
  aurora.mesh.visible = true;
}).then((s) => {
  s.onframe = frame;
  typed.then(() => legs.forEach((b, i) => { b.wait = 0.02 + i * 0.17; })); // 이름을 다 친 다음에 떨어집니다
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch((e) => { console.error(e); flat(show, 'home', 1100, 770); });
Object.assign(window, { __page: { stage, wheel, bloom, crack, legs, at, pick, drip, get mac() { return mac; }, get fleet() { return fleet; }, get set() { return set; }, get aurora() { return aurora; }, tick(n = 1) { for (let i = 0; i < n; i++) frame(1 / 60); stage.draw(); } } });
