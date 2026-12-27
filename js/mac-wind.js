/* =====================================================================
   Mac Pro 시네마틱 페이지. 스크롤 한 화면을 1로 셉니다.

     조명 한 줄 → 빛이 훑는 격자 → 구멍 하나로 들어감 → 돌고 있는 팬의 날개 사이 → 카드 사이 → 옆으로 빠져나와 바람길 → 반대편의 블로어
       → 흩어진 부품 → 다시 모여 케이스가 내려옴 → display.html

   카메라는 표(road) 하나를 따라 끊기지 않고 갑니다. 바람과 팬도 스크롤한 만큼만 움직입니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, course, reduced } from './stage.js';
import { MacPro, SIZE } from './macpro.js';
import { Flow } from './wind.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const HOLE = [.0351, .3039];                           // 카메라가 지나는 구멍 (x, y). 앞뒤 반구가 겹친 자리의 한가운데입니다
const FACE = .2251;                                    // 격자의 앞면 (z)
const captions = [
  ['.intro', -1, 0, .5, .95],
  ['.in', 2.2, 2.36, 2.7, 2.86],
  ['.heat', 5, 5.35, 6.1, 6.4],
  ['.pull', 7.35, 7.7, 8.3, 8.6],
  ['.apart', 9.45, 9.75, 10.25, 10.5],
  ['.end', 12.1, 12.5, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);
/* 부품이 흩어지는 자리 (m) */
const APART = {
  cooler: [.5, .13, .02], 'card-b': [.56, .02, 0], 'card-a': [.52, -.06, .02], io: [.3, .06, -.24], power: [.34, -.03, -.2],
  fans: [0, 0, .12], fan0: [0, 0, .23], fan1: [0, 0, .23], fan2: [0, 0, .23],
  'cover-a': [-.46, .14, .06], 'cover-b': [-.46, .05, .06], middle: [-.42, -.02, .1], 'dimm-a': [-.27, .13, .06], 'dimm-b': [-.27, .04, .06],
  'blower-box': [-.24, -.09, -.12], blower: [-.4, -.1, -.14], shell: [-.13, 0, -.02], board: [0, 0, 0], rear: [.03, .02, -.32],
};
const stage = new Stage($('#stage'));
stage.fine = 1.3;
const cross = new Cross(stage, { come: 1.2, go: 1 });
const scroll = new Spring(scrollY, 150, 25);
const watch = new Watch();
const at = {};
const tan = Math.tan(11 * RAD);
let kin, road;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  const probe = Object.assign(document.createElement('div'), { className: 'seam seam--mac-pro-wind is-out' });
  probe.style.cssText = 'display: block !important; visibility: hidden';
  show.append(probe);
  const [r, o] = [probe.getBoundingClientRect(), stage.host.getBoundingClientRect()];
  probe.remove();
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h, px: (2 * tan) / h });
  /** 너비 a와 높이 b가 다 담기는 거리 */
  const fit = (a, b) => Math.max(b / (2 * tan), a / (2 * tan * asp));
  // 첫 장면: 선의 너비가 Mac Pro의 앞면 너비와 같습니다
  const near = (SIZE.w * h) / r.width / (2 * tan) + FACE;
  at.bar = SIZE.h / 2 - ((r.top + r.height / 2 - o.top) / h - .5) * (near - FACE) * 2 * tan;
  const orbit = (az, el, d, x = 0, y = .26, z = 0) => { const [a, e] = [az * RAD, el * RAD]; return [x + d * Math.sin(a) * Math.cos(e), y + d * Math.sin(e), z + d * Math.cos(a) * Math.cos(e), x, y, z]; };
  const side = fit(tall ? .62 : .98, .86), wide = fit(tall ? 1.24 : 1.5, .98), last = fit(tall ? .5 : .5, .9);
  const [hx, hy] = HOLE;
  const drop = .07;                                      // 글이 아래에 놓이므로 보는 곳을 낮춰 본체를 위로 올립니다
  // 스크롤, 카메라의 자리, 보는 곳, 화각
  road = [
    [0, 0, SIZE.h / 2, near, 0, SIZE.h / 2, 0, 22],
    [.7, 0, SIZE.h / 2, near, 0, SIZE.h / 2, 0, 22],
    [1.5, hx * .8, .3, .52, hx * .8, .3, 0, 30],
    [1.85, hx, hy, .285, hx, hy, 0, 44],
    [2.12, hx, hy, .222, hx, hy, 0, 62],
    [2.7, hx + .004, hy - .002, .2, hx, hy - .012, 0, 66],
    [3.15, hx + .01, .297, .13, .035, .294, -.1, 66],
    [3.75, .045, .2945, .02, .02, .294, -.2, 64],
    [4.25, .16, .3, -.015, .0, .29, -.05, 60],
    [4.75, .62, .33, .16, 0, .27, 0, 42],
    [5.5, ...orbit(72, 9, side, 0, .27 - drop, -.02), 22],
    [6.2, ...orbit(58, 9, side, 0, .27 - drop, -.02), 22],
    [6.7, ...orbit(12, 14, side * .96, 0, .27 - drop, 0), 22],
    [7.2, ...orbit(-40, 11, side, 0, .27 - drop, 0), 22],
    [7.8, ...orbit(-66, 8, side, 0, .27 - drop, -.02), 22],
    [8.4, ...orbit(-74, 9, side, 0, .27 - drop, -.02), 22],
    [9.6, ...orbit(-38, 14, wide, 0, .235, 0), 22],
    [10.4, ...orbit(-22, 12, wide, 0, .235, 0), 22],
    [11.6, ...orbit(32, 7, last, 0, .19, 0), 22],
    [12.8, ...orbit(36, 7, last * .97, 0, .19, 0), 22],
  ];
  watch.a.length = 0;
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
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  if (!watch.moved([s, cross.in, cross.out])) return false;

  const [x, y, z, tx, ty, tz, fov] = course(road, s);
  Object.assign(stage.view, { x, y, z, tx, ty, tz, fov, near: s > 1.4 && s < 4.8 ? .0016 : .04, sx: 0, sy: 0 });

  const { pro, wind, strip, bar, key, warm, rim } = kin;
  const leave = ramp(cross.out, .1, .75);
  if (cross.line) cross.show(cross.out > 0 ? ramp(cross.out, .5, .8) : 1 - ramp(cross.in, .1, .3));
  stage.canvas.style.opacity = 1 - ramp(cross.out, .5, .9);

  // 케이스는 격자를 지나는 순간 등 뒤로 사라지고, 마지막에 위에서 내려옵니다
  const gone = s > 2.3 && s < 10.6;
  const down = smoother(span(s, 10.7, 11.9));
  pro.lift(s < 5 ? 0 : 1.15 * (1 - down));
  pro.case.root.visible = !gone;
  pro.dim.value = s < 5 ? lerp(.7, 1, ramp(s, 1.6, 2.6)) : lerp(1, .55, down);
  pro.hole.value = +(s < 5);
  pro.spin(s * 520);

  const out = smoother(span(s, 8.75, 9.75)) * (1 - smoother(span(s, 10.25, 11.05)));
  for (const n in APART) {
    const [dx, dy, dz] = APART[n];
    pro.part[n].position.set(dx * out, dy * out, dz * out);
    pro.bare(n, out * 1.5);
  }

  const outside = ramp(s, 4.4, 5.2);
  wind.at(s * 1.15, ramp(s, .9, 1.5) * (1 - ramp(s, 6.5, 7.2)), ramp(s, 6.7, 7.5) * (1 - ramp(s, 8.5, 9)), (2 * Math.tan(fov * RAD / 2)) / h);

  // 조명: 앞에서 오르내리는 한 줄, 카메라를 따라가는 빛, 뒤에서 모서리만 긋는 빛
  const rise = smoother(span(s, .05, 1.15));
  const barY = s < 5 ? lerp(at.bar, .62, rise) : lerp(.75, .5, down);
  const glow = (s < 5 ? cross.in * (1 - ramp(s, 1.2, 1.9)) : ramp(s, 11.2, 12)) * (1 - leave);
  bar.position.set(0, barY, FACE + .06);
  bar.scale.x = 1 - .06 / (road[0][3] - FACE);         // 격자보다 가까이 떠 있는 만큼 짧아야 여는 선과 겹칩니다
  bar.material.color.setScalar(3 * (1 - leave));
  bar.visible = s < 1.6;
  strip.forEach((l, i) => { l.position.set((i - .5) * .13, barY, FACE + .075); l.intensity = .055 * glow; });
  const inside = within(s, 1.2, 2, 4.2, 5);
  key.position.set(x + .03, y + .05, z + .03);
  key.intensity = .05 * inside;
  warm.intensity = .035 * inside;
  rim.position.set(tx - (x - tx) * .7 + (z - tz) * .9, ty + 1.1, tz - (z - tz) * .7 - (x - tx) * .9);
  rim.target.position.set(tx, ty, tz);
  rim.target.updateMatrixWorld();
  rim.intensity = (lerp(.5, 3, outside) + 1.5 * out) * (s < 5 ? smooth(cross.in) : 1) * (1 - leave);
  stage.scene.environmentIntensity = (s < 5 ? lerp(.035, .3, outside) * smooth(cross.in) + .12 * inside : .3 + .75 * out + .14 * down) * (1 - leave) + .0001;

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (node.matches('.intro') ? ramp(cross.in, .45, 1) : 1) * (1 - ramp(cross.out, 0, .3));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-away', s > 1.3 && s < 4.7);
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
function still(s) {
  const c = captions.find(([, , , e, l]) => s < (e + l) / 2) ?? captions.at(-1);
  return c === captions[0] ? 0 : c === captions.at(-1) ? 12.7 : (c[2] + c[3]) / 2;
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.remove('is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat is-dark';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) { layout(); cross.measure(); } };
stage.start(async (st) => {
  const pro = await new MacPro().load();
  pro.hole = pro.case.part.grille.material.userData.open;
  const wind = new Flow();
  const strip = [0, 1].map(() => new T.PointLight(0xffffff, 0, 0, 2)), key = new T.PointLight(0xcfe0ff, 0, 0, 2), warm = new T.PointLight(0xffa066, 0, 0, 2), rim = new T.DirectionalLight(0xdfe8ff, 0);
  const bar = new T.Mesh(new T.BoxGeometry(SIZE.w, .0014, .0014), new T.MeshBasicMaterial({ toneMapped: false }));
  st.scene.add(pro.root, wind.root, bar, ...strip, key, warm, rim, rim.target);
  kin = { pro, wind, strip, bar, key, warm, rim };
  warm.position.set(.075, .3, .06);                      // 팬 너머에서 새어 나오는 빛
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
