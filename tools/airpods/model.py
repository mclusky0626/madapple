"""AirPods Pro의 USDZ를 웹에서 쓸 GLB로 바꿉니다.

    pip install usd-core numpy scipy pillow
    python model.py airpods.usdz 작업폴더
    node pack.mjs 작업폴더/raw.glb ../../assets/airpods/airpods.glb

길이는 cm입니다. 케이스의 몸통, 뚜껑, 이어버드 한 쪽을 저마다 메시 하나로 묶고, 어느 재질인지는 꼭짓점마다 _PART로 적습니다.
뚜껑의 원점은 경첩, 이어버드의 원점은 가운데(HEART)입니다. 오른쪽 이어버드는 왼쪽을 뒤집은 모양이라 담지 않고, 글자 L과 R만 따로 담습니다.
"""
import io, json, struct, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade
from scipy.spatial import cKDTree

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(SRC) as z:
    names = z.namelist()
    assert not any(n.startswith('/') or '..' in n for n in names)
    z.extractall(OUT / 'usdz')
stage = Usd.Stage.Open(str(OUT / 'usdz' / next(n for n in names if n.endswith('.usdc'))))
IMG = {Path(n).name[:4]: OUT / 'usdz' / n for n in names if not n.endswith('.usdc')}

# ---------- 읽기: 메시마다 모서리 단위의 자리, 방향, 그림 좌표 ----------
cache = UsdGeom.XformCache()
def corner(api, name, fvi):
    p = api.GetPrimvar(name)
    if not p or not p.HasAuthoredValue(): return None
    v = np.array(p.Get(), 'f8')
    if p.IsIndexed(): v = v[np.array(p.GetIndices())]
    return v if p.GetInterpolation() == 'faceVarying' else v[fvi]
def read(p):
    m = UsdGeom.Mesh(p)
    fc, fvi = np.array(m.GetFaceVertexCountsAttr().Get()), np.array(m.GetFaceVertexIndicesAttr().Get())
    M = np.array(cache.GetLocalToWorldTransform(p))
    P = (np.c_[np.array(m.GetPointsAttr().Get(), 'f8'), np.ones(len(m.GetPointsAttr().Get()))] @ M)[:, :3][fvi]
    api = UsdGeom.PrimvarsAPI(p)
    N = corner(api, 'normals', fvi)
    if N is None: N = np.array(m.GetNormalsAttr().Get(), 'f8'); N = N if len(N) == len(fvi) else N[fvi]
    N = N @ np.linalg.inv(M[:3, :3]).T
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    at = np.r_[0, np.cumsum(fc)[:-1]]
    T = np.concatenate([np.stack([at[fc > k + 1], at[fc > k + 1] + k, at[fc > k + 1] + k + 1], 1) for k in range(1, fc.max() - 1)]).reshape(-1)
    mat = UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0].GetPrim().GetName()[:4]
    return dict(path=p.GetPath().pathString, id=p.GetName()[:4], mat=mat, P=P[T], N=N[T], U=corner(api, 'st', fvi)[T])
MESH = [read(p) for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)]

# ---------- 재질 ----------
PARTS = ['shell', 'inner', 'tip', 'nozzle', 'weave', 'lens', 'chrome', 'letter', 'press', 'hinge', 'brass', 'loop', 'port', 'dark', 'speaker']
BUD = dict(Wwrj='shell', Hsvh='tip', uxJO='nozzle', vdKo='weave', qUpS='lens', wlGB='chrome', BExw='letter', BCEM='press', FesG='dark')
CASE = dict(Pbyp='shell', HhSK='inner', XZac='inner', lLRB='shell', etXD='inner', OGZC='hinge', maKU='hinge', nnrN='hinge', advr='brass', BiFb='loop',
            DkuO='led', ITTM='speaker', BXmm='dark', scFG='dark', VZSJ='dark', KTcv='dark')

