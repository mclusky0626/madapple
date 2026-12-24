"""seoul.mjs가 내려받은 빛의 양으로 페이지가 읽을 그림 세 장을 만듭니다.

    python3 tools/airpods/seoul.py /tmp/seoul assets/airpods

  seoul.webp        또렷한 야경. 알파는 하늘이 아닌 정도입니다 (하늘은 셰이더가 식으로 칠합니다)
  seoul-water.webp  물결에 번진 야경. 물결의 기울기가 클수록 세로로 길게 번지므로, 번진 정도가 다른 다섯 칸과
                    불빛 둘레의 뿌연 빛, 구름까지 일곱 칸을 위에서부터 쌓았습니다
  seoul-lens.webp   초점이 나간 야경. 불빛마다 조리개 모양의 둥근 얼룩이 됩니다

밝기는 sqrt(빛 / 최대)로 적었습니다. 셰이더에서는 제곱해 최대를 곱합니다. 화면용 밝기보다 어두운 곳이 촘촘하고, 등불은 흰색보다 네 배까지 밝습니다.
넓게 번진 칸일수록 어두우므로 최대를 낮춰 적습니다. 어두운 하늘에서 한 단계 한 단계가 띠로 보이지 않게 하려는 것입니다.
"""
import glob
import json
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d, map_coordinates, zoom
from scipy.signal import fftconvolve

src, out = sys.argv[1:3]
info = json.load(open(f'{src}/info.json'))
W, H, T, V = info['W'], info['H'], info['TILE'], info['VIEW']
img = np.concatenate([np.fromfile(f, np.float32).reshape(H, T, 4) for f in sorted(glob.glob(f'{src}/[0-9]*.f32'))], 1)
rgb, mask = img[..., :3], img[..., 3]


def save(light, name, quality, alpha=None, top=4):
    code = (np.sqrt(np.clip(light / top, 0, 1)) * 255 + .5).astype(np.uint8)
    if alpha is not None:
        code = np.dstack([code, (np.clip(alpha, 0, 1) * 255 + .5).astype(np.uint8)])
    Image.fromarray(code).save(f'{out}/{name}.webp', quality=quality, method=6, alpha_quality=80, exact=True)
    print(name, code.shape)


def sky(el):
    """셰이더의 sky()와 같은 식 (도)"""
    e = np.maximum(el, 0)[..., None]
    return np.array([.0022, .0038, .0105]) + np.array([.0125, .0082, .0185]) * np.exp(-e / 10) + np.array([.088, .043, .026]) * np.exp(-e / 2.4)


save(rgb, 'seoul', 82, mask)

