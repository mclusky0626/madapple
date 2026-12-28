"""iPad mini 페이지의 그림을 만듭니다: python pictures.py 작업폴더 assets/mini

작업폴더에 받아 둘 것
    hero.png    https://www.apple.com/v/ipad-mini/a/images/overview/media-hero/hero_endframe__fa28q2pr6ree_large_2x.png
    display.mp4 https://www.apple.com/105/media/us/ipad-mini/2026/854955ba-4d19-4d46-bc88-e3f3fe663662/anim/pv-display/large_2x.mp4
    fish.jpg    https://images.pexels.com/photos/2707010/pexels-photo-2707010.jpeg

Apple은 새 iPad mini의 배경화면을 따로 내놓지 않아, 제품 사진 속 화면을 반듯하게 펴서 씁니다.
미드나이트는 손에 든 사진에서 네 변을 찾아 펴고, 스타라이트는 영상의 마지막 장면을 미드나이트에 겹쳐 맞춥니다.
stroke는 펜슬이 글씨를 쓰는 길입니다. 붓끝이 처음 덮는 때를 화소마다 적어 두면, 페이지에서는 그 값만 견주어 써 내려갑니다.
"""
import json, subprocess, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import minimize
SRC, OUT = sys.argv[1:3]
SW, SH = 18.045, 11.78                 # 화면 (cm)
W, H = 2048, 1337

def homo(src, dst):
    A = []
    for (x, y), (u, v) in zip(src, dst): A += [[x, y, 1, 0, 0, 0, -u * x, -u * y, -u], [0, 0, 0, x, y, 1, -v * x, -v * y, -v]]
    M = np.linalg.svd(np.array(A))[2][-1].reshape(3, 3); return M / M[2, 2]
def flatten(im, M): return im.transform((W, H), Image.PERSPECTIVE, tuple(M.ravel()[:8]), Image.BICUBIC)

# --- 미드나이트: 까만 테두리에서 금속 테두리로 처음 밝아지는 선이 유리의 네 변입니다
hero = Image.open(f'{SRC}/hero.png').convert('RGB'); g = np.asarray(hero).astype(float).sum(-1)
mid = np.array([612., 707.]); lines = []
for p, q in (((680, 75), (1165, 385)), ((572, 92), (25, 910)), ((40, 1010), (560, 1345)), ((1205, 505), (660, 1330))):
    p, q = np.array(p, float), np.array(q, float)
    for turn in range(3):
        u = (q - p) / np.linalg.norm(q - p); n = np.array([-u[1], u[0]]); n *= np.sign((p - mid) @ n); s = np.arange(*((-14, 14, .1) if turn == 0 else (-5, 5, .1))); P = []
        for t in np.linspace(.06, .94, 60):
            c = p + (q - p) * t; v = map_coordinates(g, [c[1] + s * n[1], c[0] + s * n[0]], order=1); i = np.argmax(v > 90)
            if i: P.append(c + n * s[i])
        P = np.array(P)
        for _ in range(4):
            m = P.mean(0); V = np.linalg.eigh(np.cov((P - m).T))[1]; d = abs((P - m) @ V[:, 0]); P = P[d < max(.4, 1.5 * np.median(d))]
        m = P.mean(0); u = V[:, 1]; p, q = m + u * ((p - m) @ u), m + u * ((q - m) @ u)
    lines.append((m, u))
def cross(a, b): t = np.linalg.solve(np.array([a[1], -b[1]]).T, b[0] - a[0]); return a[0] + a[1] * t[0]
top, left, foot, right = lines; k = W / SW; gw, gh = 19.40, 13.13; ox, oy = (gw - SW) / 2, (gh - SH) / 2
at = [((x - ox) * k, (y - oy) * k) for x, y in ((0, gh), (0, 0), (gw, gh), (gw, 0))]
blue = flatten(hero, homo(at, [cross(top, left), cross(top, right), cross(foot, left), cross(foot, right)])).transpose(Image.ROTATE_180)

