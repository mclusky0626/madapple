# 칩의 겉면과, 34시간 동안 화면에 지나가는 풍경
#
#   python tools/a20/pictures.py <칩 그림>
#
# 칩 그림은 https://www.apple.com/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/ 의 A20-Pro-chip…large_2x.jpg입니다.
# assets/a20/die.webp    칩의 겉면만 네모나게 자른 것
# assets/a20/hours.webp  다른 페이지에서 쓰는 풍경 다섯 장을 화면 비율로 잘라 위에서부터 이은 것. 자정, 새벽, 한낮, 해 질 녘, 이튿날 아침
import os, sys

import numpy as np
from PIL import Image

HOME = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets')
chip = Image.open(sys.argv[1]).convert('RGB')
light = np.asarray(chip.convert('L')).astype(int)
mid = len(light) // 2
xs, ys = np.where(light[mid] > 150)[0], np.where(light[:, mid] > 150)[0]
inset = 13                                                    # 둘레에 번진 빛은 빼고 셰이더가 다시 그립니다
face = chip.crop((xs[0] + inset, ys[0] + inset, xs[-1] - inset, ys[-1] - inset)).resize((640, 640), Image.LANCZOS)
face.save(f'{HOME}/a20/die.webp', quality=88, method=6)

WIDE, TALL = 1040, 480
sheet = Image.new('RGB', (WIDE, TALL * 5))
for i, (name, y) in enumerate([('home/night', .62), ('home/lavender', .22), ('home/island', .5), ('imac/pink', .45), ('imac/yellow', .5)]):
    photo = Image.open(f'{HOME}/{name}.webp').convert('RGB')
    tall = round(photo.height * WIDE / photo.width)
    top = round((tall - TALL) * y)
    sheet.paste(photo.resize((WIDE, tall), Image.LANCZOS).crop((0, top, WIDE, top + TALL)), (0, i * TALL))
sheet.save(f'{HOME}/a20/hours.webp', quality=82, method=6)
