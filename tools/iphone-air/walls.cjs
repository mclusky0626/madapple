// node tools/iphone-air/walls.cjs [원본 폴더] — sharp, curl, unzip 필요.
// Apple iPhone Air AR 원본은 스카이 블루 한 가지. 나머지는 미국 Apple Store의
// 색상별 기기 렌더에서 디스플레이 평면만 원근을 풀어 가져온다. 원본 © Apple Inc.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const ar = 'https://www.apple.com/105/media/us/iphone-air/2025/731189b1-a606-493f-afa4-7c766a8fd08d/ar/iphone-air-e-sim.usdz';
const store = 'https://store.storeimages.cdn-apple.com/1/as-images.apple.com/is/iphone-air-finish-select-';
const output = path.resolve(__dirname, '../../assets/iphone-air');
const width = 1024, height = 2048;

// 매장 사진에서 잰 화면의 왼쪽과 오른쪽 변은 각각 3109, 2840px 길이다.
// 기기에 가려지는 둥근 모서리와 Dynamic Island 아래는 검은 테두리가
// 밉맵에 번지지 않도록 가장 가까운 화면 쪽 UV를 연장한다.
async function screen(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== 4096 || info.height !== 3794 || info.channels !== 3) throw Error('Apple Store 원본 크기를 확인하세요.');
  const pixels = Buffer.alloc(width * height * 3);
  const stride = info.width * 3;
  function sample(x, y, channel) {
    const u = (x + .5) / width, v = (y + .5) / height;
    const p = 1.0957 * u / (1 + .0957 * u);
    const sx = 1995.3 + 937.4 * p, sy = 385 + 274.5 * p + (3109 - 269 * p) * v;
    const i = Math.floor(sx), j = Math.floor(sy), dx = sx - i, dy = sy - j;
    const k = j * stride + i * 3 + channel;
    return (data[k] * (1-dx) + data[k+3] * dx) * (1-dy)
      + (data[k+stride] * (1-dx) + data[k+stride+3] * dx) * dy;
  }
  for (let x=0; x<width; x++) {
    for (let y=0; y<height; y++) {
      const dx = Math.max(0, 170 - Math.min(x, width-1-x));
      const dy = Math.max(0, 170 - Math.min(y, height-1-y));
      const pad = (dx && dy) ? Math.max(0, 1 - 169 / Math.hypot(dx, dy)) : 0;
      const px = x + (x < width/2 ? dx : -dx) * pad;
      const py = y + (y < height/2 ? dy : -dy) * pad;
      for (let c=0; c<3; c++) {
        let value;
        if (x>=351 && x<=674 && y>40 && y<132) {
          // 다이내믹 아일랜드의 위아래에서 이어지는 곡선을 따라 UV를 잡는다.
          const t = (y-40)/92;
          const bend = 63 * (1-(1-t)**2.35);
          value = (1-t)*sample(x-bend,40,c) + t*sample(x+63-bend,132,c);
        } else value = sample(px, py, c);
        pixels[(y*width+x)*3+c] = Math.round(value);
      }
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } });
}

async function main() {
  const local = process.argv[2];
  const folder = local || fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'iphone-air-'));
  function read(file, url) {
    const name = path.resolve(folder, file);
    if (!local) execFileSync('curl', ['--retry', '2', '-fsSL', url, '-o', name]);
    return name;
  }
  function write(image, color) {
    return image.webp({ quality: 93, effort: 6, smartSubsample: true }).toFile(path.join(output, 'wall-' + color + '.webp'));
  }
  try {
    fs.mkdirSync(output, { recursive: true });
    const archive = read('air.usdz', ar);
    const blue = execFileSync('unzip', ['-p', archive, '*/gUbERLyKBORkOHu.png'], { maxBuffer: 4 * 1024 * 1024 });
    await write(sharp(blue), 'blue');
    for (const [color, finish] of Object.entries({ gold: 'lightgold', black: 'spaceblack', white: 'cloudwhite' })) {
      const file = read(finish + '.png', store + finish + '-202509?wid=4096&fmt=png-alpha');
      await write(await screen(file), color);
    }
  } finally {
    if (!local) fs.rmSync(folder, { recursive: true, force: true });
  }
}

main().catch(err => { console.error(err); process.exitCode = 1; });
