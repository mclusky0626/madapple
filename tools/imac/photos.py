"""iMac 페이지의 풍경 일곱 장을 오리고 줄입니다.

    mkdir photos && cd photos
    for id in 300857 27273983 2878019 26968203 11970733 464321 1048256; do
      curl -o $id.jpg https://images.pexels.com/photos/$id/pexels-photo-$id.jpeg; done
    python3 -I tools/imac/photos.py photos assets/imac

모두 Pexels에서 받은 사진입니다. 찍은 이는 README.md의 출처에 적었습니다.
페이지에서는 사진의 지평선이 카메라의 눈높이에 놓여야 사진 속 땅이 정말로 바닥이 됩니다(js/worlds.js). 그래서 지평선이 한가운데에 오도록 자르고 색은 그대로 둡니다.
"""
import io, sys
from PIL import Image, ImageCms

W, H = 2304, 1296
# 색: 번호, 지평선의 높이 (위에서 0 – 1), 가운데로 삼을 가로 자리
PHOTOS = {
    'blue': (300857, .492, .55), 'purple': (27273983, .325, .5), 'pink': (2878019, .60, .42), 'orange': (26968203, .585, .5),
    'yellow': (11970733, .530, .5), 'green': (464321, .685, .56), 'silver': (1048256, .505, .5),
}
src, out = sys.argv[1:3]
for name, (number, level, cx) in PHOTOS.items():
    if len(sys.argv) > 3 and name not in sys.argv[3:]: continue
    im = Image.open(f'{src}/{number}.jpg'); icc = im.info.get('icc_profile')
    if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
    im = im.convert('RGB'); w, h = im.size
    half = min(level, 1 - level) * h; half = min(half, w * H / W / 2); wide = half * W / H
    x = min(max(cx * w, wide), w - wide)
    im.crop((round(x - wide), round(level * h - half), round(x + wide), round(level * h + half))).resize((W, H), Image.LANCZOS).save(f'{out}/{name}.webp', quality=76, method=5)
    print(name, 'from', round(wide * 2))
