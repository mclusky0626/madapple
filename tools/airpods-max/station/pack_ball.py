"""헤드폰의 금속에 비칠 그림을 꾸립니다.

    python -I pack_ball.py <ball.npz> <눈밭이 든 glow.webp (places.py가 만듭니다)> <놓을 폴더>

    ball.webp   등을 켰을 때, 껐을 때 / 열차가 가렸을 때, 열차의 빛. 저마다 1024 x 512
    glow.webp   맨 왼쪽이 눈밭, 그 옆으로 위의 넷. 아래로 갈수록 거친 금속과 천에 비칠 그림입니다
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import numpy as np, cv2
from PIL import Image
argv = sys.argv[:]; sys.argv = ['places.py', '/tmp', '/tmp/places-out']
import places as P
SRC, OLD, OUT = argv[1:4]; E = 5.0
enc = lambda x: np.clip((np.maximum(x, 0) * E) / (1 + np.maximum(x, 0) * E) * 1.012, 0, 1) ** (1 / 2.2)
d = np.load(SRC); A = [np.minimum(d[k], 30).astype('f4') for k in ('lamps', 'night', 'pas', 'gleam')]
a = np.concatenate([np.concatenate([enc(A[0]), enc(A[1])], 1), np.concatenate([enc(A[2]), enc(A[3])], 1)])
def save(n, a, q):
    Image.fromarray((a.clip(0, 1) * 255 + .5).astype('u1')).save(OUT + '/' + n, quality=q, method=6, use_sharp_yuv=True); print(n, a.shape[1::-1], os.path.getsize(OUT + '/' + n) // 1024, 'KB')
save('ball.webp', a, 90)
old = np.asarray(Image.open(OLD).convert('RGB')).astype('f4') / 255; old = old[:, :520]
rows = []; y = 0
for W, how in ((512, 3.2), (256, 110.), (128, 24.), (64, 1.)):
    H = W // 2 + 8; row = [old[y:y + H]]; y += H
    for x in A:
        if W == 512: q = P.lens(cv2.GaussianBlur(P.small(x, 512), (0, 0), 1.6, borderType=cv2.BORDER_REPLICATE), W, W // 2, how * 1.8, 160, True)
        else: q = P.spread(P.small(x, 256 if W > 64 else 128), W, W // 2, how)
        q = P.wrap(enc(q)); row.append(np.pad(q, ((0, 0), (0, 520 - q.shape[1]), (0, 0))))
    rows.append(np.concatenate(row, 1))
save('glow.webp', np.concatenate(rows), 98)
