// 3D를 켤 수 없는 브라우저에서 대신 거는 그림을 찍습니다: MODULES=node_modules가있는폴더 node still.mjs 주소 나올그림.jpg
//   npm i playwright sharp      주소는 이 저장소를 띄운 서버입니다 (python -m http.server)
//
// 모두 모인 자리를 네 배로 크게 그린 다음 줄여, 실금과 구멍 무늬가 끊기지 않게 합니다. 그늘이 그림의 끝에서 잘려 보이지 않게 가장자리는 바탕색으로 풀어 둡니다.
import { createRequire } from 'module';
import path from 'path';
const need = createRequire(path.resolve(process.env.MODULES || '.', 'node_modules/'));
const { chromium } = need('playwright');
const sharp = need('sharp');
const [, , url, out] = process.argv;
const [W, H, TOP, TALL, K] = [1720, 1040, 218, 810, 4];                  // 창의 크기, 잘라 쓸 띠의 위와 높이, 몇 배로 그릴지
const PAPER = '#f5f5f7';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
await page.goto(`${url}/index.html`);
await page.waitForFunction('window.__all', null, { timeout: 120000 });
const tiles = await page.evaluate(async ([top, tall, k]) => {
  const { stage, scroll, tick } = window.__page;
  stage.onframe = () => false;
  scrollTo(0, 1.62 * stage.h);
  scroll.jump(1.62);
  tick(140);
  const { cam, gl, scene, view, w, h } = stage;
  const wide = w / 4;                                                     // 한 번에 다 그리기에는 커서 네 폭으로 나눕니다
  gl.setPixelRatio(1);
  gl.setSize(wide * k, tall * k, false);
  return [0, 1, 2, 3].map((i) => {
    cam.setViewOffset(w, h, i * wide - (view.sx || 0), top - (view.sy || 0), wide, tall);
    cam.updateProjectionMatrix();
    gl.render(scene, cam);
    return gl.domElement.toDataURL('image/png').split(',')[1];
  });
}, [TOP, TALL, K]);
await browser.close();

const [w, h] = [2100, Math.round((2100 * TALL) / W)];
const all = await sharp({ create: { width: W * K, height: TALL * K, channels: 3, background: PAPER } }).composite(tiles.map((t, i) => ({ input: Buffer.from(t, 'base64'), left: (i * W * K) / 4, top: 0 }))).png().toBuffer();
const edge = (x1, y1, x2, y2, size) => `<linearGradient id="g${x1}${y1}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${[0, .25, .5, .75, 1].map((t) => `<stop offset="${t * size}" stop-color="${PAPER}" stop-opacity="${1 - t * t * (3 - 2 * t)}"/>`).join('')}</linearGradient><rect width="100%" height="100%" fill="url(#g${x1}${y1})"/>`;
const rim = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${edge(0, 0, 1, 0, .06)}${edge(1, 0, 0, 0, .06)}${edge(0, 1, 0, 0, .06)}</svg>`;
const { size } = await sharp(await sharp(all).resize(w, h).png().toBuffer()).composite([{ input: Buffer.from(rim) }]).jpeg({ quality: 82, progressive: true }).toFile(out);
console.log(out, `${w}×${h}`, `${(size / 1000).toFixed(0)}KB`);