# ---------- 틀 ----------
HINGE = np.array([0, .1151, -.9922])                    # 뚜껑이 도는 축. 원본은 115도 열린 채로 놓여 있습니다
a = np.radians(115)
SHUT = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
# 이어버드가 우물에 앉는 자세. 원본에는 케이스 위에 떠 있는 자세만 있어, 우물과 닫힌 뚜껑 안쪽을 파고들지 않으면서
# 충전 접점이 맞닿는 자리를 최소 제곱으로 찾았습니다 (seat.py)
SEAT = np.array([[.746, -.2449, .6192], [-.0638, .8993, .4327], [-.6628, -.3623, .6553]])
STEM, REST = np.array([-1.8688, 1.1272, -.1111]), np.array([-1.8894, -2.1264, .4162])
HEART = np.array([-1.55, -.12, .3])                     # 이어버드가 도는 가운데 (앉은 자리에서)
SEAT = np.linalg.svd(SEAT)[0] @ np.linalg.svd(SEAT)[2]

def ao(key, uv):
    g = np.asarray(Image.open(IMG[key]).convert('L')).astype('f8') / 255; h, w = g.shape
    x, y = np.clip(uv[:, 0] * w - .5, 0, w - 1.001), np.clip((1 - uv[:, 1]) * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); s, t = x - i, y - j
    return (g[j, i] * (1 - s) + g[j, i + 1] * s) * (1 - t) + (g[j + 1, i] * (1 - s) + g[j + 1, i + 1] * s) * t
def white(key):
    g = np.asarray(Image.open(IMG[key]).convert('L')).astype('f8'); h, w = g.shape; k = 9
    c = np.pad(g, ((1, 0), (1, 0))).cumsum(0).cumsum(1); b = c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k]; y, x = np.unravel_index(b.argmax(), b.shape)
    return np.array([(x + k / 2) / w, (y + k / 2) / h])
WHITE = dict(bud=white('SuTP'), case=white('JOvJ'))
def rim(P):
    """그물 조각의 가장자리에서 떨어진 거리(mm): 테두리로 갈수록 어두워지게 할 때 씁니다"""
    q = np.round(P * 1e5).astype(np.int64); _, v = np.unique(q, axis=0, return_inverse=True); v = v.reshape(-1, 3)
    e = np.sort(np.concatenate([v[:, [0, 1]], v[:, [1, 2]], v[:, [2, 0]]]), 1); u, n = np.unique(e, axis=0, return_counts=True)
    ends = np.unique(u[n == 1]); flat = v.reshape(-1); pos = np.zeros((flat.max() + 1, 3)); pos[flat] = P
    return cKDTree(pos[ends]).query(P)[0] * 10

GROUP = dict(body=[], lid=[], bud=[], left=[], right=[])
for m in MESH:
    P, N, uv, left, right = m['P'], m['N'], m['U'], 'BLvf' in m['path'], 'bqtv' in m['path']
    if left or right:
        part = BUD[m['mat']]; node = 'bud'
        if part == 'letter': node = 'left' if left else 'right'
        elif right: continue
        s = np.array([1, 1, 1]) if left else np.array([-1, 1, 1])
        P, N = ((P * s - STEM) @ SEAT.T + REST - HEART), (N * s) @ SEAT.T
        if right: P, N = P.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3), N.reshape(-1, 3, 3)[:, ::-1].reshape(-1, 3); uv = uv.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2)
        kind, key = 'bud', 'SuTP'
    else:
        part = CASE.get(m['id'], 'port')
        if part == 'led': print('표시등', P.mean(0).round(3), (P.max(0) - P.min(0)).round(3)); continue     # 표시등은 겉면의 셰이더가 켭니다
        node = 'lid' if 'kpaq' in m['path'] else 'body'
        if node == 'lid': P, N = (P - HINGE) @ SHUT.T, N @ SHUT.T
        kind, key = 'case', 'JOvJ'
    shade = np.ones(len(P)); st = np.stack([uv[:, 0], 1 - uv[:, 1]], 1)
    if part == 'weave': shade = np.clip(rim(P) / .55, 0, 1); st = uv * 10.75               # 그림 좌표를 mm로: 그물은 셰이더에서 짭니다
    elif part == 'speaker': st = (uv - .5) * 1.38
    elif part in ('dark', 'letter'): st = np.tile(WHITE[kind], (len(P), 1))
    elif part == 'port': shade = ao('snhp', uv); st = np.tile(WHITE[kind], (len(P), 1))
    GROUP[node].append(dict(P=P, N=N, U=st, X=np.stack([np.full(len(P), PARTS.index(part), 'f8'), shade], 1), name=part, id=m['id'], mat=m['mat']))

