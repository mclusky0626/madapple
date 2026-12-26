"""첫 페이지의 화면에 걸 사진을 오리고 줄입니다.

    mkdir photos && cd photos
    for id in 18369455 18169907 33486886 8414049 8414032 14255773 13258030 9045042 34612545 5793501; do
      curl -o $id.jpg https://images.pexels.com/photos/$id/pexels-photo-$id.jpeg; done
    python3 -I tools/home/photos.py photos assets/home

모두 Pexels에서 받은 사진입니다. 찍은 이는 README.md의 출처에 적었습니다. 화면마다의 비율에 맞춰 오려 두므로 페이지에서는 그대로 채우면 됩니다.
night는 불이 꺼졌을 때 모든 화면 뒤로 이어지는 한 장입니다. 위아래를 덜어 내고, 물가 아래의 어두운 풀밭만 조금 들어 올렸습니다.
"""
import io
import sys
from PIL import Image, ImageCms

# 이름: 번호, 비율(너비 / 높이), 가운데로 삼을 자리 x, y (0 – 1), 줄인 너비, 화질
PHOTOS = {
    'island': (18369455, 520 / 292, .5, .5, 1600, 74),      # iMac
    'river': (18169907, 301 / 196, .5, .5, 1200, 70),       # MacBook Pro
    'lavender': (33486886, 263 / 198, .5, .5, 1200, 72),    # iPad Pro
    'salt': (8414049, 263 / 197, .5, .5, 1200, 76),         # iPad Air
    'tiles': (8414032, 158 / 111, .5, .5, 1200, 74),        # iPhone Duo
    'peak': (14255773, 116 / 177, .5, .5, 720, 78),         # iPad mini
    'clouds': (13258030, 70 / 151, .5, .5, 640, 78),        # iPhone Air
    'dune': (9045042, 66 / 145, .5, .5, 640, 76),           # iPhone 17
    'glacier': (34612545, 65 / 140, .16, .5, 640, 72),      # iPhone 17e
}


def load(path):
    im = Image.open(path)
    profile = im.info.get('icc_profile')
    if profile:
        im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(profile)), ImageCms.createProfile('sRGB'), outputMode='RGB')
    return im.convert('RGB')


def cut(im, aspect, cx, cy):
    w, h = im.size
    tw, th = (h * aspect, h) if w / h > aspect else (w, w / aspect)
    x, y = min(max(cx * w - tw / 2, 0), w - tw), min(max(cy * h - th / 2, 0), h - th)
    return im.crop((round(x), round(y), round(x + tw), round(y + th)))


def night(im, width=2200, top=.28, foot=.95, shore=.5):
    """top – foot만 남깁니다. shore부터 그 아래로는 어두운 곳을 들어 올려, 작은 화면에서도 풀밭과 물이 보이게 합니다"""
    w, h = im.size
    im = im.crop((0, round(h * top), w, round(h * foot))).resize((width, round(width * h * (foot - top) / w)), Image.LANCZOS)
    w, h = im.size
    lifted = im.point([min(255, round(255 * (v / 255) ** .72)) for v in range(256)] * 3)
    mask = Image.new('L', (1, h))
    mask.putdata([round(255 * min(1, max(0, (y / h - shore) / .1))) for y in range(h)])
    return Image.composite(lifted, im, mask.resize((w, h)))


if __name__ == '__main__':
    src, out = sys.argv[1:3]
    for name, (number, aspect, cx, cy, width, quality) in PHOTOS.items():
        im = cut(load(f'{src}/{number}.jpg'), aspect, cx, cy)
        im.resize((width, round(width / aspect)), Image.LANCZOS).save(f'{out}/{name}.webp', quality=quality, method=6)
    night(load(f'{src}/5793501.jpg')).save(f'{out}/night.webp', quality=66, method=6)
