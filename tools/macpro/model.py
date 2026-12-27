"""케이스를 벗긴 Mac Pro를 부품 묶음으로 나눕니다.

    python model.py shape 벗긴.usdz 나올폴더      세모를 풀어 묶음마다 파일 하나로, 색 그림은 한 장(parts.webp)으로 모읍니다
    python model.py shade 줄인폴더 구운폴더       꼭짓점마다 그늘을 두 번 잽니다: 제자리에 있을 때와 묶음이 저마다 떨어져 있을 때

차례는 make.sh에 있습니다. 좌표는 첫 페이지의 Mac Pro(tools/home/family.py)와 같게, 앞이 +z이고 바닥이 y = 0이며 단위는 미터입니다.
"""
import io, json, os, sys, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent.parent / 'home'))
os.environ['PXR_USDC_EMIT_DEPRECATION_WARNINGS'] = '0'

CELL, WIDE, TALL = 512, 4, 3                                # 색 그림의 칸
DIFFUSE = ['mlb_Color_1003', 'mlb_Color_1004', 'mlb_Color_1002', 'DIMM_BaseColor_256', '1001_baseColor', 'IO_USB_lambert_baseColor', 'ioCardBoard_lambert_baseColor', 'internalCaseOff_Color_1005', 'internalCaseOff_Color_1006', 'internalCaseOff_Color_1007', 'Plug_Albedo']


def group(name, lo, hi, mat):
    """원본의 좌표(cm, 앞이 +x, 메모리 쪽이 +z)로 어느 묶음인지 고릅니다"""
    c = (lo + hi) / 2
    if name in ('AOFLA', 'EzmlK', 'UjtuX', 'CezIE', 'iIVoH', 'OdCWH', 'MUqvY') or lo[1] > 41.5 and hi[1] > 42.2 or hi[1] < .5 or name in ('JIhdV', 'eHVGQ', 'VbSyl', 'FtYmq', 'KpTNR', 'UywqI', 'LREyp', 'OSxbo', 'tobgq'): return 'frame'
    if mat == 'RcKAb': return None                          # 그늘을 그려 둔 판
    if name in ('eCDxH', 'SYTPG', 'TvQqO'): return 'fan' + str(['eCDxH', 'SYTPG', 'TvQqO'].index(name))
    if name == 'Gudbp': return 'blower'
    if c[2] > 5 and -1.4 < c[0] < 16.2 and 21.4 < c[1] < 40.5 and lo[2] > 5.2:
        half = 'a' if c[1] > 33.7 else 'b'
        if name in ('hcYOT', 'WvIvm') or mat == 'gvztD' and hi[0] - lo[0] < 3: return 'cover-' + half
        if name in ('GpAiT', 'qgkVP'): return 'middle'
        if mat in ('Adcps',): return f'dimm-{half}'
        return 'board'
    if name in ('SAPje', 'rnYiC', 'Xgqiy', 'VBfcv', 'HWKfj', 'bzacd'): return 'blower-box'
    if name in ('uFdBQ', 'gends'): return 'middle'
    if name == 'HzXrX': return 'shell'
    if name in ('puQRS', 'stNTr', 'sPqKm', 'KwtiL', 'cMIlE'): return 'fans'
    if lo[1] > 40.6: return 'frame'
    if name == 'QWWZP': return 'card-a'
    if c[2] < 4.95:
        if lo[0] > 11.05 or name == 'WjKGW': return 'fans'
        if lo[0] < -20.02 and hi[0] < -17.5 and not (4.9 < c[1] < 14 and hi[0] - lo[0] > 1.6): return 'rear'
        if lo[0] > -1.6 and c[1] > 27: return 'cooler'
        if hi[1] < 5.7: return 'power'
        if 4.6 < c[1] < 14.2 and hi[2] < 5.7 and hi[0] - lo[0] < 34: return 'card-a'
        if 20.8 < c[1] < 23.6: return 'card-b'
        if c[0] < -4 and 24 < c[1] < 30 and c[2] < 4.4: return 'io'
    if hi[0] < -20 and c[0] < -20: return 'rear'
    return 'board'


