"""Apple의 AR 모델에서 헤드폰을 꺼내, 부품마다 재질 번호를 달고 그늘 그림을 한 장으로 모읍니다.

    pip install usd-core numpy pillow opencv-python-headless
    unzip airpods-max-midnight-variant.usdz -d 모델
    python -I model.py 모델/CyGaPblxGmYbWIX.usdc 작업폴더 ../../assets/airpods-max
    MODULES=node_modules가-있는-폴더 node pack.mjs 작업폴더 ../../assets/airpods-max

모델은 apple.com/kr/airpods-max 의 'AR로 보기'에서 받은 것입니다. 단위는 cm, 오른쪽 이어컵이 +x, 쓴 사람은 -z를 봅니다.
"""
import json, struct, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade

SRC, WORK, OUT = map(Path, sys.argv[1:4])
WORK.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
stage = Usd.Stage.Open(str(SRC))
PART = {  # 재질의 앞 아홉 글자 → 번호. js/max.js의 표와 같은 차례입니다
    'BPoNElTvm': 0, 'iSJcrUuyf': 0, 'pPLprURzH': 0, 'saZsfcSbf': 0,      # 알루미늄
    'XWYgKXxgk': 1, 'aCiBkYeAp': 2, 'cErDhBgwQ': 3, 'WmhbFROOf': 3,      # 안쪽 알루미늄, 헤드밴드의 테, 스테인리스 스틸
    'lkSRpgYMS': 4, 'dhLYyBjaW': 5, 'dDkNnJIJz': 5, 'ibZhCEdFc': 6, 'QcaRyeCfK': 6,   # 쿠션, 드라이버를 덮은 천, 검은 틈
    'FzURjECfw': 7, 'eEvAxSGcl': 8, 'DwiNqKjXg': 9, 'RfbeLtaEH': 10,     # 마이크 망, 크라운의 윗면, 단자
    'ijTSSxepA': 11, 'aRFaVNbsK': 11, 'MdUpLHGVo': 11, 'IhlnclkIu': 11, 'FIFCwbJYt': 12, 'ZpfebegBz': 13,   # 플라스틱, 그물의 바깥쪽과 안쪽
}
SHADE = {  # 재질 → 그늘 그림, 모은 그림에서의 자리 (x, y, 크기)
    'iSJcrUuyf': ('VaaeFtfAoRtWXyY', 0, 0, 1024), 'BPoNElTvm': ('NgmRFNyNMWxFlum', 1024, 0, 1024),
    'aCiBkYeAp': ('dDTcxtihTQcMRoV', 0, 1024, 512), 'cErDhBgwQ': ('KClGNxioAZrduAd', 512, 1024, 512), 'WmhbFROOf': ('UMOoosyOBRAQUZp', 1024, 1024, 512), 'XWYgKXxgk': ('tYlibixelodyrzo', 1536, 1024, 512),
    'dhLYyBjaW': ('aNuVTETNqDUmcEz', 0, 1536, 512), 'dDkNnJIJz': ('nlXriLEZxzKrLWh', 512, 1536, 512),
    'lkSRpgYMS': ('psatDYfzoMswfYZ', 1024, 1536, 256), 'FzURjECfw': ('klxKbzFINPeohNf', 1280, 1536, 256), 'pPLprURzH': ('tKqankvLwtmXdaB', 1024, 1792, 256), 'saZsfcSbf': ('tKqankvLwtmXdaB', 1024, 1792, 256),
    'DwiNqKjXg': ('QCXGbDYyKKCRJdL', 1280, 1792, 256), 'RfbeLtaEH': ('QCXGbDYyKKCRJdL', 1280, 1792, 256), 'ijTSSxepA': ('QCXGbDYyKKCRJdL', 1280, 1792, 256),
}
WHITE, BLACK, S = (1600, 1600), (1900, 1600), 2048      # 그늘 그림이 없는 부품이 가리키는 자리
MOVES = {'PemCRsuZUJpnIcO': 'button', 'UjmCGSvmRaaziJL': 'crown', 'DVjSrgsTKtkWIts': 'crown'}
GROUP = {'ndgdVKzgBlYYViB': 'left', 'KDVOMoCSCoSRpLc': 'right', 'BGmfVdNwznsGbTH': 'band', 'BwfbkgxUZYLbpjD': 'net'}
pics = {p.stem: p for p in SRC.parent.rglob('*') if p.suffix in ('.jpg', '.png')}
grey = lambda n, k: np.asarray(Image.open(pics[n]).convert('L').resize((k, k), Image.LANCZOS)).astype('f4') / 255
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

