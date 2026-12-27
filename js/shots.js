/* =====================================================================
   스크롤 자리마다의 값을 잇는 길.

     const at = path([[0, { az: 0, d: 40 }], [900, { az: 20 }]], { az: 0, d: 40, el: 0 });
     at(450).az

   점들을 잇는 부드러운 곡선입니다. 같은 값이 이어지면 멈춰 있고, 점 사이에서 값이 넘치지 않습니다.
   적지 않은 값은 앞의 것을 이어받습니다.
   ===================================================================== */
export function curve(keys) {
  const n = keys.length;
  const d = keys.slice(1).map((k, i) => (k[1] - keys[i][1]) / (k[0] - keys[i][0] || 1));
  const m = keys.map((_, i) => {
    if (i === 0 || i === n - 1 || d[i - 1] * d[i] <= 0) return 0;
    const [a, b] = [keys[i][0] - keys[i - 1][0], keys[i + 1][0] - keys[i][0]];
    const [p, q] = [2 * b + a, b + 2 * a];
    return (p + q) / (p / d[i - 1] + q / d[i]);
  });
  return (s) => {
    if (s <= keys[0][0]) return keys[0][1];
    if (s >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 1;
    while (s >= keys[i][0]) i++;
    const [a, b] = [keys[i - 1], keys[i]];
    const h = b[0] - a[0];
    const t = (s - a[0]) / h;
    const [t2, t3] = [t * t, t * t * t];
    return a[1] * (2 * t3 - 3 * t2 + 1) + m[i - 1] * h * (t3 - 2 * t2 + t) + b[1] * (3 * t2 - 2 * t3) + m[i] * h * (t3 - t2);
  };
}
export function path(list, first) {
  const cols = Object.fromEntries(Object.keys(first).map((k) => [k, []]));
  let now = { ...first };
  for (const [s, o] of list) { now = { ...now, ...o }; for (const k in cols) cols[k].push([s, now[k]]); }
  const f = Object.entries(cols).map(([k, v]) => [k, curve(v)]);
  return (s) => Object.fromEntries(f.map(([k, c]) => [k, c(s)]));
}
