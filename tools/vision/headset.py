"""Vision Pro 듀얼 니트 밴드의 USDZ에서 가까이 볼 부분을 실측 단위(m)로 묶는다.

pip install usd-core numpy pillow
python tools/home/extract.py avp.usdz avp
python tools/vision/headset.py avp.usdz avp.glb
node tools/airpods/pack.mjs avp.glb assets/vision/headset.glb

입력 파일 옆에 extract.py로 만든 같은 이름의 npz와 json이 있어야 한다.
"""
from pathlib import Path
import io, json, struct, sys, zipfile
import numpy as np
from PIL import Image

src = Path(sys.argv[1])
materials = json.loads(src.with_suffix('.json').read_text())['mats']
z = np.load(src.with_suffix('.npz'))
P, N, A, U, M, K = (z[k] for k in 'PNAUMK')
pics = zipfile.ZipFile(src)
paths = {Path(f).name: f for f in pics.namelist()}
data = bytearray()
g = dict(asset={'version': '2.0'}, scene=0, scenes=[{'nodes': []}], nodes=[], meshes=[],
         bufferViews=[], accessors=[], materials=[], images=[], textures=[])


def view(buf):
    data.extend(bytes(-len(data) % 4))
    g['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(buf)))
    data.extend(buf)
    return len(g['bufferViews']) - 1


def acc(values, dtype, mode, norm=False):
    a = values.astype(dtype)
    row = dict(bufferView=view(a.tobytes()), componentType={'f':5126, 'B':5121, 'I':5125}[dtype],
               count=len(a), type=mode)
    if norm:
        row['normalized'] = True
    if mode == 'VEC3' and dtype == 'f':
        row.update(min=a.min(axis=0).tolist(), max=a.max(axis=0).tolist())
    g['accessors'].append(row)
    return len(g['accessors']) - 1


tiles = {}
def tile(desc, alpha=None):
    name = desc['file']
    if name not in tiles:
        img = Image.open(io.BytesIO(pics.read(paths[name]))).convert('RGB')
        img.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
        if alpha:
            mask = Image.open(io.BytesIO(pics.read(paths[alpha['file']]))).convert('L')
            img.putalpha(mask.resize(img.size))
        buf = io.BytesIO()
        img.save(buf, 'WEBP', quality=91, method=6)
        idx = len(tiles)
        tiles[name] = idx
        g['images'].append(dict(bufferView=view(buf.getvalue()), mimeType='image/webp'))
        g['textures'].append(dict(extensions={'EXT_texture_webp': dict(source=idx)}))
    return dict(index=tiles[name])


# 앞유리, 두 눈의 광학계, 본체, 빛샘 방지부와 밴드는 독립적으로 움직인다.
def part(k):
    if 68 <= k <= 96: return 'visor'
    if k == 97: return 'rim'
    if 44 <= k <= 51: return 'panel'
    if k in (52, 53, 54, 99, 100, 101): return 'opticL'
    if k in (55, 56, 57, 102, 103, 104): return 'opticR'
    if k < 105: return 'frame'
    if k < 115: return 'seal'
    if k < 127: return 'arm'
    return 'knit'


# 작은 부품의 재질은 한 장에 모은다. 실제 천의 짜임과 망의 투명도는 남긴다.
def finish(k, i):
    if i == 15: return 'glass'
    if i == 9: return 'lens'
    if i == 17: return 'display'
    if i in (12, 18, 24, 25, 28, 31, 37): return 'metal'
    if i in (0, 20, 21, 22, 23, 29, 32, 33, 34, 35, 36, 39, 40, 41): return 'fabric' + str(i)
    if i in (3, 6, 7): return 'sensor'
    if i in (4, 5, 13): return 'mesh'
    if i in (26, 27, 30, 38): return 'white'
    return 'lining'


parts = {}
for k in np.unique(K):
    if k >= 154: continue  # 배터리 연결선을 제외한 헤드셋 본체
    sel = K == k
    i = int(M[sel][0])
    parts.setdefault((part(k), finish(k, i)), []).append(sel)
for (group, kind), selection in parts.items():
    sel = np.logical_or.reduce(selection)
    m = materials[M[sel][0]]
    info = dict(metallicFactor=.02, roughnessFactor=.68)
    mat = dict(name=kind, pbrMetallicRoughness=info)
    xy = U[sel].reshape(-1, 2).copy()
    xy[:, 1] = 1 - xy[:, 1]
    intensity = np.clip(A[sel].reshape(-1, 1), 0, 1) ** 1.32
    colors = np.ones((len(xy), 3))
    if kind.startswith('fabric'):
        alpha = m.get('opacity')
        if isinstance(alpha, dict):
            mat.update(alphaMode='MASK', alphaCutoff=.46, doubleSided=True)
        info['baseColorTexture'] = tile(m['diffuseColor'], alpha)
        if 'normal' in m:
            mat['normalTexture'] = dict(**tile(m['normal']), scale=.78)
        info['roughnessFactor'] = .89
    else:
        xy[:] = 0
        for j in np.unique(M[sel]):
            col = materials[j]['diffuseColor']
            colors[np.repeat(M[sel] == j, 3)] = col['mean'] if isinstance(col, dict) else col
        if kind == 'metal':
            info.update(metallicFactor=.88, roughnessFactor=.31)
        elif kind == 'sensor':
            info.update(metallicFactor=.58, roughnessFactor=.14)
        elif kind == 'white':
            info.update(roughnessFactor=.45)
    a = np.c_[P[sel].reshape(-1, 3)*.01, N[sel].reshape(-1, 3), xy, np.round(np.clip(colors*intensity, 0, 1)*255)]
    a, ids = np.unique(a.astype('f'), axis=0, return_inverse=True)
    attrs = dict(POSITION=acc(a[:,:3],'f','VEC3'), NORMAL=acc(a[:,3:6],'f','VEC3'),
                 COLOR_0=acc(a[:,8:11],'B','VEC3',True))
    if kind.startswith('fabric'):
        attrs.update(TEXCOORD_0=acc(a[:,6:8],'f','VEC2'))
    idx = len(g['nodes'])
    name = group + '_' + kind
    g['materials'].append(mat)
    g['meshes'].append(dict(name=name, primitives=[dict(attributes=attrs, indices=acc(ids.ravel(),'I','SCALAR'),material=idx)]))
    g['nodes'].append(dict(name=name, mesh=idx))
    g['scenes'][0]['nodes'].append(idx)
g['extensionsUsed'] = g['extensionsRequired'] = ['EXT_texture_webp']
data.extend(bytes(-len(data) % 4))
g['buffers'] = [dict(byteLength=len(data))]
description = json.dumps(g, separators=(',', ':')).encode()
description += b' ' * (-len(description) % 4)
Path(sys.argv[2]).write_bytes(struct.pack('<4s4I', b'glTF', 2, 28+len(description)+len(data), len(description), 0x4E4F534A)
                             + description + struct.pack('<II', len(data), 0x004E4942) + data)
