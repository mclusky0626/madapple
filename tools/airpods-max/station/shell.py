"""카메라가 다니는 자리에서 보이는 승강장의 세모꼴만 남깁니다. 원점은 헤드폰, x는 선로 쪽, y는 위, -z가 저편입니다(m).

    python -I shell.py        $SUBWAY/station/eval.pkl을 읽고 shell.pkl을 놓습니다
"""
import os, sys, pickle, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
import json
UNIT, FLOOR = .27075, 1.835
OUT = ('Object_11', 'Lamp', 'Lamp.001', 'Tweety', 'Hair', 'Eye', 'Coffee', 'Paper', 'baby', 'White', 'Newspaper', 'Circle', 'Wodka', 'closure', 'Plane.0', 'tv', 'Adjuster', 'Clamp', 'Hinge', 'Bounding', 'Ring', 'Light', 'Text', 'Wet', 'FAN', 'Security', 'Camera', 'Box', 'Vending', 'Fence', 'small vent', 'Pipeline', 'Baby', 'WholeHanger', 'Cylinder', 'Cube')
def frame():
    P = json.load(open(os.environ['SUBWAY'] + '/station/path.json')); ys = np.array([p[0] for p in P]); xs = np.array([p[1] for p in P]); y0 = -150.
    x0 = np.interp(y0, ys, xs); m = (np.interp(y0 + 3, ys, xs) - np.interp(y0 - 3, ys, xs)) / 6; L = math.hypot(1, m)
    f = np.array([-m / L, -1 / L, 0]); r = np.array([-1 / L, m / L, 0]); return np.array([x0, y0, FLOOR + 1.6 / UNIT]) - r * (3.3 / UNIT), r, f
if __name__ == '__main__':
    E = pickle.load(open(os.environ['SUBWAY'] + '/station/eval.pkl', 'rb')); H, r, f = frame()
    V, F, I, names, base = [], [], [], [], 0
    for n, e in E.items():
        if any(n.startswith(o) for o in OUT): continue
        v = e['v'].astype(float) - H; q = np.stack([v @ r, v[:, 2], -(v @ f)], -1) * UNIT; t = e['t']
        c = q[t].mean(1); k = (c[:, 2] < 6) & (c[:, 2] > -75)
        if not k.any(): continue
        V.append(q); F.append(t[k] + base); I.append(np.full(k.sum(), len(names))); names.append(n); base += len(q)
    V, F, I = np.concatenate(V), np.concatenate(F), np.concatenate(I); print('triangles', len(F))
    m = trimesh.Trimesh(V, F, process=False); R = RayMeshIntersector(m)
    lon, lat = np.radians(np.linspace(-46, 74, 2400)), np.radians(np.linspace(-36, 36, 1440)); A, B = np.meshgrid(lon, lat); D = np.stack([np.cos(B) * np.sin(A), np.sin(B), -np.cos(B) * np.cos(A)], -1).reshape(-1, 3)
    seen = np.zeros(len(F), int)
    for eye in ((0, 0, .95), (-.35, .1, .95), (.35, .1, .95), (0, -.1, .3), (0, .25, 1.7), (.3, 0, 1.5), (-.3, .15, 1.5)):
        h = R.intersects_first(np.tile(np.array(eye, float), (len(D), 1)), D); h = h[h >= 0]; seen += np.bincount(h, minlength=len(F)) > 0; print(eye, len(np.unique(h)), flush=True)
    k = seen > 0; print('seen', k.sum()); d = np.linalg.norm(V[F].mean(1), axis=1)
    for lim in (10, 20, 30, 40, 50, 80): print('within', lim, 'm', int((k & (d < lim)).sum()))
    for i in np.argsort(-np.bincount(I[k], minlength=len(names)))[:22]: s = k & (I == i); print(names[i].ljust(30), int(s.sum()), 'near 40 m', int((s & (d < 40)).sum()))
    pickle.dump(dict(v=V, f=F[k], i=I[k], names=names), open(os.environ['SUBWAY'] + '/station/shell.pkl', 'wb'))
