import './product.js';
import { Cross } from './cross.js';
import { Stage, RAD, course, span, smooth, reduced, Spring, Watch } from './stage.js';
import { headset } from './vision-headset.js';
import { board } from './vision-board.js';
import { visionView } from './vision-view.js';
import { workspace } from './vision-apps.js';

const main = document.querySelector('#main');
const host = document.querySelector('#stage');
const nav = document.querySelector('#nav');
const stage = new Stage(host, { fov: 20 });
stage.fine = 1.3;
const cross = new Cross(stage, { come: 1.08 });
if (!document.referrer.startsWith(new URL('./', location).href) || scrollY > 40) cross.settle();
main.toggleAttribute('data-arrival', cross.in < 1);

const scroll = new Spring(scrollY, 330, 36);
const watch = new Watch();
const captions = Array.from(document.querySelectorAll('.words section'));
const ranges = [
  [-1, 0, .18, .67], [.88, 1.32, 1.91, 2.16],
  [3.02, 3.28, 3.78, 4.04], [4.04, 4.3, 4.81, 5.12],
  [5.89, 6.23, 6.66, 6.96], [7.97, 8.17, 8.39, 8.61], [11.11, 11.37, 11.68, 11.96], [13.52, 13.91, 15, 16]
];
const stops = [0, 1.65, 3.52, 4.56, 6.46, 8.28, 8.84, 9.55, 11.5, 14];
const ease = (s, a, b) => smooth(span(s, a, b));
let model, parts, shots, environment, apps, touch, lastScene = 0, lastProgress = 0;

// 홈과 창을 조작할 수 있도록 각각 한 화면을 더 쓴다. 광학계와 풍경으로 넘어가는 속도는 유지한다.
function story(progress, quiet) {
  if (quiet) return stops[Math.round(progress * (stops.length - 1))];
  const t = progress * 16;
  return t - span(t, 8.68, 9.92) - span(t, 10.5, 12);
}
const lookX = new Spring(), lookY = new Spring();
function glance(event) {
  if (event.pointerType === 'touch' || apps?.dragging) return;
  lookX.to = event.clientX / stage.w * 2 - 1;
  lookY.to = 1 - event.clientY / stage.h * 2;
}
main.addEventListener('pointermove', glance);
// 창이 없는 자리에서 옆으로 쓸어 시선을 바꾼다. 세로 스크롤은 브라우저에 맡긴다.
main.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch' || event.target.closest('.floating, .home-view, .home-key') || lastScene < 7.92 || lastScene > 12) return;
  touch = { id: event.pointerId, x: event.clientX, start: lookX.to };
});
main.addEventListener('pointermove', event => {
  if (touch?.id !== event.pointerId) return;
  lookX.to = Math.max(-1, Math.min(1, touch.start + (touch.x - event.clientX) * 3 / stage.w));
});
for (const type of ['pointerup', 'pointercancel']) main.addEventListener(type, () => { touch = null; });
main.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') lookX.to = lookY.to = 0; });

function compose() {
  const ratio = stage.w / stage.low;
  const tall = ratio <= 1;
  const low = stage.low < 520;
  const side = tall ? .5 : .267;
  // 각도 세 축, 초점을 지나는 가로 폭(m), 초점의 좌표(m), 화면에서 초점이 놓이는 비율.
  const wide = (width, height) => Math.max(width, height * ratio);
  shots = [
    [0, -27, -3, -5, wide(.249, low ? .311 : .25), .004, .011, .038, .5, tall ? .577 : low ? .694 : .653],
    [.72, -49, 8, -10, wide(.284, .21), .02, .014, .026, tall ? .5 : .42, .55],
    [1.38, -83, 21, -13, tall ? .248 : wide(.40, .204), .034, .027, -.021, side, tall ? .68 : .51],
    [1.92, -99, 26, -10, tall ? .205 : wide(.37, .19), .04, .03, -.047, side, tall ? .68 : .51],
    [2.45, -64, 16, -9, wide(.371, .21), 0, 0, .128, .50, .52],
    [2.82, -29, 4, -5, wide(.265, .182), 0, .013, .133, .5, .44],
    [3.3, 6, -3, -3, wide(.074, .085), -.011, .018, .13, .5, .355],
    [3.71, 12, -6, -3, wide(.051, .055), -.017, .018, .13, .5, .342],
    [4.04, 0, -4, 0, wide(.089, .07), 0, .018, .13, .5, .345],
    [4.37, -10, -5, 3, wide(.051, .055), .017, .018, .13, .5, .342],
    [4.75, -15, -6, 4, wide(.057, .063), .017, .018, .13, .5, .355],
    [5.22, -48, 7, 9, wide(.278, .166), 0, 0, .127, .5, .5],
    [5.61, -113, 11, 7, wide(.246, .16), 0, 0, .088, .5, .54],
    [6.23, -173, 0, 2, wide(.217, .182), 0, -.004, .072, .5, tall ? .60 : .65],
    [6.78, -180, 0, 0, wide(.179, .16), 0, -.005, .072, .5, tall ? .60 : .657],
    [7.08, -180, 0, 0, wide(.127, .083), .022, -.01, .076, .5, .51],
    [7.45, -180, 0, 0, wide(.055, .043), .034, -.012, .078, .5, .5],
    [7.92, -180, 0, 0, Math.min(.024, ratio * .019), .034, -.012, .078, .5, .5],
    [12, -180, 0, 0, Math.min(.024, ratio * .019), .034, -.012, .078, .5, .5],
    [12.47, -180, 0, 0, wide(.055, .044), .034, -.012, .078, .5, .5],
    [12.93, -184, 0, 2, wide(.217, .146), 0, -.006, .072, .5, .5],
    [13.29, -267, 15, -11, wide(.307, .212), 0, .013, .024, .5, .45],
    [14, -338, -5, 3, wide(.265, low ? .287 : .271), 0, .009, .055, .5, tall ? .397 : .345]
  ];
}

