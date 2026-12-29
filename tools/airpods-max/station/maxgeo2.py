"""열차 파일의 모든 Editable Poly를 배열로 적습니다: 꼭짓점, 면, 재질 번호, 스무딩 그룹, 놓인 자리.

    python -I maxgeo2.py <maxls.py가 놓은 폴더> <놓을 폴더>        놓을 폴더에 geo.pkl이 생깁니다
"""
import os, sys, struct, json, math, pickle
import importlib.util
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('maxread', os.path.join(here, 'maxread.py'))
m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
import numpy as np
scene, names = m.scene, m.names
def cls(c): return names[c.t][0] if c.t < len(names) else None
def fl(c):
    # Bezier Float 컨트롤러의 값
    k = c.get(0x7127)
    k = k.get(0x2501) if k is not None else c.get(0x2501)
    return struct.unpack('<f', k.d[:4])[0]
def vec(c):
    r = m.refs(c)
    if cls(c) in ('Position XYZ', 'Euler XYZ'): return [fl(scene[r[i]]) for i in range(3)]
    raise SystemExit(cls(c))
def scale(c):
    k = c.get(0x2501)
    if k is None: k = c.get(0x2505)
    if k is None: return None, [hex(x.t) for x in c.all()]
    v = struct.unpack('<%df' % ((k.b - k.a) // 4), k.d)
    return v, hex(k.t)
out = {}
for i, c in enumerate(scene):
    if cls(c) != 'Node': continue
    nm = c.get(0x0962).d.decode('utf-16le')
    r = m.refs(c)
    ob = scene[r[1]]
    if cls(ob) is None:
        ob = scene[m.refs(ob)[3]]
    p = ob.get(0x08fe)
    b = p.get(0x100).d
    n, = struct.unpack_from('<I', b)
    V = np.frombuffer(b, dtype=np.dtype([('f', '<u4'), ('p', '<f4', 3)]), offset=4, count=n)
    b = p.get(0x11a).d
    nf, = struct.unpack_from('<I', b); o = 4
    F, M, G, FL = [], [], [], []
    for _ in range(nf):
        k, = struct.unpack_from('<I', b, o); o += 4
        F.append(struct.unpack_from('<%dI' % k, b, o)); o += 4 * k
        f, = struct.unpack_from('<H', b, o); o += 2
        mt = sg = 0
        if f & 1: o += 4
        if f & 8: mt, = struct.unpack_from('<H', b, o); o += 2
        if f & 16: sg, = struct.unpack_from('<I', b, o); o += 4
        if f & 32: o += 4 * 2 * (k - 3)
        M.append(mt); G.append(sg); FL.append(f)
    assert o == len(b), (nm, o, len(b))
    maps = {}
    ks = p.all(); ch = None
    for k in ks:
        if k.t == 0x124: ch, = struct.unpack('<i', k.d)
        elif k.t == 0x128:
            nn, = struct.unpack_from('<I', k.d); maps.setdefault(ch, {})['v'] = np.frombuffer(k.d, '<f4', offset=4).reshape(-1, 3) if nn else None
        elif k.t == 0x12b:
            q = np.frombuffer(k.d, '<u4'); o2 = 0; T = []
            while o2 < len(q):
                kk = q[o2]; T.append(tuple(q[o2 + 1:o2 + 1 + kk].tolist())); o2 += 1 + int(kk)
            maps.setdefault(ch, {})['f'] = T
    prs = m.refs(scene[r[0]])
    pos, rot, sc = scene[prs[0]], scene[prs[1]], scene[prs[2]]
    piv = {hex(k): struct.unpack('<%df' % ((c.get(k).b - c.get(k).a) // 4), c.get(k).d) for k in (0x96a, 0x96b, 0x96c) if c.get(k) is not None}
    out[nm] = dict(v=V['p'].copy(), f=F, m=M, g=G, maps=maps, pos=vec(pos), rot=vec(rot), scl=scale(sc), piv=piv, mat=r.get(3))
    lo, hi = V['p'].min(0), V['p'].max(0)
    print('%-16s v%6d f%6d mats %s sg %d ch %s pos %s rot %s scl %s' % (nm, n, nf, sorted(set(M)), len(set(G)), sorted(maps), np.round(vec(pos), 3), np.round(vec(rot), 3), np.round(scale(sc)[0], 3) if scale(sc)[0] is not None else scale(sc)), np.round(lo, 2), np.round(hi, 2), {k: np.round(v, 3).tolist() for k, v in piv.items()})
pickle.dump(out, open(sys.argv[2] + '/geo.pkl', 'wb'))
