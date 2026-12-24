/* 밤의 도시의 설계도. 길은 바닥의 칸마다 적고, 건물은 필지마다 자리와 높이를 적습니다.
   한가운데는 네거리이고, 큰길을 따라 높은 건물이 벽을 이룹니다. 같은 씨앗에서는 언제나 같은 도시가 나옵니다.
   map은 칸마다 [높이, 길을 가로지르는 자리, 길의 종류, 차례], lots는 [{ x, z, w, d, h, late }] (cm) */
export function town(n, pitch, seed = 11) {
  let s = seed;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const map = new Float32Array(n * n * 4);
  const lots = [];
  const mid = n / 2;

  // 길: 가운데 큰길에서 바깥으로 구획과 골목을 번갈아 놓습니다
  const roads = () => {
    const list = [{ from: mid - 2, to: mid + 2, big: true }];
    for (const side of [1, -1]) {
      let at = side > 0 ? mid + 2 : mid - 2;
      for (let k = 0; at > 0 && at < n; k++) {
        const block = pick(11, 16);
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

  /* 멀리서도 알아볼 첨탑. 큰길 끝의 소실점을 비켜 서서 하늘선을 만듭니다 [x, z, 높이] */
  const spires = [[-10.5, -21, 21], [7.6, -14.5, 16.5], [15.5, -31, 26], [-23, -33, 24], [-14.5, 3.2, 15], [24, -9, 19], [-5.6, -37, 22], [13.5, 14.5, 15], [-27, 13, 20]];
  // 건물: 구획을 필지로 쪼개고, 필지마다 한 채씩
  const lot = (x0, y0, x1, y1) => {
    const [w, d] = [x1 - x0, y1 - y0];
    if (w > 8 || (w > 5 && w >= d && rnd() < 0.76)) { const c = x0 + pick(3, w - 3); lot(x0, y0, c, y1); lot(c, y0, x1, y1); return; }
    if (d > 8 || (d > 5 && rnd() < 0.76)) { const c = y0 + pick(3, d - 3); lot(x0, y0, x1, c); lot(x0, c, x1, y1); return; }
    const [x, z] = [((x0 + x1) / 2 - mid) * pitch, (mid - (y0 + y1) / 2) * pitch];
    const r = Math.hypot(x, z) / (mid * pitch);
    if (r > 1.02) return;                                                           // 바닥이 하늘로 녹아드는 곳 너머
    const crowd = 0.5 + 0.95 * Math.exp(-(((r - 0.46) / 0.24) ** 2)) + 0.5 * Math.sin(x * 0.11 + 1) * Math.cos(z * 0.093);
    let h = 1.6 + 6.2 * rnd() ** 1.7 * Math.max(0.4, crowd) + (rnd() < 0.12 ? 4.5 * crowd : 0);
    if (Math.abs(x) < 7 && Math.abs(z) > 3.4) h = 4.6 + 7.4 * rnd() ** 1.25;         // 큰길의 벽
    if (Math.abs(x) < 7.4 && Math.abs(z) < 4.2) h = 1.8 + 2.7 * rnd();               // 네거리 위에는 이어버드가 내려앉습니다
    let spire = 0;
    const k = spires.findIndex(([a, b]) => Math.hypot(a - x, b - z) < 2.6);
    if (k >= 0) { h = spire = spires[k][2]; spires.splice(k, 1); }
    lots.push({ x, z, w: w * pitch, d: d * pitch, h, spire, late: Math.min(1, 0.66 * r + 0.34 * rnd()), roll: rnd(), id: rnd() });
  };
  const ends = (list) => { const e = []; let at = 0; for (const r of list) { if (r.from > at) e.push([Math.max(0, at), Math.min(n, r.from)]); at = r.to; } if (at < n) e.push([at, n]); return e.filter(([a, b]) => b - a > 1); };
  for (const [x0, x1] of ends(across)) for (const [y0, y1] of ends(along)) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) put(x, y, 0.07, 0, 4, 0.2); // 보도
    const [a, b] = [x0 === mid + 2 ? 3 : 1, x1 === mid - 2 ? 3 : 1];                          // 큰길 곁은 넓게 비워 둡니다
    if (x1 - x0 > 4 && y1 - y0 > 4) lot(x0 + a, y0 + 1, x1 - b, y1 - 1);
  }
  return { map, lots };
}
