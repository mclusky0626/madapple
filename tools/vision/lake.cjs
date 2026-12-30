// node tools/vision/lake.cjs 새벽.jpg 일출.jpg 호숫가.jpg
// Jingwei Ke와 Pseudopanax의 사진. 원본 주소와 이용 조건은 README의 Apple Vision Pro 항목에 있다.
const sharp = require('sharp');
const { join, resolve } = require('node:path');

async function prepare() {
  for (const [i, name] of ['lake', 'sunrise', 'shore'].entries()) {
    if (!process.argv[2 + i]) continue;
    const width = i ? 2250 : 3240;
    await sharp(resolve(process.argv[2 + i])).rotate().resize(width, width * 2 / 3)
      .webp({ quality: i ? 87 : 91, effort: 6 })
      .toFile(join(__dirname, '../../assets/vision', name + '.webp'));
  }
}

prepare().catch(error => { console.error(error); process.exitCode = 1; });
