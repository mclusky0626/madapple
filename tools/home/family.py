"""풀어 둔 세모 더미를 첫 화면에 세울 기기로 다듬습니다: python family.py 더미폴더 USDZ폴더 나올폴더 [이름 ...]

    1. 기기를 바닥(y = 0)에 세우고 앞(+z)을 보게 돌립니다. 길이는 cm에서 m로 바꿉니다
    2. 따로 움직이는 것끼리 나눕니다 (몸체, 덮개, 화면, 케이스 …)
    3. 유리와 테두리 사이의 실낱같은 틈을 메웁니다
    4. 어느 쪽에서도 보이지 않는 세모를 버립니다. 세모마다 반구로 광선을 쏘아 하나도 빠져나가지 못하면 속에 있는 것입니다. 화면에는 앞면만 그려지므로, 등을 돌린 면은 가리는 것으로 치지 않습니다
    5. 재질은 번호로만 적고, 색과 거칠기는 표 하나에 모읍니다. 그래서 색을 바꾸려면 표만 바꾸면 됩니다
    6. 덮개가 도는 축과 화면 네모의 자리를 찾아 적어 둡니다
세모를 줄이는 일은 thin.mjs, 그늘을 굽는 일은 bake.py, 묶는 일은 pack.mjs가 합니다. 차례는 make.sh에 있습니다.
"""
import io, json, sys, time, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent))
from rt import Rays, alpha, hemi

EX, USDZ, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); OUT.mkdir(parents=True, exist_ok=True)
def turn(deg):                                              # 위에서 보아 시계 반대로
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); return np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]])

# 이름: 어느 파일, 앞을 보게 돌리는 각도, 조각을 나누는 법(None이면 버림). close는 메울 틈의 너비(cm), clear는 맑은 유리 속에 잠겨 있어 그늘이 옅게 지는 재질, rough는 조명이 각지게 비치지 않도록 이만큼은 거칠게 할 재질, lined는 속이 까매서 실틈도 까맣게 메울 기기의 까만 재질, seam은 부품과 부품 사이에 일부러 낸 실금 (재질, 너비 cm, 그것이 있는 조각, 깊이 cm), apart는 떼어 놓는 부분, shut은 나눈 조각끼리도 떨어질 일이 없는 것입니다
def phone(screen): return lambda q: 'screen' if q['name'] == screen else 'body'
def laptop(screen, gone=()): return lambda q: None if q['name'] in gone else 'screen' if q['name'] == screen else 'lid' if q['hi'][2] < -10.2 and (q['hi'][1] > 3 or q['lo'][2] < -11.2 and q['hi'][1] > .5) else 'body'
def ipadair(q):
    if q['name'] == 'duUos': return 'screen'
    if q['name'] in ('nQWdr', 'hYBuo', 'OvcNi') or q['name'] == 'gkmii' and q['tris'] > 1000: return 'pencil'
    if q['name'] in ('YJpgu', 'cOldA', 'HEKrw', 'voqAj', 'TfKQj', 'vehHA') or q['hi'][1] < .4: return 'kit'       # 덮개의 단자까지. 스피커 구멍의 바닥(HgEBY)과 등에 난 단자(rEvCC, CkQLA)는 iPad의 것입니다
    return 'body'
def imac(q):
    if q['lo'][2] > 8 or q['name'] in ('rkwzl', 'DOGdD', 'cahtf'): return None          # 자판과 마우스, 전원선과 바닥에 남은 그 끝은 두고 옵니다
    if q['hi'][1] < 19 and abs(q['lo'][0]) < 7 and abs(q['hi'][0]) < 7 and q['lo'][1] < 1: return 'stand'
    return 'body'
def monitor(gone, stand): return lambda q: None if q['name'] in gone or q['mat_name'][:4] in gone else 'stand' if q['name'] in stand else 'body'
CASE = {'rXwwh', 'rRrol', 'gSstt', 'YpXFW', 'EorDJ', 'lwIsx', 'HLEAK', 'ZfCle', 'NLYWj', 'SfKhx', 'HJvaq', 'tvFnN', 'HJWag', 'fIWGl'}
def pro(q):
    m = q['mat_name'][:5]
    if q['src'] == 'pro-off': return 'body' if m == 'BvugW' or q['name'] == 'LzmmS' else 'inside'      # 케이스를 벗긴 파일. 속은 케이스를 씌워도 뒤의 구멍으로 보이는 것만 남습니다
    if q['name'] == 'gylWe': return None                                    # 테두리에 잘린 반구들. 덮어 둔 판에 그려집니다
    return 'case' if (m in CASE or q['name'] in ('AKAof', 'fUdjX')) and (q['lo'][1] > 42 or q['hi'][1] - q['lo'][1] > 1.4 or q['tris'] > 1000) and not q['same'] else None
