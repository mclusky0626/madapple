"""iPhone Duo의 USDZ를 접고 펼 수 있는 GLB로 바꿉니다.

    pip install usd-core numpy pillow
    python model.py iphone-duo.usdz 작업폴더 ../../assets/duo/fold.json
    node ../airpods/pack.mjs 작업폴더/raw.glb ../../assets/duo/duo.glb

원본에는 닫힌 자세와 펼친 자세만 있습니다. 둘을 견줘 보면 양쪽 반은 경첩 축을 중심으로 돌 뿐이고, 등뼈는 축을 따라 밀리기만 하며,
화면은 길이가 늘지 않은 채 휘어 물방울 모양이 됩니다. 그래서 모양은 펼친 자세 하나만 담고, 그 사이의 자세는 fold.json의 표로 셈합니다(js/duo.js).

길이는 m, 원점은 경첩 축의 한가운데, 펼친 화면은 +z를 봅니다. x가 0보다 큰 쪽이 카메라가 있는 반, 작은 쪽이 바깥 화면이 있는 반입니다.
    body   불투명한 부품 전부     back   뒷면 유리(그늘 그림이 있습니다)     lens   비치는 렌즈
    inner  안쪽 화면             outer  바깥 화면
꼭짓점마다 적는 값
    COLOR_0  Star White의 색     _NIGHT  Night Sky의 색 (둘 다 선형)
    _PART    거칠기, 금속성, 그늘, 어느 덩어리인지 (0 카메라 쪽 반, 0.25 바깥 화면 쪽 반, 0.5 등뼈, 0.75 휘는 것)
    _COAT    색마다의 코팅
"""
import io, json, struct, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade

SRC, OUT, FOLD = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
OUT.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(SRC) as z:
    names = z.namelist()
    assert not any(n.startswith('/') or '..' in n for n in names)
    z.extractall(OUT / 'usdz')
IMG = {Path(n).name: OUT / 'usdz' / n for n in names}
FLEX = ('JnJd', 'xdyy', 'UXts')                          # 화면을 덮은 유리, 접히는 자리의 테두리, 안쪽 화면
SPINE, INNER, OUTER = 'MvKP', 'UXts', 'hhgA'
SKIP = {'lJPf', 'XziV', 'tYVf', 'vTcS', 'VNIQ', 'tkSB'}   # 바닥 그림자, 보이지 않는 덮개, 단추 위의 비치는 막

def pose(p, c):
    stage = Usd.Stage.Open(str(OUT / 'usdz' / names[0]))
    for prim in stage.Traverse():
        v = prim.GetVariantSets()
        if 'Pose' in v.GetNames(): v.GetVariantSet('Pose').SetVariantSelection(p); v.GetVariantSet('Color').SetVariantSelection(c)
    return stage, {q.GetName()[:4]: q for q in stage.Traverse() if q.IsA(UsdGeom.Mesh)}
def points(p, cache):
    M = np.array(cache.GetLocalToWorldTransform(p)); a = np.array(UsdGeom.Mesh(p).GetPointsAttr().Get(), 'f8')
    return (np.c_[a, np.ones(len(a))] @ M)[:, :3], M

# ---------- 재질 ----------
def shade(p):
    """값이거나 (그림 이름, 좌표 이름)입니다"""
    out = {}
    for q in Usd.PrimRange(UsdShade.MaterialBindingAPI(p).ComputeBoundMaterial()[0].GetPrim()):
        s = UsdShade.Shader(q)
        if not s or s.GetIdAttr().Get() != 'UsdPreviewSurface': continue
        for i in s.GetInputs():
            if not i.HasConnectedSource(): out[i.GetBaseName()] = i.Get(); continue
            t = UsdShade.Shader(i.GetConnectedSource()[0].GetPrim())
            if t and t.GetInput('file') and t.GetInput('file').Get():
                r = UsdShade.Shader(t.GetInput('st').GetConnectedSource()[0].GetPrim())
                out[i.GetBaseName()] = (Path(t.GetInput('file').Get().path).name, r.GetInput('varname').Get() if r.GetInput('varname') else 'st')
    return out
def level(v, alt):                                        # 그림이면 평균을 냅니다. 결은 너무 고와서 화면에서는 고르게 보입니다
    if v is None: return alt
    return float(np.asarray(Image.open(IMG[v[0]]).convert('L')).mean() / 255) if isinstance(v, tuple) else float(v)
