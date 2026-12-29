/* 만든 모델을 웹에 올릴 크기로 줄입니다: MODULES=node_modules가 있는 폴더 node pack.mjs 작업폴더 의자.gltf 놓을폴더
   면은 그대로 두고 좌표만 눌러 담습니다. 의자의 그림은 WebP로 바꿉니다 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const need = createRequire(path.join(process.env.MODULES, 'x.js'));
const load = (n) => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { dedup, prune, weld, reorder, quantize, meshopt, textureCompress } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer');
const sharp = (await load('sharp')).default;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [work, chair, to] = process.argv.slice(2);
const squeeze = [dedup(), prune({ keepAttributes: true }), weld()];
const a = await io.read(`${work}/airtag-raw.glb`);
// 거울 같은 금속이라 법선을 16비트로 둡니다. meshopt()에 맡기면 8비트로 눌러, 비친 빛에 격자무늬가 생깁니다
await a.transform(...squeeze, reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 16 }));
a.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(`${to}/airtag.glb`, a);
const c = await io.read(chair);
await c.transform(...squeeze, textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, slots: /^(?!normal)/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [512, 512], slots: /normal/ }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(`${to}/chair.glb`, c);
for (const [n, d] of [['tag', a], ['chair', c]]) console.log(n, d.getRoot().listMeshes().map((m) => [m.getName(), ...m.listPrimitives().map((p) => `${p.getMaterial().getName()}:${p.getIndices().getCount() / 3}`)].join(' ')).join(' | '));
