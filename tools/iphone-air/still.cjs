// node tools/iphone-air/still.cjs http://127.0.0.1:3000/ [Chromium 실행 파일]
// 3D가 꺼진 환경에 쓸 한 장. 원래 화면에서 그리는 물결과 반사도 함께 담는다.
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

async function render() {
  const url = new URL('iphone-air.html', process.argv[2] || 'http://127.0.0.1:3000/');
  const browser = await chromium.launch({ executablePath: process.argv[3], args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1120, height: 700 }, deviceScaleFactor: 1.5 });
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
    const image = await page.evaluate(() => {
      // 문구가 없는 정지 화면에는 기기가 중앙에서 막 떠오르는 순간을 쓴다.
      scrollTo(0, 2.08 * __page.stage.h);
      __page.tick(120);
      return __page.stage.canvas.toDataURL('image/webp', .94);
    });
    if (!image.startsWith('data:image/webp;base64,')) throw Error('WebP 출력을 확인하세요.');
    writeFileSync(join(__dirname, '../../assets/iphone-air/water.webp'), Buffer.from(image.split(',')[1], 'base64'));
  } finally { await browser.close(); }
}
render().catch(err => { console.error(err); process.exitCode = 1; });