def shape(src, out):
    from pxr import Usd, UsdGeom, UsdShade
    out.mkdir(parents=True, exist_ok=True); Z = zipfile.ZipFile(src); where = {Path(n).name: n for n in Z.namelist()}
    pic = lambda n, mode: Image.open(io.BytesIO(Z.read(where[n]))).convert(mode)
    stage = Usd.Stage.Open(str(src)); cache = UsdGeom.XformCache(); looks, solids, soup = {}, {}, {}

    def look(mat):
        if mat.GetName() in looks: return looks[mat.GetName()]
        q = {}
        for p in Usd.PrimRange(mat):
            s = UsdShade.Shader(p)
            if not s or s.GetIdAttr().Get() != 'UsdPreviewSurface': continue
            for i in s.GetInputs():
                t = UsdShade.Shader(i.GetConnectedSource()[0].GetPrim()) if i.HasConnectedSource() else None
                q[i.GetBaseName()] = Path(t.GetInput('file').Get().path).name if t and t.GetInput('file') else i.Get()
        for k in ('metallic', 'roughness'):
            v = q.get(k); q[k] = np.asarray(pic(v, 'L')).astype('f4') / 255 if isinstance(v, str) else float(v if v is not None else .5)
        d = q.get('diffuseColor')
        if isinstance(d, str) and Path(d).stem in DIFFUSE: q['cell'] = DIFFUSE.index(Path(d).stem)
        else:                                               # 한 가지 색은 마지막 칸의 작은 네모로
            if isinstance(d, str): a = np.asarray(pic(d, 'RGB')).reshape(-1, 3) / 255; d = np.median(a, 0)
            else: v = np.array(d); d = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
            q['solid'] = solids.setdefault(tuple(np.round(np.array(d) * 255).astype(int).tolist()), len(solids))
        looks[mat.GetName()] = q; return q

    for prim in stage.Traverse():
        if not prim.IsA(UsdGeom.Mesh) or UsdGeom.Imageable(prim).ComputeVisibility() == 'invisible': continue
        m = UsdGeom.Mesh(prim); raw = np.array(m.GetPointsAttr().Get(), 'f8')
        if not len(raw): continue
        W = np.array(cache.GetLocalToWorldTransform(prim)); P = (np.c_[raw, np.ones(len(raw))] @ W)[:, :3]; name = prim.GetName()[:5]
        fc, fvi = np.array(m.GetFaceVertexCountsAttr().Get()), np.array(m.GetFaceVertexIndicesAttr().Get()); first = np.r_[0, np.cumsum(fc)[:-1]]
        T, F = [], []
        for j in range(1, fc.max() - 1): r = np.where(fc > j + 1)[0]; T.append(np.stack([first[r], first[r] + j, first[r] + j + 1], 1)); F.append(r)
        T, F = np.concatenate(T), np.concatenate(F)
        if (m.GetOrientationAttr().Get() == 'leftHanded') != (np.linalg.det(W[:3, :3]) < 0): T = T[:, ::-1]
        api = UsdGeom.PrimvarsAPI(prim)

        def corner(k):
            p = api.GetPrimvar(k)
            if not p or not p.HasAuthoredValue(): return None
            v = np.array(p.Get(), 'f8'); v = v[np.array(p.GetIndices())] if p.IsIndexed() else v
            return v if len(v) == len(fvi) else v[fvi] if len(v) > fvi.max() else np.repeat(v[:1], len(fvi), 0)
        N = corner('normals')
        if N is None and m.GetNormalsAttr().Get(): N = np.array(m.GetNormalsAttr().Get(), 'f8'); N = N if len(N) == len(fvi) else N[fvi]
        pts = P[fvi][T]; face = np.cross(pts[:, 1] - pts[:, 0], pts[:, 2] - pts[:, 0]); size = np.linalg.norm(face, axis=1)
        N = np.repeat(face[:, None], 3, 1) if N is None else (N @ np.linalg.inv(W[:3, :3]).T)[T]; N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-9)
        uv = corner('st'); uv = np.zeros((len(fvi), 2)) if uv is None else uv; uv = uv[T]
        whole = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0]; which = np.full(len(fc), -1); mats = [whole.GetPrim()] if whole else []
        if whole: which[:] = 0
        for s in UsdGeom.Subset.GetAllGeomSubsets(UsdGeom.Imageable(prim)): b = UsdShade.MaterialBindingAPI(s.GetPrim()).ComputeBoundMaterial()[0]; which[np.array(s.GetIndicesAttr().Get())] = len(mats); mats.append(b.GetPrim())
        for i, mat in enumerate(mats):
            r = (which[F] == i) & (size > 1e-9)
            if not r.any(): continue
            g = group(name, P.min(0), P.max(0), mat.GetName()[:5])
            if not g: continue
            q = look(mat); u = uv[r]; t = u - np.floor(u.mean(1, keepdims=True))
            at = lambda v: v[np.clip((1 - t[..., 1]) * v.shape[0], 0, v.shape[0] - 1).astype(int), np.clip(t[..., 0] * v.shape[1], 0, v.shape[1] - 1).astype(int)] if isinstance(v, np.ndarray) else np.full(t.shape[:2], v)
            feel = np.stack([at(q['roughness']), at(q['metallic'])], -1)
            if 'cell' in q: c = q['cell']; u = (np.clip(t, .004, .996) * [1, -1] + [c % WIDE, c // WIDE + 1]) / [WIDE, TALL]
            else: k = q['solid']; u = np.broadcast_to([(WIDE - 1 + (k % 8 + .5) / 8) / WIDE, (TALL - 1 + (k // 8 + .5) / 8) / TALL], u.shape)
            p, n = pts[r], N[r]; f = face[r]; flip = (f * n.mean(1)).sum(1) < 0        # 면의 앞뒤를 방향에 맞춥니다
            p, n, u, feel = (np.where(flip[:, None, None], v[:, ::-1], v) for v in (p, n, u, feel))
            soup.setdefault(g, []).append(np.concatenate([p, n, u, feel], -1))
    book = {}
    every = {g: np.concatenate(v) for g, v in soup.items()}; tubes = every['frame']; turn = lambda v: np.stack([-v[..., 2], v[..., 1], v[..., 0]], -1)
    down = min(v[..., 1].min() for v in every.values()); mid = turn(tubes[..., :3]); mid = (mid.min((0, 1)) + mid.max((0, 1))) / 2
    for g, v in sorted(every.items()):
        v[..., :3] = (turn(v[..., :3]) - [mid[0], down, mid[2]]) / 100; v[..., 3:6] = turn(v[..., 3:6]); a = v.reshape(-1, 10)
        key = np.concatenate([np.round(a[:, :3] * 1e6), np.round(a[:, 3:6] * 60), np.round(a[:, 6:8] * 4096), np.round(a[:, 8:] * 24)], 1).astype(np.int64)
        _, at, ix = np.unique(key, axis=0, return_index=True, return_inverse=True); ix = ix.reshape(-1, 3); ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 2] != ix[:, 0])]
        a[at].astype('<f4').tofile(out / f'{g}.v'); ix.astype('<u4').tofile(out / f'{g}.i'); book[g] = dict(verts=len(at), tris=len(ix)); print(g.ljust(12), len(ix), a[:, :3].min(0).round(3), a[:, :3].max(0).round(3))
    print(sum(b['tris'] for b in book.values()), 'tris', len(solids), 'colours')
    im = Image.new('RGB', (CELL * WIDE, CELL * TALL))
    for i, n in enumerate(DIFFUSE): im.paste(pic(n + '.jpg', 'RGB').resize((CELL, CELL), Image.LANCZOS), (i % WIDE * CELL, i // WIDE * CELL))
    for c, k in solids.items(): x = (WIDE - 1) * CELL + k % 8 * 64; y = (TALL - 1) * CELL + k // 8 * 64; im.paste(c, (x, y, x + 64, y + 64))
    im.save(out / 'parts.webp', quality=86, method=6); (out / 'book.json').write_text(json.dumps(book))


def shade(src, out):
    from rt import Rays, hemi
    out.mkdir(parents=True, exist_ok=True); book = json.loads((src / 'book.json').read_text()); FAR, RAYS, LONG = .045, 32, .03; parts = {}
    for g, b in book.items():
        v = np.fromfile(src / f'{g}.v', '<f4').reshape(-1, 10).astype('f8'); ix = np.fromfile(src / f'{g}.i', '<u4').reshape(-1, 3).astype(int)
        for _ in range(5):                                  # 넓은 면은 그늘이 뭉개지지 않게 잘게 나눕니다. 변의 길이만 보고 나누므로 이웃한 면과 어긋나지 않습니다
            e = np.stack([ix, np.roll(ix, -1, 1)], -1); long = np.linalg.norm(v[e[..., 0], :3] - v[e[..., 1], :3], axis=-1) > LONG
            if not long.any(): break
            pair, inv = np.unique(np.sort(e[long], -1), axis=0, return_inverse=True); m = np.full(ix.shape, -1); m[long] = len(v) + inv.ravel(); w = v[pair].mean(1); w[:, 3:6] /= np.maximum(np.linalg.norm(w[:, 3:6], axis=1, keepdims=True), 1e-9); v = np.concatenate([v, w])
            n = long.sum(1); T = [ix[n == 0]]
            for k in (1, 2):
                for j in range(3):
                    r = (n == k) & (long[:, j] if k == 1 else ~long[:, j]); a, b_, c = (ix[r][:, (j + i) % 3] for i in range(3)); x, y, z = (m[r][:, (j + i) % 3] for i in range(3)); S = lambda *q: np.stack(q, 1)
                    T += [S(a, x, c), S(x, b_, c)] if k == 1 else [S(a, b_, y), S(a, y, z), S(z, y, c)]
            r = n == 3; a, x = ix[r], m[r]; T += [np.stack([a[:, i], x[:, i], x[:, i - 1]], 1) for i in range(3)] + [x]; ix = np.concatenate(T)
        parts[g] = v, ix
    tri = lambda g: parts[g][0][parts[g][1], :3]; whole = np.concatenate([tri(g) for g in parts])

    def bake(g):
        v, ix = parts[g]; rng = np.random.default_rng(4); p = v[ix, :3]; c = p.mean(1, keepdims=True); d = c - p; L = np.linalg.norm(d, axis=-1, keepdims=True); f = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); area = np.linalg.norm(f, axis=1); f /= np.maximum(area[:, None], 1e-15)
        O = (p + d * np.minimum(.45, .003 / np.maximum(L, 1e-9)) + f[:, None] * 2e-4).reshape(-1, 3); n = np.repeat(f, 3, 0); got = []
        for R in (Rays(whole), Rays(tri(g))):
            sky, out_ = np.empty(len(O)), np.empty(len(O), bool)
            for i in range(0, len(O), 40000):
                q = O[i:i + 40000]; far = R.cast(np.repeat(q, RAYS, 0), hemi(n[i:i + 40000], RAYS, rng).reshape(-1, 3), far=9., hops=1)[3].reshape(-1, RAYS)
                sky[i:i + 40000] = 1 - (np.clip(1 - far / FAR, 0, 1) ** .5).mean(1); out_[i:i + 40000] = (far > 8).any(1)
            s, w = np.zeros(len(v)), np.zeros(len(v)); np.add.at(s, ix.ravel(), sky * np.repeat(area, 3)); np.add.at(w, ix.ravel(), np.repeat(area, 3)); got.append(s / np.maximum(w, 1e-15))
        ix = ix[out_.reshape(-1, 3).any(1)]                 # 떨어뜨려 놓아도 보이지 않는 속은 버립니다
        np.concatenate([v, np.stack(got, 1)], 1).astype('<f4').tofile(out / f'{g}.v'); ix.astype('<u4').tofile(out / f'{g}.i'); return g, dict(verts=len(v), tris=len(ix)), got[0].mean().round(2), got[1].mean().round(2)
    from multiprocessing.pool import ThreadPool
    for g, b, *say in ThreadPool(4).imap_unordered(bake, sorted(parts, key=lambda g: -len(parts[g][1]))): book[g] = b; print(g.ljust(12), b['tris'], *say, flush=True)
    (out / 'book.json').write_text(json.dumps(book)); (out / 'parts.webp').write_bytes((src / 'parts.webp').read_bytes())


{'shape': shape, 'shade': shade}[sys.argv[1]](Path(sys.argv[2]), Path(sys.argv[3]))
