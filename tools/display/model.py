"""Studio Display XDR의 USDZ를 웹에서 쓸 GLB로 바꿉니다.

    pip install usd-core numpy pillow
    python model.py studio-display-xdr.usdz 작업폴더
    node ../airpods/pack.mjs 작업폴더/raw.glb ../../assets/display/display.glb

길이는 cm, 원점은 화면 한가운데입니다. 따로 움직이는 것끼리 메시 하나로 묶습니다.
    glass  앞유리와 테두리, 카메라      back   알루미늄 몸통, 단자, 통풍구
    arm    스탠드의 팔                  stand  기둥과 받침
재질의 색은 COLOR_0에, 거칠기와 금속성은 _PART에, 그늘은 그림에서 읽어 _PART의 셋째 칸에 꼭짓점마다 적습니다.
몸통과 받침의 넓은 면은 꼭짓점이 드물어, 그늘 그림(occlusionTexture)을 그대로 함께 담습니다.
"""
import io, json, struct, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(SRC) as z:
    names = z.namelist()
    assert not any(n.startswith('/') or '..' in n for n in names)
    z.extractall(OUT / 'usdz')
stage = Usd.Stage.Open(str(OUT / 'usdz' / next(n for n in names if n.endswith('.usdc'))))
IMG = {Path(n).name[:4]: OUT / 'usdz' / n for n in names if not n.endswith('.usdc')}
cache = UsdGeom.XformCache()

# 재질: 색(선형), 거칠기, 금속성, 그늘 그림. 그림을 그대로 쓰는 것은 끝에 *를 붙입니다
ALU = (.64, .652, .668)
MAT = dict(wTRy=(ALU, .42, 1, 'wTbS*'), TQKN=(ALU, .42, 1, 'BJQv*'), FVZd=((.0134,) * 3, .5, 1, 'wTbS*'), MgvE=((.0029,) * 3, .35, 0, None),
           HfkY=((.001,) * 3, .9, 0, None), aQcc=((.003,) * 3, .6, 0, None), ZQLl=((.004,) * 3, .7, 0, None), qtje=((.036, .037, .039), .6, 0, None), gXrv=((.0134,) * 3, .55, 0, 'BJQv*'),
           rvQw=((.37, .376, .368), .6, 1, 'BJQv'), Hhqe=((.5, .5, .5), .5, 1, 'BJQv'), QTqA=((.604,) * 3, .4, 1, 'kJJm'), SPGL=((.6, .434, .223), .4, 1, 'kJJm'),
           TNLm=((.032, .032, .033), .6, .05, 'kJJm'), jkwv=((.0196,) * 3, .4, .8, 'kJJm'), vlHq=((.0134,) * 3, .55, 0, 'yDqr'), tMEy=((.0134,) * 3, .5, 1, 'yDqr'),
           mrPf=((.02, .02, .021), .8, 0, None), gQOU=((.42, .425, .43), .12, 1, None), jmfl=((.012, .028, .033), .2, 1, None), OyPP=((.006,) * 3, .5, 0, None))
SKIP = {'IQAX', 'KxgzP'[:4], 'IFFs', 'xKfS', 'lieR'}      # 투명한 덮개, 화면(코드에서 그립니다), 전원선

def corner(api, name, fvi):
    p = api.GetPrimvar(name)
    if not p or not p.HasAuthoredValue(): return None
    v = np.array(p.Get(), 'f8')
    if p.IsIndexed(): v = v[np.array(p.GetIndices())]
    return v if p.GetInterpolation() == 'faceVarying' else v[fvi]
