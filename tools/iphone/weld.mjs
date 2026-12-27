// 부품과 부품이 맞닿은 가장자리의 실틈을 없앱니다: MODULES=node_modules가있는폴더 node weld.mjs 받은.glb 나올.glb
//   npm i meshoptimizer
//
// 자리는 부품마다 다른 눈금의 정수로 적혀 있어, 원본에서 한자리이던 두 부품의 꼭짓점이 0.002 – 0.006mm씩 어긋납니다. 크게 다가가면 그 틈으로 속이 비쳐
// 카메라 둘레에 까만 점이 줄지어 찍힙니다. 몸체에 닿는 부품을 모두 몸체의 눈금으로 옮겨 적고, 가까운 꼭짓점은 똑같은 자리로 모읍니다.
// 한쪽에만 있는 꼭짓점은 맞은편의 변에서 조금 어긋나므로, 그 변 안쪽으로 0.004mm 밀어 넣어 겹치게 합니다. 자리 말고는 한 바이트도 건드리지 않습니다.
import fs from 'fs';
import path from 'path';
const { MeshoptEncoder, MeshoptDecoder } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);

const NEAR = 8e-6;                                                      // 이보다 가까운 가장자리의 꼭짓점은 원본에서 한자리이던 것입니다 (m)
const LAP = 4e-6;                                                       // 맞은편의 변 안으로 밀어 넣는 만큼 (m)
const ORDER = ['body', 'bands', 'bits', 'flash', 'bezel', 'screen', 'clear'];      // 앞의 것에 뒤의 것을 맞춥니다
const [, , from, to] = process.argv;
const file = fs.readFileSync(from);
const long = file.readUInt32LE(12);
const book = JSON.parse(file.subarray(20, 20 + long));
const bin = file.subarray(28 + long);
const EXT = 'EXT_meshopt_compression';
const spot = (v) => v.extensions?.[EXT] ?? v;                           // 압축한 것은 확장에 진짜 자리가 적혀 있습니다
const bytes = book.bufferViews.map((v) => bin.subarray(spot(v).byteOffset ?? 0, (spot(v).byteOffset ?? 0) + spot(v).byteLength));

/** 부품의 자리(int16 네 개씩)와 세모 */
function read(name) {
  const node = book.nodes.find((n) => n.name === name);
  const [p] = book.meshes[node.mesh].primitives;
  const open = (i, make) => {
    const a = book.accessors[i], v = book.bufferViews[a.bufferView], e = v.extensions[EXT];
    const out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bytes[a.bufferView], e.mode, e.filter);
    return make(out, a, e.byteStride);
  };
  const at = book.accessors[p.attributes.POSITION];
  const ints = open(p.attributes.POSITION, (b, a, wide) => { const all = new Int16Array(b.buffer), k = wide / 2, s = (a.byteOffset ?? 0) / 2; return Int16Array.from({ length: a.count * 3 }, (_, i) => all[Math.floor(i / 3) * k + s + (i % 3)]); });
  const ix = open(p.indices, (b, a) => { const s = (a.byteOffset ?? 0) / (a.componentType === 5125 ? 4 : 2); return Uint32Array.from((a.componentType === 5125 ? new Uint32Array(b.buffer) : new Uint16Array(b.buffer)).subarray(s, s + a.count)); });
  return { name, node, at, ints, ix };
}
const SPAN = 32767;
const parts = ORDER.map(read);
const { translation: T, scale: [S] } = parts[0].node;                   // 몸체의 눈금
const grid = (v, c) => ((v - T[c]) / S) * SPAN;
/** 한 번만 쓰인 변들과 거기에 놓인 꼭짓점. 부품의 가장자리입니다 */
function rim({ ints, ix }) {
  const key = (i) => `${ints[i * 3]},${ints[i * 3 + 1]},${ints[i * 3 + 2]}`;
  const id = new Map(), at = Array.from({ length: ints.length / 3 }, (_, i) => { const k = key(i); if (!id.has(k)) id.set(k, id.size); return id.get(k); });
  const seen = new Map();
  for (let t = 0; t < ix.length; t += 3) for (let c = 0; c < 3; c++) { const [a, b] = [at[ix[t + c]], at[ix[t + (c + 1) % 3]]].sort((x, y) => x - y); if (a !== b) { const k = `${a},${b}`; seen.set(k, seen.has(k) ? null : [ix[t + c], ix[t + (c + 1) % 3], ix[t + (c + 2) % 3]]); } }
  const lone = [...seen.values()].filter(Boolean), edge = new Set(lone.flatMap(([a, b]) => [at[a], at[b]]));
  return { edge: at.map((k) => edge.has(k)), lone };                    // lone: 변의 두 끝과, 그 세모의 나머지 꼭짓점
}
const cell = (v) => v.map((x) => Math.floor(x / CELL));
const CELL = (NEAR / S) * SPAN;
const known = new Map();                                                // 자리를 정한 가장자리의 꼭짓점들
const near = (v) => {
  const [x, y, z] = cell(v);
  let best = null, far = CELL * CELL;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of known.get(`${x + i},${y + j},${z + k}`) || []) { const d = (q[0] - v[0]) ** 2 + (q[1] - v[1]) ** 2 + (q[2] - v[2]) ** 2; if (d < far) [best, far] = [q, d]; }
  return [best, Math.sqrt(far)];
};
for (const p of parts) {
  const { node, ints } = p, { edge } = rim(p), s = node.scale[0], t = node.translation;
  const out = new Int16Array(ints.length), mine = [];
  let met = 0, most = 0;
  for (let i = 0; i < ints.length / 3; i++) {
    const v = p === parts[0] ? [...ints.subarray(i * 3, i * 3 + 3)] : [0, 1, 2].map((c) => grid((ints[i * 3 + c] / SPAN) * s + t[c], c));
    const [q, d] = edge[i] && p !== parts[0] ? near(v) : [null, 0];
    if (q) { met++; most = Math.max(most, d); }
    const r = q || v.map((x) => Math.max(-SPAN, Math.min(SPAN, Math.round(x))));
    out.set(r, i * 3);
    if (edge[i]) mine.push(r);
  }
  for (const r of mine) { const k = cell(r).join(); if (!known.has(k)) known.set(k, []); known.get(k).push(r); }
  console.log(p.name.padEnd(7), ints.length / 3, '가장자리', edge.filter(Boolean).length, '모은 것', met, '가장 멀던 것', `${((most / SPAN) * S * 1e6).toFixed(1)}µm`);
  p.ints = out;
  p.moved = p !== parts[0];
}

