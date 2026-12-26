"""마지막 장면의 사진을 만듭니다: python dawn.py 원본.jpg

    https://images.nasa.gov/details/iss073e0988954 의 원본(~orig.jpg). 색을 sRGB로 옮기고, 영상과 같은 16:9로 줄입니다.
"""
import io, sys
from pathlib import Path
from PIL import Image, ImageCms
im = Image.open(sys.argv[1]); icc = im.info.get('icc_profile')
if icc: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'))
w, h = im.size; k = w * 9 // 16; im = im.convert('RGB').crop((0, (h - k) // 2, w, (h - k) // 2 + k)).resize((1600, 900), Image.LANCZOS)
to = Path(__file__).parent / '../../assets/air/dawn.webp'; im.save(to, quality=86, method=6); print(to.stat().st_size // 1024, 'KB')
