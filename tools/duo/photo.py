"""Duo의 화면에 나오는 사진을 만듭니다.

    pip install pillow
    curl -o balloons.jpg https://images.pexels.com/photos/3889704/pexels-photo-3889704.jpeg
    python photo.py balloons.jpg ../../assets/duo/balloons.webp

카파도키아의 열기구(Taryn Elliott, Pexels)입니다.
안쪽 화면의 비율로 오른쪽만 자르고 색은 그대로 둡니다. 본디 크기보다 키우지 않습니다.
"""
import io, sys
from PIL import Image, ImageCms

ASPECT = 15.799 / 11.103
im = Image.open(sys.argv[1]); icc = im.info.get('icc_profile'); im = im.convert('RGB')
if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
w, h = im.size
wide = min(3072, round(h * ASPECT))
im.crop((0, 0, round(h * ASPECT), h)).resize((wide, round(wide / ASPECT)), Image.LANCZOS).save(sys.argv[2], quality=84, method=6)
