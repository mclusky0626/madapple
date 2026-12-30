// node tools/vision/workspace.cjs http://127.0.0.1:3000/ [Chromium 실행 파일]
// WebGL을 못 켜는 기기에도 작업실과 앱을 보여 주도록 실제 화면을 한 장 남긴다.
const { chromium } = require('playwright');
const sharp = require('sharp');
const { join } = require('node:path');

async function capture() {
  const url = new URL('vision.html', process.argv[2] || 'http://127.0.0.1:3000/');
  const browser = await chromium.launch({ executablePath: process.argv[3], args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url.href);
    await page.waitForFunction(() => window.__ready, null, { timeout: 90000 });
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('.workspace img[src]')].map(img => img.decode()));
      const a = __page;
      a.stage.onframe = () => false;
      scrollTo(0, 10.65 * innerHeight);
      a.scroll.jump(scrollY);
      a.tick(1);
      if (document.querySelector('.workspace').inert) throw Error('사진과 메모 창이 보이지 않습니다.');
    });
    const image = await page.screenshot();
    await sharp(image).webp({ quality: 89 }).toFile(join(__dirname, '../../assets/vision/workspace.webp'));
  } finally { await browser.close(); }
}

capture().catch(error => { console.error(error); process.exitCode = 1; });