# ---------- 꼭짓점 묶기 ----------
def weld(parts):
    P, N, U, X = (np.concatenate([p[k] for p in parts]) for k in 'PNUX')
    t = cKDTree(P); near = t.query_pairs(3e-4, output_type='ndarray')                       # 조각의 이음매가 벌어지지 않게 붙입니다
    root = np.arange(len(P)); np.minimum.at(root, near[:, 1], near[:, 0]) if len(near) else None
    for _ in range(12): root = root[root]
    P = P[root]
    key = np.concatenate([np.round(P * 1e5), np.round(N * 2000), np.round(U * 16384), np.round(X * 255)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3)
    ok = (I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])
    return dict(P=P[first], N=N[first], U=U[first], X=X[first], I=I[ok].reshape(-1))

# ---------- GLB ----------
j = dict(asset=dict(version='2.0', generator='madapple'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[],
         materials=[dict(name=k) for k in ('bud', 'case')], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)])
data = bytearray()
def view(b, target=None):
    data.extend(b'\0' * (-len(data) % 4)); v = dict(buffer=0, byteOffset=len(data), byteLength=len(b))
    if target: v['target'] = target
    data.extend(b); j['bufferViews'].append(v); return len(j['bufferViews']) - 1
def acc(a, kind, target=34962, box=False):
    a = np.ascontiguousarray(a); d = dict(bufferView=view(a.tobytes(), target), componentType=5126 if a.dtype == 'f4' else 5125, count=len(a), type=kind)
    if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    j['accessors'].append(d); return len(j['accessors']) - 1
for k, (key, size, q) in enumerate([('SuTP', 1024, 84), ('JOvJ', 2048, 80)]):
    b = io.BytesIO(); Image.open(IMG[key]).convert('L').resize((size, size), Image.LANCZOS).convert('RGB').save(b, 'WEBP', quality=q, method=6)
    j['images'].append(dict(mimeType='image/webp', bufferView=view(b.getvalue()))); j['textures'].append(dict(sampler=0, source=k)); j['materials'][k]['occlusionTexture'] = dict(index=k)
    print('그늘 그림', key, round(len(b.getvalue()) / 1024), 'KB')
total = 0
for node, parts in GROUP.items():
    w = weld(parts); total += len(w['I']) // 3
    at = dict(POSITION=acc(w['P'].astype('f4'), 'VEC3', box=True), NORMAL=acc(w['N'].astype('f4'), 'VEC3'), TEXCOORD_0=acc(w['U'].astype('f4'), 'VEC2'), _PART=acc(w['X'].astype('f4'), 'VEC2'))
    j['meshes'].append(dict(name=node, primitives=[dict(attributes=at, indices=acc(w['I'].astype('u4'), 'SCALAR', 34963), material=1 if node in ('body', 'lid') else 0)]))
    n = dict(name=node, mesh=len(j['meshes']) - 1)
    j['nodes'].append(n); j['scenes'][0]['nodes'].append(len(j['nodes']) - 1)
    print(f"{node:6s} {len(w['I'])//3:6d}면 {len(w['P']):6d}점 {w['P'].min(0).round(3)} {w['P'].max(0).round(3)}  " + ' '.join(sorted({p['name'] for p in parts})))
j['buffers'] = [dict(byteLength=len(data))]; j['extensionsUsed'] = ['EXT_texture_webp']
for k, t in enumerate(j['textures']): t['extensions'] = dict(EXT_texture_webp=dict(source=t.pop('source')))
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data.extend(b'\0' * (-len(data) % 4))
(OUT / 'raw.glb').write_bytes(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
print('모두', total, '면', round((OUT / 'raw.glb').stat().st_size / 1e6, 2), 'MB')

# 오른쪽이 정말 왼쪽의 거울인지
for a, b in (('GAWr', 'VueA'), ('tkQH', 'UCce'), ('aUmx', 'fPjK'), ('WyAy', 'gdOK')):
    A, B = (next(m for m in MESH if m['id'] == k)['P'] for k in (a, b)); print('거울', a, b, round(float(cKDTree(A * [-1, 1, 1]).query(B)[0].max()), 5), 'cm')
