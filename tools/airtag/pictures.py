"""지구와 서울의 사진을 다듬습니다: python pictures.py 낮.jpg 밤.jpg 서울.jpg 놓을폴더

   낮과 밤: NASA Blue Marble, Black Marble (npm의 three-globe 꾸러미에 든 example/img/earth-blue-marble.jpg, earth-night.jpg)
   서울: NASA iss073e0003716 (images.nasa.gov). 북쪽이 위로 오게 돌려, 세로로 긴 화면에 맞춰 자릅니다"""
import sys
from PIL import Image, ImageEnhance
day, night, seoul, out = sys.argv[1:]
Image.open(night).convert('RGB').save(f'{out}/night.webp', quality=80, method=6)
Image.open(day).convert('RGB').resize((3072, 1536), Image.LANCZOS).save(f'{out}/day.webp', quality=78, method=6)
s = Image.open(seoul).convert('RGB').rotate(48, Image.BICUBIC, expand=True)
w, h = 1180, 2540
x, y = s.width // 2 + 40, s.height // 2 + 60
s = s.crop((x - w // 2, y - h // 2, x + w // 2, y + h // 2))
ImageEnhance.Brightness(s).enhance(1.25).save(f'{out}/seoul.webp', quality=74, method=6)
