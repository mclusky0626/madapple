"""문도 창도 없는 자리에서 자른 차체의 윤곽. 승강장 쪽 치마부터 지붕을 넘어 반대쪽 치마까지입니다."""
import os, pickle, numpy as np
def cut(y, classes=(0, 1, 2)):
    d = pickle.load(open(os.environ['SUBWAY'] + '/train/half.pkl', 'rb')); P = d['p']; S = []
    for f, c in zip(d['f'], d['c']):
        if c not in classes: continue
        q = P[f]; s = q[:, 1] - y; hit = []
        for i in range(len(f)):
            a, b = s[i], s[(i + 1) % len(f)]
            if (a > 0) != (b > 0): t = a / (a - b); hit.append((q[i] + (q[(i + 1) % len(f)] - q[i]) * t)[[0, 2]])
        for i in range(0, len(hit) - 1, 2): S.append((hit[i], hit[i + 1]))
    return np.array(S)
def far(S, axis, at):
    """윤곽이 axis = at인 줄을 지나는 자리 가운데 가장 먼 곳"""
    a, b = S[:, 0], S[:, 1]; lo, hi = np.minimum(a[:, axis], b[:, axis]), np.maximum(a[:, axis], b[:, axis]); k = (lo <= at) & (hi >= at) & (hi > lo)
    if not k.any(): return None
    t = (at - a[k, axis]) / (b[k, axis] - a[k, axis]); return float((a[k, 1 - axis] + (b[k, 1 - axis] - a[k, 1 - axis]) * t).max())
def outline(y=-11.0):
    S = cut(y); side = []
    for z in [.25, .45, .65, .82, .845, .87, .9, 1.0, 1.2, 1.4, 1.6, 1.79, 1.81, 2., 2.2, 2.4, 2.6, 2.8, 2.93, 2.95] + list(np.arange(2.97, 3.42, .01)):
        x = far(S, 1, z)
        if x: side.append((x, z))
    top = []
    for x in np.arange(1.24, -.001, -.04):
        z = far(S, 0, x)
        if z: top.append((float(x), z))
    k = [i for i, p in enumerate(side) if p[1] < top[0][1] - .004]; side = side[:k[-1] + 1]
    right = side + top; left = [(-x, z) for x, z in right[::-1]][1:]
    # 곧은 줄 위에 놓인 점은 버립니다
    P = np.array(right + left); keep = [0]
    for i in range(1, len(P) - 1):
        a, b, c = P[keep[-1]], P[i], P[i + 1]; u, v = b - a, c - b
        if abs(u[0] * v[1] - u[1] * v[0]) / (np.hypot(*u) * np.hypot(*v) + 1e-12) > .012 or np.hypot(*(b - a)) > .22: keep.append(i)
    keep.append(len(P) - 1)
    return [tuple(map(float, P[i])) for i in keep]
if __name__ == '__main__':
    o = outline(); print(len(o)); print('  '.join('%.3f,%.3f' % p for p in o if p[0] >= 0))
