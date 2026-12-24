/* =====================================================================
   글자의 윤곽을 뽑습니다. 3D 글자(js/type.js)가 씁니다.

     node tools/type/outline.mjs NotoSansKR-VF.ttf NotoSerifKR-VF.ttf

   두께가 이어지는 가변 글꼴에서 가장 가는 것과 가장 굵은 것을 뽑아, 점의 수와 차례가 똑같은 두 벌의 윤곽으로 적습니다.
   그래서 페이지에서는 두 벌을 섞기만 하면 어떤 두께로도 바뀝니다. 앞면을 채울 세모도 여기서 미리 나눕니다.
   글꼴은 둘 다 Adobe와 Google의 Noto (SIL Open Font License 1.1)입니다. 글꼴 파일은 저장소에 담지 않습니다.
   ===================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const OUT = resolve(import.meta.dirname, '../../assets/type/letters.json');
const FROM = { sans: 0, serif: 0.35 };   // 두 벌 가운데 가는 쪽. 명조는 아주 가는 데서 획이 어긋나므로 보통 두께에서 시작합니다
const HOME = process.env.FONTS || 'C:/Windows/Fonts';
const TEXT = 'madple0123456789';
const TOL = 0.9;                       // 곡선을 꺾은선으로 바꿀 때 벗어나도 되는 만큼 (1000분의 1em)

/* ---------- 글꼴 읽기 ---------- */
function open(file) {
  const b = readFileSync(join(HOME, file));
  const t = {};
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) { const o = 12 + i * 16; t[b.toString('latin1', o, o + 4)] = b.readUInt32BE(o + 8); }
  const em = b.readUInt16BE(t.head + 18);
  const long = b.readInt16BE(t.head + 50);
  const wide = b.readUInt16BE(t.hhea + 34);
  const loca = (g) => t.glyf + (long ? b.readUInt32BE(t.loca + g * 4) : b.readUInt16BE(t.loca + g * 2) * 2);
  const advance = (g) => b.readUInt16BE(t.hmtx + Math.min(g, wide - 1) * 4);
  /* 글자 → 글리프 번호 (cmap 형식 4와 12) */
  const index = (c) => {
    for (let i = 0, n = b.readUInt16BE(t.cmap + 2); i < n; i++) {
      const o = t.cmap + b.readUInt32BE(t.cmap + 8 + i * 8);
      const f = b.readUInt16BE(o);
      if (f === 12) for (let k = 0, m = b.readUInt32BE(o + 12); k < m; k++) { const q = o + 16 + k * 12; const [a, z] = [b.readUInt32BE(q), b.readUInt32BE(q + 4)]; if (c >= a && c <= z) return b.readUInt32BE(q + 8) + c - a; }
      if (f === 4) {
        const s = b.readUInt16BE(o + 6);
        for (let k = 0; k < s; k += 2) {
          const [end, from] = [b.readUInt16BE(o + 14 + k), b.readUInt16BE(o + 16 + s + k)];
          if (c > end) continue;
          if (c < from) break;
          const [d, r] = [b.readInt16BE(o + 16 + s * 2 + k), b.readUInt16BE(o + 16 + s * 3 + k)];
          return r ? b.readUInt16BE(o + 16 + s * 3 + k + r + (c - from) * 2) : (c + d) & 65535;
        }
      }
    }
    return 0;
  };
  /* 윤곽의 점들. 합성 글리프는 이 글자들에 쓰이지 않습니다 */
  const glyph = (g) => {
    let o = loca(g);
    const n = b.readInt16BE(o);
    if (n < 0) throw new Error('합성 글리프');
    o += 10;
    const ends = Array.from({ length: n }, (_, i) => b.readUInt16BE(o + i * 2));
    o += n * 2;
    o += 2 + b.readUInt16BE(o);
    const count = ends[n - 1] + 1;
    const flags = [];
    while (flags.length < count) { const f = b[o++]; flags.push(f); if (f & 8) for (let r = b[o++]; r > 0; r--) flags.push(f); }
    const read = (short, same) => { let v = 0; return flags.map((f) => { if (f & short) { const d = b[o++]; v += f & same ? d : -d; } else if (!(f & same)) { v += b.readInt16BE(o); o += 2; } return v; }); };
    const x = read(2, 16);
    const y = read(4, 32);
    return { ends, on: flags.map((f) => !!(f & 1)), x, y };
  };
  /* 축을 끝까지 밀었을 때 점마다 움직이는 만큼 (gvar). 축은 두께 하나뿐입니다 */
  const push = (g, p) => {
    const v = t.gvar;
    const n = p.x.length + 4;
    const shared = v + b.readUInt32BE(v + 8);
    const wideOff = b.readUInt16BE(v + 14) & 1;
    const at = (i) => v + b.readUInt32BE(v + 16) + (wideOff ? b.readUInt32BE(v + 20 + i * 4) : b.readUInt16BE(v + 20 + i * 2) * 2);
    const o = at(g);
    const [dx, dy] = [new Float64Array(n), new Float64Array(n)];
    if (at(g + 1) === o) return [dx, dy];
    const tuples = b.readUInt16BE(o);
    let s = o + b.readUInt16BE(o + 2);
    const points = () => {
      let c = b[s++];
      if (!c) return null;
      if (c & 128) c = ((c & 127) << 8) | b[s++];
      const l = [];
      let last = 0;
      while (l.length < c) { const r = b[s++]; for (let i = 0; i <= (r & 127); i++) { if (r & 128) { last += b.readUInt16BE(s); s += 2; } else last += b[s++]; l.push(last); } }
      return l;
    };
    const deltas = (c) => { const l = []; while (l.length < c) { const r = b[s++]; for (let i = 0; i <= (r & 63); i++) { if (r & 128) l.push(0); else if (r & 64) { l.push(b.readInt16BE(s)); s += 2; } else l.push(b.readInt8(s++)); } } return l; };
    const common = tuples & 0x8000 ? points() : undefined;
    let h = o + 4;
    let start = s;
    for (let i = 0; i < (tuples & 0xfff); i++) {
      const size = b.readUInt16BE(h);
      const f = b.readUInt16BE(h + 2);
      h += 4;
      let peak;
      if (f & 0x8000) { peak = b.readInt16BE(h) / 16384; h += 2; } else peak = b.readInt16BE(shared + (f & 0xfff) * 2) / 16384;
      let k = peak === 1 ? 1 : 0;
      if (f & 0x4000) { const [a, z] = [b.readInt16BE(h) / 16384, b.readInt16BE(h + 2) / 16384]; h += 4; if (peak !== 1) k = z > 1 ? 1 : z === 1 ? 0 : 0; else if (a > 1) k = 0; }
      s = start;
      const own = f & 0x2000 ? points() : common;
      const c = own ? own.length : n;
      const [ax, ay] = [deltas(c), deltas(c)];
      start += size;
      if (!k) continue;
      if (!own) { for (let j = 0; j < n; j++) { dx[j] += ax[j]; dy[j] += ay[j]; } continue; }
      // 적히지 않은 점은 같은 윤곽의 이웃한 두 점 사이에서 비율로 따라갑니다 (IUP)
      const hit = new Array(n).fill(false);
      const [mx, my] = [new Float64Array(n), new Float64Array(n)];
      own.forEach((j, q) => { hit[j] = true; mx[j] = ax[q]; my[j] = ay[q]; });
      let from = 0;
      for (const end of p.ends) {
        const set = [];
        for (let j = from; j <= end; j++) if (hit[j]) set.push(j);
        if (set.length) for (let q = 0; q < set.length; q++) {
          const [a, z] = [set[q], set[(q + 1) % set.length]];
          for (let j = a === end ? from : a + 1; j !== z; j = j === end ? from : j + 1) {
            for (const [xy, m] of [[p.x, mx], [p.y, my]]) {
              const [lo, hi] = xy[a] < xy[z] ? [a, z] : [z, a];
              m[j] = set.length === 1 || xy[a] === xy[z] ? (m[a] === m[z] || set.length === 1 ? m[a] : 0) : xy[j] <= xy[lo] ? m[lo] : xy[j] >= xy[hi] ? m[hi] : m[lo] + ((m[hi] - m[lo]) * (xy[j] - xy[lo])) / (xy[hi] - xy[lo]);
            }
            if (j === z) break;
          }
        }
        from = end + 1;
      }
      for (let j = 0; j < n; j++) { dx[j] += mx[j]; dy[j] += my[j]; }
    }
    return [dx, dy];
  };
  return { em, index, glyph, push, advance };
}

