// 첫 페이지의 맥 묶음에서 MacBook Neo만 떼어 냅니다: MODULES=node_modules가있는폴더 node tools/neo/pick.mjs
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
// 모델은 tools/home/으로 다듬은 그대로이고, 색과 덮개의 축도 assets/home/family.json의 것을 함께 씁니다.
import { createRequire } from 'module';
import path from 'path';
const need = createRequire(path.resolve(process.env.MODULES || '.', 'x.js'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const home = path.resolve(import.meta.dirname, '../../assets');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(home, 'home/mac.glb'));
for (const n of doc.getRoot().listNodes()) if (n.getMesh() && !n.getName().startsWith('neo/')) { n.getMesh().dispose(); n.dispose(); }
await doc.transform(prune({ keepAttributes: true, keepLeaves: true }));
console.log(doc.getRoot().listNodes().map((n) => `${n.getName()} ${n.getMesh()?.listPrimitives()[0].getIndices().getCount() / 3}`));
await io.write(path.join(home, 'neo/neo.glb'), doc);
