"""iPad mini(A20 Pro)를 GLB로 만듭니다: python model.py 작업/mini24 작업/raw.glb

    curl -O https://www.apple.com/105/media/us/ipad-mini/2024/ab503ae9-d404-4d31-8983-47a8cb46614f/ar/ipad-mini-purple.usdz
    python -I tools/home/extract.py ipad-mini-purple.usdz 작업/mini24
    python tools/mini/model.py 작업/mini24 작업/raw.glb
    node tools/airpods/pack.mjs 작업/raw.glb assets/mini/mini.glb

2026년형은 Apple이 AR 모델을 내지 않아 몸체를 새로 세웁니다. 바깥 치수는 Apple 사양(195.3 × 132.6 × 5.4mm)이고,
모서리와 단추, 렌즈, 플래시, 자석 단자의 자리와 크기는 Apple의 제품 사진에서 재었습니다.
사과 모양과 렌즈 속, Apple Pencil Pro만 지난 모델(2024년)의 AR 파일에서 옮겨 옵니다.
길이는 cm. 가로로 놓고 화면이 +z, 전면 카메라가 있는 긴 변이 +y입니다. _PART에는 재질의 번호와 그늘을 적습니다.
"""
import json, struct, sys
import numpy as np
SRC, OUT = sys.argv[1:3]
BODY, LOGO, SLOT, GLASS, BLACK, SCREEN, HOLE, LENS, PORT, KEY, FLASH, SHAFT, MARK, TIP = range(14)
A, B, R = 19.53 / 2, 13.26 / 2, 1.40          # 반너비, 반높이, 모서리
F, D = .27, -.27                               # 앞면과 뒷면
LENS_AT = (-A + 1.40, B - 1.40)
# 겹쳐 붙이는 얇은 부품은 0.003cm씩 띄웁니다. 파일로 줄이면서 좌표가 0.001cm쯤 움직여, 더 붙이면 면이 서로 비집고 나옵니다
rad = np.radians
solid, screen, pencil, other = [], [], [], []

def put(P, N, I, part, ao=1., to=solid):
    P, N = np.asarray(P, 'f8'), np.asarray(N, 'f8'); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    ao = np.broadcast_to(ao, len(P)); I = np.asarray(I).reshape(-1)
    v = np.column_stack((P, N, np.full(len(P), part), ao))[I].reshape(-1, 3, 8)
    # 세모의 앞면이 법선과 같은 쪽을 보게 합니다
    g = np.cross(v[:, 1, :3] - v[:, 0, :3], v[:, 2, :3] - v[:, 0, :3]); flip = (g * v[:, :, 3:6].sum(1)).sum(1) < 0
    v[flip] = v[flip][:, ::-1]; to.append(v.reshape(-1, 8))

def ring(a, b, r, seg):
    """둥근 네모 한 바퀴의 자리와 바깥 방향"""
    t = np.concatenate([np.linspace(k * 90, k * 90 + 90, seg + 1) for k in range(4)]); c, s = np.cos(rad(t)), np.sin(rad(t))
    k = np.repeat(np.arange(4), seg + 1); sx, sy = np.array([1, -1, -1, 1])[k], np.array([1, 1, -1, -1])[k]
    return np.column_stack((sx * (a - r) + r * c, sy * (b - r) + r * s)), np.column_stack((c, s))