/* ---------- 곡선 → 꺾은선. 두 벌을 같은 자리에서 끊습니다 ---------- */
function flatten(p, A, B) {
  const out = [];
  let from = 0;
  for (const end of p.ends) {
    const n = end - from + 1;
    const at = (l, i) => l[from + ((i % n) + n) % n];
    const mid = (l, i, j) => [(at(l, i)[0] + at(l, j)[0]) / 2, (at(l, i)[1] + at(l, j)[1]) / 2];
    const on = (i) => p.on[from + ((i % n) + n) % n];
    const [a, b] = [[], []];
    const first = Array.from({ length: n }, (_, i) => i).find((i) => on(i)) ?? 0;
    for (let k = 0; k < n; k++) {
      const i = first + k;
      if (on(i)) { a.push(at(A, i)); b.push(at(B, i)); continue; }
      const seg = [A, B].map((l) => [on(i - 1) ? at(l, i - 1) : mid(l, i - 1, i), at(l, i), on(i + 1) ? at(l, i + 1) : mid(l, i, i + 1)]);
      const bend = Math.max(...seg.map(([s, c, e]) => Math.hypot(s[0] - 2 * c[0] + e[0], s[1] - 2 * c[1] + e[1])));
      const steps = Math.max(1, Math.ceil(Math.sqrt(bend / (4 * TOL)) * 0.72));
      for (let q = 1; q <= steps; q++) {
        if (q === steps && on(i + 1)) break;
        const u = q / steps;
        seg.forEach(([s, c, e], w) => (w ? b : a).push([0, 1].map((d) => (1 - u) ** 2 * s[d] + 2 * u * (1 - u) * c[d] + u * u * e[d])));
      }
    }
    // 두 벌 모두에서 겹치는 점은 하나만 남깁니다
    const keep = a.map((q, i) => { const j = (i + 1) % a.length; return Math.hypot(q[0] - a[j][0], q[1] - a[j][1]) > 0.4 || Math.hypot(b[i][0] - b[j][0], b[i][1] - b[j][1]) > 0.4; });
    out.push([a.filter((_, i) => keep[i]), b.filter((_, i) => keep[i])]);
    from = end + 1;
  }
  return out;
}

