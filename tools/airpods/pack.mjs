// GLB를 meshopt로 압축합니다: node pack.mjs 들어갈.glb 나올.glb
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// 가까이서 반사가 물결치지 않도록 방향(NORMAL)은 16비트로 둡니다. 겉면은 한 면도 줄이지 않고, 안쪽 검은 껍데기만 줄입니다.
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';

const [, , from, to] = process.argv;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const DARK = 13;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  const [I, X, P] = [p.getIndices().getArray(), p.getAttribute('_PART').getArray(), p.getAttribute('POSITION').getArray()];
  const [keep, dark] = [[], []];
  for (let i = 0; i < I.length; i += 3) (Math.round(X[I[i] * 2]) === DARK ? dark : keep).push(I[i], I[i + 1], I[i + 2]);
  const [less] = dark.length ? MeshoptSimplifier.simplify(new Uint32Array(dark), P, 3, Math.floor(dark.length / 12) * 3, 0.0012, ['LockBorder']) : [[]];
  p.getIndices().setArray(new Uint32Array([...keep, ...less]));
  compactPrimitive(p);
  console.log(m.getName(), I.length / 3, '->', (keep.length + less.length) / 3);
}
await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 16, quantizeTexcoord: 14, quantizeGeneric: 16 }));
await io.write(to, doc);
console.log((fs.statSync(to).size / 1024).toFixed(0) + 'KB');
