import './product.js';
import { Stage, RAD, course, span, smooth, reduced, Spring, Watch } from './stage.js';
import { headset } from './vision-headset.js';

const main = document.querySelector('#main');
const host = document.querySelector('#stage');
const nav = document.querySelector('#nav');
const stage = new Stage(host, { fov: 20 });
stage.fine = 1.3;

const scroll = new Spring(scrollY, 330, 36);
const watch = new Watch();
const captions = Array.from(document.querySelectorAll('.words section'));
const ranges = [[-1, 0, .18, .67], [.88, 1.32, 1.91, 2.16], [2.79, 3.14, 3.54, 3.85], [4.52, 4.91, 6, 7]];
const stops = [0, 1.65, 3.35, 5];
const ease = (s, a, b) => smooth(span(s, a, b));
let model, shots;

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
    [2.43, -125, 18, -5, wide(.309, .211), .016, .012, .03, tall ? .5 : .41, .54],
    [3.12, -173, 0, 2, wide(.217, .182), 0, -.004, .072, .5, tall ? .60 : .65],
    [3.69, -180, 0, 0, wide(.179, .16), 0, -.005, .072, .5, tall ? .60 : .657],
    [4.19, -269, 18, -12, wide(.32, .224), 0, .01, .032, .5, .48],
    [5, -338, -5, 3, wide(.265, low ? .287 : .271), 0, .009, .055, .5, tall ? .397 : .345]
  ];
}

function pose(s) {
  const [yaw, pitch, roll, width, x, y, z, sx, sy] = course(shots, s, [4]);
  const { root, layers } = model;
  root.rotation.set(pitch * RAD, yaw * RAD, roll * RAD, 'ZXY');
  root.position.set(-x, -y, -z).applyQuaternion(root.quaternion);
  // 옆모습에서 밴드를 먼저 빼야 뒤에서 다가갈 때 광학계가 가려지지 않는다.
  const gap = ease(s, 1.99, 2.65) * (1 - ease(s, 4.03, 4.52));
  layers.knit.position.z = -.57 * gap;
  layers.arm.position.z = -.43 * gap * gap;
  layers.arm.visible = layers.knit.visible = gap < 1;
  stage.view.z = width * stage.h / stage.w / (2 * Math.tan(stage.view.fov * RAD / 2));
  stage.view.sx = (sx - .5) * stage.w;
  stage.view.sy = sy * stage.low - stage.h / 2;
  stage.view.near = .001;
}

function frame(dt) {
  const quiet = reduced();
  if (quiet || Math.abs(scrollY - scroll.v) > 1.25 * stage.h) scroll.jump(scrollY);
  scroll.to = scrollY;
  const progress = span(scroll.step(dt), 0, main.offsetHeight - stage.h);
  const s = quiet ? stops[Math.round(progress * (stops.length - 1))] : progress * 5;
  if (!watch.moved([s, stage.w, stage.h, +quiet])) return false;
  pose(s);
  captions.forEach((el, i) => {
    const [a, b, c, d] = ranges[i];
    const opacity = ease(s, a, b) * (1 - ease(s, c, d));
    el.style.opacity = opacity;
    el.inert = opacity < .5;
  });
  nav.classList.toggle('is-away', s > .45 && s < 4.73);
}

function read() {
  stage.onframe = () => false;
  main.className = 'flat is-dark';
  nav.classList.remove('is-away');
  for (const el of captions) {
    el.inert = false;
    el.style.removeProperty('opacity');
  }
}

host.addEventListener('stage-lost', read);
stage.start(async () => {
  model = await headset();
  stage.scene.add(model.root);
  stage.scene.environmentIntensity = .36;
  stage.onresize = () => { compose(); scroll.jump(scrollY); frame(0); };
  stage.onresize();
}).then(() => {
  stage.onframe = frame;
  window.__page = { stage, scroll, model, tick(n = 60) {
    for (let i = 0; i < n; i++) frame(1 / 60);
    stage.draw();
  }};
  window.__ready = true;
}).catch(read);
