// node tools/iphone-17/photos.cjs [원본 JPEG 폴더] (sharp, curl)
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const sharp = require('sharp');

async function photo(id, name, crop) {
  const source = process.argv[2] ? path.join(process.argv[2], id + '.jpg') :
    execFileSync('curl', ['-fsSL','--retry','2', `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg`], { maxBuffer: 24*1024*1024 });
  const image = sharp(source);
  if (crop) image.extract(crop);
  await image.resize(1260,2730).webp({ quality:89, effort:5 })
    .toFile(path.resolve(__dirname, '../../assets/iphone-17/', name + '.webp'));
}

// 얼굴을 렌즈 중심 가까이 두고 중앙부를 두 배까지 확대한다.
photo(5991452, 'scarlet', { left:531, top:0, width:1608, height:3484 });
photo(10034265, 'blue');
