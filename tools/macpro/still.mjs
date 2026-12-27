// 3D를 켤 수 없는 브라우저에 보일 정지 그림을 찍습니다. 저장소를 8123번으로 띄워 두고 부릅니다.
//   node tools/macpro/still.mjs        → assets/macpro/still/*.webp   (sharp 필요)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const need = createRequire(process.cwd() + '/');
const { chromium } = need('playwright');
const sharp = need('sharp');
const DAY = { intro: [0, .72], case: [1.12, 1.05], cpu: [3, .62], gpu: [5.6, .72], memory: [7.7, .62], fans: [8.8, .66], use: [11, .82] };   // 스크롤한 화면 수, 세로에 담기는 길이 (m)
const NIGHT = { dark: [.3, .62], inside: [2.4], heat: [5.8, .9], pull: [7.9, .9], apart: [10, .98] };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1080, height: 720 }, deviceScaleFactor: 1 });
fs.mkdirSync('assets/macpro/still', { recursive: true });
for (const [page, scenes, background] of [['mac-pro', DAY, '#f5f5f7'], ['mac-pro-wind', NIGHT, '#000']]) {
  await p.goto(`http://127.0.0.1:8123/${page}.html`);
  await p.waitForFunction('window.__ready');
  for (const [name, [s, tall]] of Object.entries(scenes)) {
    const url = await p.evaluate(([v, want]) => {
      const { stage, scroll, cross, frame } = window.__page;
      stage.onframe = () => false;
      scrollTo(0, v * innerHeight);
      scroll.jump(scrollY);
      cross.on = true;
      cross.settle();
      for (let i = 0; i < 60; i++) frame(1 / 60);
      const e = stage.view, k = want ? want / stage.height(Math.hypot(e.x - e.tx, e.y - e.ty, e.z - e.tz)) : 1;   // 길이를 적지 않은 장면은 있는 구도 그대로
      for (const c of 'xyz') e[c] = e[`t${c}`] + (e[c] - e[`t${c}`]) * k;
      e.sx = e.sy = 0;
      stage.canvas.style.opacity = '';
      stage.draw();
      return stage.canvas.toDataURL('image/png');
    }, [s, tall]);
    await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(1080).flatten({ background }).webp({ quality: 82 }).toFile(`assets/macpro/still/${name}.webp`);
  }
}
await b.close();