cache = UsdGeom.XformCache()
bags, used, spots = {}, {}, {}
for prim in stage.Traverse():
    if not prim.IsA(UsdGeom.Mesh): continue
    mesh, var = UsdGeom.Mesh(prim), UsdGeom.PrimvarsAPI(prim)
    mat = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()[0].GetPrim().GetName()[:9]
    M = np.array(cache.GetLocalToWorldTransform(prim))
    P = np.array(mesh.GetPointsAttr().Get(), 'f8') @ M[:3, :3] + M[3, :3]
    N = unit(np.array(var.GetPrimvar('normals').ComputeFlattened(), 'f8') @ np.linalg.inv(M[:3, :3]).T)
    uv = np.array(var.GetPrimvar('st').ComputeFlattened(), 'f8')
    st1 = var.GetPrimvar('st1')
    uv1 = np.array(st1.ComputeFlattened(), 'f8') if st1 and st1.HasValue() else None
    idx, cnt = np.array(mesh.GetFaceVertexIndicesAttr().Get()), np.array(mesh.GetFaceVertexCountsAttr().Get())
    # 다각형을 부채꼴로 나눠 세모로
    first = np.r_[0, np.cumsum(cnt)[:-1]]
    tri = np.array([(f, f + k, f + k + 1) for f, c in zip(first, cnt) for k in range(1, c - 1)]).reshape(-1)
    pos, nor, tex = P[idx][tri], N[tri], uv[tri]
    face = np.cross(pos[1::3] - pos[::3], pos[2::3] - pos[::3])
    if (np.einsum('ij,ij->i', face, nor[::3] + nor[1::3] + nor[2::3]) < 0).mean() > .5: order = np.arange(len(pos)).reshape(-1, 3)[:, ::-1].reshape(-1); pos, nor, tex, tri = pos[order], nor[order], tex[order], tri[order]
    if PART[mat] in (4, 12, 13): tex = (tex - np.floor(tex.min(0))) / 16      # 1을 넘지 않아야 눌러 담을 수 있습니다. 셰이더에서 16을 곱합니다
    else: tex = np.zeros_like(tex)
    if mat in SHADE and uv1 is not None:
        _, x, y, k = SHADE[mat]; q = np.clip(uv1[tri], 0, 1); q = np.c_[q[:, 0], 1 - q[:, 1]]
        used.setdefault((x, y, k), []).append(q)
        aim = (np.r_[x, y] + 1 + q * (k - 2)) / S
    else: aim = np.tile(np.array(BLACK if PART[mat] == 6 else WHITE) / S, (len(tri), 1))
    name = prim.GetName(); up = prim; where = MOVES.get(name)
    while not where: up = up.GetParent(); where = GROUP.get(up.GetName())
    if mat == 'FzURjECfw': spots[name] = P.mean(0).round(3).tolist()
    tone = np.tile([PART[mat], 0, 0, 255], (len(tri), 1)).astype('u1')
    bags.setdefault(where, []).append((pos, nor, tex, aim, tone))

