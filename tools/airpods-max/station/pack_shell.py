"""승강장의 모양, 선로, 차체의 윤곽을 페이지가 읽을 꼴로 적습니다.

    python -I pack_shell.py <놓을 폴더> <그림에 담긴 방위 두 끝> <높이 두 끝>

    shell-raw.glb   세모꼴(m). uv.x가 1이면, 그림을 그린 자리에서 보아 열차가 있을 때 가려지는 자리입니다
    rail.json       1m마다의 선로, 차체의 윤곽, 그림을 그린 자리와 담긴 방위
"""
import os, sys, json, struct, math, pickle, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shell import frame, UNIT, FLOOR
from train_make_outline import outline
OUT = sys.argv[1]; LON, LAT = [[float(v) for v in sys.argv[i:i + 2]] for i in (2, 4)]; EYE = (0, 0, .95); H, r, f = frame()
P = json.load(open(os.environ['SUBWAY'] + '/station/path.json')); ys, xs = np.array([p[0] for p in P]), np.array([p[1] for p in P])
from numpy.polynomial import polynomial as pl
def smooth_track(y):
    # scene.track()처럼 잰 점들을 부드럽게 잇습니다
    i = np.clip(np.searchsorted(ys, y) - 1, 0, len(ys) - 2); h = ys[i + 1] - ys[i]; t = (y - ys[i]) / h; m = np.gradient(xs, ys)
    return (2 * t**3 - 3 * t**2 + 1) * xs[i] + (t**3 - 2 * t**2 + t) * h * m[i] + (3 * t**2 - 2 * t**3) * xs[i + 1] + (t**3 - t**2) * h * m[i + 1]
y = np.arange(40., -779.9, -.25); p = np.stack([smooth_track(y), y], -1); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]) * UNIT
q = np.stack([(p - H[:2]) @ r[:2], -((p - H[:2]) @ f[:2])], -1) * UNIT; zero = np.interp(0, -q[:, 1], s)          # 선로가 헤드폰 옆을 지나는 자리가 s = 0
at = np.arange(-44, int(s[-1] - zero)); rail = np.stack([np.interp(at + zero, s, q[:, k]) for k in (0, 1)], -1)
print('rail', len(rail), rail[44], 'to', rail[-1], 'low', round((-2.579 - FLOOR) * UNIT - 1.6, 4))
json.dump(dict(start=-44, x=[round(float(v), 4) for v in rail[:, 0]], z=[round(float(v), 4) for v in rail[:, 1]], low=round((-2.579 - FLOOR) * UNIT - 1.6, 4), scale=1.12, half=13.62, joint=7.2,
               hull=[[round(a, 3), round(b, 3)] for a, b in outline() if a > -1.21], lon=LON, lat=LAT, eye=list(EYE)), open(OUT + '/rail.json', 'w'), separators=(',', ':'))
d = pickle.load(open(os.environ['SUBWAY'] + '/station/shell.pkl', 'rb')); V, F = d['v'], d['f']
# 같은 자리의 꼭짓점을 잇습니다
k = np.round(V[F].reshape(-1, 3) / .002).astype(np.int64); u, inv = np.unique(k, axis=0, return_inverse=True); v = np.zeros((len(u), 3)); np.add.at(v, inv, V[F].reshape(-1, 3)); v /= np.bincount(inv)[:, None]
t = inv.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
print('points', len(v), 'triangles', len(t), v.min(0).round(1), v.max(0).round(1))
# 선로만큼 긴 열차가 있다면 가려질 자리
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
low = (-2.579 - FLOOR) * UNIT - 1.6; line = [(a, b) for a, b in outline() if a > -1.21]; d = np.gradient(rail, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = len(line)
hv = [(x + dz * w * 1.12, low + h * 1.12, z - dx * w * 1.12) for (x, z), (dx, dz) in zip(rail, d) for w, h in line]          # js/max-station.js의 sweep()과 같습니다
hf = [(i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k) for i in range(len(rail) - 1) for k in range(n - 1)]
tree = BVHTree.FromPolygons(hv, hf); eye = Vector(EYE); hid = np.zeros(len(v), '<f4')
for i, p in enumerate(v):
    ray = Vector(p) - eye; far = ray.length
    if far > .1 and tree.ray_cast(eye, ray / far, far - .03)[0] is not None: hid[i] = 1
print('hidden by a train', round(float(hid.mean()), 3))
v = v.astype('<f4'); t = t.astype('<u4'); uv = np.stack([hid, hid * 0], -1); blob = v.tobytes() + uv.tobytes() + t.tobytes()
j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0])], nodes=[dict(mesh=0, name='shell')], meshes=[dict(name='shell', primitives=[dict(attributes=dict(POSITION=0, TEXCOORD_0=2), indices=1)])], buffers=[dict(byteLength=len(blob))],
         bufferViews=[dict(buffer=0, byteOffset=0, byteLength=v.nbytes, target=34962), dict(buffer=0, byteOffset=v.nbytes + uv.nbytes, byteLength=t.nbytes, target=34963), dict(buffer=0, byteOffset=v.nbytes, byteLength=uv.nbytes, target=34962)],
         accessors=[dict(bufferView=0, componentType=5126, count=len(v), type='VEC3', min=v.min(0).tolist(), max=v.max(0).tolist()), dict(bufferView=1, componentType=5125, count=t.size, type='SCALAR'), dict(bufferView=2, componentType=5126, count=len(v), type='VEC2')])
text = json.dumps(j).encode(); text += b' ' * (-len(text) % 4)
open(OUT + '/shell-raw.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
