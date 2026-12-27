/* MacBook Pro의 성능을 살펴보는 동안에도 방에서 쓸 맥과 카메라는 그대로입니다.
   길의 끝은 덮개 틈으로 빛이 새는 장면의 첫 좌표를 받아 잇습니다. */
import { picture, smooth, span } from './stage.js';
import { path } from './shots.js';
import { ink, tint } from './site.js';

const product = document.querySelector('.product');
const shut = document.querySelector('.s-shut');
// WebKit에서 첫 스크롤 전에 큰 칩 사진의 디코딩을 마칩니다.
const chips = product.querySelector('.silicon img');
chips.decode().catch(() => { if (!chips.naturalWidth) chips.remove(); });
const apps = product.querySelectorAll('.apps button');
const results = product.querySelectorAll('.render .pair');
const finishes = product.querySelectorAll('.swatches button');
const label = product.querySelector('.finish p');
apps.forEach((button, i) => button.addEventListener('click', () => {
  apps.forEach((b) => b.setAttribute('aria-pressed', b === button));
  results.forEach((p, j) => { p.hidden = i !== j; });
}));

export function chooseFinish(change) {
  finishes.forEach((button, i) => button.addEventListener('click', () => change(i)));
}
export function markFinish(i) {
  finishes.forEach((b, j) => b.setAttribute('aria-pressed', i === j));
  label.textContent = finishes[i].getAttribute('aria-label');
}

// 한 장면씩 글 전체를 넘깁니다. 칩 사진은 두 장면에 걸쳐 같은 자리에 남습니다.
const words = [
  ['hero', -1, 0, .21, .57],
  ['silicon', .79, 1.12, 3.02, 3.41],
  ['chips', .85, 1.12, 1.88, 2.12],
  ['render', 2.12, 2.36, 3.03, 3.36],
  ['xdr', 3.57, 3.93, 4.25, 4.56],
  ['battery', 4.71, 5.02, 5.34, 5.64],
  ['ports', 5.8, 6.03, 6.36, 6.65],
  ['finish', 6.83, 7.02, 7.37, 7.53],
].map(([name, ...range]) => [product.querySelector('.' + name), ...range]);

function fade(el, value) {
  const opacity = String(Math.round(value * 1000) / 1000);
  if (el.style.opacity === opacity) return;
  el.style.opacity = opacity;
  el.inert = value < .01;
}

export function productPath(fit, aspect, height, closed) {
  const tall = aspect <= 1;
  const low = !tall && height <= 580;
  const tablet = tall && aspect > .58;
  const hero = { az: 27, el: 14, d: fit(.312, tall ? .7 : .395, .27, tall ? .46 : low ? .56 : .69), ty: .089, tz: -.025, cx: tall ? .5 : .7, cy: tablet ? .65 : tall ? .61 : low ? .56 : .52, lid: 106, light: 1 };
  const close = { az: 0, el: 10, d: Math.min(fit(.301, 1.2), fit(0, 1, .196, 1.2)), ty: .111, tz: -.132, cx: .5, cy: .5, lid: 100 };
  const xdr = { az: -11, el: 8, d: fit(.312, tall ? 1.98 : .81, .205, tall ? .69 : .84), ty: .112, tz: -.127, cx: .5, cy: tall ? .77 : low ? .965 : .825, lid: 99 };
  const battery = { az: 39, el: 36, d: fit(.312, tall ? .65 : .37, .29, tall ? .36 : low ? .48 : .56), ty: .074, tz: -.02, cx: tall ? .48 : .69, cy: tall ? .67 : low ? .57 : .52, lid: 110 };
  const ports = { az: 90, el: 4, d: fit(.222, tall ? .91 : .67) + .156, ty: 0, tz: 0, cx: .5, cy: tall ? .56 : .65, lid: 5 };
  const finish = { az: 155, el: 23, d: fit(.312, tall ? .7 : .42, .26, tall ? .51 : .66), ty: .082, tz: -.016, cx: tall ? .48 : .29, cy: tall ? .61 : .53, lid: 96 };
  const eye = path([
    [0, hero], [.24, { az: 23 }], [1.13, close], [3.03, close],
    [3.92, xdr], [4.24, { az: -7 }], [5.06, battery], [5.34, { az: 43 }],
    [6.01, ports], [6.4, ports], [7, finish], [7.37, { az: 161 }],
    [7.91, { az: 252, el: 15, d: fit(.33, tall ? .73 : .51, .2, .6), ty: .041, tz: 0, cx: .5, cy: .56, lid: 38, light: .66 }],
    [8.5, { ...closed, az: closed.az + 360, lid: 3.4, light: 0 }],
  ], hero);
  let previous;
  // 동작 줄이기에서는 각 구도의 정지 화면만 보여 줍니다.
  const stops = [[.72, 0], [2.12, 1.5], [3.48, 2.6], [4.62, 4], [5.7, 5.2], [6.72, 6.2], [7.53, 7.2], [Infinity, 8.5]];
  return (progress, calm) => {
    let t = Math.min(8.5, progress * 8.5);
    if (calm) t = stops.find(([end]) => t < end)[1];
    if (previous !== t) {
      for (const [node, a, b, c, d] of words) fade(node, smooth(span(t, a, b)) * (1 - smooth(span(t, c, d))));
      fade(shut, smooth(span(t, 8.22, 8.48)));
      previous = t;
    }
    return progress < 1 ? { ...eye(t), dark: t >= .92 && t < 3.26, photo: t >= 2.12 } : null;
  };
}

/** 무대가 없어도 같은 글과 비교 단추를 쓸 수 있습니다. */
export function flatMac(show) {
  ink(false);
  tint('');
  const nav = document.getElementById('nav');
  nav.classList.remove('is-away');
  nav.classList.add('nav--flat');
  show.className = 'flat';
  const next = show.querySelector('.s-end .btn');
  next.removeAttribute('data-cross');
  show.replaceChildren(product, next);
  for (const [node] of words) { node.inert = false; node.style.opacity = ''; }
  label.textContent = [...finishes].map((b) => b.getAttribute('aria-label')).join(' · ');
  picture('assets/still/mac.jpg').then((img) => { img.alt = 'MacBook Pro'; product.querySelector('.hero').append(img); }).catch(() => {});
}
