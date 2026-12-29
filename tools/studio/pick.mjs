// 첫 페이지의 맥 묶음에서 Mac Studio 페이지에 서는 것만 꺼냅니다: MODULES=node_modules가있는폴더 node tools/studio/pick.mjs
// 도형과 압축은 그대로 두고 나머지 기기만 덜어 냅니다. 묶음을 만든 순서는 tools/home/make.sh에 있습니다.
import { createRequire } from 'module';
import path from 'path';
import { fileURLToPath } from 'url';
const at = path.resolve(process.env.MODULES || '.');
const need = createRequire(path.join(at, 'x.js'));
const { NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS } = need('@gltf-transform/extensions');
const { prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(path.join(at, 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const home = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(path.join(home, 'home/mac.glb'));
for (const n of doc.getRoot().listNodes()) if (!/^(macstudio|sd)\//.test(n.getName())) n.dispose();
await doc.transform(prune({ keepAttributes: true }));
await io.write(path.join(home, 'studio/studio.glb'), doc);
