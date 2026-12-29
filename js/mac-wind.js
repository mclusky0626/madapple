/* 바로 가기에서는 Mac Pro의 바람길만 단독으로 볼 수 있다. */
import { Stage, Spring, Watch, clamp, reduced } from './stage.js';
import { MacPro } from './macpro.js';
import { airflow } from './airflow.js';
import { Cross } from './cross.js';

const $ = (q) => document.querySelector(q);
const show = $('#main');
const nav = $('#nav');
const stage = new Stage($('#stage'));
stage.fine = 1.3;
const cross = new Cross(stage, { come: 1.2, go: 1 });
const scroll = new Spring(scrollY, 150, 25);
const watch = new Watch();
const at = {};
let kin;

function layout() {
  const { w, h } = stage;
  const line = Object.assign(document.createElement('div'), { className: 'seam seam--mac-pro-wind is-out' });
  line.style.visibility = 'hidden';
  show.append(line);
  const r = line.getBoundingClientRect();
  line.remove();
  Object.assign(at, { w, h, tall: w <= h, end: show.offsetHeight - h });
  kin.layout({ w: r.width, y: (r.top + r.height / 2 - stage.host.getBoundingClientRect().top) / h });
  watch.a.length = 0;
}

function frame(dt) {
  const { h } = stage;
  const raw = clamp(scrollY, 0, at.end);
  const calm = reduced();
  scroll.to = raw;
  if (calm || Math.abs(raw - scroll.v) > 2.5 * h) scroll.jump(raw);
  else scroll.step(dt);
  if (raw > h * .1 && cross.in < 1) cross.settle();
  cross.step(dt);
  const s = at.s = calm ? kin.still(raw / h) : scroll.v / h;
  if (!watch.moved([s, cross.in, cross.out])) return false;

  return kin.render(s);
}

function fallback(e) {
  if (e instanceof Error) console.error(e);
  nav.classList.remove('is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat is-dark';
  show.querySelector('.seam')?.remove();
  stage.host.hidden = true;
  for (const node of show.querySelectorAll('.airflow section')) { node.inert = false; node.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost', fallback, { once: true });
stage.onresize = () => { if (kin) { layout(); cross.measure(); } };
stage.start(async (st) => {
  const pro = await new MacPro().load();
  st.scene.add(pro.root);
  kin = { pro, ...airflow(st, pro, cross) };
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
