// GLB를 meshopt로 압축합니다: node pack.mjs 들어갈.glb 나올.glb
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// 가까이서 반사가 물결치지 않도록 방향(NORMAL)은 16비트로 두고, 면은 하나도 줄이지 않습니다.
import fs from 'fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const [, , from, to] = process.argv;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeNormal: 16, quantizeTexcoord: 14, quantizeGeneric: 16 }));
await io.write(to, doc);
console.log((fs.statSync(to).size / 1024).toFixed(0) + 'KB');
