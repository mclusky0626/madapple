"""USDZ 하나를 세모 더미(npz)와 재질표(json)로 풀어 둡니다: python -I extract.py 파일.usdz 나올자리 [이름=값 ...]

세모마다 꼭짓점 셋의 자리(cm), 방향, 그늘, 색 그림의 좌표를 적습니다. 그늘은 원본의 그늘 그림에서 읽습니다.
넓은 면은 꼭짓점이 드물어 그늘이 뭉개지므로, 그늘이 휘는 만큼만 잘게 나눕니다.
"""
import io, json, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade
Image.MAX_IMAGE_PIXELS = None

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
PICK = dict(a.split('=') for a in sys.argv[3:])
Z = zipfile.ZipFile(SRC); IMG = {Path(n).name: n for n in Z.namelist()}
stage = Usd.Stage.Open(str(SRC))
for prim in stage.Traverse():
    v = prim.GetVariantSets()
    for k, val in PICK.items():
        if k in v.GetNames(): v.GetVariantSet(k).SetVariantSelection(val)
cache, pics = UsdGeom.XformCache(), {}

def pic(name, mode):
    if (name, mode) not in pics: pics[name, mode] = np.asarray(Image.open(io.BytesIO(Z.read(IMG[name]))).convert(mode)).astype('f4') / 255
    return pics[name, mode]
def linear(a): return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
def shade(prim):
    out = {}
    for q in Usd.PrimRange(prim):
        s = UsdShade.Shader(q)
        if not s or s.GetIdAttr().Get() != 'UsdPreviewSurface': continue
        for i in s.GetInputs():
            if not i.HasConnectedSource():
                v = i.Get(); out[i.GetBaseName()] = [float(x) for x in v] if hasattr(v, '__len__') else v; continue
            t = UsdShade.Shader(i.GetConnectedSource()[0].GetPrim())
            if t and t.GetInput('file') and t.GetInput('file').Get():
                st = t.GetInput('st'); r = UsdShade.Shader(st.GetConnectedSource()[0].GetPrim()) if st and st.HasConnectedSource() else None
                var = r.GetInput('varname').Get() if r and r.GetInput('varname') else 'st'
                wrap = t.GetInput('wrapS'); out[i.GetBaseName()] = dict(file=Path(t.GetInput('file').Get().path).name, st=str(var or 'st'), wrap=bool(wrap and wrap.Get() == 'repeat'), of=str(i.GetConnectedSource()[1]))
    return out
def corner(api, name, fvi, fc):
    p = api.GetPrimvar(name)
    if not p or not p.HasAuthoredValue(): return None
    v = np.array(p.Get(), 'f8')
    if p.IsIndexed(): v = v[np.array(p.GetIndices())]
    way = p.GetInterpolation()
    if way == 'faceVarying' and len(v) == len(fvi): return v
    if way == 'uniform': return np.repeat(v, fc, 0)
    if way == 'constant' or len(v) <= fvi.max(): return np.repeat(v[:1], len(fvi), 0)
    return v[fvi]
