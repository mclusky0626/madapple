"""줄인 도형에 그늘을 구워 꼭짓점에 적습니다: python bake.py 다듬은폴더 줄인폴더 구운폴더 [이름 ...]

    1. 면 위에 고르게 점을 찍고, 점마다 반구로 광선을 쏘아 기기 자신과 바닥에 막힌 만큼을 잽니다
    2. 꼭짓점의 값은 그 자리에서 재지 않고, 면을 고르게 채웠을 때 잰 점들과 가장 덜 어긋나는 값을 풀어서 정합니다.
       꼭짓점에서 바로 재면 구석에 걸친 꼭짓점 하나가 커다란 면 전체를 얼룩지게 합니다
    3. 그래도 어긋나는 면은 반으로 나누고, 나눈 것만 다시 잽니다. 다 나눈 다음에는 촘촘하게 다시 재고 잔얼룩을 폅니다
    4. 자판이나 펜슬처럼 떼어 놓는 것은 함께 있을 때와 따로 있을 때를, 노트북의 덮개는 열었을 때와 닫았을 때를 모두 잽니다.
       노트북의 몸체는 덮개가 없는 듯이 잽니다. 덮개가 자판에 드리우는 그늘은 각도마다 달라서 js/family.js가 픽셀마다 셈합니다
면이 보는 방향은 건드리지 않습니다. 나누며 새로 생긴 꼭짓점은 양 끝의 가운데 방향을 봅니다.
"""
import json, sys, time
from pathlib import Path
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
sys.path.insert(0, str(Path(__file__).parent))
from rt import Rays, hemi
RAW, MID, OUT = (Path(p) for p in sys.argv[1:4]); OUT.mkdir(parents=True, exist_ok=True)
FAR, RAYS, WIDE = .12, 48, 11                               # FAR보다 멀리서 막힌 것은 그늘로 치지 않습니다 (m)

def read(f, n):
    v = n['verts']; b = np.fromfile(f, '<f4', v * WIDE).astype('f8'); I = np.fromfile(f, '<u4', offset=v * WIDE * 4).reshape(-1, 3).astype(int)
    return b[:v * 3].reshape(-1, 3), b[v * 3:v * 6].reshape(-1, 3), b[v * 6:v * 9].reshape(-1, 3), b[v * 9:].reshape(-1, 2), I
def measure(sets, p, n, I, rng, fine=False):
    """면마다 점을 찍어 잽니다: 면의 번호, 세 꼭짓점의 몫, 점 하나가 맡은 넓이, 하늘이 보이는 정도 [점, 경우, 광선의 두 절반], 덮여서 보이지 않는지 [점, 경우]. fine이면 면마다 점을 네 배 넘게 찍습니다"""
    if fine and len(I) > 3000:                                                               # 한꺼번에 재기에는 광선이 너무 많아 나누어 잽니다
        got = [measure(sets, p, n, I[i:i + 3000], rng, True) for i in range(0, len(I), 3000)]; return [np.concatenate([g[k] + i * 3000 if k == 0 else g[k] for i, g in enumerate(got)]) for k in range(5)]
    a, b, c = p[I[:, 0]], p[I[:, 1]], p[I[:, 2]]; cross = np.cross(b - a, c - a); area = np.linalg.norm(cross, axis=1) / 2; face = np.where(area[:, None] > 1e-13, cross / np.maximum(area * 2, 1e-14)[:, None], n[I[:, 0]])
    k = np.clip(np.ceil(area / (1.5e-6 if fine else 6e-6)), 20 if fine else 4, 400 if fine else 160).astype(int); t = np.repeat(np.arange(len(I)), k); r1, r2 = np.sqrt(rng.random(len(t))), rng.random(len(t))
    w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1); nn = face[t]; O = (p[I[t]] * w[..., None]).sum(1) + nn * 3e-4                     # 0.3mm 안에 겹쳐 놓인 면은 가리는 것으로 치지 않습니다
    D = hemi(nn, RAYS, rng); down = -D[..., 1]; floor = np.where(down > .02, np.clip(1 - (O[:, 1:2] / np.maximum(down, .02)) / FAR, 0, 1), 0) * .4      # 흰 바닥은 빛을 되돌려 주므로 반도 가리지 않습니다
    sky, under = np.empty((len(t), len(sets), 2)), np.empty((len(t), len(sets)), bool)
    for i, (R, on_floor, shut, back) in enumerate(sets):
        if shut: O, D, nn = shut(O), shut(D, 0), shut(nn, 0); down = -D[..., 1]; floor = np.where(down > .02, np.clip(1 - (O[:, 1:2] / np.maximum(down, .02)) / FAR, 0, 1), 0) * .4
        L = R.cast(np.repeat(O, RAYS, 0), D.reshape(-1, 3), far=9., oneway=1, skip=3e-6, hops=24)[3].reshape(-1, RAYS); hit = np.maximum(np.clip(1 - L / FAR, 0, 1) ** .5, np.where(L < 8, 0, floor * on_floor))
        sky[:, i] = 1 - np.stack([hit[:, ::2].mean(1), hit[:, 1::2].mean(1)], 1); back_, _, _, d = R.cast(O, nn, far=.02); sunk = (back_ >= 0) & ((R.way[back_] * nn).sum(1) > 0)
        sky[sunk, i] = .75; under[:, i] = sunk | (d < .0015) | (sky[:, i].mean(1) < .03)      # 로고처럼 얇은 것에 바로 덮인 자리도 셈에서 뺍니다. 옆 부품 속에 묻힌 옆벽(sunk)은 까맣게 두면 이음매에서 실금으로 보입니다
        if back: sky[(np.abs(nn[:, 1]) > .98) & (R.cast(O - nn * 2.5e-4, nn, far=.003)[0] >= 0), i] = 0; sky[:, i] = back + (1 - back) * sky[:, i]; under[:, i] = False      # 닫힌 덮개 밑은 정말로 어두운 자리입니다. 덮개와 자판이 서로 되비추는 만큼만 남깁니다
    return t, w, np.repeat(area / k, k), sky, under
