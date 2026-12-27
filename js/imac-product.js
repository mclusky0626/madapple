/* 한 대를 살펴본 뒤 시점을 들어 올려 일곱 대의 윗날을 한 줄에 맞춥니다. */
import { T, RAD, lerp, picture, smooth, span, smoother, reduced } from './stage.js';
import { path } from './shots.js';
import { COLORS, WIDE, EYE } from './imac.js';
import { ink, tint } from './site.js';

const product = document.querySelector('.product');
const choices = product.querySelectorAll('.compare button');
const results = product.querySelectorAll('.results');
const swatches = product.querySelectorAll('.swatches button');
const label = product.querySelector('.finish p');
const chip = product.querySelector('.silicon img');
chip.decode().catch(() => { if (!chip.naturalWidth) chip.remove(); });
choices.forEach((button, i) => button.addEventListener('click', () => {
  choices.forEach((b) => b.setAttribute('aria-pressed', b === button));
  results.forEach((row, j) => { row.hidden = i !== j; });
}));

// 연달아 고를 때도 지금 보이는 합금의 색과 반사 정도에서 출발합니다.
const weights = COLORS.map((_, i) => +(i === 0));
const wash = new T.Vector3();
const light = [[.77, .9, 1], [.89, .84, 1], [1, .84, .9], [1, .87, .78], [1, .94, .76], [.78, .96, .86], [.87, .9, .94]];
const accent = ['#28659c', '#78559e', '#b13761', '#ab4825', '#846018', '#157156', '#505860'];
let from, elapsed = 1, selected = 0;
swatches.forEach((button, i) => button.addEventListener('click', () => {
  if (selected === i) return;
  selected = i;
  from = weights.slice();
  elapsed = 0;
  swatches.forEach((b) => b.setAttribute('aria-pressed', b === button));
  label.textContent = button.getAttribute('aria-label');
  product.style.setProperty('--accent', accent[i]);
}));

export function finish(dt) {
  const busy = elapsed < 1;
  if (busy) {
    elapsed = reduced() ? 1 : Math.min(1, elapsed + dt / .55);
    weights.forEach((_, i) => { weights[i] = lerp(from[i], +(i === selected), smoother(elapsed)); });
  }
  wash.set(0, 0, 0);
  weights.forEach((a, i) => {
    if (a) { wash.x += a * light[i][0]; wash.y += a * light[i][1]; wash.z += a * light[i][2]; }
  });
  return { selected, wash, busy, weights: elapsed < 1 ? weights : null };
}

const captions = [
  ['hero', -1, 0, .24, .56],
  ['silicon', .76, 1.09, 3.09, 3.48],
  ['chip', .88, 1.12, 1.94, 2.17],
  ['speed', 2.17, 2.4, 3.08, 3.34],
  ['retina', 3.69, 3.98, 4.3, 4.55],
  ['camera', 4.92, 5.04, 5.34, 5.47],
  ['ports', 5.98, 6.13, 6.41, 6.61],
  ['finish', 6.85, 7.07, 7.46, 7.62],
].map(([name, ...range]) => [product.querySelector('.' + name), ...range]);

/** d는 로그로 보간해 렌즈를 가까이 들여다볼 때와 일곱 대를 담을 때의 속도를 맞춥니다. */
export function productPath(stage, fit, row, edge) {
  const aspect = stage.w / stage.h;
  const tall = aspect <= 1;
  const low = !tall && stage.h <= 580;
  const hero = { yaw: -23, el: 11, tx: 0, ty: .231, tz: 0, d: fit(WIDE, tall ? .82 : .46, .47, tall ? .46 : low ? .64 : .72), cx: tall ? .5 : .703, cy: tall ? .64 : low ? .565 : .525, gap: 3, depth: 0, light: 1 };
  const glass = { yaw: 0, el: 8, ty: EYE, d: Math.min(fit(.52, 1.17), fit(0, 1, .29, 1.18)), cx: .5, cy: .5 };
  const retina = { yaw: 15, el: 6, ty: .29, d: fit(WIDE, tall ? 1.49 : .714, .39, tall ? .68 : low ? .78 : .94), cx: tall ? .5 : .79, cy: tall ? .737 : .595 };
  const camera = { yaw: 0, el: 8, ty: .454, tz: -.021, d: fit(.126, tall ? 1.3 : .78, .05, .62), cx: .5, cy: low ? .68 : .60 };
  const side = { yaw: 89, el: 12, tx: 0, ty: .257, tz: 0, d: fit(.4, tall ? .74 : .42, .42, .86), cx: .5, cy: .52 };
  const ports = { yaw: 180, el: 4, tx: -.17, ty: .117, tz: -.016, d: fit(.12, tall ? .9 : .405, .10, .72), cx: .5, cy: tall ? .55 : .65 };
  const finish = { yaw: 201, el: 10, tx: 0, ty: .231, tz: 0, d: fit(WIDE, tall ? .81 : .44, .47, tall ? .48 : low ? .64 : .7), cx: tall ? .5 : .29, cy: tall ? .65 : low ? .56 : .52 };
  const keys = [
    [0, hero], [.24, { yaw: -20 }], [1.12, glass], [3.07, glass],
    [3.97, retina], [4.29, { yaw: 12 }], [5.03, camera], [5.38, camera],
    [5.74, side], [6.12, ports], [6.4, ports], [7.04, finish], [7.45, { yaw: 197 }],
    [8.26, { yaw: 180, el: 82, ty: .46, tz: -.03, d: edge, cx: .5, cy: .60, gap: .6, light: 0 }],
    [9, row],
  ];
  const view = path(keys.map(([s, o]) => [s, o.d ? { ...o, d: Math.log(o.d) } : o]), hero);
  const stops = [[.72, 0], [2.17, 1.5], [3.58, 2.7], [4.65, 4.1], [5.74, 5.2], [6.7, 6.25], [7.74, 7.22], [Infinity, 9]];
  let last;
  return (progress, calm, enter) => {
    let t = Math.min(9, progress * 9);
    if (calm) t = stops.find(([end]) => t < end)[1];
    if (t !== last) {
      for (const [node, a, b, c, d] of captions) {
        const alpha = smooth(span(t, a, b)) * (1 - smooth(span(t, c, d)));
        node.style.opacity = alpha.toFixed(3);
        node.inert = alpha < .01;
      }
      last = t;
    }
    if (progress >= 1) return null;
    const eye = view(t);
    eye.d = Math.exp(eye.d);
    if (enter < 1) {
      const k = smoother(enter);
      eye.yaw *= k;
      eye.el = lerp(82, eye.el, k);
      eye.cx = lerp(hero.cx, eye.cx, k);
      eye.cy = lerp(.6, eye.cy, k);
    }
    eye.rise = Math.sin(eye.el * RAD) * eye.d;
    eye.back = Math.cos(eye.el * RAD) * eye.d;
    eye.dark = t > .92 && t < 3.3;
    eye.photo = t >= 2.17;
    eye.single = t < 7.45;
    eye.on = 1 - smooth(span(t, 5.68, 5.82));
    return eye;
  };
}

export function flatImac(show) {
  ink(false);
  tint('');
  document.querySelector('#nav').classList.add('nav--flat');
  const next = show.querySelector('.s-end .btn');
  next.removeAttribute('data-cross');
  show.className = 'flat';
  show.replaceChildren(product, next);
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
  label.textContent = [...swatches].map((b) => b.getAttribute('aria-label')).join(' · ');
  picture('assets/still/imac.jpg').then((image) => { image.alt = '풍경 사진을 띄운 iMac'; product.querySelector('.hero').append(image); }).catch(() => {});
}
