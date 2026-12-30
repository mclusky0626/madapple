// node tools/vision/room.cjs /tmp/room assets/vision/room
// 방 전체와 가구 네 개를 같은 시점에서 그린 뒤, 빈 곳을 제외한 색과 깊이만 싣는다.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const [, , src, dest] = process.argv;
const W = 288, H = 216;

async function surface(name) {
  const input = path.join(src, name);
  const file = sharp(input + '.png');
  const { width, height } = await file.metadata();
  const packed = fs.readFileSync(input + '.bin');
  if (packed.length !== (W + 1) * (H + 1) * 2 || width * H !== height * W) throw Error(name);
  const map = new Uint16Array(packed.buffer, packed.byteOffset, packed.length / 2);
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    if (!map[y * (W + 1) + x]) continue;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  // 윤곽의 반투명 부분도 바로 옆의 표면을 따라오도록 깊이를 두 칸 더 채운다.
  for (let i = 0; i < 2; ++i) {
    const back = map.slice();
    for (let j = 0; j < back.length; j++) if (!back[j]) {
      const left = j % (W + 1) ? back[j - 1] : 0;
      const right = j % (W + 1) !== W ? back[j + 1] : 0;
      map[j] = left || right || back[j - W - 1] || back[j + W + 1] || 0;
    }
  }
  const x = Math.max(x0 - 3, 0), y = Math.max(y0 - 3, 0);
  const w = Math.min(x1 + 3, W) - x, h = Math.min(y1 + 3, H) - y;
  const depth = new Uint16Array(4 + (w + 1) * (h + 1));
  depth.set([x, y, w, h]);
  for (let j = 0; j <= h; ++j) {
    const base = (j + y) * (W + 1) + x;
    depth.set(map.subarray(base, base + w + 1), 4 + j * (w + 1));
  }
  const px = v => Math.round(v * width / W);
  await file.extract({ left: px(x), top: px(y), width: px(x + w) - px(x), height: px(y + h) - px(y) })
    .webp({ quality: name === 'walls' ? 91 : 93, effort: 6 }).toFile(path.join(dest, name + '.webp'));
  return Buffer.from(depth.buffer);
}

async function pack() {
  fs.mkdirSync(dest, { recursive: true });
  const data = [];
  for (const name of ['walls', 'books', 'tree', 'table', 'chair']) data.push(await surface(name));
  fs.writeFileSync(path.join(dest, 'depth.bin'), Buffer.concat(data));
}

pack().catch(error => { console.error(error); process.exitCode = 1; });
