/* iPhone 17e. 한 화면을 1로 센다. 카메라는 기기 중심과 렌즈 중심을 오가고,
   제품을 돌리면서 보인 뒷면에 MagSafe가 붙는다. */
import { T, Stage, RAD, Spring, Watch, picture, smooth, span, lerp, reduced } from './stage.js';
import { Family } from './family.js';
import { Cross } from './cross.js';
import { tint } from './site.js';
import { path } from './shots.js';
import { chip } from './basic-chip.js';
import { board } from './e-board.js';
import { phone } from './e-phone.js';
import { choices, setZoom } from './17e-controls.js';

const $ = selector => document.querySelector(selector);
const show = $('#main'), nav = $('#nav'), sources = $('.sources');
const shade = $('.shade'), wash = $('.blush'), night = $('.night');
const stage = new Stage($('#stage'));
const cross = new Cross(stage, { come: 1.28, go: .84 });
const watch = new Watch(), scroll = new Spring(scrollY, 230, 31);
stage.view.z = 1 / (2 * Math.tan(11 * RAD));
stage.fine = 1.32;
const ramp = (s, a, b) => smooth(span(s, a, b));
const within = (s, a, b, c, d) => ramp(s, a, b) * (1 - ramp(s, c, d));
const at = {};
let kin, shot;

const scenes = [
  ['.hero', -1, 0, .34, .67, 0],
  ['.silicon', 1.27, 1.54, 2.03, 2.26, 1.74],
  ['.upgrade', 2.26, 2.53, 3.18, 3.44, 2.9],
  ['.lens', 3.95, 4.13, 4.52, 4.82, 4.32],
  ['.zoom', 5.02, 5.33, 6.29, 6.56, 5.54],
  ['.storage', 6.94, 7.23, 7.96, 8.22, 7.52],
  ['.magnet', 8.83, 9.14, 9.72, 9.98, 9.5],
  ['.battery', 10.3, 10.55, 11.28, 11.55, 10.95],
  ['.end', 12.08, 12.47, 14, 15, 13.1],
].map(([selector, a, b, c, d, still], index) => {
  const el = $(selector);
  el.inert = index > 0;
  return { el, a, b, c, d, still };
});

const colors = [[247,216,220],[225,226,239],[209,203,224]];
const weights = [1, 0, 0].map(v => new Spring(v, 96, 20));
const storage = new Spring(0, 100, 20), focus = new Spring(0, 98, 20);
choices.wake = () => stage.wake();

function layout() {
  const { w, h, low } = stage;
  const aspect = w / h, tall = aspect <= 1, short = tall && h <= 694;
  const fit = (x,y) => Math.min(x * aspect, y);
  Object.assign(at, { w, h, tall, aspect });
  const hero = { x: tall ? .641 : .791, y: tall ? .681 * low/h : .532, pitch: -5, yaw: -13, roll: -7,
    size: tall ? fit(.881,.468 * low/h) : fit(.557,.754), lens: 0, offset: 0 };
  const left = tall ? .5 : .262;
  const right = tall ? .5 : .705;
  const captionY = short ? .701 : .662;
  const center = tall ? captionY : .526;
  const single = tall ? fit(1.13, short ? .422 : .484) : fit(.81,.801);
  const silicon = { x: left, y: center, size: .64, pitch: 0, yaw: -174, roll: 9, offset: -1.3 };
  shot = path([
    [0, hero],
    [.4, { pitch: -2, yaw: -3, roll: -4 }],
    [.81, { x: .52, y: .53, yaw: -97, roll: 3, size: fit(1.45,1.62) }],
    [1.07, { x: tall ? .5 : .357, y: center, yaw: -159, size: fit(1.8,1.24), offset: -.2 }],
    [1.22, { offset: -.32 }],
    [1.48, silicon],
    [3.25, silicon],
    [3.59, { offset: -.19 }],
    [3.74, { x: right, y: tall ? .66 : .47, size: 1, pitch: 8, yaw: -184, roll: 18, lens: .32, offset: -.08 }],
    [4.12, { y: tall ? .62 : .411, size: tall ? fit(2.6,1.95) : fit(1.48,2.56), pitch: -11, yaw: -193, roll: 13, lens: 1, offset: 0 }],
    [4.53, { pitch: -4, yaw: -169, roll: 7 }],
    [4.98, { y: center, size: single, pitch: -9, yaw: -81, roll: -13, lens: 0 }],
    [5.39, { pitch: 3, yaw: 8, roll: -5, size: single * 1.02 }],
    [6.35, { pitch: -2, yaw: -6, roll: 4, size: single }],
    [6.74, { x: .5, y: .525, pitch: -13, yaw: -29, roll: 9, size: fit(.796,.775) }],
    [7.21, { x: left, y: tall ? captionY+.014 : .545, size: tall ? fit(.575,.437) : fit(.302,.629), pitch: 1, yaw: -5, roll: 2 }],
    [7.96, { pitch: -1, yaw: 5, roll: -2 }],
    [8.48, { x: .5, y: .54, size: single*.87, pitch: -9, yaw: 105, roll: -7 }],
    [8.87, { x: right, y: center, pitch: 4, yaw: 145, roll: -6, size: single*.91 }],
    [9.35, { pitch: 5, yaw: 159, roll: -9, size: single*.99 }],
    [9.8, { pitch: -4, yaw: 193, roll: 5 }],
    [10.16,{ pitch: -6, yaw: 276, roll: 9, size: single*.95 }],
    [10.58,{ pitch: -7, yaw: 369, roll: 5, size: single }],
    [11.35,{ pitch: 1, yaw: 346, roll: -6 }],
    [11.88,{ pitch: -6, yaw: 309, roll: -13, size: single*.85 }],
    [12.53,{ ...hero, y: tall && !short ? .647 : hero.y, size: short ? hero.size*.9 : hero.size, yaw: 347 }],
  ], hero);
  cross.measure();
  watch.a.length = 0;
  stage.wake();
}

