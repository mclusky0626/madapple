// node tools/basic/photos.cjs [원본 JPEG 폴더] (sharp, curl)
// Pexels 원본 ID와 작가, 이용 조건은 README의 iPad 항목 참고.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const sharp = require('sharp');
const scenes = { day: 16412236, coast: 29112375, night: 39180681 };

async function convert() {
  for (const [name, id] of Object.entries(scenes)) {
    const source = process.argv[2] ? path.join(process.argv[2], id + '.jpg') :
      execFileSync('curl', ['-fsSL', '--retry', '2', 'https://images.pexels.com/photos/' + id + '/pexels-photo-' + id + '.jpeg'], { maxBuffer: 32 * 1024 * 1024 });
    await sharp(source).rotate().resize(2112).webp({ quality: 86, effort: 5 })
      .toFile(path.resolve(__dirname, '../../assets/basic', name + '.webp'));
  }
}

convert().catch(err => { console.error(err); process.exitCode = 1; });
