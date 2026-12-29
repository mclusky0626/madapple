"""객실에 구워 둔 빛을 webp로 옮깁니다.

    python -I pack_inside.py car-clean.exr inside.webp
"""
import os, sys, numpy as np, cv2, OpenEXR
from PIL import Image
with OpenEXR.File(sys.argv[1], separate_channels=True) as x: c = x.channels(); a = np.stack([np.asarray(next(v for k, v in c.items() if k.split('.')[-1] == s).pixels, 'f') for s in 'RGB'], -1)
a = np.maximum(a, 0) * 5.; a = (a / (1 + a) * 1.012).clip(0, 1) ** (1 / 2.2)
Image.fromarray((a * 255 + .5).astype('u1')).save(sys.argv[2], quality=88, method=6, use_sharp_yuv=True); print(a.shape, round(float(a.mean()), 3), os.path.getsize(sys.argv[2]) // 1024, 'KB')