def tint(v):
    if v is None: return np.full(3, .18)
    if not isinstance(v, tuple): return np.array(v, 'f8')
    a = np.asarray(Image.open(IMG[v[0]]).convert('RGB')).astype('f8').reshape(-1, 3) / 255
    return (np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)).mean(0)

closed, C = pose('Closed', 'Star_White'); cache = UsdGeom.XformCache()
SHUT = {k: points(p, cache)[0] for k, p in C.items()}
night, C = pose('Landscape', 'Night_Sky'); NIGHT = {k: shade(p) for k, p in C.items()}
stage, MESH = pose('Landscape', 'Star_White'); cache = UsdGeom.XformCache(); WHITE = {k: shade(p) for k, p in MESH.items()}
OPEN = {k: points(p, cache)[0] for k, p in MESH.items()}

# ---------- 경첩 ----------
move = (SHUT['jJer'] - OPEN['jJer']).mean(0)               # 카메라 쪽 반을 제자리에 두고 견줍니다
AXIS = ((SHUT['qyiw'] - move + OPEN['qyiw']) / 2).mean(0); AXIS[1] = (OPEN['jJer'][:, 1].min() + OPEN['jJer'][:, 1].max()) / 2
print('경첩 축', AXIS.round(4), 'cm')
flat, shut = OPEN[INNER] - AXIS, SHUT[INNER] - move - AXIS
N0 = flat[:, 2].mean()                                     # 화면은 축보다 조금 뒤에 있습니다
o = np.argsort(flat[:, 0]); o = o[(flat[o, 0] > -1e-3) & (flat[o, 0] < .9)]
s = np.round(flat[o, 0], 3); at = np.unique(s)
S0 = float(at[np.argmin(np.abs(at - .728))]); at = at[at <= S0 + 1e-6]
row = np.array([[-shut[o[s == v], 2].mean(), shut[o[s == v], 0].mean()] for v in at])
row[:, 0] -= (row[0, 0]); row[-1, 0] = -N0                 # [옆으로, 앞으로]
STEP, ANG = 48, 60
S = np.linspace(0, S0, STEP + 1)
mid, dirs = (at[1:] + at[:-1]) / 2, np.unwrap(np.arctan2(np.diff(row[:, 1]), np.diff(row[:, 0])))
mid, dirs = np.r_[-mid[::-1], mid, S0], np.r_[-dirs[::-1], dirs, np.pi / 2]
def spline(x, y, q):                                       # 자연 삼차 곡선
    n = len(x); h = np.diff(x); A = np.eye(n); r = np.zeros(n)
    for i in range(1, n - 1): A[i, i - 1:i + 2] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]; r[i] = 6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])
    m = np.linalg.solve(A, r); i = np.clip(np.searchsorted(x, q) - 1, 0, n - 2); a, b = (x[i + 1] - q) / h[i], (q - x[i]) / h[i]
    return a * y[i] + b * y[i + 1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h[i] ** 2 / 6
FINE = np.linspace(0, S0, STEP * 8 + 1); bulge = spline(mid, dirs, FINE) - np.pi / 2 * FINE / S0
def run(f): return np.r_[0, np.cumsum((f[1:] + f[:-1]) / 2)] * (FINE[1] - FINE[0])
def curve(a):
    """a는 한쪽 반이 돈 각도. 길이를 그대로 두고, 양 끝이 반에 이어지도록 부푸는 정도를 찾습니다"""
    end = np.array([S0 * np.cos(a) - N0 * np.sin(a), S0 * np.sin(a) + N0 * np.cos(a)])
    width = lambda b: run(np.cos(a * FINE / S0 + b * bulge))[-1] - end[0]
    lo, hi = 0, 1.6
    if a > 0:
        for _ in range(60): m = (lo + hi) / 2; lo, hi = (m, hi) if width(m) > 0 else (lo, m)
    turn = a * FINE / S0 + (lo if a > 0 else 0) * bulge
    u, f = run(np.cos(turn)), run(np.sin(turn))
    return np.stack([u, f + end[1] - f[-1], turn], 1)[::8], lo
# 등뼈: 양쪽 반의 바닥에 닿지 않는 데까지 다가옵니다
spine = OPEN['MvKP'] - AXIS; D0, D1 = -spine[:, 2].min(), -(SHUT['MvKP'] - move - AXIS)[:, 0].min()
FLOOR = .4235                                             # 축에서 반의 바닥까지
table, back = [], []
for i in range(ANG + 1):
    a = np.pi / 2 * i / ANG; rows, b = curve(a); table.append(rows)
    reach = (np.abs(spine[:, 0]) * np.sin(a) - spine[:, 2] * np.cos(a)).max()   # 제자리에 있을 때 반의 바닥 쪽으로 나온 길이
    slide = max(0, (reach - FLOOR + .008) / max(np.cos(a), 1e-3)) if i < ANG else 0
    back.append(slide)
back = np.array(back); lim = D0 - D1
back = np.maximum(np.minimum(np.maximum.accumulate(back), lim), lim * np.linspace(0, 1, ANG + 1) ** 2 * (3 - 2 * np.linspace(0, 1, ANG + 1)))
got = np.array([np.interp(at, S, table[-1][:, k]) for k in (0, 1)]).T
print('닫힌 화면이 원본과 어긋난 거리', np.abs(got - row).max().round(4), 'cm, 등뼈가 밀리는 거리', lim.round(3), 'cm'); print('등뼈', back[::6].round(3))
FOLD.write_text(json.dumps(dict(about='한쪽 반이 0도에서 90도까지 도는 동안의 화면과 등뼈. 만든 방법은 tools/duo/model.py', half=round(S0 / 100, 7), n=round(N0 / 100, 7), steps=STEP, angles=ANG,
    spine=[int(round(v * 1e5)) for v in back], curve=[int(round(v)) for r in table for q in r for v in (q[0] * 1e5, q[1] * 1e5, q[2] * 1e4)]), ensure_ascii=False, separators=(',', ':')))

# ---------- 꼭짓점 ----------
def corner(api, name, fvi):
    p = api.GetPrimvar(name)
    if not p or not p.HasAuthoredValue(): return None
    v = np.array(p.Get(), 'f8')
    if p.IsIndexed(): v = v[np.array(p.GetIndices())]
    return v if p.GetInterpolation() == 'faceVarying' else v[fvi]
def sample(name, uv):
    g = np.asarray(Image.open(IMG[name]).convert('L')).astype('f8') / 255; h, w = g.shape
    return g[np.clip(((1 - uv[:, 1]) * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)]
def read(k, p):
    if k in SKIP: return None
    m = UsdGeom.Mesh(p); w, n = WHITE[k], NIGHT[k]
    fc, fvi = np.array(m.GetFaceVertexCountsAttr().Get()), np.array(m.GetFaceVertexIndicesAttr().Get())
    M = np.array(cache.GetLocalToWorldTransform(p)); P = (OPEN[k] - AXIS)[fvi]
    first = np.r_[0, np.cumsum(fc)[:-1]]
    T = np.concatenate([np.stack([first[fc > j + 1], first[fc > j + 1] + j, first[fc > j + 1] + j + 1], 1) for j in range(1, fc.max() - 1)]).reshape(-1)
    if m.GetOrientationAttr().Get() == 'leftHanded': T = T.reshape(-1, 3)[:, ::-1].reshape(-1)
    api = UsdGeom.PrimvarsAPI(p); N = corner(api, 'normals', fvi)
    if N is None: N = np.array(m.GetNormalsAttr().Get(), 'f8'); N = N if len(N) == len(fvi) else N[fvi]
    P, N = P[T], (N @ np.linalg.inv(M[:3, :3]).T)[T]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    uv = {q: v[T] for q in ('st', 'st1') if (v := corner(api, q, fvi)) is not None}
    size = len(P); ao = np.ones(size); U = np.zeros((size, 2))
    opacity = level(w.get('opacity'), 1)
    node = 'inner' if k == INNER else 'outer' if k == OUTER else 'back' if k == 'tLts' else 'lens' if opacity < .5 else 'body'
    if isinstance(w.get('occlusion'), tuple) and node in ('body', 'back'):
        name, st = w['occlusion']; at = uv[st]
        if node == 'back': U = np.stack([at[:, 0], 1 - at[:, 1]], 1)
        elif min(Image.open(IMG[name]).size) > 1: ao = np.maximum(sample(name, at), .06)
    if node in ('inner', 'outer'):                        # 화면 그림의 왼쪽 위가 (0, 0)입니다. 바깥 화면은 뒤에서 봅니다
        lo, hi = P.min(0), P.max(0); U = (P[:, :2] - lo[:2]) / (hi - lo)[:2]; U[:, 1] = 1 - U[:, 1]
        if node == 'outer': U[:, 0] = 1 - U[:, 0]
        print(node, '화면', (hi - lo)[:2].round(3), 'cm')
    kind = .5 if k == SPINE else .75 if k in FLEX else .25 if P[:, 0].mean() < 0 else 0
    white, dark = tint(w.get('diffuseColor')), tint(n.get('diffuseColor'))
    if node == 'back': white, dark = np.array((.8, .784, .752)), np.array((.0095, .017, .026))      # 흰 유리는 조금 낮춰야 그늘과 사과가 보입니다
    rough, metal, coat = level(w.get('roughness'), .5), level(w.get('metallic'), 0), (level(w.get('clearcoat'), 0), level(n.get('clearcoat'), 0))
    if node == 'lens': rough, metal = .04, 0
    if k == 'tnxs': rough, metal = .22, .85                # 뒷면의 사과
    if k in ('fapS', 'UPeN', 'MnPS'): white = white * .8
    return dict(node=node, name=k, P=P, N=N, U=U, C=np.tile(white, (size, 1)), D=np.tile(dark, (size, 1)), O=np.tile(coat, (size, 1)),
                X=np.stack([np.full(size, max(rough, .04)), np.full(size, metal), ao, np.full(size, kind)], 1))
PARTS = [r for r in (read(k, p) for k, p in MESH.items()) if r]

j = dict(asset=dict(version='2.0', generator='madapple'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[],
         materials=[dict(name='duo'), dict(name='back')], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=0)))], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)])
