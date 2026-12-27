/* =====================================================================
   Mac Pro 성능 페이지. 스크롤 한 화면을 1로 셉니다.

     선 → Mac Pro → 케이스 → 28코어 → 그래픽 → 메모리 → 팬 → Pro Display XDR의 8K 영상 → 확장 슬롯 → 다시 선 → mac-pro-wind.html

   3D는 속까지 열리는 Mac Pro 한 대(js/macpro.js)와, 쓰는 장면에 놓이는 Pro Display XDR입니다.
   끝까지 스크롤하면 Mac Pro가 다음 페이지의 첫 선으로 납작해지고, 끝에 닿으면 그 페이지로 넘어갑니다.
   ===================================================================== */
import { T, Stage, Spring, Watch, RAD, clamp, lerp, smooth, smoother, span, reduced } from './stage.js';
import { MacPro, SIZE } from './macpro.js';
import { Streams } from './streams.js';
import { path } from './shots.js';
import { Cross, ahead } from './cross.js';

const $ = (q) => document.querySelector(q);
const all = (q) => [...document.querySelectorAll(q)];
const show = $('#main');
const nav = $('#nav');
const LIFT = [.62, 1.62];                              // 케이스가 올라가는 동안
const DROP = [9.05, 9.75];                             // 다시 내려오는 동안
const CARD = [4.6, 5.2, 6.15, 6.6];                      // 그래픽 모듈이 나왔다 들어가는 동안
const RAM = [6.95, 7.5, 8.1, 8.5];                     // 메모리가 나왔다 들어가는 동안
const SPLIT = [10.35, 10.75];                          // 영상이 두 줄에서 여섯 줄로 늘어나는 동안
const FOLD = [13.15, 13.95];                           // 선으로 납작해지는 동안
const NEXT = $('.ports .btn').href;
const captions = [
  ['.intro', -1, 0, .21, .57],
  ['.case', 1, 1.28, 1.72, 1.98],
  ['.cpu', 2.3, 2.56, 3.75, 4],
  ['.gpu', 4.5, 4.8, 5.9, 6.15],
  ['.memory', 6.9, 7.2, 7.9, 8.15],
  ['.fans', 8.4, 8.6, 9, 9.2],
  ['.use', 9.7, 9.95, 11.2, 11.45],
  ['.ports', 12.05, 12.3, 12.85, 13.1],
  ['.notes', 13.9, 14.1, 15, 15.2],
].map(([q, ...times]) => [$(q), ...times]);
const light = $('.light'), rest = $('.rest');
const stage = new Stage($('#stage'));
stage.fine = 1.4;
const cross = new Cross(stage, { come: 1.4, go: .45 });
const scroll = new Spring(scrollY, 210, 29);
const many = new Spring(2, 70, 17);                    // 화면에 흐르는 영상의 수
const watch = new Watch();
const at = {};
const FOV = 22;
const tan = Math.tan((FOV * RAD) / 2);
let kin = null, road, opened = Infinity, asked = false, picked = null;

/* ---------- 고르는 단추 ---------- */
const press = (list, on) => list.forEach((b) => b.setAttribute('aria-pressed', b === on));
const works = all('.cpu button'), cards = all('.use button');
/* 견주는 막대. 코어마다 한 칸이고, 길이와 숫자가 함께 따라갑니다 */
const rows = all('.bars p').map((el) => {
  const bar = el.querySelector('i'), n = +bar.dataset.cores;
  bar.append(...Array.from({ length: n }, (_, i) => { const u = document.createElement('u'); u.style.setProperty('--at', `${Math.round((i / (n - 1)) * 100)}%`); return u; }));
  return { el, num: el.querySelector('b'), v: new Spring(1, 95, 17) };
});
function compare(b) {
  press(works, b);
  const { now, imac, app } = b.dataset;
  [now, imac, 1].forEach((v, i) => { rows[i].v.to = +v; });
  $('#ratio').textContent = `12코어 이전 Mac Pro보다 28코어 Mac Pro는 ${now}배, 18코어 iMac Pro는 ${imac}배 빠릅니다.`;
  $('#app').textContent = app;
  if (reduced() || !kin) settle();
  stage.wake();
}
/** 스크롤한 만큼 위에서부터 자라납니다 */
function draw(s) {
  rows.forEach(({ el, num, v }, i) => {
    const g = smoother(span(s, 2.34 + i * .1, 2.84 + i * .1));
    el.style.setProperty('--v', v.v.toFixed(3));
    el.style.setProperty('--g', g.toFixed(4));
    num.textContent = i === 2 ? '1배' : `${(v.v * g).toFixed(1)}배`;
  });
}
function settle() { for (const { v } of rows) v.jump(v.to); draw(9); }
works.forEach((b) => b.addEventListener('click', () => compare(b)));
cards.forEach((b, i) => b.addEventListener('click', () => { picked = { many: i ? 6 : 2, from: scrollY }; stage.wake(); }));

