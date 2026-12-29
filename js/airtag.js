/* =====================================================================
   AirTag 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → 열쇠에 달린 AirTag → 의자가 내려앉아 열쇠를 가림 → 소리로 찾기 → 화살표로 다가가기 → 밤. 지나가던 iPhone이 신호를 받음
       → iCloud를 거쳐 내 지도에 뜸 → 지도 속으로 들어가 지구 → 지구가 배터리를 한 바퀴 넘게 돎 → 그 배터리를 AirTag에 끼움 → 다시 열쇠

   AirTag는 처음부터 끝까지 원점에 있습니다. 찾는 거리만 cm에서 지구까지 멀어집니다.
   부품과 셰이더는 js/airtag-parts.js에, 휴대폰은 첫 페이지의 모델(js/family.js)에 있습니다.
   ===================================================================== */
import './product.js';
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, picture, texture, reduced } from './stage.js';
import { Family } from './family.js';
import { tag, chair, shade, signal, thread, globe, orbit, Screens, chirp, SEOUL, PIN, TALL, SEAT } from './airtag-parts.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main'), nav = $('#nav');
const SIT = [.36, 1.12], RISE = [4.72, 5.3];                // 의자가 내려앉고, 다시 올라가는 동안
const HAND = [1.12, 1.5, 4.66, 5.05];                     // 손에 든 iPhone이 화면 앞에 있는 동안
const RING = [1.62, 1.8, 2.5, 2.8];                       // 소리의 물결
const TURN = [2.62, 2.86];                                // 화면이 화살표로 바뀌는 동안
const WALK = [2.7, 3.55];                                 // 물러서며 iPhone을 이리저리 돌리는 동안
const NIGHT = [4.78, 5.3, 15.1, 15.62];
const BLUE = [5.35, 5.62, 8.5, 8.8];                      // Bluetooth 신호
const PASS = [5.5, 8.35];                                // 사람들의 iPhone이 지나가는 동안
const MINE = [7.1, 7.6];                                 // 내 iPhone이 들어오는 동안
const DIVE = [9.05, 9.95];                                // 지도 속으로 들어가는 동안
const EARTH = [9.86, 10.06];
const WAVE = [10.55, 12.2];                               // 찾는 물결이 지구를 한 바퀴 덮는 동안
const AWAY = [12.35, 13.1];                               // 지구가 길로 나서는 동안
const LAP = [13.1, 14.75], LAPS = 1.24;
const FALL = [15.5, 16.1], LID = [16.12, 16.75];          // 배터리와 뚜껑이 내려앉는 동안
const BACK = [17, 17.45];                                 // 고리와 열쇠가 돌아오는 동안
const captions = [
  ['.intro', -1, 0, .24, .56],
  ['.sound', 1.36, 1.62, 2.36, 2.56],
  ['.seek', 2.84, 3.06, 3.52, 3.7],
  ['.lost', 5.3, 5.55, 6.12, 6.32],
  ['.relay', 6.42, 6.66, 7.4, 7.6],
  ['.map', 7.82, 8.06, 8.84, 9.02],
  ['.world', 10.7, 10.96, 12.16, 12.4],
  ['.year', 13.2, 13.45, 14.78, 15],
  ['.swap', 15.72, 15.98, 16.72, 16.94],
  ['.finish', 17.42, 17.7, 99, 100],
].map(([q, ...times]) => [$(q), ...times]);