def look(g, uv, wrap):
    """그림의 한 자리를 이웃 네 점으로 고르게 읽습니다"""
    h, w = g.shape[:2]; x, y = uv[..., 0] * w - .5, (1 - uv[..., 1]) * h - .5
    x0, y0 = np.floor(x), np.floor(y); fx, fy = (x - x0)[..., None], (y - y0)[..., None]; g3 = g if g.ndim == 3 else g[..., None]
    f = (lambda v, n: np.mod(v, n)) if wrap else (lambda v, n: np.clip(v, 0, n - 1))
    at = lambda i, j: g3[f(y0 + j, h).astype(int), f(x0 + i, w).astype(int)]
    r = (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    return r if g.ndim == 3 else r[..., 0]

mats, names, meshes = [], {}, []
Ps, Ns, As, Us, Ms, Ks = [], [], [], [], [], []
for prim in stage.Traverse():
    if not prim.IsA(UsdGeom.Mesh) or UsdGeom.Imageable(prim).ComputeVisibility() == 'invisible': continue
    m = UsdGeom.Mesh(prim); raw = np.array(m.GetPointsAttr().Get(), 'f8')
    if not len(raw): continue
    bound = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]
    key = bound.GetPrim().GetName() if bound else 'none'
    if key not in names: names[key] = len(mats); mats.append(dict(name=key, **(shade(bound.GetPrim()) if bound else {})))
    mat = mats[names[key]]
    fc, fvi = np.array(m.GetFaceVertexCountsAttr().Get()), np.array(m.GetFaceVertexIndicesAttr().Get())
    W = np.array(cache.GetLocalToWorldTransform(prim)); P = (np.c_[raw, np.ones(len(raw))] @ W)[:, :3][fvi]
    first = np.r_[0, np.cumsum(fc)[:-1]]
    T = np.concatenate([np.stack([first[fc > j + 1], first[fc > j + 1] + j, first[fc > j + 1] + j + 1], 1) for j in range(1, fc.max() - 1)])
    if (m.GetOrientationAttr().Get() == 'leftHanded') != (np.linalg.det(W[:3, :3]) < 0): T = T[:, ::-1]
    api = UsdGeom.PrimvarsAPI(prim); N = corner(api, 'normals', fvi, fc)
    if N is None and m.GetNormalsAttr().Get(): N = np.array(m.GetNormalsAttr().Get(), 'f8'); N = N if len(N) == len(fvi) else N[fvi]
    P = P[T]; face = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    ok = np.linalg.norm(face, axis=1) > 1e-9; P, T, face = P[ok], T[ok], face[ok]
    if not len(P): continue
    N = np.repeat(face[:, None], 3, 1) if N is None else (N @ np.linalg.inv(W[:3, :3]).T)[T]
    N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    uv = {q: v[T] for q in ('st', 'st1', 'st2') if (v := corner(api, q, fvi, fc)) is not None}
    grab = lambda k: (mat[k], uv.get(mat[k]['st'], uv.get('st'))) if isinstance(mat.get(k), dict) else (None, None)
    occ, uo = grab('occlusion'); dif, ud = grab('diffuseColor')
    hole, uh = grab('opacity')
    U = ud if ud is not None else uh if uh is not None else np.zeros((len(P), 3, 2))
    if occ and uo is not None:
        g = pic(occ['file'], 'L'); go = True; A = look(g, uo, occ['wrap'])
        for _ in range(4):                                  # 한가운데의 그늘이 꼭짓점 사이의 평균과 많이 다르면 넷으로 나눕니다
            if min(g.shape) < 32: break
            mid = [(0, 1), (1, 2), (2, 0)]; um = np.stack([(uo[:, a] + uo[:, b]) / 2 for a, b in mid], 1); am = look(g, um, occ['wrap'])
            lin = np.stack([(A[:, a] + A[:, b]) / 2 for a, b in mid], 1); cen = look(g, uo.mean(1), occ['wrap'])
            size = np.linalg.norm(P - np.roll(P, 1, 1), axis=2).max(1)
            cut = ((np.abs(am - lin).max(1) > .12) | (np.abs(cen - A.mean(1)) > .12)) & (size > .55)
            if not cut.any(): break
            def four(X):
                c = X[cut]; m3 = np.stack([(c[:, a] + c[:, b]) / 2 for a, b in mid], 1)
                return np.concatenate([X[~cut], np.stack([c[:, 0], m3[:, 0], m3[:, 2]], 1), np.stack([m3[:, 0], c[:, 1], m3[:, 1]], 1), np.stack([m3[:, 2], m3[:, 1], c[:, 2]], 1), m3])
            P, N, U, uo = four(P), four(N), four(U), four(uo); A = look(g, uo, occ['wrap'])
            N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
    else: A = np.ones((len(P), 3))
    k = len(meshes); path = str(prim.GetPath()).split('/')
    meshes.append(dict(name=path[-1][:5], parent=path[-2][:5], mat=names[key], tris=len(P), lo=P.min((0, 1)).round(3).tolist(), hi=P.max((0, 1)).round(3).tolist()))
    for L, X in ((Ps, P), (Ns, N), (As, A), (Us, U)): L.append(X.astype('f4'))
    Ms.append(np.full(len(P), names[key], 'i2')); Ks.append(np.full(len(P), k, 'i2'))
for m in mats:                                             # 색 그림은 평균과 흩어진 정도를 적어 둡니다
    d = m.get('diffuseColor')
    if isinstance(d, dict): a = linear(pic(d['file'], 'RGB')).reshape(-1, 3); d['mean'], d['sd'], d['size'] = a.mean(0).round(4).tolist(), float(a.std(0).max().round(3)), list(pic(d['file'], 'RGB').shape[:2])
    for k in ('roughness', 'metallic', 'opacity', 'emissiveColor'):
        if isinstance(m.get(k), dict): g = pic(m[k]['file'], 'RGBA')[..., 3] if m[k]['of'] == 'a' else pic(m[k]['file'], 'L'); m[k]['mean'] = float(g.mean().round(4)); m[k]['sd'] = float(g.std().round(3)); m[k]['size'] = list(g.shape)
OUT.parent.mkdir(parents=True, exist_ok=True)
np.savez(OUT.with_suffix('.npz'), P=np.concatenate(Ps), N=np.concatenate(Ns), A=np.concatenate(As), U=np.concatenate(Us), M=np.concatenate(Ms), K=np.concatenate(Ks))
OUT.with_suffix('.json').write_text(json.dumps(dict(mats=mats, meshes=meshes)))
print(OUT.name, sum(len(p) for p in Ps), 'tris', len(meshes), 'meshes', len(mats), 'mats')
