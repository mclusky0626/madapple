"""Mac Studio 페이지의 그림을 만듭니다: python3 -I tools/studio/pictures.py 작업폴더 assets/studio

작업폴더에 넣어 둘 것
  chips.jpg    Apple의 2026년 8월 발표문에 실린 Apple-M5-Max-and-M5-Ultra-260825.zip 속의 그림
  번호.jpg     https://images.pexels.com/photos/번호/pexels-photo-번호.jpeg. 찍은 사람은 README.md에 있습니다
"""
import sys
from pathlib import Path
from PIL import Image

src, out = map(Path, sys.argv[1:3])
chips = Image.open(src / 'chips.jpg').convert('RGB')
for name, x in (('max', 510), ('ultra', 2048)):
    chips.crop((x, 437, x + 1284, 437 + 1284)).resize((960, 960), Image.LANCZOS).save(out / f'm5-{name}.webp', quality=92, method=5)

# 여덟 디스플레이에 하나씩 떠오르는 사진: [번호, 가운데로 삼을 세로 자리]. 가로 네 칸, 세로 두 칸
PHOTOS = [(41516984, .5), (15188440, .5), (36669759, .5), (27080043, .5), (19557620, .55), (29344884, .55), (2451038, .5), (35633687, .4)]
W, H = 1120, 630
sheet = Image.new('RGB', (W * 4, H * 2))
def cut(number, aspect, mid):
    im = Image.open(src / f'{number}.jpg').convert('RGB')
    h = min(im.height, im.width / aspect)
    w, y = h * aspect, min(max(im.height * mid - h / 2, 0), im.height - h)
    return im, ((im.width - w) / 2, y, (im.width + w) / 2, y + h)
for i, (number, mid) in enumerate(PHOTOS):
    im, box = cut(number, W / H, mid)
    sheet.paste(im.resize((W, H), Image.LANCZOS, box), (i % 4 * W, i // 4 * H))
sheet.save(out / 'photos.webp', quality=82, method=5)
# 여덟 화면이 나누어 보이는 한 장. 가로세로의 비는 js/mac-studio.js의 벽과 같습니다
im, box = cut(38440613, 2.515 / .71, .41)
im.resize((4480, round(4480 * .71 / 2.515)), Image.LANCZOS, box).save(out / 'dawn.webp', quality=84, method=5)
