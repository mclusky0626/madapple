// 구워 둔 기기를 무리마다 GLB 하나로 묶습니다: MODULES=node_modules가있는폴더 node pack.mjs 구운폴더 나올폴더 [무리 …]
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
//
// 꼭짓점마다 자리, 방향, [재질 번호 / 255, 그늘, (떼어 놓는 것만) 떼어 놓았을 때의 그늘]만 적습니다. 색과 거칠기, 화면의 자리, 덮개의 축은 family.json에 있습니다.
// 세모는 두 벌입니다. 앞의 것은 가까이서 볼 것이고, 그 뒤에 이어 적은 것(far)은 모두 모여 한 픽셀이 0.6mm를 넘을 때 쓸 성긴 것입니다. 꼭짓점은 함께 씁니다.
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { rims } from './rims.mjs';
const need = createRequire(path.resolve(process.env.MODULES || '.', 'x.js'));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { quantize } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);

const [, , from, to, ...only] = process.argv;
const GROUPS = { iphone: ['air', 'i17', 'i17e'], ipad: ['ipad', 'mini', 'ipadair'], mac: ['mba13', 'mba15', 'neo', 'imac', 'macmini', 'macstudio', 'sd', 'sdx', 'pdx', 'pro'] };
const WIDE = 11;
const LATTICE = 400;                                          // 격자와 구멍의 자리는 40cm를 1로 적습니다 (mm)
const FAR = 0.45;                                             // 성긴 세모가 어긋나도 되는 만큼 (mm)
const round = (v, k = 1e4) => Math.round(v * k) / k;
/** 꼭짓점은 그대로 두고 세모의 차례만 그래픽카드가 좋아하는 대로 바꿉니다 */
function tidy(ix) {
  const out = new Uint32Array(ix);
  const [remap, count] = MeshoptEncoder.reorderMesh(out, true, true);
  const back = new Uint32Array(count);
  remap.forEach((to, i) => { if (to !== 0xffffffff) back[to] = i; });
  return out.map((i) => back[i]);
}
/** 화면이나 통풍구 판의 가장자리를 0.8mm 넓히고 0.05mm 물려 둘레의 테두리 밑으로 밀어 넣습니다. 둘이 꼭 맞닿기만 하면 자리를 반올림하거나 테두리의 세모를 줄인 만큼 벌어져, 그 사이로 뒤가 한 점씩 비칩니다.
    way(i)는 그 자리의 면이 보는 방향입니다. 점마다 넓힌 만큼(mm)을 돌려줍니다 */