/* ---------- 겹친 획 합치기 ----------
   가변 글꼴은 획을 겹쳐 그린 글자가 많습니다. 안쪽에 묻힌 선을 걷어 내고 바깥 테두리만 남깁니다.
   가운데 두께에서 어느 선과 어느 선이 만나는지 찾아 두고, 다른 두께에서도 같은 두 선이 만나는 점을 씁니다 */
function unite(a, b) {
  const ends = [];
  let base = 0;
  for (const r of a) { r.forEach((_, i) => ends.push([base + i, base + ((i + 1) % r.length)])); base += r.length; }
  const [A, B] = [a.flat(), b.flat()];
  const P = A.map((p, i) => [(p[0] + B[i][0]) / 2, (p[1] + B[i][1]) / 2]);
  const meet = (l, i, j) => {
    const [[p, q], [r, s]] = [ends[i].map((k) => l[k]), ends[j].map((k) => l[k])];
    const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
    if (Math.abs(d) < 1e-9) return null;
    const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
    const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
    return { t, u, p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] };
  };
  const cuts = ends.map(() => []);
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    if (ends[i].some((k) => ends[j].includes(k))) continue;
    const m = meet(P, i, j);
    if (m && m.t > 1e-6 && m.t < 1 - 1e-6 && m.u > 1e-6 && m.u < 1 - 1e-6) { cuts[i].push({ t: m.t, x: [i, j], p: m.p }); cuts[j].push({ t: m.u, x: [i, j], p: m.p }); }
  }
  if (!cuts.some((c) => c.length)) return [a, b];
  const wind = (q) => { let w = 0; for (const [i, j] of ends) { const [s, e] = [P[i], P[j]]; if (s[1] <= q[1]) { if (e[1] > q[1] && cross(s, e, q) > 0) w++; } else if (e[1] <= q[1] && cross(s, e, q) < 0) w--; } return w; };
  const next = new Map();
  ends.forEach(([i, j], e) => {
    const l = [{ k: `p${i}`, p: P[i], i }, ...cuts[e].sort((x, y) => x.t - y.t).map((c) => ({ k: `x${c.x}`, p: c.p, x: c.x })), { k: `p${j}`, p: P[j], i: j }];
    for (let q = 0; q + 1 < l.length; q++) {
      const [s, t] = [l[q], l[q + 1]];
      const d = Math.hypot(t.p[0] - s.p[0], t.p[1] - s.p[1]);
      if (d < 1e-6) continue;
      const n = [(-(t.p[1] - s.p[1]) / d) * 0.02, ((t.p[0] - s.p[0]) / d) * 0.02];
      const m = [(s.p[0] + t.p[0]) / 2, (s.p[1] + t.p[1]) / 2];
      const [u, v] = [wind([m[0] + n[0], m[1] + n[1]]), wind([m[0] - n[0], m[1] - n[1]])];
      if (!u === !v) continue;
      if (!next.has(s.k)) next.set(s.k, []);
      next.get(s.k).push({ s, t });
    }
  });
  const loops = [];
  for (const list of next.values()) while (list.length) {
    const loop = [];
    let e = list.pop();
    const stop = e.s.k;
    while (e) { loop.push(e.s); if (e.t.k === stop) break; const l = next.get(e.t.k); e = l && l.pop(); }
    if (loop.length > 2) loops.push(loop);
  }
  const put = (l) => loops.map((r) => r.map((v) => (v.x ? (meet(l, ...v.x) || v).p : l[v.i])));
  return [put(A), put(B)];
}

