/* 바닥에서 솟을 도시의 설계도. 칸마다 높이, 건물 번호, 길의 종류, 솟는 차례를 적습니다.
   한가운데는 네거리이고, 멀어질수록 높은 건물이 모입니다. 같은 씨앗에서는 언제나 같은 도시가 나옵니다 */
export function town(n, seed = 11) {
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const map = new Float32Array(n * n * 4);
  const mid = n / 2;

  // 길: 가운데 큰길에서 바깥으로 구획과 골목을 번갈아 놓습니다
  const roads = () => {
    const list = [{ from: mid - 2, to: mid + 2, big: true }];
    for (const side of [1, -1]) {
      let at = side > 0 ? mid + 2 : mid - 2;
      for (let k = 0; at > 0 && at < n; k++) {
        const block = pick(9, 14);
        const wide = k % 3 === 1 ? 4 : 2;
        const [a, b] = side > 0 ? [at + block, at + block + wide] : [at - block - wide, at - block];
        list.push({ from: a, to: b, big: wide > 2 });
        at = side > 0 ? b : a;
      }
    }
    return list.sort((a, b) => a.from - b.from);
  };
  const [across, along] = [roads(), roads()]; // across: x를 가르는 길(z로 뻗음), along: z를 가르는 길(x로 뻗음)
  const on = (list, i) => list.find((r) => i >= r.from && i < r.to);
  const put = (x, y, h, id, kind, late) => { if (x >= 0 && y >= 0 && x < n && y < n) map.set([h, id, kind, late], (y * n + x) * 4); };
  // 길 위의 칸에는 네거리까지 몇 칸인지도 적습니다. 바로 앞 칸에 횡단보도를 그립니다
  const off = (list, i) => Math.min(...list.map((r) => (i < r.from ? r.from - i : i >= r.to ? i - r.to + 1 : 0))) / 1000;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [a, b] = [on(across, x), on(along, y)];
    if (a && b) put(x, y, 0, 0, 3, 0);
    else if (a) put(x, y, 0, (x + 0.5 - (a.from + a.to) / 2) / 8, a.big ? 2.5 : 2, off(along, y));
    else if (b) put(x, y, 0, (y + 0.5 - (b.from + b.to) / 2) / 8, b.big ? 1.5 : 1, off(across, x));
  }

  // 건물: 구획을 필지로 쪼개고, 필지마다 한 채씩
  const lot = (x0, y0, x1, y1) => {
    const [w, d] = [x1 - x0, y1 - y0];
    if (w > 7 || (w > 5 && w >= d && rnd() < 0.72)) { const c = x0 + pick(3, w - 3); lot(x0, y0, c, y1); lot(c, y0, x1, y1); return; }
    if (d > 7 || (d > 5 && rnd() < 0.72)) { const c = y0 + pick(3, d - 3); lot(x0, y0, x1, c); lot(x0, c, x1, y1); return; }
    const [cx, cy] = [(x0 + x1) / 2 - mid, (y0 + y1) / 2 - mid];
    const r = Math.hypot(cx, cy) / mid;
    const crowd = 0.45 + 1.1 * Math.exp(-(((r - 0.5) / 0.26) ** 2)) + 0.5 * Math.sin(cx * 0.05 + 1) * Math.cos(cy * 0.043);
    let h = 1 + 6.4 * rnd() ** 1.9 * Math.max(0.35, crowd) + (rnd() < 0.09 ? 5 * crowd : 0);
    if (r < 0.2) h = 0.9 + 2.6 * rnd();
    if (rnd() < 0.04) h = 0.25;
    const id = 0.02 + rnd() * 0.96;
    const late = Math.min(1, 0.62 * r + 0.38 * rnd());
    const step = w > 3 && d > 3 && h > 3 && rnd() < 0.62 ? 0.66 + rnd() * 0.18 : 0; // 위로 갈수록 물러나는 건물
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const rim = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y);
      put(x, y, step && rim < 1 ? h * step : h, id, 0, late);
    }
  };
  const ends = (list) => { const e = []; let at = 0; for (const r of list) { if (r.from > at) e.push([Math.max(0, at), Math.min(n, r.from)]); at = r.to; } if (at < n) e.push([at, n]); return e.filter(([a, b]) => b - a > 1); };
  for (const [x0, x1] of ends(across)) for (const [y0, y1] of ends(along)) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, 0.07, 0, 4, 0.2); // 보도
    if (x1 - x0 > 4 && y1 - y0 > 4) lot(x0 + 1, y0 + 1, x1 - 1, y1 - 1);
  }
  return map;
}
