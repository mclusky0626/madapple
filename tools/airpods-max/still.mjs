// 3D를 켤 수 없는 브라우저에 보일 정지 그림 셋을 찍습니다. 저장소를 띄워 둔 주소를 건네고 부릅니다. ffmpeg가 필요합니다.
//   MODULES=node_modules가있는폴더 node tools/airpods-max/still.mjs http://127.0.0.1:8123        → assets/airpods-max/still/*.webp
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(path.resolve(process.env.MODULES || '.') + '/')('playwright');
const SCENES = { station: [2.9, 1, 0.62], snow: [5.8, 1.5, 0.52], colors: [18.1, 1, 0.62] };          // 스크롤한 화면 수, 헤드폰을 키우는 정도, 남길 높이 (화면의 세로를 1로)
const [W, H, OUT] = [1200, 900, 'assets/airpods-max/still'];
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await p.goto(`${process.argv[2]}/airpods-max.html`);
await p.waitForFunction('window.__ready', null, { timeout: 120000 });
for (const [name, [s, near, tall]] of Object.entries(SCENES)) {
  const url = await p.evaluate(([v, k, q]) => {
    const { stage, scroll, cross, frame, kin } = window.__page, e = stage.view;
    stage.onframe = () => false;
    scrollTo(0, v * innerHeight); scroll.jump(scrollY); cross.on = true; cross.settle();
    for (let i = 0; i < 260; i++) frame(1 / 60);
    for (const c of 'xyz') e[c] = e[`t${c}`] + (e[c] - e[`t${c}`]) / k;
    if (v < 17) e.sx = 0;
    e.sy = 0;
    kin.world.u.uBand.value.set(0, 1e5, stage.canvas.width, stage.canvas.height);                  // 위아래를 가린 띠를 걷습니다
    stage.draw();
    const c = Object.assign(document.createElement('canvas'), { width: stage.canvas.width, height: Math.round(stage.canvas.height * q) });
    c.getContext('2d').drawImage(stage.canvas, 0, -Math.round(stage.canvas.height * (1 - q) / 2));
    return c.toDataURL('image/png');
  }, [s, near, tall]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-vf', `scale=${W}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '84', `${OUT}/${name}.webp`], { input: Buffer.from(url.split(',')[1], 'base64') });
  console.log(name, fs.statSync(`${OUT}/${name}.webp`).size >> 10, 'KB');
}
await b.close();
