"""car.npz를 glb로 옮깁니다. color.r에는 나눈 번호, color.g에는 문짝, uv에는 구운 빛의 자리가 들어갑니다.

    python -I pack_car.py <car.npz> <놓을.glb>
"""
import sys, json, struct, numpy as np
d = np.load(sys.argv[1]); p, n, uv, k, w, flat = d['p'], d['n'], d['uv'], d['k'], d['w'], d['flat']
uv = np.where(uv > 1.5, 0, np.stack([uv[..., 0], 1 - uv[..., 1]], -1))          # 웹의 그림은 위에서 시작합니다
w = np.where(p[:, :, 0].mean(1) > 0, 0, np.array([0, 2, 1])[w])          # 승강장 쪽 문만 열립니다. 그쪽에서 보면 문짝의 방향이 뒤집힙니다
def front(x, z):
    """(x, z)에서 앞머리의 겉면이 있는 y"""
    best = 0
    for t in p[k == 4]:
        a, b, c = t; m = np.array([[b[0] - a[0], c[0] - a[0]], [b[2] - a[2], c[2] - a[2]]]); D = np.linalg.det(m)
        if abs(D) < 1e-9: continue
        u, v = np.linalg.solve(m, [x - a[0], z - a[2]])
        if u >= -1e-6 and v >= -1e-6 and u + v <= 1 + 1e-6: best = min(best, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]))
    return best
P, N, U, K, W = [p], [n], [uv], [k], [w]
def plate(x, z, a, b, kind, round_=False, y=None):
    """앞머리 바로 앞에 놓는 a x b m의 작은 등"""
    m = 20 if round_ else 4; y = y or min(front(x + i * a / 2, z + j * b / 2) for i in (-1, 0, 1) for j in (-1, 0, 1)) - .012
    t = np.arange(m) / m * 2 * np.pi + (0 if round_ else np.pi / 4); r = 1 if round_ else 2 ** .5; q = np.stack([x + np.cos(t) * a / 2 * r, np.full(m, y), z + np.sin(t) * b / 2 * r], -1)
    f = np.array([[q[0], q[i], q[i + 1]] for i in range(1, m - 1)]); P.append(f); N.append(np.tile([0, -1., 0], (len(f), 3, 1))); U.append(np.zeros((len(f), 3, 2))); K.append(np.full(len(f), kind)); W.append(np.zeros(len(f), int)); print('lamp', kind, round(x, 2), round(y, 3), z)
for s in (-1, 1): plate(s * .602, 1.179, .16, .09, 17)          # 앞머리의 움푹한 자리: 앞에서는 희고 뒤에서는 붉습니다
plate(0, 3.384, .15, .15, 18, True, -12.82)                                # 앞유리 위의 등: 흰빛만
p, n, uv, k, w = [np.concatenate(v) for v in (P, N, U, K, W)]
V = np.concatenate([p.reshape(-1, 3), n.reshape(-1, 3), uv.reshape(-1, 2), np.repeat(k, 3)[:, None], np.repeat(w, 3)[:, None]], 1)
key = np.round(V / np.array([5e-4] * 3 + [.02] * 3 + [1e-4] * 2 + [1, 1])).astype(np.int64); _, at, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); v = V[at]; inv = inv.reshape(-1, 3)
inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])]
see = np.isin(v[inv[:, 0], 8], (8, 9))                      # 유리는 맨 나중에 그립니다
print('points', len(v), 'triangles', len(inv), 'glass', see.sum())
blob, views, acc = b'', [], []
def put(a, kind, target, norm=False):
    global blob
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    acc.append(dict(bufferView=len(views) - 1, componentType={'f': 5126, 'B': 5121, 'I': 5125}[a.dtype.char], count=a.size if kind == 'SCALAR' else len(a), type=kind, **(dict(normalized=True) if norm else {}), **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if kind == 'VEC3' else {}))); return len(acc) - 1
def part(t):
    use, j = np.unique(t, return_inverse=True); q = v[use]; nn = q[:, 3:6] / np.linalg.norm(q[:, 3:6], axis=1, keepdims=True)
    col = np.stack([q[:, 8], q[:, 9], q[:, 8] * 0, q[:, 8] * 0 + 255], -1).astype('u1')
    return dict(attributes=dict(POSITION=put(q[:, :3].astype('f4'), 'VEC3', 34962), NORMAL=put(nn.astype('f4'), 'VEC3', 34962), TEXCOORD_0=put(q[:, 6:8].astype('f4').clip(0, 1), 'VEC2', 34962), COLOR_0=put(col, 'VEC4', 34962, True)), indices=put(j.reshape(-1).astype('u4'), 'SCALAR', 34963))
ms = [dict(name='body', primitives=[part(inv[~see])]), dict(name='glass', primitives=[part(inv[see])])]
j = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0, 1])], nodes=[dict(mesh=0, name='body'), dict(mesh=1, name='glass')], meshes=ms, buffers=[dict(byteLength=len(blob))], bufferViews=views, accessors=acc)
t = json.dumps(j).encode(); t += b' ' * (-len(t) % 4)
open(sys.argv[2], 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(blob)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
