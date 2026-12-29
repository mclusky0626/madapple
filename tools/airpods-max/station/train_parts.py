"""한 물체를 서로 붙어 있는 조각들로 나눕니다. train_make.py가 부릅니다."""
import sys, pickle, numpy as np
geo = pickle.load(open(sys.argv[1], 'rb'))
def comps(g):
    V, F = g['v'].astype(float) + np.array(g['pos']), g['f']; p = np.arange(len(V))
    def find(a):
        while p[a] != a: p[a] = p[p[a]]; a = p[a]
        return a
    # 같은 자리의 꼭짓점을 먼저 잇습니다
    key = {}; 
    for i, v in enumerate(np.round(V, 4)): 
        k = tuple(v); 
        if k in key: p[find(i)] = find(key[k])
        else: key[k] = i
    for f in F:
        a = find(f[0])
        for b in f[1:]: p[find(b)] = a
    from collections import defaultdict
    C = defaultdict(list)
    for i, f in enumerate(F): C[find(f[0])].append(i)
    out = []
    for fs in C.values():
        P = np.concatenate([V[list(F[i])] for i in fs]); area = 0
        for i in fs:
            q = V[list(F[i])]
            for k in range(1, len(q) - 1): area += np.linalg.norm(np.cross(q[k] - q[0], q[k + 1] - q[0])) / 2
        out.append((area, len(fs), P.min(0), P.max(0), sorted(set(g['m'][i] for i in fs)), fs))
    return sorted(out, key=lambda c: -c[0])
if __name__ == '__main__':
    for n in sys.argv[2:]:
        cs = comps(geo[n]); print('==', n, len(cs))
        for c in cs[:int(46)]: print('  area %7.2f f %5d' % c[:2], np.round(c[2], 2), np.round(c[3], 2), c[4])