compare(works[0]);

const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));

/** 선의 자리. 여는 선이 이미 사라졌으면 잠깐 세워서 잽니다 */
function seam(name) {
  const probe = Object.assign(document.createElement('div'), { className: `seam seam--${name} is-out` });
  probe.style.cssText = 'display: block !important; visibility: hidden';
  show.append(probe);
  const [r, s] = [probe.getBoundingClientRect(), stage.host.getBoundingClientRect()];
  probe.remove();
  return { x: (r.left + r.width / 2 - s.left) / stage.w, y: (r.top + r.height / 2 - s.top) / stage.h, w: r.width, h: r.height };
}

/* 카메라의 길. az 옆으로 돈 각도, el 내려다보는 각도, tall 화면의 세로에 담기는 길이 (m), 보는 곳(tx ty tz)이 놓이는 화면의 자리(cx cy) */
function layout() {
  const { w, h, low } = stage;
  const asp = w / h, tall = w <= h;
  Object.assign(at, { w, h, tall, end: show.offsetHeight - h, first: seam('mac-pro'), last: seam('mac-pro-wind') });
  /** 너비 a와 높이 b (m)를 담습니다 */
  const fit = (a, b) => Math.log(tall ? Math.max(a / (asp * .88), b / .56) : Math.max(a / (asp * .46), b / .74));
  const [left, right, mid] = tall ? [.5, .5, .5] : [.285, .715, .5];
  const cy = tall ? .67 : .52;
  const first = { az: 36, el: 9, tall: fit(.47, .56) - (tall ? 0 : .03), tx: 0, ty: SIZE.h / 2, tz: 0, cx: right, cy: ((tall ? .66 : .53) * low) / h };
  road = path([
    [0, first],
    [.6, { az: 40, cy }],
    [1.5, { az: 46, el: 10, tall: fit(.5, .74), ty: .36 }],
    [1.9, { az: 49 }],
    [2.6, { az: 64, el: 9, tall: fit(.5, .47), tx: .03, ty: .32, tz: .02 }],
    [3.6, { az: 58, el: 11 }],
    [5.2, { az: 47, el: 20, tall: fit(.6, .5), tx: .08, ty: .2, tz: 0 }],
    [6.1, { az: 41, el: 18 }],
    [7.25, { az: -58, el: 15, tall: fit(.48, .47), tx: -.04, ty: .31, tz: .02, cx: left }],
    [8, { az: -50, el: 13 }],
    [8.7, { az: -13, el: 4, tall: fit(.32, .52), tx: .01, ty: .27, tz: .1 }],
    [9.05, { az: -8, el: 4 }],
    [10, { az: 0, el: 5, tall: tall ? Math.log(1.12 / (asp * .94)) : Math.max(Math.log(.6 / .56), Math.log(1.13 / (asp * .8))), tx: tall ? -.4 : -.375, ty: .28, tz: .05, cx: mid, cy: tall ? .64 : .655 }],
    [11.2, { az: 4, el: 5 }],
    [12.25, { az: 152, el: 8, tall: fit(.44, .56), tx: 0, ty: SIZE.h / 2, tz: 0, cx: right, cy }],
    [12.9, { az: 146 }],
  ], first);
  watch.a.length = 0;
}

