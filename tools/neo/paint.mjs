// 멀리 놓인 MacBook Neo에 입힐 그림을 찍습니다: node tools/neo/paint.mjs 나올파일.png  (playwright가 있는 곳에서)
// 위에서 똑바로 내려다본 자판과 닫힌 덮개를 네 가지 색으로, 조명 없이 칠과 그늘만 담습니다. 윗줄은 자판, 아랫줄은 덮개이고 색의 차례는 family.json의 wear와 같습니다.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = path.resolve(import.meta.dirname, '../..'), kind = { html: 'text/html', js: 'text/javascript', json: 'application/json' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (q.url === '/x') { r.setHeader('content-type', 'text/html'); return r.end('<canvas id=c>'); } fs.readFile(f, (e, b) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', kind[f.split('.').pop()] || 'application/octet-stream'); r.end(b); }); }).listen(0);
const browser = await chromium.launch(); const page = await browser.newPage();
page.on('pageerror', (e) => console.error(e)); await page.goto(`http://localhost:${server.address().port}/x`);
const url = await page.evaluate(async () => {
  const { T } = await import('/js/stage.js'); const { Family } = await import('/js/family.js');
  const kin = new Family(); await kin.load('neo', 'assets/neo'); const { neo } = kin.of;
  const [w, h] = [512, 364], scene = new T.Scene(); scene.add(neo.root);
  const gl = new T.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
  gl.setSize(w * 4, h * 2, false); gl.outputColorSpace = T.LinearSRGBColorSpace; gl.autoClear = false; gl.setScissorTest(true); gl.setClearColor(0);
  const flat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uTable: { value: neo.table } },
    vertexShader: 'attribute vec3 _mat; uniform vec4 uTable[96]; flat varying vec3 vC; varying float vA; void main() { vC = uTable[int(_mat.x * 255. + .5) * 2].rgb; vA = _mat.y; vec4 p = modelMatrix * vec4(position, 1.); gl_Position = vec4(p.x / .1484, (.0346 - p.z) / .1056, -p.y * 4., 1.); }',
    fragmentShader: 'flat varying vec3 vC; varying float vA; void main() { gl_FragColor = vec4(pow(vC * mix(.3, 1., vA), vec3(1. / 2.2)), 1.); }' });
  neo.root.traverse((o) => { if (o.isMesh) { o.material = flat; o.frustumCulled = false; } }); neo.part.screen.visible = neo.part['glass:lid'].visible = false;
  for (const d of Object.values(neo.part)) if (d.userData.lining) d.userData.lining.visible = false;
  const cam = new T.PerspectiveCamera();
  for (let i = 0; i < 4; i++) for (const row of [0, 1]) {
    neo.wear(i); neo.open(row ? 0 : 110); neo.part.body.visible = !row; neo.part.lid.visible = !!row; scene.updateMatrixWorld(true);
    gl.setViewport(i * w, (1 - row) * h, w, h); gl.setScissor(i * w, (1 - row) * h, w, h); gl.clear(); gl.render(scene, cam);
  }
  return gl.domElement.toDataURL('image/png');
}).catch((e) => String(e)); if (!url.startsWith('data:')) throw new Error(url);
fs.writeFileSync(process.argv[2], Buffer.from(url.split(',')[1], 'base64'));
await browser.close(); server.close();
