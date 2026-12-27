// node tools/17e/media.cjs [원본 폴더] (sharp, curl, unzip)
// Apple iPhone 17e 미국 제품 페이지의 AR 원본과 iPhone 17 사양에 사용된 A19 표시.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const sharp = require('sharp');

const base = 'https://www.apple.com/105/media/us/iphone/shared/ar/2026/44fa1631-e6c3-4596-b59b-0d58f7e8735c/iphone-17e/iphone-17e-e-sim-';
const chip = 'https://www.apple.com/v/iphone-17/i/images/specs/chip__cass6fbvu9iu_large_2x.png';
const out = path.resolve(__dirname, '../../assets/17e');
const sources = { pink: 'DfyslPqToiasQnG', white: 'OvhRiQpglEYRVBs', black: 'QkAiVfonHsrWanR' };

async function make() {
  const local = process.argv[2];
  const folder = local || fs.mkdtempSync(path.join(os.tmpdir(), 'iphone-17e-'));
  function read(file, url) {
    const name = path.resolve(folder, file);
    if (!local) execFileSync('curl', ['--retry', '2', '-fsSL', url, '-o', name]);
    return name;
  }
  try {
    fs.mkdirSync(out, { recursive: true });
    for (const [color, texture] of Object.entries(sources)) {
      const src = read(color + '.usdz', base + (color === 'pink' ? 'soft-pink' : color) + '.usdz');
      const png = execFileSync('unzip', ['-p', src, '*/' + texture + '.png'], { maxBuffer: 4 * 1024 * 1024 });
      await sharp(png).webp({ quality: 92, effort: 6, smartSubsample: true }).toFile(path.join(out, color + '.webp'));
    }
    fs.copyFileSync(read('a19.png', chip), path.join(out, 'a19.png'));
  } finally {
    if (!local) fs.rmSync(folder, { recursive: true, force: true });
  }
}

make().catch(err => { console.error(err); process.exitCode = 1; });
