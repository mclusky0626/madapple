"""열차의 면을 무엇인지에 따라 나누고, 운전실부터 이음매까지 반쪽 하나로 묶습니다.

    python -I train_make.py <geo.pkl> $SUBWAY/train/half.pkl

나눈 번호: 0 강철 차체, 1 지붕, 2 치마, 3 문짝, 4 앞머리의 검은 부분, 5 고무와 테, 6 바닥 밑, 7 바퀴, 8 창유리, 9 앞유리, 10 안쪽 벽,
11 천장, 12 바닥, 13 의자, 14 손잡이 봉, 15 운전실, 16 실내등, 17 전조등, 18 후미등, 19 표시판, 20 이음매의 주름
"""
import os, sys, pickle, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from train_parts import comps
geo = pickle.load(open(sys.argv[1], 'rb'))
P, F, C, G, W = [], [], [], [], []          # 점, 면, 나눈 번호, 스무딩 그룹, 문짝(0 아님, 1 -y로 열림, 2 +y로 열림)
def add(name, sort, part=0, keep=lambda c, n, lo, hi: True):
    g = geo[name]; V = g['v'].astype(float) + np.array(g['pos']); base = len(P)
    P.extend(V.tolist())
    for area, nf, lo, hi, ids, fs in comps(g):
        for i in fs:
            f = g['f'][i]
            if len(set(f)) < 3: continue
            q = V[list(f)]; n = np.zeros(3)
            for k in range(1, len(q) - 1): n += np.cross(q[k] - q[0], q[k + 1] - q[0])
            a = np.linalg.norm(n)
            if a < 1e-9: continue
            c = q.mean(0); n /= a
            if not keep(c, n, lo, hi): continue
            k = sort(c, n, lo, hi, area)
            if k is None: continue
            F.append([base + j for j in f]); C.append(k); G.append(g['g'][i]); W.append(part(c) if callable(part) else part)
def body(c, n, lo, hi, area):
    if area > 100:
        if c[1] < -12.86 and c[2] > .8 and n[1] < -.3: return 4                              # 앞머리
        return 0
    if lo[2] > 3.15 and area > 11: return 1
    if hi[2] < .95 and area > 2.5 and hi[2] - lo[2] > .5 and abs(lo[0]) + abs(hi[0]) > 2.2: return 2
    if lo[1] > -.6 and area > 3: return 20 if area > 6 else 20
    if area > 1 and abs(c[0]) > 1.27 and lo[1] > -.6: return 5
    if hi[2] > 3.4: return None                                                              # 지붕 위의 집전기와 상자. 이 선로에는 전깃줄이 없습니다
    if hi[2] < 1.02 and hi[1] < -13.1: return 4                                              # 앞머리 밑의 막대와 연결기 덮개
    if hi[2] < 1.0: return 6
    return 4                                                                                 # 거울, 와이퍼, 손잡이
def inside(c, n, lo, hi, area):
    if area > 100: return 12 if n[2] > .8 and c[2] < 1.1 else 11 if n[2] < -.6 else 10
    if area > 13: return 16 if abs(n[2]) < .95 and abs(n[2]) > .2 else 11
    if lo[1] < -12.7 and lo[2] > 2.8: return 19 if n[1] < -.8 else 15
    if hi[1] < -11.2 and area > 1: return 15 if hi[1] < -11.75 else 10
    if 1.5 < area < 2 and hi[2] < 2: return 13
    if .4 < area < .6 and hi[2] < 2.2: return 10
    return 14
add('Body_1', body)
add('Interior_1', inside)
add('Center_Section', lambda c, n, lo, hi, a: 20, keep=lambda c, n, lo, hi: c[1] <= 1e-3)
for n, w in (('dl_6', 1), ('dr_5', 2), ('dl_4', 1), ('dr_3', 2)): add(n, lambda c, n, lo, hi, a: 3, w)
for n, w in (('ldgl_6', 1), ('rdgl_5', 2), ('ldgl_3', 1), ('rdgl_4', 2)): add(n, lambda c, n, lo, hi, a: 8, w)
add('gl_2', lambda c, n, lo, hi, a: 9 if hi[1] < -12.0 else 8)
add('Bogie_1', lambda c, n, lo, hi, a: 6, keep=lambda c, n, lo, hi: c[1] <= 1e-3)
add('Bogie_2', lambda c, n, lo, hi, a: 6)
for n in ('w_1', 'w_2', 'w_3'): add(n, lambda c, n, lo, hi, a: 7)
P = np.array(P); C = np.array(C); G = np.array(G); W = np.array(W)
used = np.unique(np.concatenate(F)); re = -np.ones(len(P), int); re[used] = np.arange(len(used)); P = P[used]; F = [[int(re[j]) for j in f] for f in F]
for d in ('dl_6', 'dr_5', 'dl_4', 'dr_3'): 
    g = geo[d]; V = g['v'] + np.array(g['pos']); print(d, np.round(V.min(0), 3), np.round(V.max(0), 3))
print('points', len(P), 'faces', len(F), 'tris', sum(len(f) - 2 for f in F), {int(k): int((C == k).sum()) for k in np.unique(C)})
pickle.dump(dict(p=P, f=F, c=C, g=G, w=W), open(sys.argv[2], 'wb'))
