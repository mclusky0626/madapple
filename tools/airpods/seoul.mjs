// 강 건너 서울(tools/airpods/seoul.html)을 조각조각 그려 빛의 양을 그대로 내려받습니다.
//   npx http-server -p 8123 .                      (저장소를 여는 서버)
//   node tools/airpods/seoul.mjs http://localhost:8123 /tmp/seoul 6144 768
//   python3 tools/airpods/seoul.py /tmp/seoul assets/airpods
import { createRequire } from 'node:module';
import fs from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [site, out, W = 6144, H = 768, many = 4] = process.argv.slice(2);
const TILE = 512;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1200)); });
page.on('pageerror', (e) => console.log(String(e).slice(0, 800)));
await page.goto(`${site}/tools/airpods/seoul.html`);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 30000 });
for (let x = 0; x < +W; x += TILE) fs.writeFileSync(`${out}/${String(x / TILE).padStart(3, '0')}.f32`, Buffer.from(await page.evaluate(([w, h, a, b, n]) => window.tile(w, h, a, b, n), [+W, +H, x, TILE, +many]), 'base64'));
fs.writeFileSync(`${out}/lights.json`, JSON.stringify(await page.evaluate(() => window.lights())));
fs.writeFileSync(`${out}/info.json`, JSON.stringify({ ...(await page.evaluate(() => window.info)), W: +W, H: +H, TILE }));
await browser.close();
