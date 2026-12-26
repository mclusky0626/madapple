"""Duo의 화면에 나오는 사진을 만듭니다.

    pip install pillow
    curl -O https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Backplates/red_wall/jpg_pretty/DSC07378.jpg
    python photo.py DSC07378.jpg ../../assets/duo/wall.webp

Poly Haven의 red_wall에 딸린 사진(CC0)입니다. 안쪽 화면의 비율로 자르기만 하고 색은 그대로 둡니다.
"""
import io, sys
from PIL import Image, ImageCms

ASPECT = 15.799 / 11.103
im = Image.open(sys.argv[1]); icc = im.info.get('icc_profile'); im = im.convert('RGB')
if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'), outputMode='RGB')
w, h = im.size
im.crop((0, 0, round(h * ASPECT), h)).resize((3072, round(3072 / ASPECT)), Image.LANCZOS).save(sys.argv[2], quality=84, method=6)