const light = $('.light'), marks = { pass: $('.mark--pass'), cloud: $('.mark--cloud'), mine: $('.mark--mine'), year: $('.mark--year') };
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.3, go: 1.1 });
const scroll = new Spring(scrollY, 210, 29);
const watch = new Watch();
const size = { value: new T.Vector2(1, 1) };                // 화면의 크기 (px). 실의 굵기를 잽니다
const at = {};
const tan = Math.tan(11 * RAD);
const SET = { w: .0962, x: .0295 };                       // 누운 AirTag와 열쇠의 너비와 가운데
const EDGE = { w: .1085, x: .0352 };                     // 옆에서 볼 때의 너비와 가운데. 열쇠가 앞으로 나와 있어 그만큼 크게 보입니다 (js/line.js의 airtag와 같습니다)
const SKY = new T.Vector3(0, .25, -.02);                 // iCloud가 뜨는 자리
const GREEN = new T.Color(.12, .68, .33), SEA = new T.Color(.25, .55, 1);
const R = .032, EARTH_R = .0034;                          // 지구가 도는 길과 그때의 지구의 반지름
const CROWD = 7;
let kin, road, fresh = 0, burst = -1;

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const slow = (s, a, b, c, d) => smoother(span(s, a, b)) * (1 - smoother(span(s, c, d)));

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy) */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h });
  size.value.set(w, h);
  cross.measure();
  if (cross.goal) at.first = { ...cross.goal };
  /** 너비 a가 화면 너비의 p만큼, 높이 b가 화면 높이의 q만큼을 넘지 않게 담습니다 */
  const fit = (a, p, b, q) => Math.log(Math.max(a / (asp * p), b / q));
  const side = tall ? .5 : .66;
  const first = { az: 16, el: 37, tall: fit(.1, tall ? .76 : .4, .075, tall ? .34 : .52), tx: SET.x - .002, ty: .002, tz: .012, cx: tall ? .5 : .68, cy: ((tall ? .64 : .53) * low) / h };
  const room = { az: -17, el: 9, tall: fit(.95, tall ? .94 : .42, 1.1, tall ? .46 : .74), tx: 0, ty: .46, tz: 0, cx: tall ? .42 : .6, cy: tall ? .64 : .53 };
  const talk = { az: -14, el: 13, tall: fit(.46, tall ? .96 : .54, .32, tall ? .5 : .56), tx: .012, ty: .085, tz: 0, cx: .5, cy: tall ? .68 : .67 };
  const map = { az: 0, el: 4, tall: fit(.0757, tall ? .62 : .3, .157, tall ? .52 : .6), tx: 0, ty: .105, tz: .1, cx: .5, cy: tall ? .66 : .67 };
  const world = { az: 0, el: 0, tall: fit(.1, tall ? .88 : .5, .1, tall ? .5 : .74), tx: 0, ty: 0, tz: 0, cx: tall ? .5 : .68, cy: tall ? .66 : .52 };
  const sun = { az: 0, el: 27, tall: fit(R * 2.2, tall ? .92 : .74, R * 1.35, tall ? .4 : .5), tx: 0, ty: 0, tz: 0, cx: .5, cy: tall ? .64 : .67 };
  const swap = { az: -20, el: 30, tall: fit(.034, tall ? .66 : .3, .05, tall ? .46 : .62), tx: 0, ty: .012, tz: 0, cx: side, cy: tall ? .7 : .58 };
  at.map = map;
  road = path([
    [0, first],
    [.3, { az: 12 }],
    // 물러나며 눈높이를 낮추면 그 사이로 의자가 내려앉습니다
    [.78, { az: -4, el: 16, tall: Math.log(.95), tx: .02, ty: .2, tz: 0, cx: tall ? .45 : .62, cy: tall ? .64 : .55 }],
    [1.2, room],
    [1.72, { ...room, az: -11, el: 6, tall: room.tall - (tall ? .1 : .32), ty: .36, cy: tall ? .7 : room.cy }],
    [2.45, { az: -6 }],
    [3, { az: 34, el: 11, tall: Math.log(2.85), tx: 0, ty: .3, cx: tall ? .46 : .56, cy: tall ? .68 : .6 }],
    [3.45, { az: 31, tall: Math.log(2.6) }],
    [4.4, { az: 7, el: 12, tall: Math.log(tall ? .36 : .27), tx: .02, ty: .012, tz: .02, cx: tall ? .5 : .56, cy: tall ? .62 : .58 }],
    [4.66, {}],
    [5.42, talk],
    [6.2, { az: -4 }],
    [6.6, { ...talk, az: 0, el: 9, tall: talk.tall + .1, ty: .1 }],
    [7.3, { az: 5 }],
    [7.85, { az: 0, el: 6, tall: talk.tall - .06, tx: .02, ty: .118, tz: .04 }],
    [8.55, {}],
    [DIVE[0], map],
    [EARTH[0] - .002, { ...map, el: 0 }],
    [9.9, { ...world, tall: Math.log(.026), ty: .008, tz: .049, cx: .5, cy: .5 }],
    [10.8, world],
    [12.25, {}],
    [AWAY[1], sun],
    [14.7, { el: 34 }],
    [15.3, { ...swap, el: 26, tall: swap.tall + .1 }],
    [15.9, swap],
    [16.75, { az: 8, el: 36 }],
    [17.6, { az: 24, el: 34, tall: fit(.1, tall ? .75 : .42, .075, tall ? .32 : .54), tx: SET.x - .002, ty: .002, tz: .012, cx: tall ? .5 : .32, cy: tall ? .66 : .54 }],
    [18.6, { az: 17 }],
  ], first);
  watch.a.length = 0;
}

