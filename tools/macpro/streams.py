"""여섯 장면을 한 장으로 모읍니다. Pro Display XDR에 띄우는 8K 영상 여섯 줄에 씁니다.
   python3 tools/macpro/streams.py   (저장소의 맨 위에서)"""
from PIL import Image

W, H = 1440, 810
sheet = Image.new('RGB', (W * 3, H * 2))
for i, name in enumerate(['duo/balloons', 'display/jelly', 'display/canyon', 'display/aurora', 'display/lake', 'display/storm']):
    m = Image.open(f'assets/{name}.webp').convert('RGB')
    w, h = m.size
    y = (h - w * 9 / 16) * .45
    sheet.paste(m.resize((W, H), Image.LANCZOS, box=(0, y, w, y + w * 9 / 16)), (i % 3 * W, i // 3 * H))
sheet.save('assets/macpro/streams.webp', quality=80, method=6)