def solve(count, I, t, w, want, area, stiff=.02):
    """점마다 잰 값 want에 가장 가까운 꼭짓점의 값. stiff는 이웃한 꼭짓점끼리 닮으려는 정도 (변마다 달리 줄 수 있습니다)"""
    row = np.repeat(np.arange(len(t)), 3); B = coo_matrix((w.ravel(), (row, I[t].ravel())), (len(t), count)).tocsr(); W = diags(area + 1e-9)
    e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); g = coo_matrix((np.concatenate([np.ones(len(e)), -np.ones(len(e))]), (np.tile(np.arange(len(e)), 2), e.T.ravel())), (len(e), count)).tocsr()
    q = np.repeat(np.bincount(t, area, len(I)) / 3, 3).reshape(-1, 3).T.ravel(); M = B.T @ W @ B + g.T @ diags(q * stiff) @ g + diags(np.full(count, 1e-10))
    return np.clip(cg(M, B.T @ W @ want, x0=np.full(count, .9), rtol=1e-6, maxiter=300, M=diags(1 / M.diagonal()))[0], 0, 1)
def split(p, n, m, u, I, bad):
    """어긋난 면의 가장 긴 변을 반으로 나눕니다. 그 변을 함께 쓰는 옆 면도 같이 나누어 틈이 벌어지지 않게 합니다. 그대로 둔 면이 앞에 옵니다"""
    _, pid = np.unique(np.round(p * 1e6), axis=0, return_inverse=True); pid = pid.ravel(); edge = np.stack([I, np.roll(I, -1, 1)], -1); q = np.sort(pid[edge], -1); key = q[..., 0].astype(np.int64) * (pid.max() + 1) + q[..., 1]
    long = np.linalg.norm(p[edge[..., 0]] - p[edge[..., 1]], axis=-1); cut = np.unique(key[bad, long[bad].argmax(1)]); on = np.isin(key, cut); P, N, M, U, T, made = [p], [n], [m], [u], [], {}; count = len(p)
    def mid(a, b):
        nonlocal count
        k = (min(a, b), max(a, b))
        if k not in made:
            made[k] = count; count += 1; P.append((p[a] + p[b])[None] / 2); v = n[a] + n[b]; N.append((v / max(np.linalg.norm(v), 1e-9))[None]); M.append((m[a] + m[b])[None] / 2); U.append((u[a] + u[b])[None] / 2)
        return made[k]
    for i in np.where(on.any(1))[0]:
        a, b, c = I[i]; s = on[i]; x = [mid(*edge[i, j]) if s[j] else -1 for j in range(3)]
        if s.sum() == 1: j = int(np.where(s)[0][0]); a, b, c = np.roll(I[i], -j); T += [(a, x[j], c), (x[j], b, c)]
        elif s.sum() == 2: j = int(np.where(~s)[0][0]); a, b, c = np.roll(I[i], -j); y, z = x[(j + 1) % 3], x[(j + 2) % 3]; T += [(a, b, y), (a, y, z), (z, y, c)]      # a-b는 그대로, y는 b-c, z는 c-a의 가운데
        else: T += [(a, x[0], x[2]), (x[0], b, x[1]), (x[2], x[1], c), (x[0], x[1], x[2])]
    keep = ~on.any(1); return np.concatenate(P), np.concatenate(N), np.concatenate(M), np.concatenate(U), np.concatenate([I[keep], np.array(T, int).reshape(-1, 3)]), keep