/** 선이 될 때: 옆면(az 90)이나 앞면(az 0)을 똑바로 보고, 선의 너비에 맞춥니다 */
function toLine(o, k, line, az, wide) {
  if (!k) return o;
  const to = { az, el: 0, tall: Math.log((wide * at.h) / line.w), tx: 0, ty: 0, tz: 0, cx: line.x, cy: line.y };
  const out = {};
  for (const key in to) out[key] = lerp(o[key], to[key], k);
  return out;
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
  const open = 1 - smoother(span(cross.in, .1, 1));
  const fold = Math.max(smoother(span(cross.out, 0, .62)), smoother(span(s, ...FOLD)));
  follow(raw, s);
  // 단추로 고른 것은 다시 스크롤할 때까지 남습니다
  if (picked && Math.abs(scrollY - picked.from) > .06 * h) picked = null;
  many.to = picked ? picked.many : 2 + 4 * smooth(span(s, ...SPLIT));
  if (calm) many.jump(many.to); else many.step(dt);
  for (const { v } of rows) if (calm) v.jump(v.to); else v.step(dt);
  if (!watch.moved([s, open, fold, cross.in, cross.out, many.v, rows[0].v.v, rows[1].v.v])) return false;
  if (s > 2 && s < 4.4 || !at.drawn) { draw(calm ? 9 : s); at.drawn = true; }

  let o = road(s);
  o = toLine(o, open, at.first, 90, SIZE.d);
  o = toLine(o, fold, at.last, 180, SIZE.w);
  const far = Math.exp(o.tall) / (2 * tan);
  const [a, e] = [o.az * RAD, o.el * RAD];
  Object.assign(stage.view, {
    tx: o.tx, ty: o.ty, tz: o.tz, near: .05,
    x: o.tx + far * Math.sin(a) * Math.cos(e), y: o.ty + far * Math.sin(e), z: o.tz + far * Math.cos(a) * Math.cos(e),
    sx: (o.cx - .5) * w, sy: (o.cy - .5) * h,
  });
  if (cross.line) cross.show(cross.out > 0 ? smooth(span(cross.out, .5, .72)) : 1 - smooth(span(cross.in, .02, .13)));
  stage.canvas.style.opacity = 1 - Math.max(ramp(cross.out, .66, .92), ramp(fold, .9, 1));

  const { pro, film, lamp, floor } = kin;
  const line = Math.max(open, fold);
  const thin = (line === fold ? at.last : at.first);
  pro.root.scale.y = lerp(1, (thin.h * Math.exp(o.tall)) / h / SIZE.h, line);
  const up = smoother(span(s, ...LIFT)) * (1 - smoother(span(s, ...DROP)));
  pro.lift(up * 1.25);
  pro.spin(s * 640);
  const card = within(s, ...CARD);
  pro.part['card-a'].position.x = card * .15;
  pro.bare('card-a', card * 1.6);
  const ram = within(s, ...RAM), off = smooth(span(ram, 0, .5));
  for (const [n, y] of [['cover-a', .02], ['cover-b', -.02]]) {
    pro.part[n].position.set(-.16 * off, y * off, 0);
    pro.part[n].visible = off < .995;
    pro.bare(n, off * 2);
  }
  pro.slide(span(ram, .25, 1));

  const desk = within(s, 9.3, 9.95, 11.3, 11.75);
  const { xdr } = pro;
  xdr.root.visible = desk > 0;
  xdr.fade.value = desk;
  xdr.root.position.set(-.56 - .14 * (1 - desk), 0, -.02);
  xdr.root.rotation.y = 5 * RAD;
  if (desk) film.draw(stage.gl, many.v, s * 3.4);
  floor.lay(1 - line, desk, xdr.root.position.x);
  // 카메라의 왼쪽 위에서 따라다니는 빛. 검은 부품의 모서리가 어느 쪽에서나 드러납니다
  const [la, le] = [a - 38 * RAD, 46 * RAD];
  lamp.position.set(Math.sin(la) * Math.cos(le), Math.sin(le), Math.cos(la) * Math.cos(le));
  const back = within(s, 11.5, 12.2, 13.1, 13.5);
  lamp.intensity = 2.4 * Math.max(up, back) * (1 - line);
  pro.dim.value = Math.max(pro.dim.value, back);         // 뒤에서 보면 단자가 달린 자리가 열려 있습니다

  for (const [node, ...times] of captions) {
    const opacity = within(s, ...times) * (s > 13.5 ? 1 : 1 - smooth(line * 2.4));   // 본체가 다 일어선 다음에 글이 나옵니다
    node.style.opacity = opacity.toFixed(3);
    node.inert = opacity < .02;
  }
  const six = many.to > 4;
  if (at.six !== six) { at.six = six; press(cards, cards[+six]); $('#many').textContent = `8K 영상 ${six ? '여섯' : '두'} 줄`; }
  rest.style.opacity = ramp(fold, .86, 1).toFixed(3);
  light.style.setProperty('--even', line.toFixed(3));
  return true;
}