function pose(s) {
  const [yaw, pitch, roll, width, x, y, z, sx, sy] = course(shots, s, [4]);
  const { root, layers } = model;
  root.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'ZXY');
  root.position.set(-x, -y, -z).applyQuaternion(root.quaternion);
  // 옆모습에서 밴드를 먼저 빼야 뒤에서 다가갈 때 광학계가 가려지지 않는다.
  const gap = ease(s, 1.99, 2.65) * (1 - ease(s, 13.12, 13.61));
  layers.knit.position.z = -.57 * gap;
  layers.arm.position.z = -.43 * gap * gap;
  layers.arm.visible = layers.knit.visible = gap < 1;
  // 옆으로 벌어진 유리와 패널이 시야를 벗어나면 그 안의 회로로 다가간다.
  const open = ease(s, 2.04, 2.5) * (1 - ease(s, 5.21, 5.63));
  const above = ease(s, 2.51, 3.02) * (1 - ease(s, 5.02, 5.35));
  const front = open * (1 - .68 * above);
  layers.visor.position.set(0, .215 * above, .127 * front);
  layers.rim.position.copy(layers.visor.position);
  layers.panel.position.set(0, .15 * above, .066 * front);
  layers.visor.visible = layers.panel.visible = layers.rim.visible = above < 1;
  layers.seal.position.z = -.041 * open;
  parts.mesh.position.z = .012 * open;
  parts.mesh.visible = open > .02;
  parts.focus.value = ease(s, 3.72, 4.37);
  stage.view.z = width * stage.h / stage.w / (2 * Math.tan(stage.view.fov * RAD / 2));
  stage.view.sx = (sx - .5) * stage.w;
  stage.view.sy = sy * stage.low - stage.h / 2;
  stage.view.near = .001;
}

function frame(dt) {
  const quiet = reduced();
  if (quiet || Math.abs(scrollY - scroll.v) > 1.25 * stage.h) scroll.jump(scrollY);
  scroll.to = scrollY;
  const pos = scroll.step(dt);
  const progress = span(pos, 0, main.offsetHeight - stage.h);
  lastProgress = progress;
  const s = story(progress, quiet);
  lastScene = s;
  if ((quiet || s > .05) && cross.in < 1) cross.settle();
  cross.step(dt);
  const tilt = quiet ? 0 : ease(s, 7.27, 8.59) * (1 - ease(s, 11.88, 12.64));
  const x = tilt * lookX.step(dt), y = tilt * lookY.step(dt);
  apps.step(dt);
  if (!watch.moved([s, stage.w, stage.h, x, y, +quiet, apps.revision, cross.in])) return false;
  if (cross.in < 1 && cross.goal) {
    const closed = 1 - ease(cross.in, .03, .91);
    const y = cross.goal.y;
    stage.canvas.style.clipPath = 'inset(' + y * closed + 'px 0 ' + (stage.h - y) * closed + 'px)';
    cross.show(1 - ease(cross.in, .02, .29));
  } else {
    stage.canvas.style.clipPath = '';
    main.removeAttribute('data-arrival');
  }
  const immersion = apps.show(s, x, y);
  model.root.visible = !environment.show(s, x, y, immersion);
  if (model.root.visible) pose(s);
  host.style.setProperty('--shade', ease(s, 2.88, 3.28) * (1 - ease(s, 4.81, 5.16)));
  captions.forEach((el, i) => {
    const [a, b, c, d] = ranges[i];
    const opacity = ease(s, a, b) * (1 - ease(s, c, d));
    el.style.opacity = i === 0 ? opacity * ease(cross.in, .23, .79) : opacity;
    el.inert = opacity < .5;
  });
  nav.classList.toggle('is-away', s > .45 && s < 13.73);
}

function read() {
  stage.onframe = () => false;
  cross.settle();
  main.className = 'flat is-dark';
  nav.classList.remove('is-away');
  for (const el of captions) {
    el.inert = false;
    el.style.removeProperty('opacity');
  }
}

host.addEventListener('stage-lost', read);
stage.start(async () => {
  const view = visionView(stage);
  [model, parts, environment] = await Promise.all([headset(view), board(), view]);
  apps = workspace(stage, environment);
  model.root.add(parts.mesh);
  stage.scene.add(model.root);
  stage.scene.environmentIntensity = .36;
  let viewport = 0;
  stage.onresize = () => {
    if (viewport && viewport !== stage.h && stage.ready) {
      scrollTo(0, lastProgress * (main.offsetHeight - stage.h));
    }
    viewport = stage.h;
    compose();
    cross.measure();
    apps.layout();
    scroll.jump(scrollY);
    frame(0);
  };
  stage.onresize();
}).then(() => {
  cross.start();
  stage.onframe = frame;
  window.__page = { stage, scroll, model, cross, tick(n = 60) {
    for (let i = 0; i < n; i++) frame(1 / 60);
    stage.draw();
  }};
  window.__ready = true;
}).catch(read);
