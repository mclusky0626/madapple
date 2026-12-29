"""레일의 머리에서 선로의 가운데 선을 찾아 표로 적습니다.

    python -I st_path.py $SUBWAY/station/eval.pkl $SUBWAY/station/path.json
"""
import sys, pickle, json, numpy as np
R = pickle.load(open(sys.argv[1], 'rb'))
def cut(r, y):
    p = r['v'][r['t']]; s = p[:, :, 1] - y
    hit = (s.min(1) <= 0) & (s.max(1) >= 0) & (s.max(1) > s.min(1)); out = []
    for q, w in zip(p[hit], s[hit]):
        for a, b in ((0, 1), (1, 2), (2, 0)):
            if (w[a] <= 0) != (w[b] <= 0): k = w[a] / (w[a] - w[b]); out.append(q[a] + (q[b] - q[a]) * k)
    return np.array(out)
rows = []
for n, ys in (('Railway 2.002', range(-780, -474, 6)), ('Railway 2.001', range(-468, -22, 6)), ('Railway 2', range(-14, 490, 6))):
    r = R[n]
    for y in ys:
        c = cut(r, y + .013)
        if not len(c): continue
        top = c[c[:, 2] > -2.62][:, 0]
        if len(top) < 4: continue
        top.sort(); g = np.argmax(np.diff(top)); L, Rr = top[:g + 1], top[g + 1:]
        rows.append((y, (L.mean() + Rr.mean()) / 2, Rr.min() - L.max(), top.max() - top.min(), c[:, 2].max()))
rows = np.array(rows)
sl = np.gradient(rows[:, 1], rows[:, 0]); cv = np.gradient(sl, rows[:, 0]) / (1 + sl ** 2) ** 1.5
for a, b, c in zip(rows[::6], sl[::6], cv[::6]): print(np.round(a, 3), 'slope', round(b, 4), 'gauge', round(a[2] * np.cos(np.arctan(b)), 3), 'R(m)', round(.27 / c, 1) if abs(c) > 1e-6 else 'inf')
json.dump([[float(a), float(b)] for a, b in rows[:, :2]], open(sys.argv[2], 'w'))
