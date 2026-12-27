// 코어 수에 따른 성능 곡선을 SVG로 그립니다. 값은 Geekbench Browser에 모인 Geekbench 6 멀티코어 점수의 평균입니다 (2026년 12월 26일).
//   https://browser.geekbench.com/mac-benchmarks
//   node tools/macpro/cores.mjs        → mac-pro.html에 붙여 넣을 path 두 개와 점선이 만나는 자리
/** 측정한 점을 모두 지나면서 그 사이에서 넘치지 않는 곡선 (Fritsch–Carlson) */
function curve(p) {
  const n = p.length, h = p.slice(1).map((q, i) => q[0] - p[i][0]), d = h.map((w, i) => (p[i + 1][1] - p[i][1]) / w);
  const end = (h0, h1, d0, d1) => Math.min(Math.max(((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1), 0), 3 * d0);
  const m = p.map((_, i) => {
    if (!i) return end(h[0], h[1], d[0], d[1]);
    if (i === n - 1) return end(h[n - 2], h[n - 3], d[n - 2], d[n - 3]);
    const [a, b] = [2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]];
    return (a + b) / (a / d[i - 1] + b / d[i]);
  });
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > p[i + 1][0]) i++;
    const t = (x - p[i][0]) / h[i], u = 1 - t;
    return p[i][1] * u * u * (1 + 2 * t) + m[i] * h[i] * t * u * u + p[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * h[i] * t * t * u;
  };
}

const PRO = [[8, 7686], [12, 10424], [16, 12349], [24, 13682], [28, 14483]];
const IMAC = [[8, 7319], [10, 8570], [14, 9573], [18, 10692]];
export const X = (cores) => 60 + (cores / 30) * 560;       // 두 축 모두 0에서 시작합니다
export const Y = (score) => 372 - (score / 15500) * 340;

for (const [name, list] of Object.entries({ PRO, IMAC })) {
  const f = curve(list), [a, b] = [list[0][0], list.at(-1)[0]];
  let d = '';
  for (let c = a; c <= b; c += 0.5) d += `${d ? 'L' : 'M'}${X(c).toFixed(1)} ${Y(f(c)).toFixed(1)}`;
  console.log(name, d);
}
const f = curve(IMAC);
let c = 14;
while (f(c) < 10424) c += 0.01;
console.log('12코어 Mac Pro의 높이가 iMac Pro의 곡선과 만나는 자리', X(c).toFixed(1), Y(10424).toFixed(1));
console.log('세로 눈금', [5000, 10000, 15000].map((v) => Y(v).toFixed(1)).join(' '), '가로 눈금', [8, 12, 16, 20, 24, 28].map((v) => X(v).toFixed(1)).join(' '));
