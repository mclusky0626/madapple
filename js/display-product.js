/* 한 대를 켜고, 작업 공간과 빛을 살펴본 뒤, 백라이트 구역을 따라 오로라가 드러납니다. */
import { Spring, clamp, picture, smooth, smoother, span, track } from './stage.js';
import { BODY, MID } from './panel.js';
import { path } from './shots.js';
import { ink, tint } from './site.js';

const product = document.querySelector('.product');
const buttons = product.querySelectorAll('.compare button');
const sizes = product.querySelectorAll('.pixels span');
const frame = new Spring(1, 154, 25);
buttons.forEach((button, i) => button.addEventListener('click', () => {
  buttons.forEach((b) => b.setAttribute('aria-pressed', b === button));
  sizes.forEach((s, j) => { s.hidden = j !== i; });
  frame.to = 1 - i;
}));

const captions = [
  ['hero', -1, 0, .3, .64],
  ['resolution', .77, 1.02, 1.77, 1.97],
  ['gamut', 2.23, 2.44, 2.96, 3.12],
  ['ports', 3.66, 3.88, 4.27, 4.43],
  ['hdr', 5.03, 5.2, 5.65, 5.82],
].map(([name, ...span]) => [product.querySelector('.' + name), ...span]);
const stops = [[.7, 0], [2.16, 1.4], [3.43, 2.7], [4.73, 4], [6.42, 5.5], [Infinity, 7]];

export function productPath(stage, fit, line) {
  const tall = stage.w <= stage.h;
  const low = !tall && stage.h <= 570;
  const hero = { az: 22, el: 9, tx: 0, ty: .132, tz: 0, d: fit(BODY.w, tall ? .87 : .5, .27, tall ? .47 : low ? .64 : .72), cx: tall ? .5 : .708, cy: tall ? .665 : low ? .57 : .53 };
  const wide = { az: 0, el: 0, ty: .146, d: fit(BODY.w, tall ? .91 : .537, .27, tall ? .445 : .79), cx: tall ? .5 : .688, cy: tall ? .69 : .53 };
  const color = { az: -16, el: 6, ty: MID, d: fit(BODY.w, tall ? 1.35 : .76, BODY.h, tall ? .57 : .8), cx: tall ? .5 : .19, cy: tall ? .717 : .56 };
  const edge = { az: 90, el: 10, tx: 0, ty: .137, tz: -.018, d: fit(.25, .67, .27, .85), cx: .5, cy: .52 };
  const ports = { az: 161, el: 6, tx: .0975, ty: .0984, tz: -.017, d: fit(.025, tall ? .64 : .4, .019, .45), cx: .5, cy: low ? .71 : .64 };
  const night = { az: 14, el: 4, tx: 0, ty: MID, tz: 0, d: fit(BODY.w, tall ? 1.44 : .77, BODY.h, tall ? .46 : .81), cx: tall ? .5 : .815, cy: tall ? .713 : .535 };
  const keys = [
    [0, hero], [.28, { az: 19 }], [1.02, wide], [1.84, wide],
    [2.47, color], [2.94, { az: -13 }], [3.43, edge], [3.86, ports], [4.3, ports],
    [4.69, edge], [5.2, night], [5.72, { az: 10 }], [6.78, line], [7, line],
  ];
  const view = path(keys.map(([s, o]) => [s, o.d ? { ...o, d: Math.log(o.d) } : o]), hero);
  let last, entered;
  return (progress, calm, enter, dt) => {
    if (progress >= 1 && last === 7) return null;
    let t = 7 * clamp(progress);
    if (calm) t = stops.find(([end]) => t < end)[1];
    if (t !== last || enter !== entered) {
      for (const [node, a, b, c, d] of captions) {
        const alpha = smooth(span(t, a, b)) * (1 - smooth(span(t, c, d))) * smooth(span(enter, .42, .85));
        node.style.opacity = alpha.toFixed(3);
        node.inert = alpha < .01;
      }
      last = t;
      entered = enter;
    }
    if (progress >= 1) return null;
    if (calm) frame.jump(frame.to);
    const eye = view(t);
    eye.d = Math.exp(eye.d);
    return {
      eye,
      day: smooth(span(enter, .15, .87)) * (1 - smooth(span(t, 4.41, 4.98))),
      frame: frame.step(dt) * smooth(span(t, .75, 1.07)) * (1 - smooth(span(t, 1.82, 2.28))),
      // 해파리에서 오로라로 넘어가는 동안 같은 패널에 그 사진의 실제 구역별 밝기를 그린다.
      reel: t < 4 ? -3 + smooth(span(t, .38, .94)) : -1 + smoother(span(t, 5.82, 6.8)),
      near: track([[1.91, 0], [2.98, 1], [3.7, 0], [5.2, 1], [6.3, 0]], t),
      zones: smooth(span(t, 5.73, 6.22)) * (1 - smooth(span(t, 6.39, 6.95))),
    };
  };
}

export function flatDisplay(show) {
  if (show.classList.contains('flat')) return;
  ink(false);
  tint('#f5f5f7');
  document.querySelector('#nav').classList.remove('is-away');
  document.querySelector('#nav').classList.add('nav--flat');
  const next = show.querySelector('.s-end .btn');
  next.removeAttribute('data-cross');
  show.className = 'flat';
  show.replaceChildren(product, next);
  for (const [node] of captions) { node.inert = false; node.style.opacity = ''; }
  picture('assets/still/display.jpg').then((img) => {
    img.alt = '오로라를 띄운 Studio Display XDR';
    product.querySelector('.hero').append(img);
  }).catch(() => {});
}
