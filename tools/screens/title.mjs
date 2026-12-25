/* =====================================================================
   iPad의 음악 장면에서 화면을 가로지르는 큰 제목 네 줄을 만듭니다.

     npx http-server -p 8123 .                      (저장소를 여는 서버)
     node tools/screens/title.mjs http://localhost:8123

   글자를 그대로 찍으면 카메라가 다가갔을 때 칸이 드러납니다. 그래서 칸마다 글자의 색 대신 윤곽까지의 거리를 적습니다.
   거리는 칸과 칸 사이에서도 고르게 이어지므로 몇 배로 늘려도 윤곽이 매끈합니다 (js/screen.js의 title).
     빨강   윤곽까지의 거리. 바깥 -8칸이 0, 안쪽 8칸이 255
     초록   여섯 칸 너비로 부드럽게 흐린 글자. 유리의 볼록한 가장자리에 씁니다
   크기는 2048 × 1024, 한 줄이 256칸입니다. 줄마다의 너비(pt, 한 칸은 0.5pt)는 assets/screens/slots.json의 title에 적습니다.
   ===================================================================== */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = resolve(import.meta.dirname, '../../assets/screens');
const [site] = process.argv.slice(2);
const LINES = [['Value', 158], ['Idol', 158], ['KICK BACK', 158], ['Mayonaka no Door', 112]];      // 글과 크기 (pt)

const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? {} : { channel: 'chrome' });
const page = await browser.newPage();
await page.goto(`${site}/README.md`);
const { url, marks } = await page.evaluate(async (LINES) => {
  document.fonts.add(await new FontFace('Kit Inter', 'url(/kit/fonts/inter-latin.woff2)', { weight: '100 900' }).load());
  const [W, H, K, FAR, SOFT] = [2048, 256, 8, 8, 6];        // 한 줄의 크기, 재는 동안의 배율, 적을 가장 먼 거리와 흐린 정도 (칸)
  const [w, h] = [W * K, H * K];
  const out = new ImageData(W, H * LINES.length);
  const marks = [];
  /* 한 줄로 늘어선 값에서 가장 가까운 0까지 거리의 제곱 (Felzenszwalb와 Huttenlocher) */
  const near = (f, n, d, v, z) => {
    let k = 0;
    v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s;
      do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; d[q] = (q - v[j]) ** 2 + f[v[j]]; }
  };
  const field = (on) => {
    const g = new Float32Array(w * h);
    const [f, d, v, z] = [new Float64Array(w), new Float64Array(w), new Int32Array(w), new Float64Array(w + 1)];
    for (let i = 0; i < g.length; i++) g[i] = on(i) ? 0 : 1e9;
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; near(f, h, d, v, z); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; near(f, w, d, v, z); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
    return g;
  };
  LINES.forEach(([text, size], row) => {
    const c = new OffscreenCanvas(w, h);
    const x = c.getContext('2d', { willReadFrequently: true });
    const s = 2 * K;                                          // 1pt에 두 칸
    x.font = `900 ${size * s}px "Kit Inter"`;
    x.letterSpacing = `${-0.05 * size * s}px`;
    const m = x.measureText(text);
    marks.push(+(m.width / s).toFixed(1));
    x.fillText(text, 8 * s, 62 * s + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
    const a = x.getImageData(0, 0, w, h).data;
    const [into, away] = [field((i) => a[i * 4 + 3] < 128), field((i) => a[i * 4 + 3] >= 128)];
    // 칸마다 한가운데의 거리와, 덮인 넓이
    const cover = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      let [d, n] = [0, 0];
      for (const dy of [K / 2 - 1, K / 2]) for (const dx of [K / 2 - 1, K / 2]) { const at = (j * K + dy) * w + i * K + dx; d += into[at] > 0 ? into[at] - 0.5 : 0.5 - away[at]; }
      for (let y = 0; y < K; y++) for (let q = 0; q < K; q++) n += a[((j * K + y) * w + i * K + q) * 4 + 3];
      cover[j * W + i] = n / K / K / 255;
      const o = ((row * H + j) * W + i) * 4;
      out.data[o] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + d / 4 / K / FAR / 2)));
      out.data[o + 3] = 255;
    }
    // 흐린 글자
    const R = SOFT * 3;
    const bell = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-(((i - R) / SOFT) ** 2) / 2));
    const all = bell.reduce((p, q) => p + q);
    const pass = (src, W1, H1, dx, dy) => { const to = new Float32Array(src.length); for (let j = 0; j < H1; j++) for (let i = 0; i < W1; i++) { let v = 0; for (let k = -R; k <= R; k++) { const [p, q] = [i + k * dx, j + k * dy]; if (p >= 0 && q >= 0 && p < W1 && q < H1) v += bell[k + R] * src[q * W1 + p]; } to[j * W1 + i] = v / all; } return to; };
    const soft = pass(pass(cover, W, H, 1, 0), W, H, 0, 1);
    soft.forEach((v, i) => { out.data[(row * H * W + i) * 4 + 1] = Math.round(255 * v); });
  });
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H * LINES.length });
  c.getContext('2d').putImageData(out, 0, 0);
  return { url: c.toDataURL(), marks };
}, LINES);
await browser.close();
const bytes = Buffer.from(url.split(',')[1], 'base64');
// Chrome은 webp를 손실 없이 담지 못하므로 Python의 Pillow로 옮깁니다. 거리는 조금만 틀어져도 윤곽이 떨립니다
execFileSync('python3', ['-c', "import io,sys; from PIL import Image; Image.open(io.BytesIO(sys.stdin.buffer.read())).convert('RGB').save(sys.argv[1], lossless=True, method=6)", join(OUT, 'title.webp')], { input: bytes });
const file = join(OUT, 'slots.json');
const book = JSON.parse(readFileSync(file, 'utf8'));
book.title = { w: 1024, h: 512, slots: [], marks };
writeFileSync(file, JSON.stringify(book).replace(/\]\]\}/g, ']]}\n').replace(/\],\[/g, '],\n['));
console.log(`title: 너비 ${marks.join(', ')}pt`);
