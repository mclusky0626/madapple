"""Mac mini 페이지의 그림을 만듭니다: python3 -I tools/macmini/pictures.py 작업폴더 assets/macmini

작업폴더에 넣어 둘 것
  chips.jpg    https://www.apple.com/v/mac-mini/ab/images/overview/highlights/highlights_mx_endframe__exbgjg263l6q_xlarge_2x.jpg
  giau.jpg     https://images.pexels.com/photos/12527038/pexels-photo-12527038.jpeg
  pages.png    python3 tools/macmini/pages.py 로 만든 책 열여덟 쪽
출처는 README.md에 있습니다.
"""
import sys
from pathlib import Path
from PIL import Image

src, out = map(Path, sys.argv[1:3])
chips = Image.open(src / 'chips.jpg').convert('RGB')
for name, x in (('m6', 799), ('m5-pro', 1812)):              # 두 칩의 왼쪽 끝. 가장자리의 밝은 테까지 담습니다
    chips.crop((x, 449, x + 750, 449 + 750)).save(out / f'{name}.webp', quality=92, method=5)
giau = Image.open(src / 'giau.jpg').convert('RGB')           # 디스플레이 세 대가 나누어 보이는 봉우리
giau.crop((0, 620, 6000, 1790)).resize((4096, 799), Image.LANCZOS).save(out / 'giau.webp', quality=86, method=5)
Image.open(src / 'pages.png').convert('L').save(out / 'pages.webp', quality=70, method=5)