const lens = new T.Vector3(.022425 / .1471, .133725 / .1471 - .5, -.00472 / .1471);
function place(s, tone) {
  const { w, h, aspect, tall } = at;
  const { handset, processor, key } = kin;
  const { root, rear } = handset;
  const p = shot(s);
  const seam = 1 - smooth(cross.in) + smooth(cross.out);
  if (seam && cross.goal) {
    const line = cross.goal;
    p.size = lerp(p.size, line.w / (w * .492) * aspect, seam);
    p.x = lerp(p.x, line.x / w, seam);
    p.y = lerp(p.y, line.y / h, seam);
    p.pitch = lerp(p.pitch, -90, seam);
    p.yaw = lerp(p.yaw, cross.out ? 360 : 0, seam);
    p.roll *= 1 - seam;
    cross.show(ramp(seam,.93,1));
  }
  const active = within(s,.87,1.45,3.27,3.88);
  const pair = (1-ramp(s,.31,.78) + ramp(s,11.77,12.48)) * ramp(1-seam,.28,1);
  const turn = 1 - tone.reduce((sum,w) => sum + w*w,0);
  stage.view.sx = (p.x-.5)*w;
  stage.view.sy = (p.y-.5)*h;
  stage.canvas.style.opacity = 1-ramp(seam,.92,1);
  root.visible = active < 1;
  root.rotation.set(p.pitch*RAD, p.yaw*RAD + .23*turn, p.roll*RAD, 'YXZ');
  root.scale.setScalar(p.size);
  root.position.copy(lens).multiplyScalar(-p.lens*p.size).applyQuaternion(root.quaternion);
  root.position.y += p.offset;
  root.position.z -= active*.84;
  rear.visible = pair > .001;
  if (rear.visible) {
    rear.rotation.set(.05, Math.PI+.185-turn*.29, .118*pair, 'YXZ');
    rear.scale.setScalar(p.size*pair*1.045);
    rear.position.set(-.412*pair*p.size,.022*p.size,-.32*p.size);
  }
  processor.visible = active > 0;
  if (processor.visible) {
    const length = Math.min(aspect*(tall ? .605 : .335), tall ? .32 : .522);
    processor.scale.setScalar(length * active);
    processor.rotation.set((s-2.44)*.39, (s-2.16)*.4, (s-2.48)*.27);
    processor.position.set(0,.06*(1-active),.12);
  }
  key.position.set(-2 + 1.7*Math.sin(s), 3, 2.2);
  const dark = within(s,.72,1.36,3.38,3.94);
  night.style.opacity = dark;
  const rgb = [0,1,2].map(k => Math.round(tone.reduce((acc,val,i)=>acc+colors[i][k]*val,0)));
  wash.style.setProperty('--wash', 'rgb('+rgb.join(' ')+')');
  wash.style.opacity = Math.max(1-ramp(s,.68,1.24),within(s,4.31,5.21,8.1,8.82)*.69,ramp(s,11.61,12.51))*(1-cross.out);
  shade.style.opacity = (1-seam)*Math.max(pair,within(s,4.91,5.29,8.17,8.64)*.78);
  const breadth = p.size * (.84 + pair*.53 + within(s,6.54,7.21,8.03,8.53)*.68);
  shade.style.width = breadth*h+'px';
  shade.style.height = p.size*.101*h+'px';
  shade.style.transform = `translate(${p.x*w-(breadth*.5+pair*p.size*.19)*h}px,${(p.y+.502*p.size)*h}px)`;
  nav.classList.toggle('is-light',dark>.55);
  nav.classList.toggle('is-away',s>.64 && s<1.25 || s>3.44 && s<4.01 || s>4.58 && s<5.18);
  sources.classList.toggle('light-ink',dark>.55);
  sources.hidden = !(s<.5 || s>1.45 && s<3.38 || s>7.1 && s<8.13 || s>10.6 && s<11.48 || s>12.34);
  tint(dark>.55 ? '#100b13' : s>3.8 && s<11.6 ? '#edeef2' : '');
}

