// 첫 페이지에서 멀리 놓일 헤드셋. 압축하기 전의 avp.glb에서 만든다.
// node tools/vision/home.mjs avp.glb assets/vision/home.glb
// npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, simplify, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , from, to] = process.argv;
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(from);
for (const image of doc.getRoot().listTextures()) {
  image.setImage(await sharp(image.getImage()).resize(224, 224, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 }).toBuffer());
}
await doc.transform(
  simplify({ simplifier: MeshoptSimplifier, ratio: .24, error: .003 }),
  dedup(), prune(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 12, quantizeTexcoord: 13 })
);
await io.write(to, doc);
