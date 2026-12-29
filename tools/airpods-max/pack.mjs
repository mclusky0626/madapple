/* 꺼낸 모델을 웹에 올릴 크기로 눌러 담습니다: MODULES=node_modules가 있는 폴더 node pack.mjs 작업폴더 놓을폴더
   면은 그대로 두고 좌표만 누릅니다. 매끈한 금속에 비친 빛에 격자무늬가 생기지 않도록 법선은 16비트로 둡니다 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const need = createRequire(path.join(process.env.MODULES, 'x.js'));
const load = (n) => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { reorder, quantize } = await load('@gltf-transform/functions');
const { MeshoptEncoder } = await load('meshoptimizer');
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const [work, to] = process.argv.slice(2);
const doc = await io.read(`${work}/max-raw.glb`);
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 16, quantizeTexcoord: 16 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(`${to}/max.glb`, doc);
console.log(doc.getRoot().listMeshes().map((m) => `${m.getName()}:${m.listPrimitives()[0].getIndices().getCount() / 3}`).join(' '));
