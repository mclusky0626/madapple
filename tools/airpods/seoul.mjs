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
const draw = async (name, w, h, x, wide, n, lit) => fs.writeFileSync(`${out}/${name}.f32`, Buffer.from(await page.evaluate((a) => window.tile(...a), [w, h, x, wide, n, lit]), 'base64'));
for (let x = 0; x < +W; x += TILE) await draw(String(x / TILE).padStart(3, '0'), +W, +H, x, TILE, +many, 1);
for (let i = 0; i < 2; i++) await draw(`dark-${i}`, 2048, 256, i * 1024, 1024, 4, 0);        // 초점이 나간 그림에는 등을 따로 찍으므로, 등을 끈 도시도 받아 둡니다
fs.writeFileSync(`${out}/lights.json`, JSON.stringify(await page.evaluate(() => window.lights())));
fs.writeFileSync(`${out}/info.json`, JSON.stringify({ ...(await page.evaluate(() => window.info)), W: +W, H: +H, TILE }));
await browser.close();
