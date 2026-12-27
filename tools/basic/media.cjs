// node tools/basic/media.cjs [USDZ와 a16.png를 받아 둔 폴더]    (sharp, curl 필요)
// Apple 한국 사이트 https://www.apple.com/kr/ipad-11/ 와 /specs/의 자료입니다.
// 원본의 위아래를 그대로 두고, 가로세로 1024×2048 전체를 iPad 화면에 맞춰 씁니다.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const base = 'https://www.apple.com/105/media/us/ipad-11/2025/21af9618-666d-4368-9fb9-38822c35dc35/ar';
const chip = 'https://www.apple.com/v/ipad-11/specs/d/images/specs/chip_a16__fge7ljneytua_large_2x.png';
const out = path.resolve(__dirname, '../../assets/basic');

function read(name, url) {
  if (process.argv[2]) return fs.readFileSync(path.join(process.argv[2], name));
  return execFileSync('curl', ['--retry', '2', '-fsSL', url], { maxBuffer: 16 * 1024 * 1024 });
}

// USDZ는 압축하지 않은 ZIP입니다. 로컬 헤더와 여백을 건너뛰며 화면용 PNG만 꺼냅니다.
function picture(data, file) {
  let at = 0;
  while (data.readUInt32LE(at) === 0x04034b50) {
    const size = data.readUInt32LE(at + 18);
    const start = at + 30, end = start + data.readUInt16LE(at + 26);
    const from = end + data.readUInt16LE(at + 28);
    if (data.toString('utf8', start, end).endsWith('/' + file)) return data.subarray(from, from + size);
    at = from + size;
  }
  throw new Error(file + ' 그림이 없습니다.');
}

async function make() {
  fs.mkdirSync(out, { recursive: true });
  const names = { pink: 'HGplxovOgJFwKlH', blue: 'iisXwxiLXswYcpx', silver: 'ulxLNZuoQXNfMLQ', yellow: 'wJnLLKKBaJzUreq' };
  for (const [color, name] of Object.entries(names)) {
    const model = read(color + '.usdz', base + '/ipad-11-' + color + '.usdz');
    const img = sharp(picture(model, name + '.png'));
    await img.webp({ quality: 92, effort: 6, smartSubsample: true }).toFile(path.join(out, color + '.webp'));
  }
  fs.writeFileSync(path.join(out, 'a16.png'), read('a16.png', chip));
}

make().catch((err) => { console.error(err); process.exitCode = 1; });
