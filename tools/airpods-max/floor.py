"""첫 페이지의 바닥에 드리우는 헤드폰의 그늘을 굽습니다: python floor.py 작업폴더 ../../assets/airpods-max 기울기

    pip install numpy pillow scipy embreex
    작업폴더에는 model.py가 남긴 max-raw.glb가 있어야 합니다. 기울기는 js/home-max.js의 TILT와 같은 값입니다 (도).

바닥의 점마다 반구로 광선을 쏘아 헤드폰에 막힌 만큼을 그늘로 적습니다. 다른 기기의 그늘(tools/home/shade.py)과 같은 방법입니다.
"""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'home'))
from rt import Rays, hemi
WORK, OUT, TILT = Path(sys.argv[1]), Path(sys.argv[2]), float(sys.argv[3])
SIZE, PX, RAYS = .42, 256, 384                            # 그림 한 변의 길이 (m)와 화소, 점마다의 광선
raw = (WORK / 'max-raw.glb').read_bytes(); n = struct.unpack('<I', raw[12:16])[0]; doc, blob = json.loads(raw[20:20 + n]), raw[28 + n:]
def read(i, kind, width):
    a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]
    return np.frombuffer(blob, kind, a['count'] * width, v['byteOffset']).reshape(-1, width)
T = []
for m in doc['meshes']:
    if m['name'] == 'net': continue                       # 성긴 그물은 바닥에서 멀어 그늘이 거의 없습니다
    q = m['primitives'][0]; p = read(q['attributes']['POSITION'], '<f4', 3).astype('f8'); t = read(q['indices'], '<u4', 1).reshape(-1, 3)
    side = {'left': -1, 'right': 1, 'button': 1, 'crown': 1}.get(m['name'], 0)
    if side:
        a = np.radians(TILT) * -side; c, s = np.cos(a), np.sin(a); o = np.array([7.8 * side, 4.25, 0])
        p = (p - o) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + o
    T.append(p[t])
P = np.concatenate(T) / 100; low = P[..., 1].min(); P[..., 1] -= low
print('바닥에서 원점까지', round(-(low * 100) + .52, 3), 'cm', '크기', (P.max((0, 1)) - P.min((0, 1))).round(4))
g = (np.arange(PX) + .5) / PX * SIZE - SIZE / 2; X, Z = np.meshgrid(g, g)
O = np.stack([X.ravel(), np.full(X.size, 2e-4), Z.ravel()], 1); rng = np.random.default_rng(3); rays, seen = Rays(P), []
for part in np.array_split(O, 32): seen.append((rays.cast(np.repeat(part, RAYS, 0), hemi(np.tile([0, 1., 0], (len(part), 1)), RAYS, rng).reshape(-1, 3))[0].reshape(-1, RAYS) >= 0).mean(1))
a = np.concatenate(seen).reshape(PX, PX); far = (a < .62).astype('f4')
a = nd.gaussian_filter(np.where(far > 0, nd.gaussian_filter(a * far, 2.4) / np.maximum(nd.gaussian_filter(far, 2.4), 1e-3), a), .6)      # 맞닿은 곳은 또렷하게 두고 먼 곳의 알갱이만 고릅니다
q = np.abs(np.linspace(-1, 1, PX)); fall = np.clip((1 - (q[None] ** 3 + q[:, None] ** 3) ** (1 / 3)) / .34, 0, 1); a = np.clip(a - .012, 0, 1) * fall * fall * (3 - 2 * fall)
Image.fromarray(np.round(a * 255).astype('u1')).convert('RGB').save(OUT / 'floor.webp', quality=88, method=6)
print('가장 짙은 곳', a.max().round(3), (OUT / 'floor.webp').stat().st_size // 1024, 'KB')
