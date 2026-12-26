"""세모 더미에 광선을 쏩니다. 구멍을 그림으로 뚫어 둔 판(알파)은 구멍을 지나갑니다"""
import io, json, zipfile, numpy as np
from pathlib import Path
from PIL import Image
import embreex.rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
class Rays:
    def __init__(self, P, M=None, U=None, holes=None):
        """holes: {재질 번호: (알파 그림, 되풀이하는지)}"""
        self.P, self.M, self.U, self.holes = P.astype('f4'), M, U, holes or {}
        self.s = rs.EmbreeScene(); TriangleMesh(self.s, self.P); self.way = np.cross(self.P[:, 1] - self.P[:, 0], self.P[:, 2] - self.P[:, 0])
    def cast(self, O, D, far=1e9, hops=12, oneway=False, skip=2e-4):
        """(세모 번호 또는 -1, u, v, 거리). far보다 멀리 있는 것은 만나지 않은 것으로 칩니다.
        oneway가 1이면 화면에 그려지는 대로, 광선이 나아가는 쪽에서 들여다볼 때 등을 돌린 면은 지나칩니다. 속이 찬 것은 들어가는 면 다음에 나오는 면이 있으므로 그대로 막히고, 거리는 처음 만난 면까지입니다.
        -1이면 광선을 눈길로 보아, 눈에 등을 돌린 면을 지나칩니다"""
        O, D = O.astype('f4').copy(), D.astype('f4'); n = len(O); T = np.full(n, -1); U = np.zeros(n, 'f4'); V = np.zeros(n, 'f4'); L = np.full(n, far, 'f4'); base = np.zeros(n, 'f4'); idx = np.arange(n); first = np.full(n, -1, 'f4')
        for _ in range(hops):
            q = self.s.run(O[idx], D[idx], dists=np.maximum(far - base[idx], 0).astype('f4'), output=True); t = q['primID']; hit = t >= 0
            idx, t, u, v, d = idx[hit], t[hit], q['u'][hit], q['v'][hit], q['tfar'][hit]
            if not len(idx): break
            solid = np.ones(len(idx), bool); new = first[idx] < 0; first[idx[new]] = base[idx[new]] + d[new]
            for m, (g, wrap) in self.holes.items():
                k = np.where(self.M[t] == m)[0]
                if not len(k): continue
                uv = self.U[t[k]]; p = uv[:, 0] * (1 - u[k] - v[k])[:, None] + uv[:, 1] * u[k][:, None] + uv[:, 2] * v[k][:, None]
                h, w = g.shape; x, y = np.floor(p[:, 0] * w).astype(int), np.floor((1 - p[:, 1]) * h).astype(int)
                x, y = (x % w, y % h) if wrap else (x.clip(0, w - 1), y.clip(0, h - 1)); solid[k] = g[y, x] > .5
            if oneway: solid &= (self.way[t] * D[idx]).sum(1) * oneway > 0
            s = idx[solid]; T[s], U[s], V[s], L[s] = t[solid], u[solid], v[solid], first[s] if oneway else base[s] + d[solid]
            idx = idx[~solid]; d = d[~solid]
            if not len(idx): break
            O[idx] += D[idx] * (d + skip)[:, None]; base[idx] += d + skip
        return T, U, V, L
def alpha(usdz, mat, key='opacity'):
    z = zipfile.ZipFile(usdz); n = next(n for n in z.namelist() if Path(n).name == mat[key]['file']); im = Image.open(io.BytesIO(z.read(n)))
    return (np.asarray(im.convert('RGBA'))[..., 3] if mat[key]['of'] == 'a' else np.asarray(im.convert('L'))).astype('f4') / 255
def hemi(N, k, rng):
    """방향 N을 둘러싼 반구로 코사인만큼 고르게 k줄"""
    n = len(N); a = rng.random((n, k)) * 2 * np.pi; r2 = (np.arange(k) + rng.random((n, k))) / k; r = np.sqrt(r2)
    up = np.where(np.abs(N[:, :1]) > .9, [[0, 1., 0]], [[1., 0, 0]]); X = np.cross(up, N); X /= np.linalg.norm(X, axis=1, keepdims=True); Y = np.cross(N, X)
    return X[:, None] * (r * np.cos(a))[..., None] + Y[:, None] * (r * np.sin(a))[..., None] + N[:, None] * np.sqrt(1 - r2)[..., None]