def plump(p, n, I):
    """평평한 면 안에서 서로 맞댄 길쭉한 세모 둘의 가운데 변을 반대로 그어 통통하게 만듭니다 (들로네). 길쭉한 세모는 한쪽 끝의 그늘을 멀리까지 끌고 가 햇살 모양의 얼룩을 남깁니다"""
    a, b, c = p[I[:, 0]], p[I[:, 1]], p[I[:, 2]]; f = np.cross(b - a, c - a); f /= np.maximum(np.linalg.norm(f, axis=1, keepdims=True), 1e-14); flat = np.where((np.einsum('ijk,ik->ij', n[I], f) > .9998).all(1))[0]
    I = I.copy(); T = {int(t): [int(x) for x in I[t]] for t in flat}; at = {}
    for t, v in T.items():
        for i in range(3): at.setdefault((min(v[i], v[i - 1]), max(v[i], v[i - 1])), []).append(t)
    q = [e for e, w in at.items() if len(w) == 2]; P = p.tolist(); cos = lambda o, x, y: (lambda u, v: sum(i * j for i, j in zip(u, v)) / max(1e-30, sum(i * i for i in u) * sum(i * i for i in v)) ** .5)([i - j for i, j in zip(P[x], P[o])], [i - j for i, j in zip(P[y], P[o])])
    left = 40 * len(q) + 1000
    while q and left:
        e = q.pop(); left -= 1; w = at.get(e, ())
        if len(w) != 2: continue
        s, t = w
        if f[s] @ f[t] < .99999: continue
        v = T[s]; i = next(i for i in range(3) if v[i] not in e); c, a, b = v[i], v[(i + 1) % 3], v[(i + 2) % 3]; d = next(x for x in T[t] if x not in e)
        if d == c or (min(c, d), max(c, d)) in at or cos(c, a, b) + cos(d, a, b) > -1e-6: continue       # 마주 본 두 각을 더해 반 바퀴가 넘지 않으면 그대로 둡니다
        if min(np.cross(p[d] - p[a], p[c] - p[a]) @ f[s], np.cross(p[b] - p[d], p[c] - p[d]) @ f[s]) <= 0: continue        # 접히는 세모가 생기면 그 자리에 구멍이 납니다
        T[s], T[t] = [a, d, c], [d, b, c]; del at[e]; at[(min(c, d), max(c, d))] = [s, t]
        for x, y, old, new in ((a, d, t, s), (b, c, s, t)): k = (min(x, y), max(x, y)); at[k] = [new if z == old else z for z in at[k]]
        q += [k for x, y in ((a, d), (d, b), (b, c), (c, a)) if len(at[k := (min(x, y), max(x, y))]) == 2]
    same = np.ones(len(I), bool)
    for t, v in T.items():
        if sorted(v) != sorted(I[t].tolist()): same[t] = False; I[t] = v
    return I, same