# --- 스타라이트: 밝기가 미드나이트와 가장 잘 겹치는 네 모서리를 찾습니다
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-sseof', '-0.1', '-i', f'{SRC}/display.mp4', '-frames:v', '1', f'{SRC}/display.png'], check=True)
shot = Image.open(f'{SRC}/display.png').convert('RGB').crop((1040, 440, 2480, 1220))
w, h = 400, 261; b, p = (np.asarray(i).max(-1) / 255 for i in (blue.resize((w, h), Image.LANCZOS), shot))
yy, xx = np.mgrid[0:h, 0:w]; keep = ((xx > 13) & (xx < w - 13) & (yy > 9) & (yy < h - 9)).ravel(); grid = np.stack([xx.ravel() / w, yy.ravel() / h, np.ones(w * h)])[:, keep]
box = [(0, 0), (1, 0), (1, 1), (0, 1)]; q = np.array([165, 68, 1255, 68, 1345, 560, 90, 560.])
def miss(q, ps, bs): z = homo(box, q.reshape(4, 2)) @ grid; return -np.corrcoef(map_coordinates(ps, [z[1] / z[2], z[0] / z[2]], order=1, mode='nearest'), bs)[0, 1]
for s in (6, 3, 1):
    r = minimize(miss, q, args=(gaussian_filter(p, s), gaussian_filter(b, s * .3).ravel()[keep]), method='Powell', options=dict(xtol=.02, ftol=1e-7, maxiter=30)); q = r.x
print('겹친 정도', round(-r.fun, 4))
orange = flatten(shot, homo(box, q.reshape(4, 2)) @ np.diag([1 / W, 1 / H, 1]))

# --- 글씨의 길 (너비 2000짜리 그림에서 잰 붓의 한가운데)
D = 95.                                 # 붓의 반지름
word = [(150, 170), (128, 150), (165, 122), (212, 150), (222, 250), (185, 400), (134, 524), (134, 524), (230, 370), (320, 220), (400, 148), (470, 142), (496, 200), (470, 330), (330, 690), (134, 1165), (134, 1165), (330, 720), (470, 420), (580, 240), (680, 148), (740, 160), (760, 240), (735, 370), (600, 740), (480, 1060), (478, 1140), (530, 1165), (620, 1120), (740, 930), (870, 690), (1002, 374), (1002, 374), (880, 700), (775, 1010), (764, 1120), (812, 1166), (900, 1100), (1020, 880), (1360, 138), (1360, 138), (1140, 660), (978, 1165), (978, 1165), (1160, 740), (1290, 440), (1400, 230), (1490, 150), (1548, 160), (1560, 240), (1530, 380), (1400, 760), (1310, 1050), (1306, 1135), (1360, 1166), (1450, 1110), (1560, 930), (1680, 690), (1788, 374), (1788, 374), (1690, 700), (1608, 1000), (1598, 1110), (1650, 1165), (1730, 1110), (1810, 990), (1862, 876)]
dots = [(1073, 147), (1855, 147)]
def through(pts):
    """점을 지나는 부드러운 길. 같은 점이 두 번 나오면 거기서 꺾입니다"""
    out = []; pts = [np.array(p, float) for p in pts]
    for i in range(len(pts) - 1):
        a, c = pts[i], pts[i + 1]
        if np.allclose(a, c): continue
        z = pts[i - 1] if i and not np.allclose(pts[i - 1], a) else a - (c - a) * .5; e = pts[i + 2] if i + 2 < len(pts) and not np.allclose(pts[i + 2], c) else c + (c - a) * .5
        t = np.linspace(0, 1, max(2, int(np.linalg.norm(c - a) / 6)), endpoint=False)[:, None]
        out.append(.5 * (2 * a + (c - z) * t + (2 * z - 5 * a + 4 * c - e) * t ** 2 + (3 * a - z - 3 * c + e) * t ** 3))
    return np.vstack(out + [pts[-1][None]])
line = through(word); far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
END = .9                                # 나머지는 점 두 개
road = [(t, *p) for t, p in zip(far / far[-1] * END, line)] + [(.95, *dots[0]), (1., *dots[1])]
mw, mh = 1024, 668; s = mw / 2000; yy, xx = np.mgrid[0:mh, 0:mw]; when = np.full((mh, mw), 2.)
for t, x, y in reversed(road):
    r = (102 if t > END else D + 4) * s; cx, cy = x * s, y * s; y0, y1, x0, x1 = (int(max(0, v)) for v in (cy - r - 1, cy + r + 2, cx - r - 1, cx + r + 2))
    d = np.hypot(xx[y0:y1, x0:x1] - cx, yy[y0:y1, x0:x1] - cy); q = when[y0:y1, x0:x1]; q[d < r] = t
