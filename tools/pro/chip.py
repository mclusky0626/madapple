"""M5 칩의 배치도를 js/pro-chip.js가 쓰는 그림과 표로 바꿉니다: python chip.py 원본.jpg 나올폴더

원본은 https://www.apple.com/kr/ipad-pro/ 의 「설계부터 다른 극강의 성능」에 실린 칩 그림입니다(performance_…_large_2x.jpg).
가는 선이 가까이에서도 또렷하도록 선의 진하기와 빛깔을 나누어 두 배로 키웁니다. chip.webp는 선, tint.webp는 자리마다의 빛깔입니다.
"""
import json, sys
import numpy as np
from PIL import Image

SRC, OUT = sys.argv[1:3]
m = Image.open(SRC).convert('RGB')
a = np.asarray(m).max(2) > 40
ys, xs = np.where(a)
m = m.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
S = m.width
a = np.asarray(m).astype('f4')
light = a.max(2)

# 빛깔: 밝은 선만 골라 번지게 섞으면 선이 없는 자리에도 빛깔이 채워집니다
w = np.clip((light - 60) / 80, 0, 1)
bell = np.exp(-.5 * (np.arange(-14, 15) / 4) ** 2)
def wide(x):
    x = np.pad(np.asarray(Image.fromarray(x.astype('f4')).resize((92, 92), Image.BOX)), 14)
    for _ in range(2): x = np.apply_along_axis(np.convolve, 0, x, bell / bell.sum(), 'same').T
    return x[14:-14, 14:-14]
total = wide(w) + 1e-4
tint = np.stack([wide(a[..., i] * w) / total for i in range(3)], -1)
full = np.stack([np.asarray(Image.fromarray(tint[..., i].astype('f4')).resize((S, S), Image.BICUBIC)) for i in range(3)], -1)
Image.fromarray(np.clip(tint, 0, 255).astype('u1')).save(f'{OUT}/tint.webp', lossless=True)

# 선: 그 자리의 빛깔에 견준 진하기
k = np.clip(light / np.maximum(full.max(2), 30), 0, 1)
k = np.asarray(Image.fromarray((k * 255).astype('u1')).resize((S * 2, S * 2), Image.LANCZOS)).astype('f4') / 255
k = np.clip((k - .12) / .62, 0, 1)
Image.fromarray((k * 255).astype('u1')).convert('RGB').save(f'{OUT}/chip.webp', quality=82, method=6)
print(S, tint.min(), tint.max())