// 동작 줄이기에서는 장면마다의 정지 구도로 바로 건너갑니다
function still(s) {
  const scene = captions.find(([, , , end, leave]) => s < (end + leave) / 2) ?? captions.at(-1);
  if (scene[0] === captions[0][0]) return 0;
  return scene[0].matches('.use') ? clamp(s, scene[2], scene[3]) : (scene[2] + scene[3]) / 2;
}

/** 끝에 닿으면 다음 페이지로 넘어갑니다. 뒤로 가기나 새로 고침으로 끝에서 열렸으면 앞 장면으로 물러나 둡니다 */
function follow(raw, s) {
  if (s > 11 && !asked) { asked = true; ahead(NEXT); }
  if (raw < at.end - 4 || cross.way > 0) return;
  if (performance.now() - opened < 900) rewind();
  else if (reduced() || s * at.h > at.end - .03 * at.h) {
    if (reduced()) location.href = NEXT;
    else cross.leave({ dataset: { cross: 'mac-pro-wind' }, href: NEXT });
  }
}
function rewind() {
  scrollTo({ top: 12.5 * at.h, behavior: 'instant' });
  scroll.jump(scrollY);
}
addEventListener('pageshow', (e) => { if (e.persisted && kin) { opened = performance.now(); rewind(); stage.wake(); } });

/** 바닥에 드리운 그림자. 네모난 바닥의 가장자리에서 멀어질수록 옅어집니다 */
function shade() {
  const u = { uDark: { value: 1 }, uDesk: { value: 0 }, uAt: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uDark, uDesk, uAt;
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); return exp(-max(d + r, 0.) / r * 1.6) ; }
      void main() {
        float a = .34 * box(vP, vec2(.1, .215), .035) + .12 * box(vP, vec2(.1, .215), .13);
        a = max(a, uDesk * (.3 * box(vP - vec2(uAt, .02), vec2(.09, .118), .02) + .1 * box(vP - vec2(uAt, .02), vec2(.2, .1), .12)));
        gl_FragColor = vec4(.06, .07, .12, a * uDark);
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(3, 2.4), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -2;
  mesh.lay = (dark, desk, x) => { u.uDark.value = dark; u.uDesk.value = desk; u.uAt.value = x; mesh.visible = dark > 0; };
  return mesh;
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.add('nav--flat');
  show.className = 'flat';
  show.querySelectorAll('.seam').forEach((n) => n.remove());
  stage.host.hidden = true;
  $('#many').textContent = '8K 영상 여섯 줄';
  kin = null;
  settle();
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) layout(); };
stage.start(async (st) => {
  const [pro, film] = await Promise.all([new MacPro().load(), new Streams().load()]);
  const lamp = new T.DirectionalLight(0xffffff, 0), floor = shade();
  st.scene.add(pro.root, pro.xdr.root, floor, lamp);
  film.draw(st.gl, 2, 0);
  pro.xdr.show(film.map);
  kin = { pro, film, lamp, floor };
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