/** 선일 때: 앞에서 똑바로 본 채 납작해져 있습니다 */
function toLine(o, k, g) {
  if (!k || !g) return o;
  const to = { az: 0, el: 0, tall: Math.log((EDGE.w * at.h) / g.w), tx: EDGE.x, ty: (EDGE.w * g.h) / g.w / 2, tz: 0, cx: g.x / at.w, cy: g.y / at.h };
  return Object.fromEntries(Object.keys(to).map((key) => [key, lerp(o[key], to[key], k)]));
}

const [P, Q, F, X, Y] = Array.from({ length: 5 }, () => new T.Vector3());
/** 3D의 한 자리에 글을 붙입니다 */
function pin(node, p, o, dy = 0) {
  const [px, py] = stage.project(p.x, p.y, p.z);
  o *= smooth(span(py + dy, 56, 90));                      // 위쪽 막대에 닿기 전에 사라집니다
  node.style.opacity = o.toFixed(3);
  if (o > 0) node.style.transform = `translate(${px.toFixed(1)}px, ${(py + dy).toFixed(1)}px) translate(-50%, -50%)`;
}

/** 손에 든 iPhone. 카메라 앞 dist에 매달고, 화면의 (x, y) 자리에 두어 너비가 화면 높이의 k만큼 보이게 합니다. in_은 아래에서 들어온 정도 */
function hold(d, in_, turn) {
  const { view: v, cam } = stage, { w, h } = at;
  const size = at.tall ? .27 : .47, dist = .13, tiny = (size * dist * 2 * tan) / .1566;   // 의자나 바닥에 닿지 않게, 작게 줄여 카메라 바로 앞에 둡니다
  F.set(v.tx - v.x, v.ty - v.y, v.tz - v.z).normalize();
  X.set(-F.z, 0, F.x).normalize();
  Y.crossVectors(X, F);
  const px = (at.tall ? .76 : .87) - .5 - v.sx / w, py = (at.tall ? .79 : .64) + (1 - in_) * .75 - .5 - v.sy / h, wide = dist * 2 * tan;
  P.set(v.x, v.y, v.z).addScaledVector(F, dist).addScaledVector(X, px * wide * (w / h)).addScaledVector(Y, -py * wide);
  d.root.quaternion.copy(cam.quaternion).multiply(TWIST.setFromAxisAngle(UP, -.3 + turn)).multiply(TWIST2.setFromAxisAngle(SIDE, -.12));
  Q.set(0, .0783 * tiny, 0).applyQuaternion(d.root.quaternion);
  d.root.position.copy(P).sub(Q);
  d.root.scale.setScalar(tiny);
}
const [TWIST, TWIST2, UP, SIDE] = [new T.Quaternion(), new T.Quaternion(), new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0)];