def pdx(q): return dict(HJxex='split', IyklI='body', tOuBU='stand', FRHIe='body', yfhGv='body', vfkGg='body', evPqz='stand', nUppY='stand').get(q['name'])
LATTICE = 40                                                # 격자의 자리는 40cm를 1로 적습니다
# 맥 프로의 앞뒤와 Pro Display XDR의 뒤는 반구를 엇갈려 파낸 격자입니다. 도형으로 두면 세모가 수십만 개라, 매끈한 판을 한 겹 덮고 파인 모양은 js/family.js의 셰이더가 그립니다.
# 판마다: 가로로 휜 모양 [(가로, 깊이)], 위아래, 첫 줄의 높이
BEND = [(0, 0), (7, 0), (7.4, .001), (7.67, .01), (7.97, .025), (8.23, .052), (8.53, .104), (8.83, .178), (9.1, .286), (9.37, .42)]
def plates():
    side = [(-u, d) for u, d in BEND[:0:-1]] + BEND; cut = lambda a, b: [(max(a, min(b, u)), d) for u, d in side if a - .3 < u < b + .3]
    front = lambda u, d, y: ([-24.018 + d, y, .171 + u], -1); back = lambda u, d, y: ([20.996 - d, y, .171 + u], 1)      # 뒤판은 단자를 두른 테두리 밑으로 조금 들어갑니다
    return [(front, side, .25, 42.72, 41.21), (back, side, 31., 42.72, 41.21), (back, [q for q in side if q[0] < -6.9] + [(-5.4, 0)], .25, 31., 41.21), (back, [(5.4, 0)] + [q for q in side if q[0] > 6.9], .25, 31., 41.21)]
def panes():                                                # 아래 띠는 위 띠를 거울에 비춘 모습이라, 맨 아랫줄을 첫 줄로 삼아 거꾸로 셉니다 (-1)
    back = lambda u, d, y: ([u, y, -2.738], 0); flat = [(-35.4, 0), (35.4, 0)]
    return [(back, flat, 5.65, 20.21, 18.845), (back, flat, -20.04, -5.48, -18.675, -1)]
SPEC = dict(
    air=dict(src='air', close=.0075, clear=('bozFp',), rough=dict(FVWIz=.3), usdz='iphone-air-e-sim', yaw=-90, part=phone('tppzC')),
    i17=dict(src='i17', close=.0075, clear=('botRk',), rough=dict(oKEip=.3), usdz='iphone-17-e-sim', yaw=0, part=phone('eXcdW')),
    i17e=dict(src='i17e', close=.0075, usdz='iphone-17e-e-sim-soft-pink', yaw=0, part=phone('saxrJ')),
    ipad=dict(src='ipad', close=.0075, usdz='ipad-11-pink', yaw=0, part=phone('YnQok')),
    mini=dict(src='mini', close=.0075, usdz='ipad-mini-purple', yaw=180, part=lambda q: 'screen' if q['name'] == 'JYsme' else 'pencil' if q['hi'][0] < -6.65 and q['tris'] > 1000 else 'body', apart='pencil'),
    ipadair=dict(src='ipadair', close=.0075, usdz='ipad-air-blue-with-accessories', yaw=0, part=ipadair, apart='kit', bed=(('YGDCA', None, -.3885, 'MEzrr'), ('yamEk', -.3125, -.288, None))),
    mba13=dict(src='mba13', usdz='macbook-air-13in-sky-blue', yaw=0, part=laptop('lidqk')),
    mba15=dict(src='mba15', usdz='macbook-air-15in-sky-blue', yaw=0, part=laptop('')),
    neo=dict(src='neo', usdz='macbook-neo', yaw=0, part=laptop('rvnQq')),
    imac=dict(src='imac', usdz='imac-with-accessories-blue', yaw=0, part=imac, unplug=('sPwHL', 'HcXeX')),
    macmini=dict(src='macmini', usdz='mac-mini-silver', yaw=0, part=lambda q: 'body', lined='AeCrp', whole='IByvJ', carve=('AeCrp', .012, 2.3, .6, .075, .3)),
    macstudio=dict(src='macstudio', usdz='mac-studio-studio', yaw=0, part=lambda q: 'grille' if q['name'] == 'aJmMz' else 'body', lined='Dzmwu', shut=True, holes=(45, 28), first=4.324, tone='fHQFF', ring=('OmwZV', .0103)),
    sd=dict(src='sd', usdz='studio-display', yaw=0, part=monitor({'GoFO', 'Bejs', 'wYdkM', 'XWOHA', 'kuaXi'}, {'AAmIQ', 'LArCn', 'LGUeF', 'ubZlZ', 'cNAyj'}), slots='jwQIc'),
    sdx=dict(src='sdx', usdz='studio-display-xdr', yaw=0, part=monitor({'mrPf', 'IQAX', 'bXYjb', 'WECjZ', 'uVLTm'}, {'LHgiE', 'nNTzx', 'krXFm', 'BAMBu', 'wvkmX', 'ohBiK', 'ELGtD'}), slots='EtLeJ'),
    pdx=dict(src='pdx', usdz='display', yaw=0, part=pdx, pane=(69.72, 39.22, .08, .03), whole='IyklI', plates=panes, skin='HJxex', cups=(15.0, 7)),
    pro=dict(src='pro-on', more=('pro-off', 'case-off'), usdz='case-on', yaw=-90, part=pro, plates=plates, skin='gfCDh', cups=(3.5, 21), seam=('SfKhx', .031, 'case', .049), flush=('rRrol', 'rXwwh'), shut=True, wall=(11.5, 'QFNGG')),
)
# 덮개가 도는 축 (y, z, cm)과 원본에 담긴 각도. 네오는 닫힌 자세도 들어 있어 견주어 알아냈고, 에어는 닫았을 때 앞 가장자리가 맞고 화면과 자판 사이가 0.6mm 뜨는 자리로 셈했습니다
HINGE = dict(neo=(-.1331, -10.4972, 110.07), mba13=('ECbQg', 'GvQgI', 'OEcaY'), mba15=('jVTxm', 'kGpJM', 'tobwf'))
def hinge(h, P, N, K, meshes):
    if not isinstance(h[0], str): return h
    get = lambda n: np.isin(K, [i for i, q in enumerate(meshes) if q['name'] == n]); top = P[np.abs(P[..., 0]).max(1) < 20][..., 1]
    lid, glass, base = (P[get(n)].reshape(-1, 3)[:, 1:] for n in h); n = N[get(h[1])].reshape(-1, 3).mean(0); deg = 90 + np.degrees(np.arctan2(n[1], n[2])); a = np.radians(deg); R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    deck = P[(np.abs(N[..., 1] - 1).max(1) < .01) & (P[..., 2].min(1) > 3)][..., 1].max()
    return (*np.linalg.solve(np.eye(2) - R, [deck + .06 - (glass @ R.T)[:, 0].min(), P[..., 2][~get(h[0])].max() - (lid @ R.T)[:, 1].max()]), deg)