data = bytearray()
def view(b, target=None):
    data.extend(b'\0' * (-len(data) % 4)); v = dict(buffer=0, byteOffset=len(data), byteLength=len(b))
    if target: v['target'] = target
    data.extend(b); j['bufferViews'].append(v); return len(j['bufferViews']) - 1
def acc(a, kind, target=34962, box=False):
    a = np.ascontiguousarray(a); d = dict(bufferView=view(a.tobytes(), target), componentType=5126 if a.dtype == 'f4' else 5125, count=len(a), type=kind)
    if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    j['accessors'].append(d); return len(j['accessors']) - 1
b = io.BytesIO(); Image.open(IMG[WHITE['tLts']['occlusion'][0]]).convert('L').convert('RGB').save(b, 'WEBP', quality=88, method=6)
j['images'].append(dict(mimeType='image/webp', bufferView=view(b.getvalue()))); j['materials'][1]['occlusionTexture'] = dict(index=0)
for node in ('body', 'back', 'lens', 'inner', 'outer'):
    parts = [m for m in PARTS if m['node'] == node]
    P, N, U, C, D, O, X = (np.concatenate([m[k] for m in parts]) for k in 'PNUCDOX')
    key = np.concatenate([np.round(P * 1e4), np.round(N * 1000), np.round(U * 8192), np.round(C * 2000), np.round(X * 255)], 1).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3)
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
    P, N, U, C, D, O, X = (a[first].astype('f4') for a in (P / 100, N, U, C, D, O, X))
    at = dict(POSITION=acc(P, 'VEC3', box=True), NORMAL=acc(N, 'VEC3'), COLOR_0=acc(C, 'VEC3'), _NIGHT=acc(D, 'VEC3'), _PART=acc(X, 'VEC4'), _COAT=acc(O, 'VEC2'))
    if node in ('inner', 'outer', 'back'): at['TEXCOORD_0'] = acc(U, 'VEC2')
    j['meshes'].append(dict(name=node, primitives=[dict(attributes=at, indices=acc(I.astype('u4'), 'SCALAR', 34963), material=int(node == 'back'))]))
    j['nodes'].append(dict(name=node, mesh=len(j['meshes']) - 1)); j['scenes'][0]['nodes'].append(len(j['nodes']) - 1)
    print(f'{node:6s} {len(I)//3:6d}면 {len(P):6d}점 {(P.min(0)*1000).round(2)} {(P.max(0)*1000).round(2)} mm')
j['buffers'] = [dict(byteLength=len(data))]; j['extensionsUsed'] = ['EXT_texture_webp']
js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data.extend(b'\0' * (-len(data) % 4))
(OUT / 'raw.glb').write_bytes(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