const CATCH = [1, 3, 5];                                   // 신호를 받는 iPhone
/** i번째로 지나가는 iPhone의 자리. 화면의 왼쪽에서 오른쪽으로 갑니다 */
function walker(s, i) {
  const u = span(s, ...PASS) * 2.5 - i * .25, x = -.42 + u * .84;
  return { u, x, y: .036 + .004 * Math.sin(u * 19 + i), z: -.1 - .05 * ((i * 2) % 3) };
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
  if (burst >= 0) { burst += dt * 1.5; if (burst > 2.5) burst = -1; }
  const s = at.s = calm ? still(raw / h) : scroll.v / h;
  const open = 1 - smoother(span(cross.in, .08, 1));
  if (!watch.moved([s, open, cross.in, fresh, burst])) return false;
  const { body, cover, coin, keys, seat, floor, waves, mine, crowd, up, down, earth, ring, screens } = kin;

  // 밤에 들어온 내 iPhone. 지나가던 iPhone들이 물러나면 가운데로 나옵니다. 카메라가 이 화면을 겨누므로 자리부터 잡습니다
  const into = smoother(span(s, ...MINE)), hand = s < HAND[3];
  if (!hand) {
    const mid = smoother(span(s, 8.55, DIVE[0]));
    mine.root.position.set(lerp(at.tall ? .085 : .158, 0, mid) + .56 * (1 - into), lerp(.022, .0267, mid), lerp(at.tall ? .1 : .06, .1, mid));
    mine.root.quaternion.setFromAxisAngle(UP, lerp(-.34, 0, mid));
    mine.root.scale.setScalar(1);
  }
  const o = toLine(road(s), open, at.first);
  const dive = smoother(span(s, ...DIVE)) * (s < 10 ? 1 : 0);
  if (s > DIVE[0] && s < EARTH[0]) {                            // 화면에 뜬 열쇠의 자리로 곧장 들어갑니다
    const { o: [x0, y0, z0], w: fw, h: fh } = mine.face;
    Q.set(x0 + PIN[0] * fw, y0 - PIN[1] * fh, z0).applyQuaternion(mine.root.quaternion).add(mine.root.position);
    const k = smooth(span(dive, 0, .5));
    o.tx = lerp(o.tx, Q.x, k); o.ty = lerp(o.ty, Q.y, k); o.tz = lerp(o.tz, Q.z, k); o.cy = lerp(o.cy, .5, k);
    o.tall = lerp(at.map.tall, Math.log(.02), dive);
  }
  const far = Math.exp(o.tall) / (2 * tan);
  at.unit = Math.exp(o.tall) / h;
  const [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: Math.min(.03, far * .15),
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  const v = stage.view;
  stage.aim();
  if (cross.line) cross.show(1 - smooth(span(cross.in, .02, .12)));

  const dark = within(s, ...NIGHT), space = s > EARTH[0] && s < NIGHT[3];
  const sit = smoother(span(s, ...SIT)) * (1 - smoother(span(s, ...RISE)));

  // AirTag와 열쇠. 선일 때는 바닥에서 납작해집니다
  const squash = open && at.first ? lerp(1, (at.first.h / at.first.w) * (EDGE.w / TALL), open) : 1;
  const later = s > EARTH[0], here = later ? ramp(s, 15.2, 15.56) : 1 - ramp(s, 8.6, 8.85), kept = later ? ramp(s, ...BACK) : here;
  const lit = lerp(.92, .42, dark) * lerp(1, .8, sit);
  body.look(here); keys.look(kept);
  for (const p of [body, cover, keys]) { p.scale.y = squash; p.gain.value = lit; }
  keys.position.y = .05 * (1 - smoother(span(s, ...BACK))) * (s > 12 ? 1 : 0);          // 위에서 내려와 AirTag를 뭅니다
  const falls = smoother(span(s, ...FALL)), lid = smoother(span(s, ...LID));
  const free = s > 10;                                      // 배터리와 뚜껑이 AirTag에서 나와 있는 동안
  cover.look(free ? ramp(s, 15.62, 15.98) : here);
  cover.position.y = free ? .03 * (1 - lid) + .0004 * (1 - smooth(span(s, 16.55, 16.8))) : 0;
  cover.rotation.y = free ? 1.15 * (1 - smoother(span(s, 16.3, 16.8))) : 0;
  coin.look(s > AWAY[0] && s < 16.7 ? ramp(s, AWAY[0] + .15, AWAY[1] - .1) : 0);
  coin.gain.value = lerp(.92, .34, dark);
  const stand = 1 - smoother(span(s, 14.95, 15.5));         // 지구가 도는 동안에는 글자가 보이게 고개를 듭니다
  coin.position.y = lerp(lerp(.024, 0, stand), SEAT, falls);
  coin.rotation.x = .62 * stand;

  // 의자
  seat.look(sit > 0 ? smooth(span(sit, .02, .3)) : 0);
  seat.position.y = .55 * (1 - sit) ** 1.5;
  floor.chair.look(lerp(.72, .42, ramp(s, 3.7, 4.4)) * smooth(span(sit, .4, 1)));
  const ground = (1 - open) * lerp(1, .5, dark);
  floor.set.look(.62 * ground * kept * (1 - keys.position.y / .05));
  floor.tag.look(.55 * ground * here * (1 - kept));

  // 손에 든 iPhone. 화살표는 정말로 AirTag가 있는 쪽을 가리킵니다
  const held = slow(s, ...HAND), seek = ramp(s, ...TURN);
  const away = Math.hypot(v.x, v.y - .05, v.z);
  mine.root.visible = held > 0 || (!hand && into > 0 && s < 10);
  if (held > 0) {
    const turn = 1.15 * Math.sin(smooth(span(s, ...WALK)) * Math.PI) - .42 * Math.sin(span(s, 3.7, 4.3) * Math.PI);
    screens.ring(s > RING[0]);
    screens.seek(away, turn);
    hold(mine, held, turn * -.16);
    mine.show(seek > .5 ? screens.find.map : screens.call.map);
    mine.view.uOn.value = Math.abs(seek * 2 - 1);
    mine.fade.value = 1;
    mine.gain.value = .8;
  } else if (mine.root.visible) {
    const got = s > 7.92;
    screens.place(kin.photo, got, 1 - ramp(s, 9.22, 9.52));
    mine.show(screens.map.map);
    mine.fade.value = smooth(span(into, 0, .04)) * (1 - ramp(s, 9.7, 9.86));
    mine.view.uOn.value = into * (1 - ramp(s, 9.7, 9.86));
    mine.gain.value = .5;
  }
  if (mine.root.visible) mine.detail(0);

  // 바닥의 신호
  const W = waves.u, blue = within(s, ...BLUE), loud = within(s, ...RING);
  W.uHue.value.copy(GREEN).lerp(SEA, s > 5 ? 1 : 0);
  W.uRing.value = s > 5 ? blue * .95 : loud * .8;
  W.uWay.value = s > 5 ? (s - BLUE[0]) * .42 : (s - RING[0]) * 2.6;
  W.uGap.value = s > 5 ? .085 : .3;
  W.uReach.value = s > 5 ? .3 : 1.7;
  W.uBurst.value = s < 3 ? burst : -1;
  W.uLine.value = within(s, 2.9, 3.1, 4.25, 4.5) * .95;
  W.uTo.value.set(v.x, v.z).multiplyScalar(.86);
  W.uFlow.value = s * 1.6;
  waves.visible = W.uRing.value > .004 || W.uLine.value > .004 || W.uBurst.value >= 0;

  // 지나가는 사람들의 iPhone. 신호를 받은 셋이 위치를 iCloud로 올려 보냅니다
  const parade = s > PASS[0] && s < 8.75;
  let near = null;
  crowd.forEach((d, i) => {
    const p = walker(s, i), k = parade ? smooth(span(p.u, 0, .16)) * (1 - smooth(span(p.u, .84, 1))) * (1 - ramp(s, 8.45, 8.75)) : 0;
    d.root.visible = k > .004;
    if (!d.root.visible) return;
    d.root.position.set(p.x, p.y, p.z);
    d.root.rotation.y = Math.PI - .34 + p.u * .5;
    d.fade.value = k;
    d.gain.value = .5 + .22 * Math.exp(-((p.x / .1) ** 2));
    d.detail(at.unit / (stage._ratio || 1));
  });
  CATCH.forEach((i, n) => {
    const p = walker(s, i), t = span(p.u, .5, .74), last = 1 - ramp(s, 8.35, 8.6);
    P.set(p.x, p.y + .152, p.z);
    Q.set(lerp(p.x, SKY.x, .4), SKY.y + .012, SKY.z);
    up[n].set(P, Q, F.copy(SKY).setX(SKY.x + (n - 1) * .008), parade ? smooth(t) : 0, last * (1 - smooth(span(p.u, .84, 1))));
    if (parade && p.u > .42 && p.u < .78 && !near) near = p;
  });
  // iCloud에서 내 iPhone으로
  const come = smooth(span(s, 7.55, 7.95));
  P.copy(mine.root.position).add(F.set(0, .158, 0));
  down.set(SKY, Q.set(lerp(SKY.x, P.x, .8), SKY.y + .02, lerp(SKY.z, P.z, .5)), P, hand ? 0 : come, 1 - ramp(s, 8.4, 8.62));

  // 지구
  const globeOn = space ? ramp(s, ...EARTH) * (1 - ramp(s, 14.86, 15.16)) : 0;
  earth.look(globeOn);
  const go = smoother(span(s, ...AWAY)), turns = LAPS * span(s, ...LAP), way = turns * Math.PI * 2;
  if (earth.visible) {
    const r = Math.exp(lerp(Math.log(.05), Math.log(EARTH_R), go));
    earth.scale.setScalar(r);
    earth.position.set(Math.sin(way) * R * go, 0, Math.cos(way) * R * go);
    // 서울이 앞을 보는 데서 시작해 동쪽으로 돕니다
    earth.rotation.set(lerp(.5, .41, go), -Math.atan2(SEOUL.x, SEOUL.z) + -.12 + (s - 10) * .2 + turns * 40, 0);
    const u = earth.u;
    const sun = lerp(2.7, 1.72, span(s, 10.4, 12.3));
    u.uSun.value.set(Math.sin(sun), .25, Math.cos(sun)).normalize();
    if (go > 0) u.uSun.value.lerp(P.copy(earth.position).multiplyScalar(-1).normalize(), smooth(span(go, .4, 1))).normalize();
    u.uWave.value = s > WAVE[0] ? span(s, ...WAVE) * 3.4 * (go > .2 ? 1.2 : 1) : -1;
    u.uEye.value.set(v.x, v.y, v.z);
  }
  ring.look(ramp(s, AWAY[1] - .3, AWAY[1]) * (1 - ramp(s, 14.86, 15.16)));
  ring.u.uTurn.value = turns;

  stage.aim();
  const walk = near ? within(near.u, .42, .5, .7, .78) : 0;
  pin(marks.pass, P.set(near?.x ?? 0, (near?.y ?? 0) - .012, near?.z ?? 0), at.tall ? 0 : walk);
  pin(marks.cloud, SKY, within(s, 6.5, 6.75, 8.38, 8.6));
  P.copy(mine.root.position);
  pin(marks.mine, P.setY(P.y - .012), hand ? 0 : within(s, 7.3, 7.55, 8.4, 8.6));
  pin(marks.year, P.set(0, 0, R), ramp(s, LAP[0] + (LAP[1] - LAP[0]) / LAPS - .02, LAP[0] + (LAP[1] - LAP[0]) / LAPS + .06) * (1 - ramp(s, 14.8, 15)), h * .055);

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (1 - smooth(span(open, 0, .3)));
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  nav.classList.toggle('is-light', dark > .5);
  tint(dark > .5 ? '#000' : '');
  light.style.setProperty('--night', dark.toFixed(3));
  light.style.setProperty('--even', open.toFixed(3));
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다. 찾아가는 장면과 도는 장면은 끝난 모습을 보입니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene === captions[0]) return 0;
  if (scene[0].matches('.finish')) return 18.2;
  return scene[0].matches('.swap') ? 16.3 : scene[0].matches('.relay, .map, .world, .year') ? scene[3] - .02 : scene[0].matches('.seek') ? 3.7 : (scene[2] + scene[3]) / 2;
}