def level(v, alt): return alt if v is None else float(v['mean']) if isinstance(v, dict) else float(v)
def tint(v): return np.full(3, .18) if v is None else np.array(v['mean'] if isinstance(v, dict) else v, 'f8')

def load(src, usdz):
    j = json.loads((EX / f'{src}.json').read_text()); d = np.load(EX / f'{src}.npz')
    for q in j['meshes']: q['src'] = src; q['same'] = False
    for m in j['mats']: m['usdz'] = usdz
    return [d[k].astype('f8') if k in 'PNAU' else d[k].astype(int) for k in 'PNAUMK'], j['mats'], j['meshes']
def close(P, face, area, K, size, rows, gap, over=.005):
    """부품과 부품 사이의 실낱같은 틈을 메웁니다 (cm). Apple의 모델은 유리와 테두리를 0.05mm 떼어 놓았는데, 화면에서는 한 픽셀보다 가늘어 끊어진 점선으로 보입니다.
    마주 본 두 옆벽 가운데 작은 부품의 것을 틈만큼, 그리고 면을 줄이다 어긋나는 것까지 헤아려 0.05mm 더 밀어 넣습니다"""
    R = Rays(P[rows]); rank = np.argsort(np.argsort(size, kind='stable')); w = rows[(np.abs(face[rows, 2]) < .35) & (area[rows] > 1e-9)]; wide = np.zeros(len(w))
    for x in ((1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8)):
        O = P[w, 0] * x[0] + P[w, 1] * x[1] + P[w, 2] * x[2] + face[w] * 1e-4; t, _, _, L = R.cast(O, face[w], far=gap); t = rows[t]
        wide = np.where((L < gap) & ((face[w] * face[t]).sum(1) < -.8) & (rank[K[w]] < rank[K[t]]), np.maximum(wide, L), wide)
    w, wide = w[wide > 0], wide[wide > 0]; _, at = np.unique(np.round(P[rows] * 1e5).astype(np.int64).reshape(-1, 3), axis=0, return_inverse=True); at = at.reshape(-1, 3); slot = np.full(len(P), -1); slot[rows] = np.arange(len(rows)); n = at.max() + 1
    way, far, who = np.zeros((n, 3)), np.zeros(n), np.full(n, -1); q = at[slot[w]].ravel(); np.add.at(way, q, np.repeat(face[w] * area[w][:, None], 3, 0)); np.maximum.at(far, q, np.repeat(wide + over, 3)); np.maximum.at(who, q, np.repeat(rank[K[w]], 3))
    go = way / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-12) * far[:, None]; mine = rank[K[rows]][:, None] <= who[at]; P[rows] += np.where(mine[..., None], go[at], 0); return len(w)
