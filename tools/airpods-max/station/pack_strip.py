"""strip.exr을 페이지에 쓸 무늬로 꾸립니다. 열차를 따라 0.3m, 0.9m, 2.7m 번진 빛 세 줄과, 창이 있는 자리 세 줄입니다.

    python -I pack_strip.py strip.exr strip.webp
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from PIL import Image
from develop import passes
E, LONG = 5.0, 30.51
enc = lambda x: (np.maximum(x, 0) * E / (1 + np.maximum(x, 0) * E) * 1.012).clip(0, 1) ** (1 / 2.2)
def load(f): d = passes(f); return (d.get('RGBA') if 'RGBA' in d else list(d.values())[0])[..., :3]
import OpenEXR
def rgb(f):
    with OpenEXR.File(f, separate_channels=True) as x: c = x.channels(); return np.stack([np.asarray(c[k].pixels, 'f') for k in 'RGB'], -1)
a, m = rgb(sys.argv[1]), rgb(sys.argv[1].replace('.exr', '-mask.exr'))
a, m = a[:, ::-1], m[:, ::-1]                     # 오른쪽이 저편입니다
print('light', a.mean(), a.max(), 'windows', m[..., 0].mean(), 'hull', m[..., 1].mean())
def smear(x, metres, h):
    n = x.shape[1]; k = max(1, round(metres / LONG * n)); w = np.hanning(k + 2)[1:-1] + .6; w /= w.sum(); q = cv2.filter2D(np.concatenate([x] * 3, 1), -1, w[None].astype('f4'))[:, n:2 * n]
    return cv2.resize(q, (1024, h), interpolation=cv2.INTER_AREA)
pad = lambda q, p: np.concatenate([np.repeat(q[:1], p, 0), q, np.repeat(q[-1:], p, 0)])
rows = [pad(enc(smear(a, b, 512)), 4) for b in (.3, .9, 2.7)] + [pad(np.dstack([smear(m, b, 256)[..., :2], np.zeros((256, 1024))]), 2) for b in (.3, .9, 2.7)]
im = Image.fromarray((np.concatenate(rows).clip(0, 1) * 255 + .5).astype('u1')); im.save(sys.argv[2], quality=92, method=6, use_sharp_yuv=True); print(im.size, os.path.getsize(sys.argv[2]) // 1024, 'KB')
