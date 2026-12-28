// node tools/17e/photos.cjs [원본 JPEG 폴더] (sharp, curl). 사진 출처 및 라이선스는 README 참고.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const sharp = require('sharp');
const shots = { shades: 4588037, beanie: 4588048, portrait: 4588032, mask: 4587983, party: 4588008 };

async function convert() {
  for (const [name, id] of Object.entries(shots)) {
    const source = process.argv[2] ? path.join(process.argv[2], id + '.jpg') :
      execFileSync('curl', ['-fsSL', '--retry', '2', 'https://images.pexels.com/photos/' + id + '/pexels-photo-' + id + '.jpeg'], { maxBuffer: 16 * 1024 * 1024 });
    await sharp(source).rotate().resize(name === 'shades' ? 1584 : 680).webp({ quality: 89, effort: 5 })
      .toFile(path.resolve(__dirname, '../../assets/17e', name + '.webp'));
  }
}

convert().catch(err => { console.error(err); process.exitCode = 1; });