def stitch(P, N, A, U, own, tol):
    """부품이 맞닿은 가장자리를 이어 붙입니다 (cm). tol보다 가까운 두 꼭짓점은 한자리로 모으고, 변의 가운데에 옆 세모의 꼭짓점이 놓였으면 그 변을 거기서 나눕니다.
    이런 자리는 화면에서 바늘구멍처럼 바탕이 비칩니다. own은 세모마다 딸린 것으로, 나뉜 세모가 그대로 물려받습니다"""
    from scipy.spatial import cKDTree
    def rims(P):
        _, first, at = np.unique(np.round(P.reshape(-1, 3) * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); at = at.reshape(-1, 3)
        e = np.sort(np.stack([at, np.roll(at, -1, 1)], -1), -1).reshape(-1, 2); _, inv, c = np.unique(e, axis=0, return_inverse=True, return_counts=True); lone = np.where((c[inv.ravel()] == 1) & (e[:, 0] != e[:, 1]))[0]
        return P.reshape(-1, 3)[first].copy(), at, lone, np.unique(e[lone])
    Q, at, lone, rim = rims(P)
    if len(rim):
        pair = cKDTree(Q[rim]).query_pairs(tol, output_type='ndarray'); to = np.arange(len(Q))
        for a, b in rim[pair[np.lexsort((pair[:, 1], pair[:, 0]))]]: to[max(to[a], to[b])] = min(to[a], to[b])
        for _ in range(4): to = to[to]
        P = Q[to][at]
    for _ in range(12):
        Q, at, lone, rim = rims(P)
        if not len(lone): break
        f, k = lone // 3, lone % 3; a, b = Q[at[f, k]], Q[at[f, (k + 1) % 3]]; L = np.linalg.norm(b - a, axis=1); near = cKDTree(Q[rim]).query_ball_point((a + b) / 2, L / 2 + tol); cut = {}
        for i in range(len(lone)):
            x = rim[near[i]]; x = x[(x != at[f[i], k[i]]) & (x != at[f[i], (k[i] + 1) % 3]) & (x != at[f[i], (k[i] + 2) % 3])]
            if not len(x): continue
            v = Q[x] - a[i]; t = v @ (b[i] - a[i]) / L[i] ** 2; ok = (np.linalg.norm(v - t[:, None] * (b[i] - a[i]), axis=1) < tol) & (t * L[i] > tol * .3) & ((1 - t) * L[i] > tol * .3)
            if ok.any() and L[i] > cut.get(f[i], (0,))[0]: o = np.argsort(t[ok]); cut[f[i]] = (L[i], k[i], x[ok][o], t[ok][o])
        if not cut: break
        keep = np.ones(len(P), bool); keep[list(cut)] = False; new = [[], [], [], [], []]
        for i, (_, k, x, t) in cut.items():
            i0, i1, i2 = k, (k + 1) % 3, (k + 2) % 3; mix = lambda V: np.concatenate([V[i, i0][None], V[i, i0] + (V[i, i1] - V[i, i0]) * t.reshape((-1,) + (1,) * (V.ndim - 2)), V[i, i1][None]])
            p, n, sh, u = mix(P), mix(N), mix(A), mix(U); p[1:-1] = Q[x]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            for V, src, w in ((new[0], P, p), (new[1], N, n), (new[2], A, sh), (new[3], U, u)): V += [np.stack([w[j], w[j + 1], src[i, i2]]) for j in range(len(w) - 1)]
            new[4] += [i] * (len(p) - 1)
        P, N, A, U = (np.concatenate([V[keep], np.array(w).reshape((-1,) + V.shape[1:])]) for V, w in zip((P, N, A, U), new)); own = np.concatenate([own[keep], own[new[4]]])
    return P, N, A, U, own
def build(name, s):
    t0 = time.time(); (P, N, A, U, M, K), mats, meshes = load(s['src'], s['usdz'])
    if 'more' in s:                                         # 맥 프로: 케이스를 벗긴 파일은 반대쪽을 보고 있습니다
        (p, n, a, u, m, k), more, extra = load(*s['more']); p, n = p * [-1, 1, -1] + [-3.01, 0, .17], n * [-1, 1, -1]
        box = np.array([[-3.01 - q['hi'][0], q['lo'][1], .17 - q['hi'][2], -3.01 - q['lo'][0], q['hi'][1], .17 - q['lo'][2]] for q in extra])
        for q in meshes: q['same'] = bool(np.abs(box - np.array(q['lo'] + q['hi'])).max(1).min() < .12)
        for q in extra: q['mat'] += len(mats)
        P, N, A, U, M, K = (np.concatenate(x) for x in ((P, p), (N, n), (A, a), (U, u), (M, m + len(mats)), (K, k + len(meshes)))); mats, meshes = mats + more, meshes + extra
    part = []
    for q in meshes:
        q['mat_name'] = mats[q['mat']]['name']; o = level(mats[q['mat']].get('opacity'), 1); p = s['part'](q)
        emits = isinstance(mats[q['mat']].get('emissiveColor'), dict)
        if p and emits and p != 'screen' and 'pane' not in s and (np.array(q['hi']) - q['lo']).max() > 10: p = 'screen'
        part.append(None if o < .005 else p if p in (None, 'screen') else 'glass:' + p if o < .6 and not (isinstance(mats[q['mat']].get('opacity'), dict)) else p)
    where = np.array([x or '' for x in part])[K]
    if (where == 'split').any():                            # 몸체와 스탠드가 한 덩어리인 것
        c = P.mean(1); where[where == 'split'] = np.where((np.abs(c[:, 0]) < 9.3) & ((c[:, 1] < -20.5) | (c[:, 2] < -2.75)), 'stand', 'body')[where == 'split']
    if 'slots' in s:                                        # 위아래에 뚫린 수천 개의 통풍구는 고른 띠 하나로 바꿉니다
        shell = [i for i, q in enumerate(meshes) if q['name'] == s['slots']][0]; c = P.mean(1); top = P[K == shell][..., 1].max(); r = (K == shell) & (np.abs(c[:, 1]) > top - .5) & (np.abs(P[..., 0]).max(1) < 30.72)
        z = P[r & (np.abs(N[..., 1]).min(1) > .98)][..., 2]; z0, z1 = z.min(), z.max(); inner = r & (c[:, 2] > z0 + .004) & (c[:, 2] < z1 - .004); where[inner] = ''      # 뒤판과 앞 테두리만 남기고 위아래 면을 통째로
        X = np.linspace(-30.72, 30.72, 9); q = []
        for sy in (1, -1):
            for a, b in zip(X, X[1:]): v = [[a, sy * top, z1], [b, sy * top, z1], [b, sy * top, z0], [a, sy * top, z0]]; q += [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]
        q = np.array(q); nn = np.zeros_like(q); nn[..., 1] = np.sign(q[..., 1]); w = len(q)
        P, N, A, U, M, K, where = (np.concatenate(x) for x in ((P, q), (N, nn), (A, np.full((w, 3), .45)), (U, np.zeros((w, 3, 2))), (M, np.full(w, M[K == shell][0])), (K, np.full(w, shell)), (where, np.full(w, 'body'))))
        print('   slots', inner.sum(), 'z', z0.round(2), z1.round(2))
    if 'pane' in s:                                         # 화면 네모가 따로 없는 것: (가로, 세로, 가운데 y, z)
        w, h, cy, z = s['pane']; v = [[-w / 2, cy - h / 2, z], [w / 2, cy - h / 2, z], [w / 2, cy + h / 2, z], [-w / 2, cy + h / 2, z]]; q = np.array([[v[0], v[1], v[2]], [v[0], v[2], v[3]]]); nn = np.zeros_like(q); nn[..., 2] = 1
        P, N, A, U, M, K, where = (np.concatenate(x) for x in ((P, q), (N, nn), (A, np.ones((2, 3))), (U, np.zeros((2, 3, 2))), (M, [M[0]] * 2), (K, [K[0]] * 2), (where, ['screen'] * 2)))
    if 'holes' in s:                                        # 맥 스튜디오의 통풍구: 뚫린 판에 구멍의 자리를 적습니다. 가로는 판의 한가운데에서 휜 면을 따라 잰 길이, 세로는 맨 아랫줄에서의 높이
        r = where == 'grille'; x, i = np.unique(P[r][..., 0].ravel(), return_index=True); z = P[r][..., 2].ravel()[i]; far = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(z)))])
        U[r] = np.stack([np.interp(P[r][..., 0], x, far) - np.interp(0, x, far), P[r][..., 1] - s['first']], -1) / LATTICE; M[r] = [i for i, q in enumerate(mats) if q['name'][:5] == s['tone']][0]      # 색은 둘레의 몸체와 한 덩어리로
    if 'ring' in s:                                         # 둥근 단추와 몸체 사이의 실금. 0.1mm라 점점이 끊겨 보이므로, 조금 넓은 납작한 고리로 덮어 한 줄로 보이게 합니다: (단추, 금의 너비)
        k, wide = [i for i, q in enumerate(meshes) if q['name'] == s['ring'][0]][0], s['ring'][1]; p, n = P[K == k].reshape(-1, 3), N[K == k].reshape(-1, 3); up = n[np.abs(n[:, 2]) > .8].mean(0); up /= np.linalg.norm(up)
        top = (n @ up) > .9; p, n = p[top], n[top]; c = (p.min(0) + p.max(0)) / 2; a = np.cross([0, 1, 0], up); a /= np.linalg.norm(a); b = np.cross(up, a); u, v = (p - c) @ a, (p - c) @ b; far = np.hypot(u, v); rim = far > far.max() - .002
        turn_ = np.round(np.arctan2(v[rim], u[rim]), 3); _, i = np.unique(turn_, return_index=True); p, n, u, v, far = (x[rim][i] for x in (p, n, u, v, far)); out = (u / far)[:, None] * a + (v / far)[:, None] * b
        lie = lambda d: p + (out - (out * n).sum(1, keepdims=True) * n) * d + n * .003; r0, r1 = lie(-.0015), lie(wide + .0015); q, m = [], []      # 면을 따라 안팎으로 0.015mm씩 겹치고 0.03mm 띄웁니다
        for i in range(len(p)): j_ = (i + 1) % len(p); q += [[r0[i], r1[i], r1[j_]], [r0[i], r1[j_], r0[j_]]]; m += [[n[i], n[i], n[j_]], [n[i], n[j_], n[j_]]]
        mats.append(dict(mats[M[K == k][0]], name='ring', diffuseColor=[.02] * 3)); w = len(q); print('   ring', len(p), far.min().round(4), far.max().round(4))
        P, N, A, U, M, K, where = (np.concatenate(x) for x in ((P, q), (N, m), (A, np.ones((w, 3))), (U, np.zeros((w, 3, 2))), (M, [len(mats) - 1] * w), (K, [k] * w), (where, ['body'] * w)))
    if 'plates' in s:
        q, nn, uu = [], [], []
        for at, row, y0, y1, top, *way_up in s['plates']():
            v = way_up[0] if way_up else 1
            for (a, da), (b, db) in zip(row, row[1:]):
                c = [at(a, da, y0)[0], at(b, db, y0)[0], at(b, db, y1)[0], at(a, da, y1)[0]]; way = at(a, da, y0)[1]; w = [(a, v * (y0 - top)), (b, v * (y0 - top)), (b, v * (y1 - top)), (a, v * (y1 - top))]
                for i in ((0, 1, 2), (0, 2, 3)): q.append([c[k] for k in i]); uu.append([w[k] for k in i]); nn.append([[way, 0, 0] if way else [0, 0, -1]] * 3)
        q, nn, uu = (np.array(x, 'f8') for x in (q, nn, uu)); side = nn[:, 0, 0] != 0
        if side.any():                                      # 휜 자리에서는 이웃한 두 조각의 방향을 섞습니다
            f = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]); f *= np.sign((f * nn[:, 0]).sum(1))[:, None]; key = np.round(q.reshape(-1, 3)[:, [0, 2]] * 1000).astype(int); _, at = np.unique(key, axis=0, return_inverse=True); at = at.ravel(); sum_ = np.zeros((at.max() + 1, 3)); np.add.at(sum_, at, np.repeat(f / np.linalg.norm(f, axis=1, keepdims=True), 3, 0)); nn = (sum_ / np.linalg.norm(sum_, axis=1, keepdims=True))[at].reshape(-1, 3, 3)
        w = len(q); k = [i for i, x in enumerate(meshes) if x['name'] == s['skin']][0]
        P, N, A, U, M, K, where = (np.concatenate(x) for x in ((P, q), (N, nn), (A, np.ones((w, 3))), (U, uu / LATTICE), (M, [meshes[k]['mat']] * w), (K, [k] * w), (where, ['grille'] * w)))
    if 'wall' in s:                                         # 맥 프로의 속에 세운 검은 벽. 확장 슬롯의 작은 구멍으로 바깥이 건너다보이지 않습니다
        x, m = s['wall']; v = [[x, 4, -10], [x, 42, -10], [x, 42, 10], [x, 4, 10]]; q = np.array([[v[0], v[1], v[2]], [v[0], v[2], v[3]]], 'f8'); nn = np.zeros_like(q); nn[..., 0] = 1; m = [i for i, y in enumerate(mats) if y['name'][:5] == m][0]
        P, N, A, U, M, K, where = (np.concatenate(y) for y in ((P, q), (N, nn), (A, np.ones((2, 3))), (U, np.zeros((2, 3, 2))), (M, [m] * 2), (K, [K[0]] * 2), (where, ['inside'] * 2)))
    if 'unplug' in s:                                       # 전원선을 뽑은 자리: 플러그에서 몸체에 맞닿아 있던 둥근 면만 남겨 뒤집고, 까만 단자로 칠합니다 (플러그, 까만 재질)
        plug, dark = s['unplug']; r = K == [i for i, q in enumerate(meshes) if q['name'] == plug][0]; flat = r & (N[..., 2].min(1) > .9); where[r & ~flat] = ''; N[flat] *= -1; M[flat] = [i for i, x in enumerate(mats) if x['name'][:5] == dark][0]
    if 'carve' in s:                                        # 바닥에 파서 새긴 이름. 바탕과 색이 같으면 모서리만 점점이 반짝여 먼지로 보이므로 색을 따로 줍니다: (재질, 새긴 높이, 가로와 세로의 반, 색, 거칠기)
        m, y, w, h, c, r = s['carve']; m = [i for i, x in enumerate(mats) if x['name'][:5] == m][0]; mats.append(dict(mats[m], name='carve', diffuseColor=[c] * 3, roughness=r))
        M[(M == m) & (np.abs(P[..., 1] - y).max(1) < .003) & (np.abs(P[..., 0]).max(1) < w) & (np.abs(P[..., 2]).max(1) < h)] = len(mats) - 1
    for k, low, to, like in s.get('bed', ()):               # 흰 자판의 글쇠와 트랙패드 둘레의 실금. 속이 깊고 까매서 화면에서는 글쇠 모서리마다 까만 점이, 트랙패드 옆에 점선이 찍히므로 바닥을 윗면 바로 밑까지 올립니다: (부품, 지금 높이, 올릴 높이, 색을 빌릴 재질)
        r = np.where(K == [i for i, q in enumerate(meshes) if q['name'] == k][0])[0]; y = P[r][..., 1]; y[(np.abs(y - low) < .0006) if low else y == y] = to; P[r, :, 1] = y
        if like: M[r] = [i for i, x in enumerate(mats) if x['name'][:5] == like][0]
    axis = hinge(HINGE[name], P, N, K, meshes) if name in HINGE else None
    keep = where != ''
    P, N, A, U, M, K, where = P[keep], N[keep], A[keep], U[keep], M[keep], K[keep], where[keep]
    T = turn(s['yaw']); P, N = P @ T.T, N @ T.T
    solid = ~np.char.startswith(where, 'glass')
    lo, hi = P[solid].min((0, 1)), P[solid].max((0, 1)); P -= [(lo[0] + hi[0]) / 2, lo[1], 0]; mid = s.get('z', None)
    P[..., 2] -= (lo[2] + hi[2]) / 2 if mid is None else mid
    if axis: axis = [float(round((axis[0] - lo[1]) / 100, 6)), float(round((axis[1] - (lo[2] + hi[2]) / 2) / 100, 6)), float(round(axis[2], 3))]; print('   hinge', axis)
    nodes = {}; rng = np.random.default_rng(7)
    face = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); face /= np.maximum(np.linalg.norm(face, axis=1, keepdims=True), 1e-12)
    flip = (face * N.mean(1)).sum(1) < 0; face[flip] *= -1
    P[flip] = P[flip][:, [0, 2, 1]]; N[flip] = N[flip][:, [0, 2, 1]]; A[flip] = A[flip][:, [0, 2, 1]]; U[flip] = U[flip][:, [0, 2, 1]]
    if 'flush' in s:                                        # 떠 있는 조각을 바탕에서 0.1mm 위로 붙입니다: (조각의 재질, 바탕의 재질). Apple의 맥 프로는 사과가 옆판에서 한쪽은 0.4mm, 반대쪽은 2.1mm 떨어져 있어 비스듬히 보면 허공에 뜹니다
        m, on = ([i for i, x in enumerate(mats) if x['name'][:5] == n][0] for n in s['flush'])
        for way in (1, -1): P[(M == m) & (face[:, 0] * way > .9), :, 0] = way * ((P[(M == on) & (face[:, 0] * way > .99)][..., 0] * way).max() + .01)
    if 'seam' in s:                                         # 실금의 벽은 버리고, 이웃한 옆판을 금 밑으로 늘려 틈을 없앤 다음, 바닥은 0.05mm 위로 올려 납작한 줄로 얹습니다. 벽을 두면 비스듬히 볼 때 바늘구멍으로 너머가 비칩니다
        m, _, on, deep = s['seam']; r = M == [i for i, x in enumerate(mats) if x['name'][:5] == m][0]; wall = r & (np.abs(face[:, 2]) > .5); r &= ~wall; P[r] += N[r] * (deep + .005)
        a, b = np.abs(P[r][..., 2]).min(), np.abs(P[r][..., 2]).max(); edge = ~r[:, None] & (where == on)[:, None] & (np.abs(np.abs(P[..., 2]) - a) < .006) & (np.abs(N[..., 2]) < .5) & ((N * (P - [0, P[..., 1].mean(), 0])).sum(-1) > 0)
        P[edge] += np.stack([np.zeros(edge.sum())] * 2 + [np.sign(P[edge][:, 2]) * (b - a + .005)], 1) - N[edge] * .005; print('   seam', r.sum(), edge.sum(), round(float(a), 4), round(float(b), 4))
        P, N, A, U, M, K, where, face = (x[~wall] for x in (P, N, A, U, M, K, where, face)); solid = solid[~wall]
    area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) / 2; body = np.where(solid & ~np.isin(where, ('kit', 'pencil', 'stand')))[0]
    if 'close' in s: print('   close', close(P, face, area, K, np.array([np.linalg.norm(np.subtract(q['hi'], q['lo'])) for q in meshes]), body, s['close']))
    for node in dict.fromkeys(where):
        rows = np.where(where == node)[0]; own = node.split(':')[-1]
        block = np.where(solid if s.get('shut') else (where == own) | (where == 'screen') & (own in ('body', 'lid')))[0]; R = Rays(P[block]); seen = np.zeros(len(rows), bool)
        for w in ((1/3, 1/3, 1/3), (.8, .1, .1), (.1, .8, .1), (.1, .1, .8), (.45, .45, .1), (.1, .45, .45), (.45, .1, .45)):
            left = np.where(~seen)[0]
            if not len(left): break
            r = rows[left]; O = P[r, 0] * w[0] + P[r, 1] * w[1] + P[r, 2] * w[2] + face[r] * 4e-3; D = hemi(face[r], 40, rng)
            t = R.cast(np.repeat(O, 40, 0), D.reshape(-1, 3), oneway=1, hops=24)[0].reshape(-1, 40); seen[left[(t < 0).any(1)]] = True
        if own == node:                                     # 바깥에서 고르게 던진 눈길이 처음 닿는 면도 남깁니다. 렌즈의 바닥처럼 넓은 면이 귀퉁이만 드러나면 위에서 고른 자리로는 놓칩니다
            c, far, hits = (P[block].min((0, 1)) + P[block].max((0, 1))) / 2, np.linalg.norm(np.ptp(P[block], (0, 1))) / 2, np.zeros(len(P))
            for _ in range(6): D = rng.normal(size=(1500000, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); O = rng.normal(size=D.shape); O -= (O * D).sum(1, keepdims=True) * D; O *= (far * np.sqrt(rng.random(len(O))) / np.linalg.norm(O, axis=1))[:, None]; t = R.cast(c + O - D * far * 1.1, D, oneway=-1, hops=24)[0]; np.add.at(hits, block[t[t >= 0]], 1)
            most = 9e6 * area[rows] / (4 * np.pi * far ** 2); seen = (seen | (hits[rows] > 0)) & ~((most > 300) & (hits[rows] < .003 * most))      # 실틈으로만 어쩌다 보이는 속의 넓은 면은 버립니다. 까만 점으로 보일 뿐이고, 그 자리는 안감(js/family.js)이 채웁니다
        if 'whole' in s: seen |= K[rows] == [i for i, q in enumerate(meshes) if q['name'] == s['whole']][0]      # 거의 다 가려진 큰 면은 조금 드러난 가장자리까지 버려지지 않게 남깁니다
        for k, _, to, _ in s.get('bed', ()): seen |= (K[rows] == [i for i, q in enumerate(meshes) if q['name'] == k][0]) & (np.abs(P[rows][..., 1] - to + lo[1]).max(1) < .001)      # 올린 바닥도 틈으로 가장자리만 보이므로 통째로 남깁니다
        if 'wall' in s and node == 'inside': seen[-2:] = True
        nodes[node] = rows[seen]
    # 재질 표
    A[:] = 1                                                # 그늘은 면을 줄인 다음에 bake.py가 다시 잽니다. 여기에는 그림의 밝고 어두움만 남깁니다
    used = np.unique(M[np.concatenate([r for r in nodes.values()])]); idx = {m: i for i, m in enumerate(used)}; table = []
    for m in used:
        q = mats[m]; c = tint(q.get('diffuseColor')); rough, metal, coat = level(q.get('roughness'), .5), level(q.get('metallic'), 0), level(q.get('clearcoat'), 0)
        if coat >= .2 and rough >= .8 and c.max() < .08: rough = .1          # 투명한 막을 씌운 검은 유리
        dc = q.get('diffuseColor')
        if isinstance(q.get('emissiveColor'), dict): c, rough, dc = np.zeros(3), .1, None      # 화면으로 쓰지 않는 켜진 화면: 꺼진 유리로 둡니다
        if isinstance(dc, dict) and dc['sd'] > .06 and min(dc['size']) >= 32:  # 색이 고르지 않은 그림은 밝은 쪽을 색으로, 나머지를 그늘로 옮깁니다
            z = zipfile.ZipFile(USDZ / f"{q['usdz']}.usdz"); g = np.asarray(Image.open(io.BytesIO(z.read(next(n for n in z.namelist() if n.endswith(dc['file']))))).convert('RGB')).astype('f4') / 255
            g = np.where(g <= .04045, g / 12.92, ((g + .055) / 1.055) ** 2.4); r = np.where(M == m)[0]; h, w = g.shape[:2]; uv = U[r]
            at = g[np.floor((1 - uv[..., 1]) * h).astype(int) % h, np.floor(uv[..., 0] * w).astype(int) % w]; lum = at @ [.3, .59, .11]; top = np.quantile(lum, .9)
            if top > 1e-4: c = at.reshape(-1, 3)[lum.ravel() >= np.quantile(lum, .8)].mean(0); A[r] = np.clip(lum / top, .04, 1); A[r] = A[r].mean() if q['name'][:5] in s.get('clear', ()) else A[r]
        rough = max(rough, s.get('rough', {}).get(q['name'][:5], 0))
        table.append(dict(name=q['name'][:5], color=[round(float(x), 4) for x in c], rough=round(max(rough, .05), 3), metal=round(metal, 3), alpha=round(level(q.get('opacity'), 1), 3)))
    index, bright = {}, np.array([.02 + (max(q['color']) > .1) for q in table])
    for node, rows in nodes.items():
        most = np.bincount([idx[m] for m in M[rows]], area[rows] * bright[[idx[m] for m in M[rows]]]).argmax()      # 가장 넓은 자리의 색. 실틈을 채울 때 씁니다 (js/family.js)
        if 'lined' in s: most = [i for i, q in enumerate(table) if q['name'] == s['lined']][0]
        p, n, a, uv, rows = stitch(P[rows], N[rows], A[rows], U[rows] if node == 'grille' else np.zeros((len(rows), 3, 2)), rows, max(hi - lo) / 15000)
        p, n, a, u, uv = p.reshape(-1, 3) / 100, n.reshape(-1, 3), a.reshape(-1), np.repeat([idx[m] for m in M[rows]], 3), uv.reshape(-1, 2)
        key = np.concatenate([np.round(p * 1e6), np.round(n * 60), np.round(a * 40)[:, None], u[:, None], np.round(uv * 4096)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
        blob = OUT / f'{name}-{node.replace(":", "-")}.bin'
        with open(blob, 'wb') as f:
            for x in (p[first], n[first], np.stack([u[first], a[first], a[first]], 1), uv[first]): f.write(x.astype('<f4').tobytes())        # 자리, 방향, [재질, 그늘, 떼어 놓았을 때의 그늘], 격자의 자리
            f.write(I.astype('<u4').tobytes())
        index[node] = dict(file=blob.name, verts=len(first), tris=len(I), skin=int(most), lo=p.min(0).round(5).tolist(), hi=p.max(0).round(5).tolist())
    face = None
    if (where == 'screen').any():                           # 화면 네모: 왼쪽 위 모서리, 오른쪽, 아래쪽, 크기(m)
        p, n = P[where == 'screen'].reshape(-1, 3) / 100, N[where == 'screen'].reshape(-1, 3).mean(0); n /= np.linalg.norm(n); u = np.array([1., 0, 0]); v = -np.cross(n, u); a, b = p @ u, p @ v; o = u * a.min() + v * b.min() + n * (p @ n).mean()
        face = dict(o=o.round(5).tolist(), v=v.round(5).tolist(), w=round(float(np.ptp(a)), 5), h=round(float(np.ptp(b)), 5))
    info = dict(name=name, **{k: s[k] for k in ('cups', 'holes', 'clear', 'seam') if k in s}, **({'seam': ('ring', s['ring'][1], s['tone'])} if 'ring' in s else {}), **({'hinge': axis} if axis else {}), **({'face': face} if face else {}), **({'apart': s['apart']} if 'apart' in s else {'apart': 'lid'} if axis else {}), size=((hi - lo) / 100).round(5).tolist(), lo=(P.min((0, 1)) / 100).round(5).tolist(), hi=(P.max((0, 1)) / 100).round(5).tolist(), mats=table, nodes=index)
    (OUT / f'{name}.json').write_text(json.dumps(info)); solid = np.where(solid)[0]; np.savez(OUT / f'{name}-solid.npz', P=(P[solid] / 100).astype('f4'), loose=np.isin(where[solid], ['lid', 'screen'] if axis else [s.get('apart', '')]))
    print(f"{name:9s} {len(P):7d} -> " + ', '.join(f"{k} {v['tris']}" for k, v in index.items()), f"| {len(table)} mats, {time.time() - t0:.1f}s", 'size', info['size'])
if __name__ == '__main__':
    for k in sys.argv[4:] or SPEC: build(k, SPEC[k])