/* ---------- 앞면을 세모로 나누기: 구멍을 다리로 잇고 귀를 하나씩 잘라 냅니다 ---------- */
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const area = (l) => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const inside = (p, a, b, c) => cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9;
const within = (p, l) => { let k = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > p[1]) !== (l[j][1] > p[1]) && p[0] < ((l[j][0] - l[i][0]) * (p[1] - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) k = !k; return k; };
function fill(rings) {
  let base = 0;
  const all = rings.map((l) => { const r = l.map((p, i) => ({ p, i: base + i })); base += l.length; return { r, a: area(l) }; });
  const big = all.reduce((m, r) => (Math.abs(r.a) > Math.abs(m.a) ? r : m));
  const outer = all.filter((r) => Math.sign(r.a) === Math.sign(big.a));
  const holes = all.filter((r) => Math.sign(r.a) !== Math.sign(big.a));
  const tri = [];
  for (const o of outer) {
    let ring = o.a > 0 ? o.r.slice() : o.r.slice().reverse();
    const mine = holes.filter((h) => within(h.r[0].p, o.r.map((q) => q.p))).map((h) => (h.a < 0 ? h.r.slice() : h.r.slice().reverse())).sort((a, b) => Math.max(...b.map((q) => q.p[0])) - Math.max(...a.map((q) => q.p[0])));
    for (const h of mine) {
      let best = null;
      const edges = [ring, h].flatMap((l) => l.map((q, i) => [q, l[(i + 1) % l.length]]));
      h.forEach((q, j) => ring.forEach((r, i) => {
        const d = Math.hypot(q.p[0] - r.p[0], q.p[1] - r.p[1]);
        if (best && best.d <= d) return;
        const cut = edges.some(([s, e]) => { if ([s.i, e.i].some((k) => k === q.i || k === r.i)) return false; const [c1, c2, c3, c4] = [cross(q.p, r.p, s.p), cross(q.p, r.p, e.p), cross(s.p, e.p, q.p), cross(s.p, e.p, r.p)]; return c1 * c2 < 0 && c3 * c4 < 0; });
        // 다리는 고리의 안쪽으로 뻗어야 합니다
        const [pr, nx] = [ring[(i - 1 + ring.length) % ring.length], ring[(i + 1) % ring.length]];
        const convex = cross(pr.p, r.p, nx.p) >= 0;
        const okay = convex ? cross(pr.p, r.p, q.p) >= 0 && cross(r.p, nx.p, q.p) >= 0 : cross(pr.p, r.p, q.p) >= 0 || cross(r.p, nx.p, q.p) >= 0;
        if (!cut && okay) best = { d, i, j };
      }));
      ring = [...ring.slice(0, best.i + 1), ...h.slice(best.j), ...h.slice(0, best.j + 1), ...ring.slice(best.i)];
    }
    let guard = 0;
    while (ring.length > 3 && guard++ < 5000) {
      let pick = -1;
      let score = -1;
      for (let i = 0; i < ring.length; i++) {
        const [a, b, c] = [ring[(i - 1 + ring.length) % ring.length], ring[i], ring[(i + 1) % ring.length]];
        const s = cross(a.p, b.p, c.p);
        if (s <= 1e-7) { if (Math.abs(s) <= 1e-7) { pick = i; score = 9; break; } continue; }
        if (ring.some((q) => q.i !== a.i && q.i !== b.i && q.i !== c.i && inside(q.p, a.p, b.p, c.p))) continue;
        const l = Math.max(Math.hypot(a.p[0] - c.p[0], a.p[1] - c.p[1]), 1);
        const fat = s / (l * l);
        if (fat > score) { score = fat; pick = i; }
      }
      if (pick < 0) break;
      const [a, b, c] = [ring[(pick - 1 + ring.length) % ring.length], ring[pick], ring[(pick + 1) % ring.length]];
      if (score !== 9) tri.push(a.i, b.i, c.i);
      ring.splice(pick, 1);
    }
    if (ring.length === 3) tri.push(...ring.map((q) => q.i));
  }
  return tri;
}