function tuck(at, ix, way) {
  const [p, id] = [(i) => at.subarray(i * 3, i * 3 + 3), (i) => [...at.subarray(i * 3, i * 3 + 3)].map((x) => Math.round(x * 1e6)).join()];
  const [edge, out] = [new Map(), new Map()];
  for (let t = 0; t < ix.length; t++) {
    const [a, b, c] = [ix[t], ix[t - (t % 3) + ((t + 1) % 3)], ix[t - (t % 3) + ((t + 2) % 3)]];
    const k = [id(a), id(b)].sort().join('|');
    edge.set(k, edge.has(k) ? null : [a, b, c]);
  }
  for (const [a, b, c] of [...edge.values()].filter(Boolean)) {   // 한쪽에만 세모가 있는 변이 가장자리입니다
    const [d, e, n] = [p(b).map((x, i) => x - p(a)[i]), p(a).map((x, i) => x - p(c)[i]), way(a)];
    const w = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
    const s = Math.sign(w[0] * e[0] + w[1] * e[1] + w[2] * e[2]) / (Math.hypot(...w) || 1);
    for (const i of [a, b]) out.set(id(i), [...(out.get(id(i)) || []), w.map((x) => x * s)]);
  }
  const go = Array.from({ length: at.length / 3 }, (_, i) => {
    const [f, g] = out.get(id(i)) || [];
    const k = f ? 0.8 / Math.max(0.5, 1 + f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) : 0;
    return [0, 1, 2].map((c) => (k ? (f[c] + g[c]) * k : 0));
  });
  go.forEach((m, i) => m.forEach((x, c) => { at[i * 3 + c] += (x - way(i)[c] * 0.05) / 1000; }));
  return go;
}
const book = {};
for (const [group, names] of Object.entries(GROUPS)) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  const total = [0, 0];
  for (const name of names) {
    const j = JSON.parse(fs.readFileSync(path.join(from, `${name}.json`)));
    const nodes = {};
    for (const [key, n] of Object.entries(j.nodes)) {
      const b = fs.readFileSync(path.join(from, n.file));
      const v = n.verts;
      const f = (o, c) => new Float32Array(b.buffer.slice(b.byteOffset + v * o * 4, b.byteOffset + v * (o + c) * 4));
      const near = new Uint32Array(b.buffer.slice(b.byteOffset + v * WIDE * 4, b.byteOffset + v * WIDE * 4 + n.tris * 12));
      const [remap, count] = MeshoptEncoder.reorderMesh(near, true, true);
      const pull = (src, k, cols = [...Array(k).keys()]) => { const o = new Float32Array(count * cols.length); for (let i = 0; i < v; i++) if (remap[i] !== 0xffffffff) cols.forEach((c, x) => { o[remap[i] * cols.length + x] = src[i * k + c]; }); return o; };
      const [at, dir, two] = [pull(f(0, 3), 3), pull(f(3, 3), 3), 'apart' in j && key !== 'screen'];
      const cup = key === 'grille' && pull(f(9, 2), 2);
      if (key === 'screen') tuck(at, near, () => [0, j.face.v[2], -j.face.v[1]]);
      if (j.holes && cup) tuck(at, near, (i) => dir.subarray(i * 3, i * 3 + 3)).forEach(([x, y, z], i) => { cup[i * 2] += Math.sign(x) * Math.hypot(x, z) / LATTICE; cup[i * 2 + 1] += y / LATTICE; });      // 넓힌 만큼 구멍의 자리도 옮겨 적습니다
      const mat = pull(f(6, 3), 3, two ? [0, 1, 2] : [0, 1]);
      const wide = two ? 3 : 2;
      nodes[key] = { lo: n.lo.map((x) => round(x)), hi: n.hi.map((x) => round(x)), ...(!/^(screen|glass|grille|inside)/.test(key) && { skin: n.skin }) };
      let ix = near;
      if (n.tris > 400) {
        const look = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) { look.set(dir.subarray(i * 3, i * 3 + 3), i * 4); look[i * 4 + 3] = mat[i * wide + 1]; }
        const [few] = MeshoptSimplifier.simplifyWithAttributes(near, at, 3, look, 4, [1, 1, 1, 0.5], /kit|inside/.test(key) ? null : rims(at, mat, wide), 0, FAR / 1000, ['ErrorAbsolute', 'Prune']);
        if (few.length < near.length * 0.8) { ix = Uint32Array.from([...near, ...tidy(few)]); nodes[key].far = [near.length, few.length]; }
      }
      total[0] += n.tris;
      total[1] += (nodes[key].far?.[1] ?? near.length) / 3;
      for (let i = 0; i < count; i++) mat[i * wide] /= 255;
      const put = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
      const prim = doc.createPrimitive().setIndices(put(count < 65536 ? new Uint16Array(ix) : ix, 'SCALAR')).setAttribute('POSITION', put(at, 'VEC3'));
      if (key !== 'screen') prim.setAttribute('NORMAL', put(dir, 'VEC3')).setAttribute('_MAT', put(mat, `VEC${wide}`));
      if (cup) prim.setAttribute('_CUP', put(cup, 'VEC2'));
      const id = `${name}/${key}`;
      scene.addChild(doc.createNode(id).setMesh(doc.createMesh(id).addPrimitive(prim)));
    }
    book[name] = { group, size: j.size.map((x) => round(x)), mats: j.mats.map((q) => [...q.color, q.rough, q.metal, q.alpha, ...(j.seam?.[0] === q.name ? [j.seam[1] / 100, j.nodes[j.seam[2]]?.skin ?? j.mats.findIndex((m) => m.name === j.seam[2])] : [])]), names: j.mats.map((q) => q.name), nodes };
    for (const k of ['face', 'hinge', 'cups', 'holes', 'apart']) if (j[k]) book[name][k] = j[k];
  }
  if (only.length && !only.includes(group)) continue;
  await doc.transform(quantize({ pattern: /^(?!_CUP)/, quantizePosition: 16, quantizeNormal: 12, quantizeGeneric: 8, quantizeTexcoord: 14 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const file = path.join(to, `${group}.glb`);
  await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(file, doc);
  console.log(`${group}.glb`, total.join(' / '), 'tris', (fs.statSync(file).size / 1024).toFixed(0) + 'KB');
}
fs.writeFileSync(path.join(to, 'family.json'), JSON.stringify(book));
