# OLED 장면의 용암 사진. 어두운 자리를 완전한 검정까지 내려, 꺼진 픽셀이 되게 합니다.
#
#   python tools/pro/lava.py <Pexels에서 받은 원본>
import os, sys

import numpy as np
from PIL import Image

image = Image.open(sys.argv[1]).convert('RGB').resize((1600, 1200), Image.LANCZOS)
colour = np.asarray(image, np.float32) / 255
k = np.clip((colour.max(2, keepdims=True) - .10) / .32, 0, 1)
colour *= k * k * (3 - 2 * k)
out = os.path.join(os.path.dirname(__file__), '../../assets/pro/lava.webp')
Image.fromarray((colour * 255).round().astype(np.uint8)).save(out, quality=84, method=6)