# 넓게 번진 그림은 -6도에서 30도까지. 수평선 아래에는 한 번 더 비친 도시를 어둡게 둡니다
LOW, HIGH, WIDE = -6, 30, 2048
PX, HALF = 2 * V['az'] / WIDE, H // 2
bright = rgb * (1.15 + 3 * np.clip(rgb.max(2, keepdims=True) - .6, 0, 14))   # 그림에 담지 못한 등불의 세기를 돌려줍니다. 번진 뒤에도 등불이 남습니다
wide = bright.reshape(HALF, 2, WIDE, W // WIDE, 3).mean((1, 3))
cover = mask.reshape(HALF, 2, WIDE, W // WIDE).mean((1, 3))
step = (V['high'] - V['low']) / HALF
rows, top, zero = [int(round(v / step)) for v in (HIGH - LOW, HIGH - V['high'], HIGH)]
el = HIGH - (np.arange(rows) + .5) * step
lit, hide = np.zeros((rows, WIDE, 3), np.float32), np.zeros((rows, WIDE), np.float32)
lit[top:top + HALF], hide[top:top + HALF] = wide, cover
for a in (lit, hide):
    a[zero:] = a[2 * zero - rows:zero][::-1] * .35
full = (lit + sky(np.abs(el))[:, None] * np.where(np.arange(rows) < zero, 1, .35)[:, None, None] * (1 - np.clip(hide, 0, 1))[..., None]).astype(np.float32)


# 구름: 1500m 위에 얇게 깔린 층을 올려다봅니다. 도시의 불빛을 받아 밑이 붉습니다
rng = np.random.default_rng(8)
noise = sum(zoom(rng.random((2 ** (k + 2),) * 2), 1024 // 2 ** (k + 2), order=3, mode='grid-wrap', grid_mode=True) * .56 ** k for k in range(7))
noise = (noise - noise.mean()) / noise.std()
az = (np.arange(WIDE) + .5) * PX - V['az']
far = 1500 / np.tan(np.radians(np.maximum(np.abs(el), .8)))[:, None]
deck = map_coordinates(noise, [(far * np.cos(np.radians(az))) * .034 % 1024, (far * np.sin(np.radians(az))) * .012 % 1024], order=1, mode='grid-wrap')
lift = np.exp(-np.abs(el) / 13)[:, None] * np.clip(np.abs(el) / 1.6, 0, 1)[:, None]
clouds = (np.clip(deck * .5 + .35, 0, 1.6) ** 1.5 * lift)[..., None] * np.array([.026, .0155, .0170])
clouds *= np.where(np.arange(rows) < zero, 1, .35)[:, None, None] * (1 - np.clip(hide, 0, 1))[..., None]
clouds = clouds.astype(np.float32)
full = (full + clouds).astype(np.float32)


def spread(a, v, h):
    return gaussian_filter1d(gaussian_filter1d(a, v / step, axis=0, mode='nearest', truncate=3), h / PX, axis=1, mode='nearest', truncate=3)


def shrink(a, n):
    y = np.linspace(0, len(a), n + 1).round().astype(int)
    return np.stack([a[p:q].mean(0) for p, q in zip(y[:-1], y[1:])])


EACH = 160
half = lambda a: a.reshape(len(a), WIDE // 2, 2, 3).mean(2)
levels = [half(shrink(spread(full, v, .05 + v * .07), EACH)) for v in (.45, 1.1, 2.6, 6, 13)]
glow = half(shrink(.03 * spread(lit, .1, .1) + .03 * spread(lit, .4, .4) + .055 * spread(lit, 1.6, 1.6), EACH))
TOP = [4, 4, 2, .5, .25, 1, .08]                                          # js/seoul.js의 TOP과 같아야 합니다
stack = levels + [glow, half(shrink(spread(clouds, .3, .1), EACH))]
save(np.concatenate([a / t for a, t in zip(stack, TOP)]), 'seoul-water', 95, top=1)

# 초점이 나간 도시는 -18도에서 18도까지. 창문은 뭉개지고, 등은 저마다 조리개 모양의 원이 됩니다. 물에는 세로로 길게 비칩니다
rng = np.random.default_rng(21)
AZ, RADIUS, TALL, SIDE = 2048, 1.12, 768, 18
px = 2 * V['az'] / AZ
dark = np.concatenate([np.fromfile(f'{src}/dark-{i}.f32', np.float32).reshape(256, 1024, 4) for i in range(2)], 1)
y = SIDE - (np.arange(TALL) + .5) * px                                       # 줄마다의 고도
row = np.clip(((V['high'] - np.abs(y)) / (V['high'] - V['low']) * 256).astype(int), 0, 255)
seen = np.abs(y) < V['high'] - .1
city = dark[row, :, :3] * seen[:, None, None]
shut = dark[row, :, 3] * seen[:, None]
city = city.mean(2, keepdims=True) + (city - city.mean(2, keepdims=True)) * 1.7
city = np.maximum(city, 0) * 1.5 + (sky(np.abs(y)) * np.array([1.1, .95, 1.15]))[:, None] * (1 - shut)[..., None]
wet = gaussian_filter1d(city, 2.0 / px, axis=0) * .5
city = np.where((y < 0)[:, None, None], wet * np.exp(np.minimum(y, 0) / 9)[:, None, None], city)

n = int(np.ceil(RADIUS / px)) + 2
gy, gx = np.mgrid[-n:n + 1, -n:n + 1]
disc = np.clip((1 - np.hypot(gx, gy) * px / RADIUS) * RADIUS / px + .5, 0, 1)
pad = np.pad(city, ((n, n), (n, n), (0, 0)), mode='edge')
lens = np.stack([fftconvolve(pad[..., c], disc / disc.sum(), mode='valid') for c in range(3)], -1)
spots = np.zeros_like(lens)
AMBER, WARM, RED, TEAL, BLUE, GREEN, ROSE = [1, .47, .12], [1, .74, .42], [1, .08, .05], [.10, .72, .80], [.16, .36, 1], [.14, .86, .34], [1, .18, .42]
street = [(a, e) for a, e in ((l['az'], l['el']) for l in json.load(open(f'{src}/lights.json')) if l['name'] != 'beacon')]
high = [(a, e) for a, e in ((rng.uniform(-48, 48), rng.uniform(1.4, 6.8)) for _ in range(900)) if dark[int((V['high'] - e) / 12 * 256), int((a + 48) / 96 * 2047), 3] > .9]
for places, many in ((street, 170), (high, 95)):
    for k in rng.permutation(len(places))[:many]:
        a, e = places[k]
        hue = np.array([AMBER, WARM, RED, TEAL, BLUE, GREEN, ROSE][rng.choice(7, p=[.40, .17, .13, .12, .08, .05, .05])])
        power = .10 + .62 * rng.random() ** 3.2
        cx, cy = (a + V['az']) / px, (SIDE - e) / px
        x0, y0 = int(cx) - n, int(cy) - n
        yy, xx = np.mgrid[y0:y0 + 2 * n + 1, x0:x0 + 2 * n + 1]
        d = np.hypot(xx + .5 - cx, yy + .5 - cy) * px / RADIUS
        ring = np.clip((1 - d) * RADIUS / px + .5, 0, 1) * (.74 + .34 * d ** 5)
        ok = (xx >= 0) & (xx < AZ) & (yy >= 0) & (yy < TALL)
        spots[yy[ok], xx[ok]] += ring[ok][:, None] * hue * power
below = spots[::-1] * (y < 0)[:, None, None]
below = gaussian_filter1d(gaussian_filter1d(below, 1.7 / px, axis=0), .12 / px, axis=1) * np.exp(np.minimum(y, 0) / 7)[:, None, None]
save(lens + spots + below * .9, 'seoul-lens', 90, top=2)
print('lens max', (lens + spots).max(), 'water max', [round(float(l.max()), 2) for l in levels], 'glow', glow.max())
