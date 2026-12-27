"""iPad Air와 Apple Pencil Pro를 GLB로 묶습니다: python model.py 풀어둔더미(.npz의 앞이름) 나올.glb

    python -I tools/home/extract.py ipad-air-blue-with-accessories.usdz 작업/air
    python tools/air/model.py 작업/air 작업/raw.glb
    node tools/airpods/pack.mjs 작업/raw.glb assets/air/air.glb

원본은 키보드에 비스듬히 붙어 있습니다. 키보드를 덜어 내고, 화면이 앞(+z)을 보도록 바로 세워 한가운데를 원점에 둡니다. 길이는 cm입니다.
면은 하나도 줄이지 않습니다. 원본의 그늘 그림에는 키보드를 붙였을 때의 그늘이 등판에 구워져 있어 쓰지 않습니다.
꼭짓점마다 재질의 번호와 렌즈 중심까지의 거리 또는 펜촉 틈의 밝기를 적어 둡니다(_PART).
"""
import json, struct, sys
import numpy as np
SRC, OUT = sys.argv[1:3]
z, j = np.load(SRC + '.npz'), json.load(open(SRC + '.json'))
P, N, K = z['P'].astype('f8'), z['N'].astype('f8'), z['K']
BODY, LOGO, SLOT, GLASS, BLACK, SCREEN, HOLE, LENS, PORT, KEY, PIN = range(11)
PARTS = {('CQqKf', 'XiXij'): LOGO, ('gkmii', 'XiXij'): BLACK, ('HgEBY', 'XiXij'): HOLE, ('mdHdM', 'XiXij'): HOLE, ('tAtZa', 'XiXij'): SLOT, ('zHoxJ', 'XiXij'): BODY,
         ('SINnK', 'oiAva'): GLASS, ('sKihx', 'oiAva'): LENS, ('Ujnix', 'oiAva'): BLACK, ('HntHR', 'oiAva'): BLACK, ('wiFTz', 'oiAva'): LENS, ('ReAAc', 'oiAva'): LENS,
         ('bRqyl', 'YWume'): LENS, ('qjOGi', 'YWume'): BLACK, ('YCWrF', 'YWume'): LENS, ('bJIeX', 'YWume'): LENS, ('jbMwI', 'YWume'): BLACK, ('fmgqC', 'YWume'): LENS,
         ('ghvYP', 'jqRuK'): HOLE, ('BuISi', 'jqRuK'): GLASS, ('RZkFy', 'jqRuK'): BLACK, ('duUos', 'jqRuK'): SCREEN,
         ('gjEZa', 'YfZnc'): BODY, ('gRoCg', 'YfZnc'): KEY, ('MXLDJ', 'YfZnc'): BODY, ('iCySs', 'TotGk'): BLACK, ('rEvCC', 'pSrTv'): PIN, ('CkQLA', 'pSrTv'): PIN}

# 화면이 바라보는 쪽과 위쪽. 가로는 원본에서도 x 그대로입니다
scr = next(i for i, m in enumerate(j['meshes']) if m['name'] == 'duUos')
front = N[K == scr].reshape(-1, 3).mean(0); front[0] = 0; front /= np.linalg.norm(front)
right = np.array([1., 0, 0]); up = np.cross(front, right); R = np.stack([right, up, front])
print('기울기', round(float(np.degrees(np.arcsin(front[1]))), 2))
body = next(i for i, m in enumerate(j['meshes']) if m['name'] == 'zHoxJ'); q = P[K == body].reshape(-1, 3) @ R.T
mid = (q.min(0) + q.max(0)) / 2; print('몸체', (q.max(0) - q.min(0)).round(3))
lens = {}
for name, par in (('ReAAc', 'oiAva'), ('bJIeX', 'YWume')):
    k = next(i for i, m in enumerate(j['meshes']) if (m['name'], m['parent']) == (name, par)); a = P[K == k].reshape(-1, 3) @ R.T - mid; lens[par] = (a.min(0) + a.max(0)) / 2; print('렌즈', par, lens[par].round(3))
# 펜슬도 본체와 같은 좌표로 둡니다. 검은 안쪽 껍질(gkmii)은 바깥면 바로 밑이라 제외합니다.
PENCIL = {'OvcNi': 0, 'nQWdr': 1, 'hYBuo': 2}
solid, screen, pencil = [], [], []
for k, m in enumerate(j['meshes']):
    key = (m['name'], m['parent'])
    if m['parent'] == 'WkDTh' and m['name'] in PENCIL:
        part = PENCIL[m['name']]
        s = K == k
        p, n = P[s] @ R.T - mid, N[s] @ R.T
        # 펜촉 이음새의 그늘만 남깁니다. 몸통에 구워진 iPad의 그림자는 펜을 떼어도 따라옵니다.
        ao = z['A'][s] if part == 2 else np.ones(p.shape[:2])
        pencil.append(np.column_stack((p.reshape(-1, 3), n.reshape(-1, 3), np.full(ao.size, part), ao.ravel())))
        continue
    part = PORT if m['parent'] == 'TotGk' and key not in PARTS else PARTS.get(key)
    if part is None or key == ('lgBBs', 'YWume'): continue
    s = K == k; p = P[s] @ R.T - mid; n = N[s] @ R.T
    far = np.linalg.norm(p[..., :2] - lens.get(m['parent'], np.zeros(3))[:2], axis=-1)
    row = np.concatenate([p, n, np.full(p.shape[:2] + (1,), part), far[..., None]], -1).reshape(-1, 8)
    (screen if part == SCREEN else solid).append(row)
    print(m['name'], part, len(p), p.reshape(-1, 3).min(0).round(2), p.reshape(-1, 3).max(0).round(2))

J = dict(asset=dict(version='2.0', generator='madapple'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[]); data = bytearray()
def acc(a, kind, target=34962, box=False):
    data.extend(b'\0' * (-len(data) % 4)); b = np.ascontiguousarray(a).tobytes(); J['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(b), target=target)); data.extend(b)
    d = dict(bufferView=len(J['bufferViews']) - 1, componentType=5126 if a.dtype == 'f4' else 5125, count=len(a), type=kind)
    if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    J['accessors'].append(d); return len(J['accessors']) - 1
for name, rows in (('body', solid), ('screen', screen), ('pencil', pencil)):
    v = np.concatenate(rows); _, first, inv = np.unique(np.round(v * np.array([2e4] * 3 + [2e3] * 3 + [1, 1e4])), axis=0, return_index=True, return_inverse=True)
    w = v[first].astype('f4'); I = inv.reshape(-1, 3).astype('u4'); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    J['meshes'].append(dict(name=name, primitives=[dict(attributes=dict(POSITION=acc(w[:, :3], 'VEC3', box=True), NORMAL=acc(w[:, 3:6], 'VEC3'), _PART=acc(w[:, 6:], 'VEC2')), indices=acc(I.reshape(-1), 'SCALAR', 34963))]))
    J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1); print(name, len(I), '면', len(w), '점', w[:, :3].min(0), w[:, :3].max(0))
J['buffers'] = [dict(byteLength=len(data))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data.extend(b'\0' * (-len(data) % 4))
open(OUT, 'wb').write(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
