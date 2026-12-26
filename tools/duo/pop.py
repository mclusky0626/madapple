"""Duo의 화면에서 일어서는 풍경을 만듭니다. 왼쪽 절반은 카파도키아, 오른쪽 절반은 용골자리 성운입니다.

    pip install pillow numpy opencv-python-headless
    python pop.py balloons.jpg ../../assets/duo

balloons.jpg는 photo.py에 적은 그 사진입니다. 성운은 이미 만들어 둔 cliffs.webp의 오른쪽 절반을 그대로 씁니다.
  world.webp   두 사진을 접히는 선에서 이은 그림. 땅 앞에 떠 있던 큰 열기구는 옆의 땅으로 메웁니다 (그 자리에서 3D 열기구가 떠오릅니다)
  world.bin    그림의 점마다 화면 위에서 얼마나 앞이나 뒤에 서 있는지 (가로 COLS, 세로 ROWS, 한 점에 1바이트)
깊이는 사진에 없으므로, 하늘과 땅은 색으로 가르고 땅의 겹은 눈으로 본 윤곽을 따라 나눴습니다.
"""
import sys
import cv2
import numpy as np
from PIL import Image

W, H = 3072, 2159
COLS, ROWS = 321, 226
NEAR, FAR = -56.0, 40.0              # world.bin의 0과 255가 뜻하는 자리 (mm). js/pop.js에도 같은 값이 있습니다

photo = np.asarray(Image.open(sys.argv[1]).convert('RGB'))
photo = cv2.resize(photo[:, :round(photo.shape[0] * 15.799 / 11.103)], (W, H), interpolation=cv2.INTER_AREA)
cliffs = np.asarray(Image.open(sys.argv[2] + '/cliffs.webp').convert('RGB'))

# ---------- 땅 앞의 큰 열기구를 옆의 땅으로 메웁니다 (가로 1423 기준: 네모, 옮겨 올 거리) ----------
k = W / 1423
clean = photo.copy()
for (x0, y0, x1, y1), dx, dy in [((750, 602, 836, 706), -95, 4), ((875, 578, 932, 642), 75, 0), ((1012, 704, 1088, 790), -86, 10), ((1092, 704, 1178, 806), -172, 8), ((1372, 740, 1423, 850), -60, 10), ((800, 590, 824, 612), 30, 1), ((1108, 610, 1130, 632), -40, 0)]:
    m = np.zeros((H, W), np.uint8)
    cv2.ellipse(m, (int((x0 + x1) / 2 * k), int((y0 + y1) / 2 * k)), (int((x1 - x0) / 2 * k * 1.04), int((y1 - y0) / 2 * k * 1.06)), 0, 0, 360, 255, -1)
    a, b, c, d = int(x0 * k) - 14, int(y0 * k) - 14, min(W, int(x1 * k) + 14), int(y1 * k) + 14
    soft = np.clip(cv2.GaussianBlur((m[b:d, a:c] > 0).astype(np.float32), (0, 0), 7)[..., None] * 1.7, 0, 1)
    sx, sy = int(dx * k), int(dy * k)
    clean[b:d, a:c] = clean[b:d, a:c] * (1 - soft) + clean[b + sy:d + sy, a + sx:c + sx] * soft

half = W // 2
valley = np.concatenate([clean[:, half:], clean[:, half:][:, ::-1]], 1)     # 선을 조금 넘어간 자리는 거울처럼 이어 붙입니다
valley = cv2.bilateralFilter(valley, 5, 14, 2)                          # 어두운 데의 알갱이를 고르고
low = valley.astype(np.float32) / 255
ground = np.clip((np.arange(H)[:, None, None] / H - .58) / .06, 0, 1)
valley = (255 * (low + ground * 1.5 * low * (1 - low) ** 3)).astype(np.uint8)   # 그늘진 땅을 조금 밝힙니다