function fallback(e) {
  if (e instanceof Error) console.warn(e);
  stage.onframe = stage.onresize = stage.onrender = null;
  nav.classList.remove('is-light', 'is-away');
  nav.classList.add('nav--flat');
  tint('');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

$('#ring').addEventListener('click', () => { burst = 0; chirp(); stage.wake(); });

/** 밤과 지구의 사진은 페이지가 열린 다음 차례로 받습니다 */
async function rest() {
  const { gl } = stage, { u } = kin.earth;
  for (const [name, use] of [
    ['seoul', (img) => { kin.photo = img; kin.screens.was.place = ''; }],
    ['night', (img) => { u.uNight.value = map(img); }],
    ['day', (img) => { u.uDay.value = map(img); }],
  ]) {
    try { use(await picture(`assets/airtag/${name}.webp`)); fresh++; } catch { /* 글은 그대로 읽을 수 있습니다 */ }
  }
  function map(img) { const t = texture(img, false); t.anisotropy = 8; gl.initTexture(t); return t; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const home = new Family();
  const [parts, seat, , ...shades] = await Promise.all([tag(), chair(), home.load('iphone'), ...['set', 'tag', 'chair'].map((n) => picture(`assets/airtag/shade-${n}.webp`))]);
  const [set, one, under] = shades.map((img) => texture(img, false));
  const floor = { set: shade(set, .16, .025, .012), tag: shade(one, .08), chair: shade(under, 2.2, 0, -.06, -4) };
  seat.position.z = -.06;
  const holder = new T.Group();
  holder.add(seat);
  const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  for (const n of ['i17', 'i17e']) home.of[n].root.visible = false;
  const crowd = Array.from({ length: CROWD }, (_, i) => { const d = home.twin('i17'); d.wear([1, 0, 2, 3, 1, 0, 2][i]); d.view.uOn.value = 0; return d; });
  const mine = home.of.air;
  const [waves, earth, ring, down] = [signal(), globe(blank), orbit(R), thread(0x3ddc6f, 5)];
  const up = CATCH.map(() => thread(0x5c9bff, 4.6));
  for (const t of [...up, down]) t.u.uSize = t.material.uniforms.uSize = size;
  st.scene.add(...Object.values(parts), holder, ...Object.values(floor), waves, home.root, ...crowd.map((d) => d.root), ...up, down, earth, ring);
  home.root.remove(home.of.i17.root, home.of.i17e.root);
  kin = { ...parts, seat, floor, waves, mine, crowd, up, down, earth, ring, screens: new Screens() };
  layout();
  scroll.jump(scrollY);
  // 글꼴이 늦게 오면 화면 속의 글도 다시 그립니다
  document.fonts?.load('700 40px "Noto Sans KR"', '열쇠').then(() => { kin.screens.was = {}; fresh++; }).catch(() => {});
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  stage.onframe = frame;
  rest().then(() => { window.__full = true; });
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);

const tick = (n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) frame(dt); stage.draw(); };
window.__page = { tick, frame, stage, at, scroll, cross, get kin() { return kin; } };
