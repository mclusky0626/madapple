// 다듬어 둔 기기의 면을 줄입니다: MODULES=node_modules가있는폴더 node thin.mjs 다듬은폴더 줄인폴더 [이름 …]
//   npm i meshoptimizer
//
// 모양만 보고 줄이면 안 됩니다. 옆면과 등판이 만나는 둥근 모서리에서 점 하나가 빠지면, 옆을 보던 방향이 넓은 등판까지 번져 평평한 면이 얼룩져 보입니다.
// 부품과 부품, 재질과 재질이 맞닿은 가장자리의 점도 그대로 둡니다. 부품의 것은 양쪽에서 따로 빠지면 그 사이가 바늘구멍처럼 비칩니다.
// 그래서 면이 보는 방향과 그림의 밝기가 달라지는 것도 어긋난 것으로 셉니다. 면의 수는 정해 두지 않고, 어긋남이 허락한 만큼에 닿으면 멈춥니다.
import fs from 'fs';
import path from 'path';
import { rims } from './rims.mjs';
const { MeshoptSimplifier: S } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await S.ready;
const [, , from, to, ...only] = process.argv;
fs.mkdirSync(to, { recursive: true });
const WIDE = 11;                                      // 꼭짓점 하나에 적힌 수: 자리 3, 방향 3, [재질, 그늘, 떼어 놓았을 때의 그늘], 격자의 자리 2
// 허락하는 어긋남 (mm)과, 방향이 어긋난 것을 얼마나 무겁게 볼지. 앞으로 나왔을 때 한 픽셀이 폰은 0.14mm, iPad와 노트북은 0.23mm, 책상 위의 것은 0.5mm쯤입니다
const LIMIT = {
  air: [0.045, 1], i17: [0.045, 1], i17e: [0.045, 1], ipad: [0.07, 1.4], mini: [0.07, 1.4], ipadair: [0.07, 1.4], 'ipadair/kit': [0.1, 1.4],
  mba13: [0.08, 1.4], mba15: [0.08, 1.4], neo: [0.08, 1.4], imac: [0.12, 1.6], macmini: [0.05, 1], macstudio: [0.07, 1], sd: [0.12, 1.6], sdx: [0.12, 1.6], pdx: [0.12, 1.6], pro: [0.12, 1.6], 'pro/inside': [0.6, 1],
};
for (const name of only.length ? only : Object.keys(LIMIT).filter((k) => !k.includes('/'))) {
  const j = JSON.parse(fs.readFileSync(path.join(from, `${name}.json`)));
  const line = [];
  for (const [key, n] of Object.entries(j.nodes)) {
    const b = fs.readFileSync(path.join(from, n.file));
    const v = n.verts;
    const f = (o, c) => new Float32Array(b.buffer.slice(b.byteOffset + v * o * 4, b.byteOffset + v * (o + c) * 4));
    const all = [[f(0, 3), 3], [f(3, 3), 3], [f(6, 3), 3], [f(9, 2), 2]];
    let ix = new Uint32Array(b.buffer.slice(b.byteOffset + v * WIDE * 4, b.byteOffset + v * WIDE * 4 + n.tris * 12));
    if (n.tris > 150) {
      const [far, w] = LIMIT[`${name}/${key}`] || LIMIT[name];
      const look = new Float32Array(v * 4);
      for (let i = 0; i < v; i++) { look.set(all[1][0].subarray(i * 3, i * 3 + 3), i * 4); look[i * 4 + 3] = all[2][0][i * 3 + 1]; }
      const rough = key === 'kit' || key === 'inside';
      [ix] = S.simplifyWithAttributes(ix, all[0][0], 3, look, 4, [w, w, w, w / 2], rough ? null : rims(all[0][0], all[2][0]), 0, far / 1000, rough ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute', 'Prune', 'LockBorder']);
    }
    const id = new Int32Array(v).fill(-1);
    let count = 0;
    for (const i of ix) if (id[i] < 0) id[i] = count++;
    const pull = ([src, k]) => { const o = new Float32Array(count * k); for (let i = 0; i < v; i++) if (id[i] >= 0) for (let c = 0; c < k; c++) o[id[i] * k + c] = src[i * k + c]; return Buffer.from(o.buffer); };
    fs.writeFileSync(path.join(to, n.file), Buffer.concat([...all.map(pull), Buffer.from(ix.map((i) => id[i]).buffer)]));
    line.push(`${key} ${n.tris} → ${ix.length / 3}`);
    Object.assign(n, { verts: count, tris: ix.length / 3 });
  }
  fs.writeFileSync(path.join(to, `${name}.json`), JSON.stringify(j));
  console.log(name.padEnd(10), line.join('  '));
}