# ---------- 접히는 선에서 섞기 ----------
rng = np.random.default_rng(4)
rough = cv2.resize(rng.random((34, 48)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) 
x = (np.arange(W)[None] - half) / W * 158
mix = np.clip((x + (rough - .5) * 4) / 26 + .5, 0, 1)
mix = (mix * mix * (3 - 2 * mix)).astype(np.float32)
world = valley * (1 - mix[..., None]) + cliffs * mix[..., None]
Image.fromarray(world.astype(np.uint8)).save(sys.argv[2] + '/world.webp', quality=82, method=6)

# ---------- 깊이 ----------
u = np.linspace(0, 1, COLS)[None].repeat(ROWS, 0)
v = np.linspace(0, 1, ROWS)[:, None].repeat(COLS, 1)
small = lambda im: cv2.resize(im.astype(np.float32), (COLS, ROWS), interpolation=cv2.INTER_AREA)
ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
line = lambda pts: np.interp(u, [p[0] for p in pts], [p[1] for p in pts])

# 골짜기. 점은 (가로 0–1: 오른쪽 절반에서, 세로: 703 기준)
s = lambda pts: line([((a - 500) / 1000, b / 703) for a, b in pts])
sky_v = s([(500, 418), (600, 415), (745, 415), (780, 424), (830, 446), (850, 455), (1000, 459), (1500, 459)])
base = s([(500, 460), (1000, 463), (1500, 463)])
band = s([(500, 533), (700, 535), (850, 520), (1000, 512), (1500, 512)])
ridge = s([(500, 538), (600, 543), (640, 572), (700, 588), (790, 594), (840, 640), (1000, 660), (1500, 660)])
dome = s([(500, 690), (535, 640), (560, 590), (580, 575), (612, 588), (640, 600), (680, 645), (745, 700), (755, 640), (775, 608), (803, 588), (830, 574), (865, 573), (880, 610), (900, 690), (1000, 700), (1500, 700)])
step = lambda edge, w=.006: ease((v - edge) / w + .5)
Y = np.full_like(v, 32.0)
Y += step(sky_v) * (24 - 32)
Y += np.clip((v - sky_v) / .06, 0, 1) * -3
Y += step(base) * -5 + np.clip((v - base) / (band - base), 0, 1) * -8
Y += np.clip((v - band) / .12, 0, 1) * step(band) * -14
Y += step(ridge) * -9
Y += step(dome) * -11
front = ease((v - .86) / .14)
Y = Y * (1 - front) + -55.5 * front
lum = small(cv2.GaussianBlur(cv2.cvtColor(valley, cv2.COLOR_RGB2GRAY), (0, 0), 14)) - small(cv2.GaussianBlur(cv2.cvtColor(valley, cv2.COLOR_RGB2GRAY), (0, 0), 60))
Y -= np.clip(lum / 12, -2, 2) * step(sky_v + .01)

# 성운: 푸른 하늘과 붉은 먼지를 가르고, 가장자리에서 앞으로 흘러내립니다
c = cv2.GaussianBlur(cliffs, (0, 0), 16).astype(np.float32)
dust = small(((c[..., 0] - c[..., 2]) > -12).astype(np.float32)) > .5
top = np.array([np.argmax(dust[60:, i]) + 60 for i in range(COLS)], np.float32)
top = cv2.GaussianBlur(cv2.medianBlur(top[None], 5), (0, 0), 1.2)[0][None] / (ROWS - 1)
t = np.clip((v - top) / (1 - top), 0, 1)
N = 32 + step(top, .012) * -14 - t ** .85 * 30
g = cv2.cvtColor(cliffs, cv2.COLOR_RGB2GRAY)
lum = small(cv2.GaussianBlur(g, (0, 0), 22)) - small(cv2.GaussianBlur(g, (0, 0), 90))
N -= np.clip(lum / 5, -5, 6) * step(top + .015, .03)
front = ease((v - .8) / .2)
N = N * (1 - front) + -55.5 * front

m = ease((np.linspace(-79, 79, COLS)[None] + 7) / 18)
Y = cv2.GaussianBlur((Y * (1 - m) + N * m).astype(np.float32), (0, 0), .7)
np.clip((Y - NEAR) / (FAR - NEAR) * 255 + .5, 0, 255).astype(np.uint8).tofile(sys.argv[2] + '/world.bin')
if len(sys.argv) > 3:                # 살펴볼 그림
    d = cv2.resize(((Y - NEAR) / (FAR - NEAR) * 255).astype(np.uint8), (1200, 843))
    Image.fromarray(np.vstack([cv2.resize(world.astype(np.uint8), (1200, 843)), np.repeat(d[..., None], 3, 2)])).save(sys.argv[3])