/* 한쪽에만 있는 꼭짓점 */
const sub = (a, b) => a.map((v, c) => v - b[c]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const lines = [], ends = new Map();                                     // 가장자리의 변들과, 가장자리 꼭짓점의 자리들
for (const p of parts) {
  const { edge, lone } = rim(p), at = (i) => [...p.ints.subarray(i * 3, i * 3 + 3)];
  for (const [a, b, c] of lone) {
    const [A, B, C] = [at(a), at(b), at(c)], w = sub(B, A), L = Math.sqrt(dot(w, w));
    if (L < CELL * 2) continue;
    const e = w.map((v) => v / L), v = sub(C, A), k = dot(v, e), u = v.map((x, i) => x - e[i] * k), far = Math.sqrt(dot(u, u));
    if (far > 1) lines.push({ A, e, L, u: u.map((x) => x / far) });
  }
  edge.forEach((on, i) => { if (on) ends.set(at(i).join(), at(i)); });
}
const push = new Map();
for (const [k, v] of ends) {
  let far = CELL;
  for (const { A, e, L, u } of lines) {
    const w = sub(v, A), x = dot(w, e);
    if (x < CELL || x > L - CELL) continue;
    const off = w.map((q, c) => q - e[c] * x), d = Math.sqrt(dot(off, off));
    if (d < far) { far = d; push.set(k, A.map((q, c) => Math.round(q + e[c] * x + u[c] * (LAP / S) * SPAN))); }
  }
}
for (const p of parts) for (let i = 0; i < p.ints.length; i += 3) { const v = push.get(p.ints.subarray(i, i + 3).join()); if (v) { p.ints.set(v, i); p.moved = true; } }
console.log('밀어 넣은 꼭짓점', push.size);

for (const { name, node, at, ints, moved } of parts) {
  if (!moved) continue;
  Object.assign(node, { translation: [...T], scale: [S, S, S] });
  const n = ints.length / 3, wide = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) wide.set(ints.subarray(i * 3, i * 3 + 3), i * 4);
  const e = book.bufferViews[at.bufferView].extensions[EXT];
  if (e.byteStride !== 8 || (at.byteOffset ?? 0) || e.count !== n) throw new Error(`${name}: 자리만 따로 적혀 있지 않습니다`);
  bytes[at.bufferView] = Buffer.from(MeshoptEncoder.encodeVertexBuffer(new Uint8Array(wide.buffer), n, 8));
  for (const [k, f] of [['min', Math.min], ['max', Math.max]]) at[k] = [0, 1, 2].map((c) => { let m = ints[c]; for (let i = c; i < ints.length; i += 3) m = f(m, ints[i]); return m; });
}
let end = 0;
book.bufferViews.forEach((v, i) => { const s = spot(v); s.byteOffset = end; s.byteLength = bytes[i].length; end = (end + bytes[i].length + 3) & ~3; });
book.buffers[0].byteLength = end;
const body = Buffer.alloc(end);
bytes.forEach((b, i) => b.copy ? b.copy(body, spot(book.bufferViews[i]).byteOffset) : body.set(b, spot(book.bufferViews[i]).byteOffset));
const text = Buffer.from(JSON.stringify(book)), head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
const top = Buffer.alloc(20), mid = Buffer.alloc(8);
top.write('glTF'); [2, 28 + head.length + end, head.length].forEach((n, i) => top.writeUInt32LE(n, 4 + i * 4)); top.write('JSON', 16);
mid.writeUInt32LE(end, 0); mid.write('BIN\0', 4);
fs.writeFileSync(to, Buffer.concat([top, head, mid, body]));
console.log(`${file.length} → ${28 + head.length + end} 바이트`);
