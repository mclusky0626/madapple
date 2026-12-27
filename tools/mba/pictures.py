"""MacBook Air 페이지의 그림을 만듭니다: python3 -I tools/mba/pictures.py 작업폴더 assets/mba

작업폴더에 넣어 둘 것
  launch/f38.png …   for t in 38 42 46 50 54 58 62; do
                       ffmpeg -ss $t -i 'https://images-assets.nasa.gov/video/KSC-04012026-C4829/KSC-04012026-C4829~orig.mp4' \
                         -frames:v 1 -vf scale=2560:-1 launch/f$t.png; done
  tex/색/…           Apple이 AR로 보여 주는 macbook-air-13in-색.usdz를 푼 것. 가로 2048, 세로 1024인 그림이 배경화면입니다
  moon.jpg           https://images-assets.nasa.gov/image/GSFC_20171208_Archive_e001939/GSFC_20171208_Archive_e001939~orig.jpg
출처는 README.md에 있습니다.
"""
import sys
from pathlib import Path
from PIL import Image

src, out = map(Path, sys.argv[1:3])
TIMES = (38, 42, 46, 50, 54, 58, 62)
W, H, MID = 560, 966, .468                                  # 한 컷의 크기와, 가운데로 삼을 가로 자리
sheet = Image.new('RGB', (W * len(TIMES), H))
for i, t in enumerate(TIMES):
    im = Image.open(src / f'launch/f{t}.png').convert('RGB')
    w = im.height * W / H
    x = im.width * MID - w / 2
    sheet.paste(im.resize((W, H), Image.LANCZOS, (x, 0, x + w, im.height)), (W * i, 0))
sheet.save(out / 'launch.webp', quality=84, method=5)
Image.open(src / 'launch/f38.png').convert('RGB').resize((1920, 1080), Image.LANCZOS).save(out / 'launch-1.webp', quality=84, method=5)
for color in ('sky', 'silver', 'starlight', 'midnight'):
    wall = next(p for p in (src / 'tex' / color).iterdir() if p.suffix in ('.jpg', '.png') and Image.open(p).size == (2048, 1024))
    Image.open(wall).convert('RGB').save(out / f'wall-{color}.webp', quality=88, method=5)
moon = Image.open(src / 'moon.jpg').convert('RGB')               # 대화 속 달의 뒷면
moon.crop((195, 0, 195 + 1211, 1600)).resize((840, 1110), Image.LANCZOS).save(out / 'moon.webp', quality=80, method=5)
