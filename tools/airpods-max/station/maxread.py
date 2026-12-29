"""Scene.bin의 덩어리(chunk)를 읽습니다. maxgeo2.py가 부릅니다."""
import os, sys, struct, json
import numpy as np
S = open(sys.argv[1] + '/Scene.bin', 'rb').read()
OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)

class C:
    __slots__ = ('t', 'box', 'a', 'b', 'kids')
    def __init__(s, t, box, a, b): s.t, s.box, s.a, s.b, s.kids = t, box, a, b, None
    def all(s):
        if s.kids is None: s.kids = list(chunks(s.a, s.b)) if s.box else []
        return s.kids
    def get(s, *ts):
        return next((k for k in s.all() if k.t in ts), None)
    def many(s, t): return [k for k in s.all() if k.t == t]
    @property
    def d(s): return S[s.a:s.b]

def chunks(o, end):
    while o < end:
        t, s = struct.unpack_from('<HI', S, o); h = 6
        if s == 0:
            s, = struct.unpack_from('<Q', S, o + 6); h = 14
            box = bool(s >> 63); s &= (1 << 63) - 1
        else:
            box = bool(s >> 31); s &= 0x7fffffff
        yield C(t, box, o + h, o + s)
        o += s

top = list(chunks(0, len(S)))
print('top', [(hex(c.t), c.box, c.b - c.a) for c in top])
scene = top[0].all()
print('objects', len(scene))

cd = open(sys.argv[1] + '/ClassDirectory3.bin','rb').read()
SS, S = S, cd
names = []
for c in chunks(0, len(cd)):
    if c.t == 0x2040:
        n = i = None
        for k in c.all():
            if k.t == 0x2042: n = k.d.decode('utf-16le')
            if k.t == 0x2060: i = struct.unpack('<iIII', k.d)
        names.append((n, i))
S = SS
from collections import Counter
print(Counter(names[c.t][0] if c.t < len(names) else hex(c.t) for c in scene))

def refs(c):
    r = c.get(0x2034)
    if r is not None:
        v = struct.unpack('<%di' % ((r.b - r.a) // 4), r.d)
        return {i: x for i, x in enumerate(v)}
    r = c.get(0x2035)
    if r is not None:
        v = struct.unpack('<%di' % ((r.b - r.a) // 4), r.d)
        return {v[i]: v[i + 1] for i in range(1, len(v) - 1, 2)}
    return {}
def cls(c): return names[c.t][0]
if __name__ == '__main__':
    for i, c in enumerate(scene):
        if cls(c) == 'Node':
            nm = c.get(0x0962); par = c.get(0x0960)
            r = refs(c)
            print(i, nm.d.decode('utf-16le') if nm else None, 'parent', struct.unpack('<I', par.d[:4])[0] if par else None, {k: (v, cls(scene[v])) for k, v in r.items() if 0 <= v < len(scene)}, [hex(k.t) for k in c.all()])
