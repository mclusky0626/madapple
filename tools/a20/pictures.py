# iPhone 화면과 칩 장면에 쓰는 사진
#
#   python tools/a20/pictures.py <칩 그림> <로켓 사진> <오로라 사진> <바다 사진>
#
# 칩 그림   https://www.apple.com/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/ 의 A20-Pro-chip…large_2x.jpg
# 로켓      https://images.nasa.gov/details/NHQ202211050003 의 원본
# 오로라    https://images.nasa.gov/details/iss071e564695 의 원본
# 바다      https://images.nasa.gov/details/s129e007324 의 원본
#
# assets/a20/chip.webp    칩과 둘레의 빛
# assets/a20/zoom.webp    같은 사진을 1배, 2배, 4배, 8배로 잘라 위에서부터 이은 것. 가운데가 옮겨 가는 길은 js/a20-screen.js의 AIM과 같습니다
# assets/a20/aurora.webp  세로 화면의 오로라
# assets/a20/sea.webp     가로 화면의 바다
import os, sys

from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/a20')
WIDE, TALL = 1100, 508                                        # 가로로 누운 화면
AIM = (.479, .775)                                           # 8배에서 화면 한가운데에 오는 점 (1배 화면에서의 자리)
chip, rocket, aurora, sea = (Image.open(p).convert('RGB') for p in sys.argv[1:5])


def save(picture, name, quality=84):
    picture.save(f'{OUT}/{name}.webp', quality=quality, method=6)


def band(photo, y):
    """사진의 너비를 다 쓰고 높이만 화면 비율로 자릅니다. y는 위아래로 남는 자리에서의 위치"""
    tall = round(photo.width * TALL / WIDE)
    top = round((photo.height - tall) * y)
    return photo.crop((0, top, photo.width, top + tall))


save(chip.resize((1100, 1100), Image.LANCZOS), 'chip', 88)

full = band(rocket, 1)
sheet = Image.new('RGB', (WIDE, TALL * 4))
for k in range(4):
    z = 2 ** k
    x, y = (.5 + (a - .5) * (1 - 1 / z) / (1 - 1 / 8) for a in AIM)
    w, h = full.width / z, full.height / z
    left, top = x * full.width - w / 2, y * full.height - h / 2
    sheet.paste(full.resize((WIDE, TALL), Image.LANCZOS, (left, top, left + w, top + h)), (0, k * TALL))
save(sheet, 'zoom')

tall = round(aurora.height * .8)
w = round(tall * 1206 / 2622)
left = round(aurora.width * .67)
save(aurora.crop((left, 0, left + w, tall)).resize((920, 2000), Image.LANCZOS), 'aurora')

save(band(sea.crop((0, 0, sea.width, sea.height - 90)), .7).resize((1400, 647), Image.LANCZOS), 'sea')