def sweep(a, b, r, prof, part, seg=24, cap=(False, False), place=None, ao=1., to=solid):
    """단면 [들여 넣은 길이, 높이, 바깥에서 위로 기운 각도]를 둥근 네모를 따라 두릅니다. cap은 처음과 끝을 막을지"""
    P, N, I = [], [], []; n = 4 * (seg + 1)
    for j, (inset, z, tilt) in enumerate(prof):
        q, d = ring(a - inset, b - inset, max(r - inset, 1e-4), seg); P.append(np.column_stack((q, np.full(n, z)))); N.append(np.column_stack((d * np.cos(rad(tilt)), np.full(n, np.sin(rad(tilt))))))
        if j:
            i = np.arange(n); k = (i + 1) % n; o = j * n
            I.append(np.column_stack((o - n + i, o - n + k, o + i, o + i, o - n + k, o + k)))
    P, N, I = np.concatenate(P), np.concatenate(N), np.concatenate(I).reshape(-1, 3)
    f = place or (lambda v, at: v)
    put(f(P, True), f(N, False), I, part, ao, to)
    for end, on in zip((0, -1), cap):
        if not on: continue
        inset, z, _ = prof[end]; q, _ = ring(a - inset, b - inset, max(r - inset, 1e-4), seg)
        up = 1. if z > np.mean([p[1] for p in prof]) - 1e-6 else -1.
        # 부채꼴로 막으면 가운데로 세모가 몰리므로 마주 보는 점끼리 띠로 잇습니다
        q = np.vstack((q, q[:1])); half = [(i, n - 1 - i) for i in range(n // 2)]
        J = [(x, y, u) for (x, y), (u, w) in zip(half, half[1:])] + [(u, y, w) for (x, y), (u, w) in zip(half, half[1:])]
        put(f(np.column_stack((q, np.full(len(q), z))), True), f(np.tile([0, 0, up], (len(q), 1)).astype('f8'), False), J, part, ao, to)

def arc(inset, z, r, a0, a1, n=8):
    """모서리를 둥글리는 단면. 바깥(0도)에서 위(90도)나 아래(-90도)로"""
    return [(inset + r - r * np.cos(rad(t)), z + r * np.sin(rad(t)), t) for t in np.linspace(a0, a1, n)]

# 몸체: 앞쪽 테두리, 옆면, 뒤쪽 모서리, 등
sweep(A, B, R, [(.075, F - .004, 90)] + arc(0, F - .044, .04, 90, 0, 6) + arc(0, D + .1, .1, 0, -90, 12), BODY, 36, (False, True))
# 앞 유리와 화면
sweep(A, B, R, [(.075, F - .03, 0)] + arc(.075, F - .022, .022, 0, 90, 5), BLACK, 36, (False, True))
sweep(18.045 / 2, 11.78 / 2, .68, [(0, F + .003, 90), (.02, F + .003, 90)], SCREEN, 16, (False, True), to=screen)

# 크기를 견줄 iPad Air 11. 앞에서만 보이므로 몸체와 유리, 화면뿐입니다 (247.6 × 178.5 × 6.1mm)
def slab(a, b, r, half, sw, sh, sr, to):
    sweep(a, b, r, [(.075, half - .004, 90)] + arc(0, half - .044, .04, 90, 0, 6) + arc(0, -half + .1, .1, 0, -90, 8), BODY, 24, (False, True), to=to)
    sweep(a, b, r, [(.075, half - .03, 0)] + arc(.075, half - .022, .022, 0, 90, 5), BLACK, 24, (False, True), to=to)
    sweep(sw / 2, sh / 2, sr, [(0, half + .003, 90), (.02, half + .003, 90)], SCREEN, 12, (False, True), to=to)
slab(24.76 / 2, 17.85 / 2, 1.83, .305, 22.706, 15.779, .9, other)

def disc(x, y, prof, part, seg=64, cap=True, ao=1., face=-1):
    """축이 z인 회전체. 단면은 [반지름, 등에서 솟은 높이, 바깥에서 솟는 쪽으로 기운 각도]"""
    t = np.linspace(0, 2 * np.pi, seg + 1); c, s = np.cos(t), np.sin(t); base = D if face < 0 else F
    P = np.concatenate([np.column_stack((x + r * c, y + r * s, np.full(seg + 1, base + face * z))) for r, z, _ in prof])
    N = np.concatenate([np.column_stack((c * np.cos(rad(a)), s * np.cos(rad(a)), np.full(seg + 1, face * np.sin(rad(a))))) for _, _, a in prof])
    i = np.arange(seg); I = [np.column_stack((o + i, o + i + 1, o + seg + 1 + i, o + seg + 1 + i, o + i + 1, o + seg + 2 + i)) for o in range(0, (len(prof) - 1) * (seg + 1), seg + 1)]
    if I: put(P, N, np.concatenate(I), part, np.repeat(np.broadcast_to(ao, len(prof)), seg + 1))
    if cap:
        r, z, _ = prof[-1]; P = np.vstack(([x, y, base + face * z], np.column_stack((x + r * c, y + r * s, np.full(seg + 1, base + face * z)))))
        put(P, np.tile([0, 0, face], (len(P), 1)), np.column_stack((np.zeros(seg, int), i + 1, i + 2)), part, np.broadcast_to(ao, len(prof))[-1] if np.ndim(ao) else ao)

# 등에서 이어져 솟는 카메라의 받침과 까만 유리
x, y = LENS_AT
t = np.linspace(0, 1, 14); lift = t * t * (3 - 2 * t); slope = np.degrees(np.arctan2(.24, .118 * 6 * t * (1 - t) + 1e-6))
disc(x, y, [(.86 - .24 * a, .118 * b, s) for a, b, s in zip(t, lift, slope)], BODY, 96, True)
disc(x, y, [(.606, .112, 0), (.606, .142, 0), (.6, .152, 45), (.59, .156, 90)], GLASS, 96, True)
for r, z, part in ((.225, .159, HOLE), (.17, .162, LENS)): disc(x, y, [(r, z, 90)], part, 64)
disc(x + 1.08, y, [(.04, .003, 90)], HOLE, 24)
disc(x + 1.81, y, [(.339, .003, 90)], HOLE, 64); disc(x + 1.81, y, [(.335, .006, 90)], FLASH, 64)
# 앞쪽 카메라와 센서
for cx, r, part in ((-1.29, .1, HOLE), (-1.29, .062, LENS), (-1.96, .035, HOLE), (1.27, .07, HOLE)): disc(cx, B - .363, [(r, .003 if part == HOLE else .006, 90)], part, 40, face=1)

# 옆면의 부품: 왼쪽 짧은 변의 단추 셋, 긴 변의 자석 단자, 오른쪽 짧은 변의 USB-C
def left(cy): return lambda v, at: np.column_stack((-v[:, 2] - (A if at else 0), v[:, 0] + (cy if at else 0), v[:, 1]))
def top(v, at): return np.column_stack((v[:, 0], v[:, 2] + (B if at else 0), v[:, 1]))
def right(v, at): return np.column_stack((v[:, 2] + (A if at else 0), v[:, 0], v[:, 1]))
for y0, y1 in ((3.35, 5.2), (-4.0, -2.98), (-5.2, -4.19)):
    w = (y1 - y0) / 2; sweep(w + .012, .137, .137, [(0, .003, 90), (.02, .003, 90)], HOLE, 12, (False, True), left((y0 + y1) / 2))
    sweep(w, .125, .125, [(0, -.02, 0)] + arc(0, .03, .02, 0, 90, 5), KEY, 12, (False, True), left((y0 + y1) / 2))
sweep(.881, .156, .156, [(0, .003, 90), (.02, .003, 90)], HOLE, 16, (False, True), top)
sweep(.875, .15, .15, [(0, .006, 90), (.02, .006, 90)], SLOT, 16, (False, True), top)
sweep(.47, .175, .175, [(0, .003, 90), (.02, .003, 90)], PORT, 16, (False, True), right)
sweep(.445, .15, .15, [(0, .006, 90), (.02, .006, 90)], HOLE, 16, (False, True), right)
sweep(.33, .035, .02, [(0, .009, 90), (.01, .009, 90)], PORT, 4, (False, True), right, .35)

# 지난 모델에서 옮겨 오는 것: 사과, 펜슬
z, j = np.load(SRC + '.npz'), json.load(open(SRC + '.json')); K = z['K']
def old(name):
    k = next(i for i, m in enumerate(j['meshes']) if m['name'] == name); s = K == k
    turn = lambda v: np.stack([-v[..., 1], -v[..., 0], -v[..., 2]], -1)
    return turn(z['P'][s].astype('f8')).reshape(-1, 3), turn(z['N'][s].astype('f8')).reshape(-1, 3), z['A'][s].reshape(-1)
P, N, _ = old('rXzyi'); mid = (P.min(0) + P.max(0)) / 2; P = P - mid; P[:, 2] = D - .003
solid.append(np.column_stack((P, np.tile([0, 0, -1.], (len(P), 1)), np.full(len(P), LOGO), np.ones(len(P)))))
rows = [(old(n), part) for n, part in (('QSnrM', SHAFT), ('CrKhD', TIP), ('JKJkR', MARK))]
box = np.concatenate([r[0][0] for r in rows]); mid = (box.min(0) + box.max(0)) / 2
for (P, N, ao), part in rows:
    print('펜슬', part, (P - mid).min(0).round(2), (P - mid).max(0).round(2)); pencil.append(np.column_stack((P - mid, N, np.full(len(P), part), np.ones(len(P)))))

J = dict(asset=dict(version='2.0', generator='madapple'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[]); data = bytearray()
def acc(a, kind, target=34962, box=False):
    data.extend(b'\0' * (-len(data) % 4)); b = np.ascontiguousarray(a).tobytes(); J['bufferViews'].append(dict(buffer=0, byteOffset=len(data), byteLength=len(b), target=target)); data.extend(b)
    d = dict(bufferView=len(J['bufferViews']) - 1, componentType=5126 if a.dtype == 'f4' else 5125, count=len(a), type=kind)
    if box: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
    J['accessors'].append(d); return len(J['accessors']) - 1
for name, rows in (('body', solid), ('screen', screen), ('pencil', pencil), ('air', other)):
    v = np.concatenate(rows); _, first, inv = np.unique(np.round(v * np.array([2e4] * 3 + [2e3] * 3 + [1, 1e4])), axis=0, return_index=True, return_inverse=True)
    w = v[first].astype('f4'); I = inv.reshape(-1, 3).astype('u4'); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    J['meshes'].append(dict(name=name, primitives=[dict(attributes=dict(POSITION=acc(w[:, :3], 'VEC3', box=True), NORMAL=acc(w[:, 3:6], 'VEC3'), _PART=acc(w[:, 6:], 'VEC2')), indices=acc(I.reshape(-1), 'SCALAR', 34963))]))
    J['nodes'].append(dict(name=name, mesh=len(J['meshes']) - 1)); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1); print(name, len(I), '면', len(w), '점', w[:, :3].min(0), w[:, :3].max(0))
J['buffers'] = [dict(byteLength=len(data))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data.extend(b'\0' * (-len(data) % 4))
open(OUT, 'wb').write(struct.pack('<IIIII', 0x46546C67, 2, 28 + len(js) + len(data), len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + bytes(data))