/* ---------- 적기 ---------- */
const book = {};
for (const file of process.argv.slice(2)) {
  const f = open(file);
  const face = /Serif/.test(basename(file)) ? 'serif' : 'sans';
  const k = 1000 / f.em;
  const glyphs = {};
  for (const c of TEXT) {
    const g = f.index(c.codePointAt(0));
    const p = f.glyph(g);
    const [dx, dy] = f.push(g, p);
    const u0 = FROM[face];
    const thin = p.x.map((x, i) => [(x + dx[i] * u0) * k, (p.y[i] + dy[i] * u0) * k]);
    const black = p.x.map((x, i) => [(x + dx[i]) * k, (p.y[i] + dy[i]) * k]);
    const n = p.x.length;
    const raw = flatten(p, thin, black);
    const [ta, tb] = unite(raw.map((r) => r[0]), raw.map((r) => r[1]));
    const rings = ta.map((r, i) => [r, tb[i]]);
    const mix = (w) => rings.map(([a, b]) => a.map((q, i) => [q[0] + (b[i][0] - q[0]) * w, q[1] + (b[i][1] - q[1]) * w]));
    // 어느 두께에서 나누어야 다른 두께에서도 세모가 덜 뒤집히는지 봅니다
    let best = null;
    for (const w of [0.5, 0.3, 0.7, 0.15, 0.85, 0, 1]) {
      const t = fill(mix(w));
      let bad = 0;
      for (const u of [0, 0.25, 0.5, 0.75, 1]) { const l = mix(u).flat(); const whole = Math.abs(rings.reduce((s, _, i) => s + area(mix(u)[i]), 0)); let [neg, sum] = [0, 0]; for (let i = 0; i < t.length; i += 3) { const s = cross(l[t[i]], l[t[i + 1]], l[t[i + 2]]) / 2; sum += s; if (s < 0) neg -= s; } bad = Math.max(bad, (neg + Math.abs(sum - whole)) / whole); }
      if (!best || bad < best.bad - 1e-6) best = { bad, t, w };
    }
    const flat = (j) => rings.flatMap((r) => r[j].flatMap((q) => q.map((v) => Math.round(v))));
    glyphs[c] = { w: [Math.round((f.advance(g) + (dx[n + 1] - dx[n]) * u0) * k), Math.round((f.advance(g) + dx[n + 1] - dx[n]) * k)], n: rings.map((r) => r[0].length), a: flat(0), b: flat(1), i: best.t };
    console.log(face, c, `윤곽 ${rings.length}`, `점 ${rings.map((r) => r[0].length).join('+')}`, `세모 ${best.t.length / 3}`, `어긋남 ${(best.bad * 100).toFixed(2)}% (${best.w})`, glyphs[c].w.join('→'));
  }
  book[face] = glyphs;
}
writeFileSync(OUT, JSON.stringify(book));
console.log((JSON.stringify(book).length / 1024).toFixed(0), 'KB');
