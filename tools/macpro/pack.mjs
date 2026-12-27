// Mac Pro의 부품을 줄이고 묶습니다. MODULES는 node_modules가 있는 폴더입니다.
//   node pack.mjs thin 날것폴더 줄인폴더
//   node pack.mjs pack 구운폴더 나올폴더          parts.glb와 parts.webp
//   node pack.mjs case 첫페이지폴더 나올폴더       assets/home/mac.glb에서 케이스와 Pro Display XDR만 덜어 studio.glb로
// 꼭짓점마다 자리, 방향, 색 그림의 좌표, [거칠기, 금속성, 제자리에서의 그늘, 떨어졌을 때의 그늘]을 적습니다.
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
const need = createRequire(path.resolve(process.env.MODULES || '.', 'x.js'));
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = need('@gltf-transform/extensions');
const { quantize, prune } = need('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await import(path.resolve(process.env.MODULES || '.', 'node_modules/meshoptimizer/index.js'));
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [, , job, from, to] = process.argv;
fs.mkdirSync(to, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const read = (g, wide) => {
  const f = (e) => { const b = fs.readFileSync(path.join(from, `${g}.${e}`)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  return [new Float32Array(f('v')), new Uint32Array(f('i')), wide];
};
const pick = (v, wide, cols) => { const n = v.length / wide; const o = new Float32Array(n * cols.length); for (let i = 0; i < n; i++) cols.forEach((c, k) => { o[i * cols.length + k] = v[i * wide + c]; }); return o; };
/** 세모가 쓰는 꼭짓점만 남기고 그래픽카드가 좋아하는 차례로 놓습니다 */
function tidy(v, wide, ix) {
  const [remap, count] = MeshoptEncoder.reorderMesh(ix, true, true);
  const o = new Float32Array(count * wide);
  remap.forEach((k, i) => { if (k !== 0xffffffff) o.set(v.subarray(i * wide, i * wide + wide), k * wide); });
  return o;
}
/** 가까이서 보는 것과 멀리서만 보는 것의 어긋남을 달리 허락합니다 (mm) */
const fine = (g) => (/^(fan\d|frame|cover|middle|blower|shell)/.test(g) ? 0.07 : 0.25);
const fewer = (v, wide, ix, cols, weigh, far) => MeshoptSimplifier.simplifyWithAttributes(ix, pick(v, wide, [0, 1, 2]), 3, pick(v, wide, cols), cols.length, weigh, null, 0, far / 1000, ['ErrorAbsolute', 'Prune'])[0];
async function write(doc, name) {
  await doc.transform(quantize({ quantizePosition: 15, quantizeNormal: 10, quantizeGeneric: 8, quantizeTexcoord: 13 }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(path.join(to, name), doc);
  console.log(name, (fs.statSync(path.join(to, name)).size / 1024).toFixed(0) + 'KB');
}

if (job === 'case') {
  const doc = await io.read(path.join(from, 'mac.glb'));
  for (const n of doc.getRoot().listNodes()) if (!/^(pro\/(case|grille|glass:case)|pdx\/)/.test(n.getName())) n.dispose();
  await doc.transform(prune());
  await write(doc, 'studio.glb');
} else {
  const book = JSON.parse(fs.readFileSync(path.join(from, 'book.json')));
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  let total = 0;
  for (const g of Object.keys(book)) {
    let [v, ix, wide] = read(g, job === 'thin' ? 10 : 12);
    if (job === 'thin') {
      ix = fewer(v, wide, ix, [3, 4, 5, 6, 7], [1, 1, 1, 6, 6], fine(g));
      v = tidy(v, wide, ix);
      fs.writeFileSync(path.join(to, `${g}.v`), Buffer.from(v.buffer));
      fs.writeFileSync(path.join(to, `${g}.i`), Buffer.from(ix.buffer, ix.byteOffset, ix.byteLength));
      console.log(g.padEnd(12), book[g].tris, '→', ix.length / 3);
      book[g] = { verts: v.length / wide, tris: ix.length / 3 };
    } else {
      ix = fewer(v, wide, ix, [3, 4, 5, 6, 7, 10, 11], [1, 1, 1, 6, 6, 0.6, 0.6], fine(g) * 1.6);   // 그늘을 재느라 나눈 면 가운데 그늘이 고른 것은 다시 합칩니다
      v = tidy(v, wide, ix);
      const put = (a, t) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
      const prim = doc.createPrimitive().setIndices(put(v.length / wide < 65536 ? new Uint16Array(ix) : ix, 'SCALAR'))
        .setAttribute('POSITION', put(pick(v, wide, [0, 1, 2]), 'VEC3')).setAttribute('NORMAL', put(pick(v, wide, [3, 4, 5]), 'VEC3'))
        .setAttribute('TEXCOORD_0', put(pick(v, wide, [6, 7]), 'VEC2')).setAttribute('_MAT', put(pick(v, wide, [8, 9, 10, 11]), 'VEC4'));
      scene.addChild(doc.createNode(g).setMesh(doc.createMesh(g).addPrimitive(prim)));
    }
    total += ix.length / 3;
  }
  console.log(total, 'tris');
  fs.copyFileSync(path.join(from, 'parts.webp'), path.join(to, 'parts.webp'));
  if (job === 'thin') fs.writeFileSync(path.join(to, 'book.json'), JSON.stringify(book));
  else await write(doc, 'parts.glb');
}
