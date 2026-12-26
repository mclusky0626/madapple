"""Duo의 화면에 나오는 사진을 만듭니다.

    pip install pillow
    curl -o room.jpg https://images.pexels.com/photos/27869964/pexels-photo-27869964.jpeg
    python photo.py room.jpg ../../assets/duo/room.webp

나미비아 콜만스코프의 모래가 찬 방입니다(Ben Cheung, Pexels). 안쪽 화면의 비율로 오른쪽만 자르고 색은 그대로 둡니다.
"""
import io, sys
from PIL import Image, ImageCms

ASPECT = 15.799 / 11.103
im = Image.open(sys.argv[1]); icc = im.info.get('icc_profile'); im = im.convert('RGB')
if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
w, h = im.size
im.crop((0, 0, round(h * ASPECT), h)).resize((3072, round(3072 / ASPECT)), Image.LANCZOS).save(sys.argv[2], quality=80, method=6)