# ---------- 그늘 ----------
atlas = np.full((S, S), 1., 'f4'); atlas[1536:1700, 1750:2048] = 0
for (x, y, k), uvs in used.items():
    name = next(v[0] for v in SHADE.values() if v[1:] == (x, y, k)); a = grey(name, k)
    if name in ('aNuVTETNqDUmcEz', 'nlXriLEZxzKrLWh'):      # 천에 짜 넣은 L과 R. 색 그림에만 있어 그늘에 곱해 둡니다
        ink = grey({'aNuVTETNqDUmcEz': 'aihfsZEfGGGlgRD', 'nlXriLEZxzKrLWh': 'ELKgRCjxgwjRrgP'}[name], k); a = np.clip(a * (ink / np.percentile(ink, 60)) ** 1.3, 0, 1)
    full = np.zeros((k, k), 'u1')
    for q in uvs: cv2.fillPoly(full, list(np.round(q.reshape(-1, 3, 2) * k * 16).astype('i4')), 255, shift=4)
    full = cv2.erode(full, np.ones((3, 3), 'u1'))
    # 부품 바깥의 빈 곳을 가까운 값으로 채웁니다. 멀리서 작게 볼 때 검은 테두리가 번지지 않습니다
    if name != 'klxKbzFINPeohNf':
        _, near = cv2.distanceTransformWithLabels(255 - full, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        yy, xx = np.nonzero(full); at = np.zeros(near.max() + 1, 'i8'); at[near[yy, xx]] = np.arange(len(yy)); a = np.where(full > 0, a, a[yy, xx][at[near]])
    atlas[y:y + k, x:x + k] = a
Image.fromarray((atlas * 255).astype('u1')).convert('RGB').save(OUT / 'shade.webp', quality=78, method=6)

# ---------- 천의 짜임 ----------
def weave(colour, normal, size, alpha=False):
    n = np.asarray(Image.open(pics[normal]).convert('RGB')); c = np.asarray(Image.open(pics[colour]).convert('RGBA')).astype('f4') / 255
    lum = np.where(c[..., :3] <= .04045, c[..., :3] / 12.92, ((c[..., :3] + .055) / 1.055) ** 2.4).mean(-1); hole = c[..., 3] < .5
    lo, hi = np.percentile(lum[~hole], (4, 97)); p = np.clip((lum - lo) / (hi - lo), 0, 1) ** .5; p[hole] = 0
    out = np.dstack([n[..., 0], n[..., 1], (p * 255).astype('u1')] + ([((~hole) * 255).astype('u1')] if alpha else []))
    return Image.fromarray(out)
weave('VHYNcmxNLGrODTa', 'MRIjjyrRCDBlUgv', 512).save(OUT / 'knit.webp', quality=93, method=6, use_sharp_yuv=True)
for name, c, n in (('net', 'HffjQGnJnGQTPgo', 'LNsSFBrFHmUVDUg'), ('net-in', 'TYeZrsAcQBGYGQu', 'lkefTMbMEMpVVAg')): weave(c, n, 256, True).save(OUT / f'{name}.webp', quality=93, method=6, use_sharp_yuv=True)

# ---------- 모델 ----------
doc = dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[], materials=[dict(name='max')]); blob = bytearray()
def put(a, kind, comp, target, **k):
    while len(blob) % 4: blob.append(0)
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob.extend(a.tobytes())
    doc['accessors'].append(dict(bufferView=len(doc['bufferViews']) - 1, componentType=comp, count=len(a), type=kind, **k)); return len(doc['accessors']) - 1
for name, bag in bags.items():
    pos, nor, tex, aim, tone = (np.concatenate(v) for v in zip(*bag))
    key = np.c_[np.round(pos * 5e3), np.round(nor * 400), np.round(tex * 6e4), np.round(aim * 2e4), tone[:, 0]].astype('i8')
    _, one, idx = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = idx.reshape(-1, 3)
    idx = idx[(idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 2] != idx[:, 0])]
    p = pos[one].astype('<f4')
    at = dict(POSITION=put(p, 'VEC3', 5126, 34962, min=p.min(0).tolist(), max=p.max(0).tolist()), NORMAL=put(unit(nor[one]).astype('<f4'), 'VEC3', 5126, 34962), TEXCOORD_1=put(aim[one].astype('<f4'), 'VEC2', 5126, 34962), COLOR_0=put(tone[one], 'VEC4', 5121, 34962, normalized=True))
    if tex.any(): at['TEXCOORD_0'] = put(tex[one].astype('<f4'), 'VEC2', 5126, 34962)
    else: at['TEXCOORD_0'] = put(np.zeros((len(one), 2), '<f4'), 'VEC2', 5126, 34962)
    doc['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=put(idx.reshape(-1).astype('<u4'), 'SCALAR', 5125, 34963), material=0)]))
    doc['nodes'].append(dict(name=name, mesh=len(doc['meshes']) - 1)); doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    print(name, '세모', len(idx), '점', len(one), p.min(0).round(2), p.max(0).round(2))
while len(blob) % 4: blob.append(0)
doc['buffers'] = [dict(byteLength=len(blob))]
text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
(WORK / 'max-raw.glb').write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))

# 움직이는 부품의 방향과 마이크의 자리. js/max.js에 옮겨 적습니다
for name in ('button', 'crown'):
    pos, nor, *_ = (np.concatenate(v) for v in zip(*bags[name])); c = (pos.min(0) + pos.max(0)) / 2
    area = np.cross(pos[1::3] - pos[::3], pos[2::3] - pos[::3]); far = unit(area.sum(0)[None])[0]
    print(name, '한가운데', c.round(3), '바깥쪽', far.round(4))
print('마이크', spots)
for f in ('shade', 'knit', 'net', 'net-in'): print(f, (OUT / f'{f}.webp').stat().st_size // 1024, 'KB')