function frame(dt) {
  const quiet = reduced();
  const y = Math.max(0, scrollY);
  if (quiet || Math.abs(y - scroll.v) > at.h*2.5) scroll.jump(y);
  scroll.to = y;
  let s = Math.min(13.1,scroll.step(dt)/at.h);
  if (quiet) s = (scenes.find(({ c,d }) => s < (c+d)/2) || scenes.at(-1)).still;
  if (s > .09 && cross.in < 1) cross.settle();
  cross.step(dt);
  if (s < 4.96 || s > 6.66) choices.zoom = undefined;
  weights.forEach((p,i) => { p.to = +(i === choices.color); });
  storage.to = choices.storage;
  focus.to = choices.zoom ?? ramp(s,5.64,6.11);
  const step = p => quiet ? p.jump(p.to).v : p.step(dt);
  const tones = weights.map(step);
  const zoom = step(focus), room = step(storage);
  if (!watch.moved([s, zoom, room, cross.in, cross.out],tones)) return false;
  at.s = s;
  setZoom(+(focus.to >= .5));
  kin.handset.update(s,tones,zoom,room);
  place(s,tones);
  for (const { el, a,b,c,d } of scenes) {
    const opacity = within(s,a,b,c,d);
    el.style.opacity = opacity;
    el.inert = opacity < .005;
  }
  return true;
}

function fallback(e) {
  if (e instanceof Error) console.warn(e);
  stage.onframe = stage.onresize = null;
  nav.classList.remove('is-light','is-away');
  tint('');
  show.classList.replace('show','flat');
  sources.classList.remove('light-ink');
  sources.hidden = false;
  for (const { el } of scenes) { el.inert = false; el.style.opacity = ''; }
}

stage.host.addEventListener('stage-lost',fallback,{ once:true });
stage.onresize = () => { if (kin) { layout(); frame(.001); } };
stage.start(async st => {
  const family = new Family();
  const names = ['pink','white','black','shades','party','mask','beanie','portrait'];
  const [images, icon] = await Promise.all([
    Promise.all(names.map(async name => [name,await picture('assets/17e/'+name+'.webp')])),
    picture('assets/17e/a19.png'), family.load('iphone'),
  ]);
  const handset = phone(family.of.i17e, Object.fromEntries(images));
  const processor = chip(icon);
  processor.add(board());
  const key = new T.DirectionalLight(0xfffaf8,.92);
  st.scene.add(handset.root, handset.rear, processor, key);
  kin = { handset, processor, key };
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(() => {
  cross.start();
  watch.a.length = 0;
  let last = performance.now();
  stage.onframe = dt => {
    const now = performance.now();
    const t = Math.min(.21, Math.max(dt, (now-last)/1000));
    last = now;
    return frame(t);
  };
  document.documentElement.dataset.ready = '';
  window.__ready = true;
}).catch(fallback);
function tick(n = 60, dt = 1/60) { for (let i=0; i<n; i++) frame(dt); stage.draw(); }
window.__page = { stage, tick, scroll, cross, at, frame, get kin() { return kin; } };
