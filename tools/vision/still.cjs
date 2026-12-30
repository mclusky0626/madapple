// node tools/vision/still.cjs http://127.0.0.1:3000/ [Chromium 실행 파일]
// 첫 화면에서 그린 본체만 투명한 WebP로 저장한다. WebGL이 없을 때도 보여 줄 그림이다.
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

async function render() {
  const url = new URL('vision.html', process.argv[2] || 'http://127.0.0.1:3000/');
  const browser = await chromium.launch({ executablePath: process.argv[3], args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await page.goto(url.href);
    await page.waitForFunction(() => window.__ready, null, { timeout: 60000 });
    const image = await page.evaluate(() => {
      const { stage } = __page;
      stage.draw();
      const out = document.createElement('canvas');
      out.width = 1680;
      out.height = 1160;
      const context = out.getContext('2d');
      context.drawImage(stage.canvas, (stage.canvas.width - out.width) / 2, 580, out.width, out.height, 0, 0, out.width, out.height);
      return out.toDataURL('image/webp', .94);
    });
    if (!image.startsWith('data:image/webp;base64,')) throw Error('WebP 출력을 확인하세요.');
    writeFileSync(join(__dirname, '../../assets/vision/front.webp'), Buffer.from(image.split(',')[1], 'base64'));
  } finally { await browser.close(); }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
