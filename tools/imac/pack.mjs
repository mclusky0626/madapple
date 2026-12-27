// 구워 둔 iMac을 GLB 하나와 표 하나로 묶습니다: MODULES=node_modules가있는폴더 node pack.mjs 구운폴더 나올폴더
// 꼭짓점마다 자리, 방향, [재질 번호 / 255, 그늘]만 적습니다. 색과 거칠기, 화면의 자리는 imac.json에 있습니다.
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
const need = createRequire(path.resolve(process.env.MODULES || '.', 'x.js'));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { meshopt } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const [, , from, to] = process.argv;
const round = (v) => Math.round(v * 1e4) / 1e4;
const j = JSON.parse(fs.readFileSync(path.join(from, 'imac.json')));
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene();
const nodes = {};
for (const [key, n] of Object.entries(j.nodes)) {
  const b = fs.readFileSync(path.join(from, n.file));
  const v = n.verts;
  const f = (o, c) => new Float32Array(b.buffer.slice(b.byteOffset + o * 4, b.byteOffset + (o + c) * 4));
  const ix = new Uint32Array(b.buffer.slice(b.byteOffset + v * 40, b.byteOffset + v * 40 + n.tris * 12));
  const [remap, count] = MeshoptEncoder.reorderMesh(ix, true, true);
  const pull = (src, k) => { const o = new Float32Array(count * k); for (let i = 0; i < v; i++) if (remap[i] !== 0xffffffff) for (let c = 0; c < k; c++) o[remap[i] * k + c] = src[i * k + c]; return o; };
  const mat = pull(f(v * 6, v * 2), 2);
  for (let i = 0; i < count; i++) mat[i * 2] /= 255;
  const put = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
  const prim = doc.createPrimitive().setIndices(put(count < 65536 ? new Uint16Array(ix) : ix, 'SCALAR')).setAttribute('POSITION', put(pull(f(0, v * 3), 3), 'VEC3'));
  if (key !== 'screen') prim.setAttribute('NORMAL', put(pull(f(v * 3, v * 3), 3), 'VEC3')).setAttribute('_MAT', put(mat, 'VEC2'));
  scene.addChild(doc.createNode(`imac/${key}`).setMesh(doc.createMesh(`imac/${key}`).addPrimitive(prim)));
  nodes[key] = { lo: n.lo.map(round), hi: n.hi.map(round) };
}
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 12, quantizeGeneric: 8 }));
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(path.join(to, 'imac.glb'), doc);
fs.writeFileSync(path.join(to, 'imac.json'), JSON.stringify({ size: j.size.map(round), mats: j.mats.map((q) => [...q.color, q.rough, q.metal, q.alpha]), nodes, face: j.face, wear: j.wear }));
console.log(Object.values(j.nodes).reduce((s, n) => s + n.tris, 0), 'tris', (fs.statSync(path.join(to, 'imac.glb')).size / 1024).toFixed(0) + 'KB');