for name in sys.argv[4:] or sorted(f.stem for f in MID.glob('*.json')):
    t0 = time.time(); j = json.loads((MID / f'{name}.json').read_text()); z = np.load(RAW / f'{name}-solid.npz'); P, loose = z['P'], z['loose']; whole = Rays(P); alone = {k: Rays(P[loose == k]) for k in (True, False)} if 'apart' in j else {}
    if 'hinge' in j:                                                                          # 덮개를 닫은 모습. 덮개의 점은 축을 돌아 내려온 자리에서 잽니다
        hy, hz, a = j['hinge']; c, s_ = np.cos(np.radians(a)), np.sin(np.radians(a))
        def shut(p, at=1): y, z = p[..., 1] - hy * at, p[..., 2] - hz * at; return np.stack([p[..., 0], hy * at + y * c - z * s_, hz * at + y * s_ + z * c], -1)
        closed = P.copy(); closed[loose] = shut(P[loose]); alone[True] = Rays(closed)
    rng = np.random.default_rng(5); say = []; mesh = max(j['size']) / 14                    # 넓은 면은 조금만 어긋나도 얼룩으로 보이므로 이보다 성기게 두지 않습니다
    for key, node in j['nodes'].items():
        p, n, m, u, I = read(MID / node['file'], node); first = len(I); own = key.split(':')[-1] in (j.get('apart'), 'screen')
        if key != 'screen':
            I, _ = plump(p, n, I); sets = [(alone[False], 1, None, 0)] if 'hinge' in j and not own else [(whole, 1, None, 0)] + ([(alone[own], 1, shut, .24) if 'hinge' in j else (alone[own], own, None, 0)] if alone else []); got = measure(sets, p, n, I, rng)       # 떼어 낸 것은 바닥에서 들어 올리고, 자판은 바닥에 남습니다. 펜슬도 떠 있지만 바닥에서 멀어 달라질 것이 없습니다
            for turn in range(14):
                t, w, area, sky, under = got; x = np.stack([solve(len(p), I, t, w, sky[:, i].mean(1), area * np.where(under[:, i], 1e-3, 1)) for i in range(len(sets))], 1)
                off = sky - (x[I[t]] * w[..., None]).sum(1)[..., None]; off[under] = 0; total = np.bincount(t, area, len(I))
                wrong = np.sqrt(np.maximum(0, np.max([np.bincount(t, area * off[:, i, 0] * off[:, i, 1], len(I)) for i in range(len(sets))], 0) / np.maximum(total, 1e-12)))       # 두 절반이 함께 어긋난 만큼. 광선이 성겨서 생긴 흔들림은 빠집니다
                wide = np.linalg.norm(p[I] - p[np.roll(I, 1, 1)], axis=-1).max(1) > mesh
                part = total / mesh ** 2; bad = np.where((wrong * np.clip((part * 2) ** .35, 0, 1.6) > .013) & (part > .003) | wide & (part > .1))[0]
                if turn == 13 or not len(bad) or len(I) > first * 1.25 + 4000 or key in ('inside', 'grille'): break
                p, n, m, u, I, keep = split(p, n, m, u, I, bad); I, same = plump(p, n, I); id_ = np.full(len(keep), -1); id_[keep] = np.arange(keep.sum()); id_[keep] = np.where(same[:keep.sum()], id_[keep], -1)
                new = np.concatenate([np.where(~same[:keep.sum()])[0], np.arange(keep.sum(), len(I))]); more = measure(sets, p, n, I[new], rng); stay = id_[t] >= 0            # 나누거나 고쳐 그은 면만 다시 잽니다
                got = [np.concatenate([a, b]) for a, b in zip((id_[t[stay]], w[stay], area[stay], sky[stay], under[stay]), (new[more[0]], *more[1:]))]
            if key not in ('inside', 'grille'): t, w, area, sky, under = measure(sets, p, n, I, rng, True)     # 다 나눈 다음 촘촘하게 다시 잽니다. 잘게 나눈 면은 처음에 광선을 몇 개 맞지 못해 저마다 조금씩 다릅니다
            x = np.stack([solve(len(p), I, t, w, sky[:, i].mean(1), area * np.where(under[:, i], 1e-3, 1)) for i in range(len(sets))], 1)
            for i in range(len(sets)):                                                         # 남은 잔얼룩을 폅니다. 이웃과 조금 다르면 고르게 하고, 크게 다르면 진짜 그늘의 경계이니 그대로 둡니다
                for _ in range(3): e = np.concatenate([I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]); x[:, i] = solve(len(p), I, t, w, sky[:, i].mean(1), area * np.where(under[:, i], 1e-3, 1), .02 + 1.5 / (1 + ((x[e[:, 0], i] - x[e[:, 1], i]) / .025) ** 2) ** 2)
            thin = np.isin(m[:, 0].round().astype(int), [i for i, q in enumerate(j['mats']) if q['name'] in j.get('clear', ())]); x[thin] = .75 + .25 * np.average(x[thin], 0, m[thin, 1]) if thin.any() else 1         # 유리 속은 둘레의 유리가 빛을 날라 주어 그늘이 고르고 옅습니다
            if key == 'pencil': x = .4 + .6 * x                                                # 하얀 펜슬과 맞닿은 옆면은 서로 빛을 되비추어 까매지지 않습니다. 둥근 끝은 세모가 성겨, 까맣게 두면 모난 얼룩이 집니다
            m[:, 1:] *= x if len(sets) == 2 else np.repeat(x, 2, 1)
            if key == 'body': skin = cKDTree(p), n, m
            elif key == 'grille' and 'holes' in j: d, i = skin[0].query(p); at = (d < 1e-5) & ((skin[1][i] * n).sum(1) > .99); m[at, 1:] = skin[2][i[at], 1:]      # 몸체에 끼운 뚫린 판. 맞닿은 가장자리의 그늘을 몸체에서 옮겨 와 이음매를 없앱니다
        node.update(verts=len(p), tris=len(I)); say.append(f'{key} {first}->{len(I)}')
        with open(OUT / node['file'], 'wb') as f:
            for x in (p, n, m, u): f.write(x.astype('<f4').tobytes())
            f.write(I.astype('<u4').tobytes())
    (OUT / f'{name}.json').write_text(json.dumps(j)); print(f'{name:9s} {time.time() - t0:.1f}s', '  '.join(say), flush=True)
