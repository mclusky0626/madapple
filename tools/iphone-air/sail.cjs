// node tools/iphone-air/sail.cjs [원본 JPEG 폴더] (sharp, curl)
// Bingqian Li, Pexels 41695753. 출처와 이용 조건은 README 참고.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const sharp = require('sharp');

async function convert() {
  const source = process.argv[2] ? path.join(process.argv[2], '41695753.jpg') :
    execFileSync('curl', ['-fsSL', '--retry', '2', 'https://images.pexels.com/photos/41695753/pexels-photo-41695753.jpeg'], { maxBuffer: 16 * 1024 * 1024 });
  // 6048 × 4032 원본에서 돛대가 화면 가운데 오도록 자른다. 2배 구도는 화면 중앙을 확대한다.
  await sharp(source).extract({ left: 1213, top: 750, width: 1500, height: 3250 })
    .resize(1260, 2730).webp({ quality: 89, effort: 5 })
    .toFile(path.resolve(__dirname, '../../assets/iphone-air/sail.webp'));
}

convert().catch(err => { console.error(err); process.exitCode = 1; });
