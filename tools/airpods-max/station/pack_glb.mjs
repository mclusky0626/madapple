/* 좌표를 눌러 담습니다: MODULES=node_modules가 있는 폴더 node pack_glb.mjs 원본.glb 놓을.glb [좌표의 비트 수] */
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
const [from, to, bits = '14'] = process.argv.slice(2);
const doc = await io.read(from);
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: +bits, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8 }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc);
console.log(to, doc.getRoot().listMeshes().map((m) => `${m.getName()}:${m.listPrimitives()[0].getIndices().getCount() / 3}`).join(' '));
