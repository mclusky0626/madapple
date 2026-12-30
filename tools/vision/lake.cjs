// node tools/vision/lake.cjs 새벽.jpg 일출.jpg 호숫가.jpg 전망대.jpg 선착장.jpg 물안개.jpg 태즈먼산.jpg
// 원본 주소와 이용 조건은 README의 Apple Vision Pro 항목에 있다. - 는 기존 사진을 그대로 쓴다.
const sharp = require('sharp');
const { join, resolve } = require('node:path');

async function prepare() {
  const folder = join(__dirname, '../../assets/vision');
  const files = ['lake', 'sunrise', 'shore', 'lookout', 'jetty', 'mist', 'tasman'];
  for (const [i, name] of files.entries()) {
    const original = process.argv[2 + i];
    if (!original) continue;
    const file = join(folder, name + '.webp');
    if (original !== '-') {
      const width = i === 0 ? 3240 : 2250;
      await sharp(resolve(original)).rotate().resize(width, width * 2 / 3)
        .webp({ quality: i === 0 ? 91 : i < 3 ? 87 : 82, effort: 6 }).toFile(file);
    }
    // 한 번에 여는 원본은 한 장뿐이다. 보관함, 메모, 필름 스트립은 같은 작은 사본을 쓴다.
    await sharp(file).resize(480).webp({ quality: 82, effort: 6 })
      .toFile(join(folder, name + '-thumb.webp'));
  }
}

prepare().catch(error => { console.error(error); process.exitCode = 1; });
