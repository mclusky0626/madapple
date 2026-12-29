"""plates.py의 그림들을 페이지에 쓸 크기로 꾸립니다.

    python -I pack_plates.py <그림 폴더> <이름의 앞 글자> <놓을 폴더> <큰 그림의 너비> <품질>

    lamps.webp                      등을 다 켠 빈 승강장. 이 그림만 큽니다
    night.webp pass.webp stand.webp 등을 다 껐을 때 / 열차가 가렸을 때 / 선 열차의 빛. 반으로 줄입니다
    haze-0.webp haze.webp           다섯 빛을 렌즈처럼 흐린 그림. 0.18도, 그리고 0.5도와 1.3도
    banks.webp                      자리마다 어느 무리의 등이 얼마나 비추는지 (한 칸에 세 무리씩)
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from PIL import Image
from develop import passes
SRC, PRE, OUT, WIDE, Q = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
E = 5.0                                   # 노출: 렌더링의 밝기에 곱해 페이지의 1에 맞춥니다
PAD = 4
DEG = 90.                                 # 그림에 담긴 방위의 너비 (도)
LAP = 32                                  # 큰 그림의 조각이 이웃과 겹치는 화소
def enc(x): x = np.maximum(x, 0) * E; return (x / (1 + x) * 1.012).clip(0, 1) ** (1 / 2.2)
def save(name, a, q=Q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')); im.save('%s/%s' % (OUT, name), quality=q, method=6, use_sharp_yuv=True)
    print(name, im.size, os.path.getsize('%s/%s' % (OUT, name)) // 1024, 'KB')
def size(a, w, h=None): 
    h = h or round(w * a.shape[0] / a.shape[1] / 2) * 2
    return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA if w < a.shape[1] else cv2.INTER_CUBIC)
def disc(a, deg):
    """조리개를 연 렌즈: 점마다 이 반지름의 원판이 됩니다"""
    r = deg / DEG * a.shape[1]; n = int(np.ceil(r)) + 1; y, x = np.mgrid[-n:n + 1, -n:n + 1]; k = np.clip(r + .5 - np.hypot(x, y), 0, 1).astype('f4'); k /= k.sum()
    return cv2.filter2D(a, -1, k, borderType=cv2.BORDER_REPLICATE)
def crisp(a, k=.35):
    b = cv2.GaussianBlur(a, (0, 0), .9); return a + (a - b) * k
def wrap(a, tile):
    a = cv2.copyMakeBorder(a, PAD, PAD, PAD, PAD, cv2.BORDER_REPLICATE); return cv2.copyMakeBorder(a, 0, tile[1] - a.shape[0], 0, tile[0] - a.shape[1], cv2.BORDER_REPLICATE)
f = lambda n: '%s/%s-%s.exr' % (SRC, PRE, n)
def strips(n):
    """큰 그림은 세로로 긴 조각 n개로 그렸습니다. 이음매가 보이지 않게 잇습니다"""
    P = [passes(f('lamps')[:-4] + '-%dof%d.exr' % (i, n)) for i in range(n)]; W = P[0]['Combined'].shape[1] - LAP; W = round(W * n / 2) * 2; edge = [W * i // n for i in range(n + 1)]; out = {}
    for name in ('Combined',):
        a = np.zeros((P[0][name].shape[0], W, 3), 'f4')
        for i in range(n):
            x0, x1 = max(0, edge[i] - LAP), min(W, edge[i + 1] + LAP); q = P[i][name][..., :3]; assert q.shape[1] == x1 - x0, (q.shape, x0, x1); w = np.ones(x1 - x0, 'f4'); t = (np.arange(2 * LAP) + .5) / (2 * LAP)
            if i: w[:2 * LAP] = t
            if i < n - 1: w[-2 * LAP:] = t[::-1]
            a[:, x0:x1] += q * w[None, :, None]
        out[name] = a
    print('joined', n, 'strips', out['Combined'].shape); return out
L = passes(f('lamps')) if os.path.exists(f('lamps')) else strips(4); lamps = L['Combined'][..., :3]; night = passes(f('night'))['Combined'][..., :3]
s = passes(f('sweep-clean')); pas, gleam = s['Combined_Z0'], s['Combined_T']; stand = passes(f('train-clean'))['Combined_T']
print('light', {k: round(float(v.mean()), 4) for k, v in dict(lamps=lamps, night=night, pas=pas, gleam=gleam, stand=stand).items()})
save('lamps.webp', crisp(enc(size(lamps, WIDE)))); half = WIDE // 2
for n, a in (('night', night), ('pass', pas), ('stand', stand)): save(n + '.webp', crisp(enc(size(a, max(half, 1104))), .25))
# 흐린 그림
rows, Hh = [], round(640 * lamps.shape[0] / lamps.shape[1] / 2) * 2
for w, r in ((1280, .18), (640, .5), (320, 1.3)):
    row = []
    for a in (lamps, night, pas, stand, gleam):
        b = size(a, max(w, 640)); b = disc(b, r); b = size(b, w) if b.shape[1] != w else b
        row.append(wrap(enc(b), (w + 2 * PAD, b.shape[0] + 2 * PAD)))
    rows.append(np.concatenate(row, 1))
W = rows[0].shape[1]; haze = np.concatenate([np.pad(r, ((0, 0), (0, W - r.shape[1]), (0, 0))) for r in rows]); 
save('haze-0.webp', rows[0], min(Q + 4, 96)); W = rows[1].shape[1]; save('haze.webp', np.concatenate([np.pad(r, ((0, 0), (0, W - r.shape[1]), (0, 0))) for r in rows[1:]]), 96)
# 어느 무리의 등이 어디를 비추는지
b = passes(f('banks-clean')); z = np.stack([size(b['Combined_Z%d' % i][..., :3], 640).mean(-1) for i in range(8)], -1); z = np.stack([cv2.GaussianBlur(z[..., i], (0, 0), 1.5) for i in range(8)], -1)
z = z / np.maximum(z.sum(-1, keepdims=True), 1e-7); z = np.concatenate([z, np.zeros_like(z[..., :1])], -1); save('banks.webp', np.concatenate([z[..., i:i + 3] for i in (0, 3, 6)], 1) ** .5, 95)
