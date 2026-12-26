"""줄인 도형에 그늘을 구워 꼭짓점에 적습니다: python bake.py 다듬은폴더 줄인폴더 구운폴더 [이름 ...]

    1. 면 위에 고르게 점을 찍고, 점마다 반구로 광선을 쏘아 기기 자신과 바닥에 막힌 만큼을 잽니다
    2. 꼭짓점의 값은 그 자리에서 재지 않고, 면을 고르게 채웠을 때 잰 점들과 가장 덜 어긋나는 값을 풀어서 정합니다.
       꼭짓점에서 바로 재면 구석에 걸친 꼭짓점 하나가 커다란 면 전체를 얼룩지게 합니다
    3. 그래도 어긋나는 커다란 면은 반으로 나누고 다시 잽니다
    4. 꼭짓점이 보는 방향도 같은 방법으로 원본에서 다시 재어 옵니다. 줄인 도형의 모서리에서 꺾인 방향이 넓은 면까지 번지면, 평평한 등판에 별 모양의 빛이 생깁니다
"""
import json, sys, time
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
sys.path.insert(0, str(Path(__file__).parent))
from rt import Rays, hemi
RAW, MID, OUT = (Path(p) for p in sys.argv[1:4]); OUT.mkdir(parents=True, exist_ok=True)
FAR, RAYS = .12, 48                                         # 이보다 멀리서 막힌 것은 그늘로 치지 않습니다 (m)

def read(f, n):
    b = np.fromfile(f, '<f4', n['verts'] * 10); v = n['verts']; I = np.fromfile(f, '<u4', offset=v * 40).reshape(-1, 3).astype(int)
    return b[:v * 3].reshape(-1, 3).astype('f8'), b[v * 3:v * 6].reshape(-1, 3).astype('f8'), b[v * 6:v * 8].reshape(-1, 2).astype('f8'), b[v * 8:].reshape(-1, 2).astype('f8'), I
def measure(R, p, n, I, rng):
    """면마다 점을 찍어 잽니다: (면의 번호, 세 꼭짓점의 몫, 하늘이 보이는 정도, 점 하나가 맡은 넓이)"""
    a, b, c = p[I[:, 0]], p[I[:, 1]], p[I[:, 2]]; cross = np.cross(b - a, c - a); area = np.linalg.norm(cross, axis=1) / 2; face = np.where(area[:, None] > 1e-13, cross / np.maximum(area * 2, 1e-14)[:, None], n[I[:, 0]])
    k = np.clip(np.ceil(area / 6e-6), 3, 160).astype(int); t = np.repeat(np.arange(len(I)), k); r1, r2 = np.sqrt(rng.random(len(t))), rng.random(len(t))
    w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1); at = (p[I[t]] * w[..., None]).sum(1); nn = face[t]; O = at + nn * 3e-4                       # 0.3mm 안에 겹쳐 놓인 면은 가리는 것으로 치지 않습니다
    D = hemi(nn, RAYS, rng); _, _, _, L = R.cast(np.repeat(O, RAYS, 0), D.reshape(-1, 3), far=9.); L = L.reshape(-1, RAYS); hit = np.clip(1 - L / FAR, 0, 1) ** .5
    # 원본에서 그 자리의 면이 보는 방향
    F, U, V, L2 = R.cast(at + nn * 6e-4, -nn, far=9.); m = np.where(F >= 0, F, 0); true = R.N[m, 0] * (1 - U - V)[:, None] + R.N[m, 1] * U[:, None] + R.N[m, 2] * V[:, None]; true /= np.maximum(np.linalg.norm(true, axis=1, keepdims=True), 1e-6)
    lost = (F < 0) | (np.abs(L2 - 6e-4) > 5.5e-4) | ((true * nn).sum(1) < .5); own = (n[I[t]] * w[..., None]).sum(1); true[lost] = own[lost]
    under = R.cast(at + nn * 3e-4, nn, far=.0015)[0] >= 0      # 로고처럼 얇은 것에 바로 덮인 자리
    down = -D[..., 1]; floor = np.where(down > .02, np.clip(1 - (O[:, 1:2] / np.maximum(down, .02)) / FAR, 0, 1), 0) * .4        # 흰 바닥은 빛을 되돌려 주므로 반도 가리지 않습니다
    return t, w, 1 - np.maximum(hit, np.where(L < 8, 0, floor)).mean(1), np.repeat(area / k, k), true, under
def solve(count, I, t, w, want, area, start, stiff=.02):
    """점마다 잰 값 want에 가장 가까운 꼭짓점의 값. stiff는 이웃한 꼭짓점끼리 닮으려는 정도"""
    row = np.repeat(np.arange(len(t)), 3); B = coo_matrix((w.ravel(), (row, I[t].ravel())), (len(t), count)).tocsr(); W = diags(area + 1e-9)
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); g = coo_matrix((np.concatenate([np.ones(len(e)), -np.ones(len(e))]), (np.tile(np.arange(len(e)), 2), e.T.ravel())), (len(e), count)).tocsr()
    q = np.repeat(np.bincount(t, area, len(I)) / 3, 3).reshape(-1, 3).T.ravel(); M = B.T @ W @ B + g.T @ diags(q * stiff) @ g + diags(np.full(count, 1e-10))
    d = diags(1 / M.diagonal()); x = np.stack([cg(M, B.T @ W @ want[:, c], x0=start[:, c], rtol=1e-6, maxiter=300, M=d)[0] for c in range(want.shape[1])], 1); return x, want - (x[I[t]] * w[..., None]).sum(1)
