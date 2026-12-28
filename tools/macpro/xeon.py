"""28코어 Xeon의 실제 사진으로 mac-pro.html의 칩 그림을 만듭니다.
  python3 tools/macpro/xeon.py 사진폴더      → assets/macpro/xeon.webp (덮개를 씌운 칩), die.webp (속의 다이)

사진은 모두 Fritzchens Fritz가 찍은 Skylake-SP XCC 시제품(QJW5)이고 CC0입니다.
  chip.jpg  https://www.flickr.com/photos/130561288@N04/50130155352   덮개와 기판
  die.jpg   https://www.flickr.com/photos/130561288@N04/50130205097   다이 전체, 맨 위 금속층 (31.80 × 21.32mm)
  core.jpg  https://www.flickr.com/photos/130561288@N04/49825363402   코어 하나, 폴리실리콘층 (4.644 × 3.535mm)

다이 전체 사진은 맨 위 금속층이라 코어 속이 보이지 않습니다. 그 사진에서 잰 코어의 자리 스물여덟 곳에 코어 사진을 실제 비율로 놓습니다.
둘째, 넷째, 여섯째 열의 코어는 실제 칩처럼 좌우로 뒤집혀 있습니다. 둘째 줄의 양 끝은 코어가 아니라 메모리 컨트롤러입니다.
"""
import sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageOps

src, out = Path(sys.argv[1]), Path(__file__).parents[2] / 'assets/macpro'
COLS = [52, 205.5, 354.5, 509.5, 666.5, 816.5, 970]     # 다이 사진(1023 × 686)에서 잰 경계
ROWS = [109, 223, 339.5, 452, 567, 681]
K = 2048 / 1023

die = Image.open(src / 'die.jpg').convert('RGB')
back = ImageOps.colorize(ImageOps.autocontrast(die.convert('L'), cutoff=1), '#020308', '#6d6688', '#242236')
back = back.resize((2048, round(686 * K)), Image.LANCZOS)
core = ImageOps.autocontrast(Image.open(src / 'core.jpg').convert('RGB'), cutoff=(1, .4), preserve_tone=True)
core = ImageEnhance.Contrast(ImageEnhance.Color(core).enhance(1.12)).enhance(1.04)
for r in range(5):
    for c in range(6):
        if r == 1 and c in (0, 5):
            continue
        x, y, x2, y2 = (round(v * K) for v in (COLS[c] + 1, ROWS[r] + 1, COLS[c + 1] - 1, ROWS[r + 1] - 1))
        tile = core.resize((x2 - x, y2 - y), Image.LANCZOS)
        back.paste(ImageOps.mirror(tile) if c % 2 else tile, (x, y))
back.save(out / 'die.webp', quality=82, method=6)

chip = Image.open(src / 'chip.jpg').convert('RGB').rotate(-90, expand=True)     # 각인이 바로 서도록
chip.save(out / 'xeon.webp', quality=86, method=6)
