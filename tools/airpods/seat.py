"""이어버드가 케이스 우물에 꼭 맞게 앉는 자세를 찾습니다. 나온 값을 model.py의 SEAT, STEM, REST에 적었습니다.

    pip install usd-core numpy scipy
    python seat.py airpods.usdz

원본에는 이어버드가 케이스 위에 떠 있는 자세만 있습니다. 우물과 닫힌 뚜껑 안쪽을 파고드는 깊이와
충전 접점 사이의 거리를 함께 줄이는 자세를 스물네 방향에서 시작해 최소 제곱으로 찾습니다. 길이는 cm, 왼쪽 기준입니다.
우물이 조금 넉넉해 줄기를 축으로 5도쯤은 어느 쪽으로 돌아도 맞습니다. model.py에는 그 가운데 하나를 적었습니다.
"""
import multiprocessing as mp, sys
import numpy as np
from pxr import Usd, UsdGeom
from scipy.optimize import least_squares
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as R

stage = Usd.Stage.Open(sys.argv[1])
cache, unit, rng = UsdGeom.XformCache(), UsdGeom.GetStageMetersPerUnit(stage) * 100, np.random.default_rng(3)
MESH = {}
for p in stage.Traverse():
    if not p.IsA(UsdGeom.Mesh): continue
    m = UsdGeom.Mesh(p); n = np.array(m.GetFaceVertexCountsAttr().Get()); v = np.array(m.GetFaceVertexIndicesAttr().Get())
    at = np.concatenate([[0], n.cumsum()[:-1]])                                  # 다각형을 부채꼴로 나눕니다
    tri = np.concatenate([v[np.stack([at[n > k], at[n > k] + k - 1, at[n > k] + k], 1)] for k in range(2, n.max())])
    P = np.array(m.GetPointsAttr().Get(), 'f8'); M = np.array(cache.GetLocalToWorldTransform(p))
    MESH[str(p.GetPath())] = (np.c_[P, np.ones(len(P))] @ M)[:, :3][tri] * unit
leaf = lambda path: path.split('/')[-1][:6]
M = {leaf(k): v for k, v in MESH.items()}

def surf(T, n):
    """면 위에 고르게 뿌린 점과 그 자리의 방향"""
    f = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(f, axis=1); ok = a > 1e-9; T, f, a = T[ok], f[ok] / a[ok][:, None], a[ok]
    i = rng.choice(len(a), n, p=a / a.sum()); u, v = rng.random((2, n)); s = u + v > 1; u[s], v[s] = 1 - u[s], 1 - v[s]
    return T[i, 0] + (T[i, 1] - T[i, 0]) * u[:, None] + (T[i, 2] - T[i, 0]) * v[:, None], f[i]

# 우물 둘과, 경첩을 축으로 115도 되돌려 닫은 뚜껑의 안쪽
HINGE, SHUT = np.array([0, .1151, -.9922]), R.from_euler('x', 115, degrees=True).as_matrix()
wells = [surf(M[k], 30000) for k in ('XZacae', 'HhSKUy')]
p, n = surf(M['etXDpd'], 60000)
Q = np.concatenate([w[0] for w in wells] + [(p - HINGE) @ SHUT.T + HINGE]); QN = np.concatenate([w[1] for w in wells] + [n @ SHUT.T]); tree = cKDTree(Q)
hard = np.concatenate([surf(M[k], 2500)[0] for k in ('GAWrhn', 'tkQHhR', 'SRoCKQ')]); soft = surf(M['aUmxZK'], 1500)[0]
stem, bot = M['tkQHhR'].reshape(-1, 3), M['SRoCKQ'].reshape(-1, 3).mean(0)
ring = np.linalg.norm(stem - bot, axis=1); up = stem[(ring > .55) & (ring < .95)]; up = (up.min(0) + up.max(0)) / 2 - bot; up /= np.linalg.norm(up)
pad = np.concatenate([M['dExUZH'], M['VeazXb']]).reshape(-1, 3)
brass = M['advrDH'].reshape(-1, 3); brass = brass[brass[:, 0] < 0]; brass = cKDTree(brass[rng.choice(len(brass), min(len(brass), 900), replace=False)])
v = np.cross(up, [0, 1, 0]); s = np.linalg.norm(v); START = R.from_rotvec(v / s * np.arcsin(s))     # 줄기를 곧게 세운 자세에서 시작합니다

def pose(x): return R.from_rotvec(x[:3]) * START, x[3:]
def off(x, hard, soft):
    r, t = pose(x); out = []
    for q, k in ((r.apply(hard - bot) + t, 6.), (r.apply(soft - bot) + t, 1.2)):                     # 실리콘은 조금 눌려도 됩니다
        d, i = tree.query(q); out.append(np.minimum(((q - Q[i]) * QN[i]).sum(1) - .004, 0) * k * (d < .8))
    return np.concatenate(out + [[np.sort(brass.query(r.apply(pad[::40] - bot) + t)[0])[:10].mean() * 6], [(t[1] + 2.2) * .35]])
def one(k):
    x = np.r_[R.from_euler('y', k[0], degrees=True).as_rotvec(), -1.95, -2.05, k[1]]
    f = least_squares(off, x, x_scale=np.r_[.3, .3, .3, .2, .2, .2], max_nfev=22, diff_step=1e-3, args=(hard[::9], soft[::6])); return f.cost, tuple(f.x)

if __name__ == '__main__':
    with mp.get_context('fork').Pool(4) as pool: best = min(pool.map(one, [(y, z) for y in range(-180, 180, 30) for z in (0., .2)], chunksize=1))
    f = least_squares(off, best[1], max_nfev=40, diff_step=3e-4, args=(hard[::3], soft[::3])); r, t = pose(f.x)
    print('SEAT', r.as_matrix().round(4).tolist()); print('STEM', bot.round(4).tolist()); print('REST', t.round(4).tolist()); print('cost', round(f.cost, 6))