def sample(key, uv):
    g = np.asarray(Image.open(IMG[key]).convert('L')).astype('f8') / 255; h, w = g.shape
    return g[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
def read(p):
    m = UsdGeom.Mesh(p); path = p.GetPath().pathString
    mat = UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0].GetPrim().GetName()[:4]
    if mat in SKIP: return None
    fc, fvi = np.array(m.GetFaceVertexCountsAttr().Get()), np.array(m.GetFaceVertexIndicesAttr().Get())
    M = np.array(cache.GetLocalToWorldTransform(p)); raw = np.array(m.GetPointsAttr().Get(), 'f8')
    P = (np.c_[raw, np.ones(len(raw))] @ M)[:, :3][fvi]
    at = np.r_[0, np.cumsum(fc)[:-1]]
    T = np.concatenate([np.stack([at[fc > k + 1], at[fc > k + 1] + k, at[fc > k + 1] + k + 1], 1) for k in range(1, fc.max() - 1)]).reshape(-1)
    api = UsdGeom.PrimvarsAPI(p); N = corner(api, 'normals', fvi)
    P = P[T]
    if N is None: a = P.reshape(-1, 3, 3); N = np.repeat(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), 3, 0)
    else: N = (N @ np.linalg.inv(M[:3, :3]).T)[T]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    U = corner(api, 'st1' if api.HasPrimvar('st1') else 'st', fvi)[T]          # 첫째 좌표는 되풀이되는 결, 둘째가 그늘 그림의 자리입니다
    c, rough, metal, ao = MAT[mat]; whole = bool(ao) and ao.endswith('*')
    lo, hi = P.min(0), P.max(0)
    if 'HTqKej' in path: node = 'stand' if lo[1] < -30 else 'arm'
    else: node = 'glass' if lo[2] > .05 and 'ydZwe' not in path else 'back'
    shade = sample(ao, U) if ao and not whole else np.ones(len(P))
    n = len(P)
    return dict(node=node, mat=0 if node in ('back', 'glass') else 1, whole=whole, P=P, N=N, U=np.stack([U[:, 0], 1 - U[:, 1]], 1), C=np.tile(c, (n, 1)), X=np.stack([np.full(n, rough), np.full(n, metal), np.where(whole, 1, shade), np.full(n, float(whole))], 1), name=mat)
MESH = [m for m in (read(p) for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)) if m]

j = dict(asset=dict(version='2.0', generator='madapple'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[],
         materials=[dict(name='display'), dict(name='stand')], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)])
data = bytearray()
def view(b, target=None):
    data.extend(b'\0' * (-len(data) % 4)); v = dict(buffer=0, byteOffset=len(data), byteLength=len(b))
    if target: v['target'] = target
    data.extend(b); j['bufferViews'].append(v); return len(j['bufferViews']) - 1
def acc(a, kind, target=34962, box=False):
    a = np.ascontiguousarray(a); d = dict(bufferView=view(a.tobytes(), target), componentType=5126 if a.dtype == 'f4' else 5125, count=len(a), type=kind)
    if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    j['accessors'].append(d); return len(j['accessors']) - 1
for k, key in enumerate(('wTbS', 'BJQv')):
    b = io.BytesIO(); Image.open(IMG[key]).convert('L').resize((1024, 1024), Image.LANCZOS).convert('RGB').save(b, 'WEBP', quality=82, method=6)
    j['images'].append(dict(mimeType='image/webp', bufferView=view(b.getvalue()))); j['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=k)))); j['materials'][k]['occlusionTexture'] = dict(index=k)
    print('그늘 그림', key, len(b.getvalue()) // 1024, 'KB')
for node in ('glass', 'back', 'arm', 'stand'):
    parts = [m for m in MESH if m['node'] == node]
    P, N, U, C, X = (np.concatenate([m[k] for m in parts]) for k in 'PNUCX')
    key = np.concatenate([np.round(P * 1e4), np.round(N * 1000), np.round(U * 8192), np.round(C * 2000), np.round(X * 255)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3)
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
    P, N, U, C, X = (a[first].astype('f4') for a in (P, N, U, C, X))
    at = dict(POSITION=acc(P, 'VEC3', box=True), NORMAL=acc(N, 'VEC3'), TEXCOORD_0=acc(U, 'VEC2'), COLOR_0=acc(C, 'VEC3'), _PART=acc(X, 'VEC4'))
    j['meshes'].append(dict(name=node, primitives=[dict(attributes=at, indices=acc(I.astype('u4'), 'SCALAR', 34963), material=parts[0]['mat'])]))
    j['nodes'].append(dict(name=node, mesh=len(j['meshes']) - 1)); j['scenes'][0]['nodes'].append(len(j['nodes']) - 1)
    print(f'{node:6s} {len(I)//3:6d}면 {len(P):6d}점 {P.min(0).round(2)} {P.max(0).round(2)}', ' '.join(sorted({m["name"] for m in parts})))
j['buffers'] = [dict(byteLength=len(data))]; j['extensionsUsed'] = ['EXT_texture_webp']
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data.extend(b'\0' * (-len(data) % 4))
(OUT / 'raw.glb').write_bytes(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