def split(p, n, m, u, I, bad):
    """어긋난 면의 가장 긴 변을 반으로 나눕니다. 그 변을 함께 쓰는 옆 면도 같이 나누어 틈이 벌어지지 않게 합니다"""
    _, pid = np.unique(np.round(p * 1e6), axis=0, return_inverse=True); pid = pid.ravel(); edge = np.stack([I, np.roll(I, -1, 1)], -1); q = np.sort(pid[edge], -1); key = q[..., 0].astype(np.int64) * (pid.max() + 1) + q[..., 1]
    long = np.linalg.norm(p[edge[..., 0]] - p[edge[..., 1]], axis=-1); cut = np.unique(key[bad, long[bad].argmax(1)]); on = np.isin(key, cut); P, N, M, U, T, made = [p], [n], [m], [u], [], {}; count = len(p)
    def mid(a, b):
        nonlocal count
        k = (min(a, b), max(a, b))
        if k not in made:
            made[k] = count; count += 1; P.append((p[a] + p[b])[None] / 2); v = n[a] + n[b]; N.append((v / max(np.linalg.norm(v), 1e-9))[None]); M.append(m[a][None]); U.append((u[a] + u[b])[None] / 2)
        return made[k]
    for i in np.where(on.any(1))[0]:
        a, b, c = I[i]; s = on[i]; x = [mid(*edge[i, j]) if s[j] else -1 for j in range(3)]
        if s.sum() == 1: j = int(np.where(s)[0][0]); a, b, c = np.roll(I[i], -j); T += [(a, x[j], c), (x[j], b, c)]
        elif s.sum() == 2: j = int(np.where(~s)[0][0]); a, b, c = np.roll(I[i], -j); y, z = x[(j + 1) % 3], x[(j + 2) % 3]; T += [(a, b, y), (a, y, z), (z, y, c)]      # a-b는 그대로, y는 b-c, z는 c-a의 가운데
        else: T += [(a, x[0], x[2]), (x[0], b, x[1]), (x[2], x[1], c), (x[0], x[1], x[2])]
    return np.concatenate(P), np.concatenate(N), np.concatenate(M), np.concatenate(U), np.concatenate([I[~on.any(1)], np.array(T, int).reshape(-1, 3)])
for name in sys.argv[4:] or sorted(f.stem for f in MID.glob('*.json')):
    t0 = time.time(); j = json.loads((MID / f'{name}.json').read_text()); z = np.load(RAW / f'{name}-solid.npz'); whole = Rays(z['P']); whole.N = z['N'].astype('f4'); bare = whole
    if (~z['bare']).any(): bare = Rays(z['P'][z['bare']]); bare.N = z['N'][z['bare']].astype('f4')
    rng = np.random.default_rng(5); say = []
    for key, node in j['nodes'].items():
        p, n, m, u, I = read(MID / node['file'], node); R = bare if key == 'inside' or key == 'body' and name == 'pro' else whole; first = len(I)
        if key != 'screen':
            for turn in range(6):
                t, w, sky, area, true, under = measure(R, p, n, I, rng); under |= sky < .03; weigh = area * np.where(under, 1e-3, 1)            # 덮여서 보이지 않는 자리는 셈에서 뺍니다
                x, off = solve(len(p), I, t, w, sky[:, None], weigh, np.full((len(p), 1), .9)); x, off = np.clip(x[:, 0], 0, 1), np.where(under, 0, off[:, 0]); total = np.bincount(t, area, len(I)); rms = np.sqrt(np.bincount(t, area * off ** 2, len(I)) / np.maximum(total, 1e-12))
                bad = np.where((rms > .06) & (total > 3e-5))[0]
                if turn == 5 or not len(bad) or len(I) > first * 1.2 + 400 or key in ('inside', 'grille'): break
                p, n, m, u, I = split(p, n, m, u, I, bad)
            m[:, 1] *= x
            y, _ = solve(len(p), I, t, w, true, area, n, .004); y /= np.maximum(np.linalg.norm(y, axis=1, keepdims=True), 1e-6); n = np.where((y * n).sum(1, keepdims=True) > .3, y, n)
        node.update(verts=len(p), tris=len(I)); say.append(f'{key} {first}->{len(I)}')
        with open(OUT / node['file'], 'wb') as f:
            for x in (p, n, m, u): f.write(x.astype('<f4').tobytes())
            f.write(I.astype('<u4').tobytes())
    (OUT / f'{name}.json').write_text(json.dumps(j)); print(f'{name:9s} {time.time() - t0:.1f}s', '  '.join(say))
