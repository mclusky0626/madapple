"""MacBook Neo 페이지의 사진: python3 tools/neo/photos.py macbook-neo.usdz tulips.jpg
usdz는 https://www.apple.com/105/media/us/macbook-neo/2026/eee281c9-06d4-45d9-9a37-ef16ad413279/ar/macbook-neo.usdz, tulips는 https://www.pexels.com/photo/tulips-on-field-5505744/ 원본.
자판 그림은 tools/neo/paint.mjs가 찍은 png를 셋째 인자로 주면 함께 줄입니다."""
import io, sys, zipfile
from PIL import Image

OUT = 'assets/neo/'
WALLS = ['TEDdevbGwGtPOAt', 'iRadhgSAfkDINKC', 'DENhEtsymygpBFW', 'tXYTLtXOiIzMhDo']     # 시트러스, 블러시, 인디고, 실버

book = zipfile.ZipFile(sys.argv[1])
names = {n.split('/')[-1].split('.')[0]: n for n in book.namelist()}
atlas = Image.new('RGB', (1280, 800))
for i, key in enumerate(WALLS):
    wall = Image.open(io.BytesIO(book.read(names[key]))).convert('RGB').resize((1600, 1000), Image.LANCZOS)
    wall.save(f'{OUT}wall-{i}.webp', quality=88, method=6)
    atlas.paste(wall.resize((640, 400), Image.LANCZOS), (i % 2 * 640, i // 2 * 400))
atlas.save(OUT + 'walls.webp', quality=88, method=6)
Image.open(sys.argv[2]).convert('RGB').resize((2400, 1600), Image.LANCZOS).save(OUT + 'tulips.webp', quality=82, method=6)
if len(sys.argv) > 3:
    Image.open(sys.argv[3]).convert('RGB').save(OUT + 'paint.webp', quality=88, method=6)
