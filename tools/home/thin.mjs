// 다듬어 둔 기기의 면을 줄입니다: MODULES=node_modules가있는폴더 node thin.mjs 다듬은폴더 줄인폴더 [이름 …]
//   npm i meshoptimizer
// 부분마다 [남길 면의 수, 허락하는 어긋남(mm)]. 맥 프로의 속은 케이스를 들 때만 잠깐 보이므로 재질이 갈리는 선까지 줄입니다. 적지 않은 것은 family.py가 적어 둔 어긋남까지만 줄입니다.
import fs from 'fs';
import path from 'path';
const { MeshoptSimplifier: S } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await S.ready;
const [, , from, to, ...only] = process.argv;                  // 이름 뒤에 :수를 붙이면 몸체에 그만큼 남깁니다 (imac:26000)
fs.mkdirSync(to, { recursive: true });
const WANT = {
  air: { body: [9000, 0.2], 'glass:body': [1100, 0.2] }, i17: { body: [9000, 0.2], 'glass:body': [1300, 0.2] }, i17e: { body: [6800, 0.2], 'glass:body': [700, 0.2] },
  ipad: { body: [6600, 0.3] }, mini: { body: [6600, 0.3], pencil: [1100, 0.3] }, ipadair: { body: [6200, 0.3], kit: [15000, 0.4], pencil: [1100, 0.3] },
  mba13: { body: [17000, 0.4], lid: [1700, 0.2] }, mba15: { body: [17000, 0.4], lid: [1700, 0.2] }, neo: { body: [18000, 0.4], lid: [2200, 0.2] },
  imac: { body: [14000, 0.25], stand: [1300, 0.4] }, macmini: { body: [13000, 0.25] }, macstudio: { body: [13000, 0.25] },
  sd: { body: [5000, 0.25], stand: [2000, 0.3] }, sdx: { body: [5000, 0.25], stand: [2800, 0.3] }, pdx: { body: [2600, 0.3], stand: [2800, 0.4] },
  pro: { case: [6000, 0.3], body: [6000, 0.3], inside: [24000, 1.5, 'Permissive'] },
};
// 줄이지 않고 그대로 두는 세모: 맥 미니의 바닥에 닿는 둥근 판과 거기 새긴 이름, 전원 버튼의 표시. 세모의 한가운데 [x, y, z] (m)로 고릅니다
const KEEP = { macmini: ([x, y, z]) => (y < 0.0012 && Math.hypot(x, z) < 0.0485) || (y > 0.006 && y < 0.0072 && Math.hypot(x + 0.0471, z + 0.047) < 0.0045) };
for (const word of only.length ? only : Object.keys(WANT)) {
  const [name, count1] = word.split(':');
  if (count1) WANT[name].body[0] = +count1;
  const j = JSON.parse(fs.readFileSync(path.join(from, `${name}.json`)));
  const line = [];
  for (const [key, n] of Object.entries(j.nodes)) {
    const b = fs.readFileSync(path.join(from, n.file));
    const f = (o, c) => new Float32Array(b.buffer.slice(b.byteOffset + o * 4, b.byteOffset + (o + c) * 4));
    const v = n.verts;
    const all = [f(0, v * 3), f(v * 3, v * 3), f(v * 6, v * 2), f(v * 8, v * 2)];
    let ix = new Uint32Array(b.buffer.slice(b.byteOffset + v * 40, b.byteOffset + v * 40 + n.tris * 12));
    let got = 0;
    if (n.tris > 150) {
      const [want, far, ...more] = WANT[name][key] || [0, j.err];
      // 방향이 0.1만큼 돌아가거나 그림의 밝기가 0.2만큼 달라지는 것을 err만큼 어긋난 것으로 칩니다
      const e = j.err / 1000 / S.getScale(all[0], 3);
      const near = new Float32Array(v * 4);
      for (let i = 0; i < v; i++) { near.set(all[1].subarray(i * 3, i * 3 + 3), i * 4); near[i * 4 + 3] = all[2][i * 2 + 1]; }
      const stay = [];
      let lock = null;
      if (KEEP[name] && key === 'body') {
        lock = new Uint8Array(v);
        const rest = [];
        for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; const keep = KEEP[name]([0, 1, 2].map((c) => (all[0][t[0] * 3 + c] + all[0][t[1] * 3 + c] + all[0][t[2] * 3 + c]) / 3)); (keep ? stay : rest).push(...t); if (keep) for (const k of t) lock[k] = 1; }
        ix = Uint32Array.from(rest);
      }
      [ix, got] = S.simplifyWithAttributes(ix, all[0], 3, near, 4, [e / 0.1, e / 0.1, e / 0.1, e / 0.2], lock, Math.min(want * 3, ix.length), far / 1000, ['ErrorAbsolute', 'Prune', ...more]);
      if (stay.length) ix = Uint32Array.from([...ix, ...stay]);
    }
    const id = new Int32Array(v).fill(-1);
    let count = 0;
    for (const i of ix) if (id[i] < 0) id[i] = count++;
    const pull = (src, k) => { const o = new Float32Array(count * k); for (let i = 0; i < v; i++) if (id[i] >= 0) for (let c = 0; c < k; c++) o[id[i] * k + c] = src[i * k + c]; return o; };
    fs.writeFileSync(path.join(to, n.file), Buffer.concat([...[3, 3, 2, 2].map((k, i) => Buffer.from(pull(all[i], k).buffer)), Buffer.from(Uint32Array.from(ix, (i) => id[i]).buffer)]));
    Object.assign(n, { verts: count, tris: ix.length / 3 });
    line.push(`${key} ${n.tris} (${(got * 1000).toFixed(2)}mm)`);
  }
  fs.writeFileSync(path.join(to, `${name}.json`), JSON.stringify(j));
  console.log(name.padEnd(10), line.join('  '));
}
