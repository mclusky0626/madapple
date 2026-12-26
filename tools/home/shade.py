"""기기가 바닥에 드리우는 그늘을 재어 그림 한 장에 모읍니다: python shade.py 다듬은폴더 더미폴더 나올폴더

바닥의 점마다 반구로 광선을 쏘아, 기기에 막힌 만큼을 그늘로 적습니다. 어느 쪽에서도 똑같이 밝은 방에서의 그늘이라, 기기를 돌려도 그늘을 함께 돌리면 됩니다.
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, str(Path(__file__).parent))
from rt import Rays, hemi
RAW, EX, OUT = (Path(p) for p in sys.argv[1:4])
def box(w, h, d, at=(0, 0, 0), yaw=0, r=0):
    """모서리가 둥근 판"""
    from math import cos, sin, pi
    pts = [(sx * (w / 2 - r) + r * cos(a), sy * (d / 2 - r) + r * sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, pi / 2), (-1, -1, pi), (1, -1, 1.5 * pi)) for a in (np.linspace(a0, a0 + pi / 2, 6) if r else [a0])]
    p = np.array(pts); q = np.roll(p, -1, 0); T = []
    for a, b in zip(p, q): T += [[[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]]], [[a[0], 0, a[1]], [b[0], h, b[1]], [a[0], h, a[1]]], [[0, h, 0], [a[0], h, a[1]], [b[0], h, b[1]]], [[0, 0, 0], [b[0], 0, b[1]], [a[0], 0, a[1]]]]
    c, s = np.cos(yaw), np.sin(yaw); return np.array(T) @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]]) + at
def pods():                                                  # AirPods 케이스. 밑이 둥글어 바닥에는 가운데만 닿습니다. 높이마다의 [높이, 반너비, 반깊이] (cm). 둘레는 양 끝이 둥근 알약 모양입니다
    row = [(0, 1.87, .23), (.05, 2.04, .38), (.1, 2.2, .52), (.2, 2.36, .655), (.3, 2.51, .77), (.5, 2.77, .94), (.8, 2.95, 1.05), (1.3, 3.08, 1.09), (4.52, 3.1, 1.09)]; a = np.linspace(0, 2 * np.pi, 65)[:-1]
    ring = np.array([[[np.sign(np.cos(t)) * (w - d) + d * np.cos(t), y, d * np.sin(t)] for t in a] for y, w, d in row]) / 100; T = [[[0, ring[k, 0, 1], 0], ring[k, i], ring[k, i - 1]] for k in (0, -1) for i in range(64)]
    for p, q in zip(ring, ring[1:]): T += [t for i in range(64) for t in ([p[i - 1], p[i], q[i]], [p[i - 1], q[i], q[i - 1]])]
    return np.array(T)
def dump(name):
    j = json.loads((EX / f'{name}.json').read_text()); d = np.load(EX / f'{name}.npz'); op = np.array([1. if m.get('opacity') is None or isinstance(m['opacity'], dict) else m['opacity'] for m in j['mats']])
    P = d['P'][op[d['M']] > .5] / 100; return P - [0, P[..., 1].min(), 0]
def duo(turned):                                             # 책처럼 반쯤 펼친 자세. 한쪽 반이 각각 turned도 돌아 있습니다
    a = np.radians(turned); return np.concatenate([box(.082, .1188, .0055, (s * .0415 * np.cos(a), 0, .0415 * np.sin(a)), -s * a) for s in (1, -1)])
only = sys.argv[4:]
items = {f.stem.replace('-solid', ''): np.load(f)['P'] for f in sorted(RAW.glob('*-solid.npz'))}
items |= dict(i18=box(.0719, .1497, .0087, r=.0043), ipadpro=dump('ipadpro'), mbp=dump('mbp'), airpods=pods(), duo=duo(34))
rng = np.random.default_rng(3); cells = []
for name, P in items.items():
    lo, hi = P.min((0, 1)), P.max((0, 1)); m = np.clip(.55 * hi[1], .085, .2); x0, x1, z0, z1 = lo[0] - m, hi[0] + m, lo[2] - m, hi[2] + m
    step = max(x1 - x0, z1 - z0) / (150 if hi[1] > .2 else 180 if hi[1] < .1 else 120); W, H = int(np.ceil((x1 - x0) / step)), int(np.ceil((z1 - z0) / step))
    X, Z = np.meshgrid(x0 + (np.arange(W) + .5) / W * (x1 - x0), z0 + (np.arange(H) + .5) / H * (z1 - z0)); O = np.stack([X.ravel(), np.full(X.size, 2e-4), Z.ravel()], 1); k = 192
    D = hemi(np.tile([0, 1., 0], (len(O), 1)), k, rng); t = Rays(P).cast(np.repeat(O, k, 0), D.reshape(-1, 3))[0].reshape(-1, k)
    g = (t >= 0).mean(1).reshape(H, W); far = (g < .62).astype('f4'); soft = nd.gaussian_filter(g * far, 2.4) / np.maximum(nd.gaussian_filter(far, 2.4), 1e-3)      # 맞닿은 곳은 또렷하게 두고 먼 곳의 알갱이만 고릅니다
    g = nd.gaussian_filter(np.where(far > 0, soft, g), .6)
    qx, qz = (np.abs(np.linspace(-1, 1, n)) for n in (W, H)); fall = np.clip((1 - (qx[None] ** 3 + qz[:, None] ** 3) ** (1 / 3)) / .34, 0, 1); g = np.clip(g - .012, 0, 1) * fall * fall * (3 - 2 * fall)      # 가장자리로 갈수록 둥글게 걷어 내, 네모난 자국이 남지 않습니다
    cells.append((name, g, [float(v) for v in (x0, z0, x1, z1)]))
cells.sort(key=lambda c: -c[1].shape[0]); S = 512; x = y = row = 0; place = {}
for name, g, r in cells:
    h, w = g.shape
    if x + w + 2 > S: x, y, row = 0, y + row, 0
    place[name] = (x + 1, y + 1, w, h, r); x += w + 2; row = max(row, h + 2)
T = y + row; T += -T % 4; img = np.zeros((T, S), 'u1')
for name, g, r in cells: X, Y, w, h, _ = place[name]; img[Y:Y + h, X:X + w] = np.round(g * 255)
Image.fromarray(img).convert('RGB').save(OUT / 'floor.webp', quality=86, method=6)
(OUT / 'floor.json').write_text(json.dumps({n: dict(at=[round(v, 4) for v in r], uv=[round(X / S, 5), round(Y / T, 5), round((X + w) / S, 5), round((Y + h) / T, 5)]) for n, (X, Y, w, h, r) in place.items()}))
print(S, T, (OUT / 'floor.webp').stat().st_size // 1024, 'KB', {n: round(float(g.max()), 2) for n, g, _ in cells})