inside = when < 1.5
# 길이 못 미친 테두리: 사진에서 바탕보다 밝은 자리인데 아직 때가 없는 곳은 가장 가까운 때를 물려받습니다
from scipy.ndimage import distance_transform_edt
gap, (iy, ix) = distance_transform_edt(~inside, return_indices=True); lit = np.asarray(blue.resize((mw, mh), Image.LANCZOS)).max(-1) > 62
grown = ~inside & (gap < 14); when = np.where(inside | grown, when[iy, ix], -1.)
print('길 밖에 남은 글씨', int((lit & ~inside & ~grown).sum()), '화소')
v = np.where(when >= 0, 1000 + np.round(np.clip(when, 0, 1) * 64000), 0).astype('u2')          # 0은 바탕. 빨강에 윗자리, 초록에 아랫자리를 적습니다
Image.fromarray(np.dstack((v >> 8, v & 255, v * 0)).astype('u1')).save(f'{OUT}/stroke.png', optimize=True)
json.dump(dict(w=2000, h=1306, end=END, road=[[round(t, 4), round(x), round(y)] for t, x, y in road[::4] + ([road[-2], road[-1]])]), open(f'{OUT}/stroke.json', 'w'), separators=(',', ':'))

# 글씨가 없는 바탕: 글씨에서 먼 화소만 넓게 번지게 해 빈자리를 메웁니다. 아주 작은 그림이면 넉넉합니다
edge = (xx > 14) & (xx < mw - 14) & (yy > 12) & (yy < mh - 12); empty = (distance_transform_edt(when < 0) > 12) & edge
for name, im in (('midnight', blue), ('starlight', orange)):
    a = np.asarray(im.resize((mw, mh), Image.LANCZOS)).astype(float); bare = 0; total = 0
    for size, much in ((30, 1.), (80, .02), (220, .0004)):
        bare = bare + much * np.stack([gaussian_filter(a[..., c] * empty, size) for c in range(3)], -1); total = total + much * gaussian_filter(empty * 1., size)[..., None]
    bare = np.stack([gaussian_filter((bare / total)[..., c], 24) for c in range(3)], -1); bare = Image.fromarray(bare.round().clip(0, 255).astype('u1'))
    bare.resize((64, 40), Image.LANCZOS).save(f'{OUT}/{name}-bare.png')
    # 유리의 둥근 모서리 밖에 묻은 까만 테두리를 바탕색으로 메웁니다
    A = np.asarray(im).astype(float); Yy, Xx = np.mgrid[0:H, 0:W]; r = .72 * k; o = np.stack([np.abs(Xx - W / 2) - W / 2 + r + 6, np.abs(Yy - H / 2) - H / 2 + r + 6]); out = np.hypot(*np.maximum(o, 0)) + np.minimum(o.max(0), 0) - r
    mix = np.clip(out / 6 + 1, 0, 1)[..., None]; A = A * (1 - mix) + np.asarray(bare.resize((W, H), Image.BICUBIC)) * mix
    Image.fromarray(A.round().clip(0, 255).astype('u1')).save(f'{OUT}/{name}.webp', quality=88, method=6)

# --- 물고기: 검은 바탕을 0까지 내리고, 화면의 비율로 자릅니다
im = Image.open(f'{SRC}/fish.jpg').convert('RGB'); iw, ih = im.size; print('물고기', im.size); cw = min(iw, ih * W / H); ch = cw * H / W
im = im.crop((round((iw - cw) / 2), round((ih - ch) / 2), round((iw + cw) / 2), round((ih + ch) / 2))).resize((1800, 1175), Image.LANCZOS)
a = np.asarray(im).astype(float) / 255; l = a.max(-1, keepdims=True); a = a * np.clip((l - .035) / .06, 0, 1)
Image.fromarray((a * 255).round().astype('u1')).save(f'{OUT}/fish.webp', quality=84, method=6)

# --- 옆에 세울 iPad Air 11의 화면: iPad Air 페이지의 것을 가로로 눕혀 줄입니다
im = Image.open(f'{OUT}/../air/wallpaper.jpg').convert('RGB').transpose(Image.TRANSPOSE)
im.resize((1100, round(1100 * im.height / im.width)), Image.LANCZOS).save(f'{OUT}/air.webp', quality=82, method=6)
