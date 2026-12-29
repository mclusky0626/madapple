"""AirPods Max 페이지의 두 장소와 열차를 만듭니다. 모두 Poly Haven의 360도 사진(CC0)입니다.

    python -I places.py <사진 폴더> ../../assets/airpods-max

사진 폴더에 넣어 둘 것 (https://polyhaven.com/a/이름)
    metro_vijzelgracht_8k.hdr   승강장          Greg Zaal
    metro_noord_8k.hdr          서 있는 열차     Greg Zaal
    horn-koppe_snow_4k.hdr      눈밭과 숲        Grzegorz Wronkowski

만드는 것
    station.webp        승강장. 선로가 뻗은 쪽이 한가운데입니다. 조리개를 연 렌즈처럼 초점이 살짝 나가 있습니다
    station-soft.webp   더 크게 흐린 승강장. 가까이 볼 때 씁니다
    snow.webp           빨강: 눈과 숲의 밝기, 초록: 하늘이 보이는 정도. 하늘과 빛깔은 셰이더가 칠합니다
    snow-soft.webp
    glow.webp           헤드폰에 비칠 흐린 그림들. 왼쪽 반이 승강장, 오른쪽 반이 눈밭이고, 위에서부터 점점 흐려집니다
    train.webp          펴 놓은 열차의 옆면 한 량. 위에서부터 멈춰 있을 때, 0.35m, 1.2m, 4m 번졌을 때

밝기는 x / (1 + x)로 눌러 담습니다. 등처럼 밝은 것이 흰색에서 잘리지 않아, 금속에 비치면 등으로 보입니다.
"""
import sys
from pathlib import Path
import numpy as np, cv2
from numba import njit, prange
from PIL import Image

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
AXIS = 25.2        # 승강장 사진에서 선로가 뻗은 방위
SNOW = 270.        # 눈밭 사진에서 숲이 가장 고운 방위
PERP = 169.75      # 열차 사진에서 옆면을 똑바로 보는 방위
PAD = 4            # 흐린 그림들 둘레의 여백


def load(name): return cv2.imread(str(SRC / name), cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)[..., ::-1].astype('f4').copy()


def turn(a, deg):
    """방위 deg가 한가운데로 오게 돌립니다"""
    k = deg / 360 * a.shape[1]
    i = int(np.floor(k)); f = k - i
    return np.roll(a, -i, 1) * (1 - f) + np.roll(a, -i - 1, 1) * f


@njit(parallel=True, fastmath=True)
def lens(a, W, H, radius, n, gauss):
    """반지름 radius(도)의 원판으로 흐립니다. gauss면 가장자리로 갈수록 옅은 번짐"""
    h, w, c = a.shape
    out = np.zeros((H, W, c), np.float32)
    rad = np.radians(radius)
    for y in prange(H):
        lat = (0.5 - (y + 0.5) / H) * np.pi
        sl, cl = np.sin(lat), np.cos(lat)
        for x in range(W):
            turn0 = 2.399963 * ((x * 7 + y * 13) % 16)
            tot = 0.0
            acc = np.zeros(c, np.float32)
            for i in range(n):
                q = np.sqrt((i + 0.5) / n)
                g = np.exp(-3.0 * q * q) if gauss else 1.0
                t = i * 2.399963 + turn0
                # 그 점의 접평면에서 원판을 그립니다. 극 가까이에서도 둥급니다
                u, v = q * rad * np.cos(t), q * rad * np.sin(t)
                X, Y, Z = u, sl + v * cl, cl - v * sl
                lon = np.arctan2(X, Z)
                la = np.arctan2(Y, np.sqrt(X * X + Z * Z))
                fx = ((x + 0.5) / W + lon / (2 * np.pi)) * w - 0.5
                fy = (0.5 - la / np.pi) * h - 0.5
                ix, iy = int(np.floor(fx)), int(np.floor(fy))
                ax, ay = fx - ix, fy - iy
                y0, y1 = min(max(iy, 0), h - 1), min(max(iy + 1, 0), h - 1)
                x0, x1 = ix % w, (ix + 1) % w
                for k in range(c):
                    acc[k] += g * ((a[y0, x0, k] * (1 - ax) + a[y0, x1, k] * ax) * (1 - ay) + (a[y1, x0, k] * (1 - ax) + a[y1, x1, k] * ax) * ay)
                tot += g
            for k in range(c):
                out[y, x, k] = acc[k] / tot
    return out


@njit(parallel=True, fastmath=True)
def spread(a, W, H, sharp):
    """둥근 하늘 전체에서 cos^sharp의 무게로 모읍니다. 거친 금속에 비칠 그림입니다. sharp가 1이면 천에 닿는 빛"""
    h, w, c = a.shape
    out = np.zeros((H, W, c), np.float32)
    lat = (0.5 - (np.arange(h) + 0.5) / h) * np.pi
    lon = ((np.arange(w) + 0.5) / w - 0.5) * 2 * np.pi
    sl, cl = np.sin(lat), np.cos(lat)
    for y in prange(H):
        la = (0.5 - (y + 0.5) / H) * np.pi
        s0, c0 = np.sin(la), np.cos(la)
        for x in range(W):
            lo = ((x + 0.5) / W - 0.5) * 2 * np.pi
            acc = np.zeros(c)
            tot = 0.0
            for j in range(h):
                if s0 * sl[j] + c0 * cl[j] < (0.0 if sharp < 40 else 0.8): continue
                for i in range(w):
                    d = s0 * sl[j] + c0 * cl[j] * np.cos(lon[i] - lo)
                    if d <= 0: continue
                    g = d ** sharp * cl[j]
                    tot += g
                    for k in range(c): acc[k] += g * a[j, i, k]
            for k in range(c): out[y, x, k] = acc[k] / tot
    return out


def small(a, W): return cv2.resize(a, (W, W // 2), interpolation=cv2.INTER_AREA)


def halo(a):
    """밝은 등 둘레에 번지는 빛. 렌즈와 공기가 하는 일입니다"""
    s = small(a, 512)
    near, wide = lens(s, 512, 256, 3.2, 90, True), spread(small(a, 256), 256, 128, 90.)
    up = lambda q: cv2.resize(q, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0)
    return a * .9 + up(near) * .06 + up(wide) * .04


def pack(x): x = np.maximum(x, 0); return (x / (1 + x)) ** (1 / 2.2)
def save(name, a, quality, **k): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(OUT / name, quality=quality, method=6, **k); print(name, a.shape[1::-1], (OUT / name).stat().st_size // 1024, 'KB')
def wrap(a):
    a = np.concatenate([a[:, -PAD:], a, a[:, :PAD]], 1)
    return np.concatenate([np.repeat(a[:1], PAD, 0), a, np.repeat(a[-1:], PAD, 0)], 0)


def station():
    a = turn(np.minimum(load('metro_vijzelgracht_8k.hdr'), 60), AXIS)
    a = halo(a)
    save('station.webp', pack(lens(a, 4096, 2048, .55, 170, False)), 93, use_sharp_yuv=True)
    half = small(a, 4096)
    save('station-soft.webp', pack(lens(half, 2048, 1024, 1.35, 220, False)), 88, use_sharp_yuv=True)
    return half


def snow():
    a = turn(load('horn-koppe_snow_4k.hdr'), SNOW)
    h, w = a.shape[:2]
    lum = a @ np.array([.3, .5, .2], 'f4')
    # 하늘: 줄마다 위에서 내려오다가 갑자기 어두워지는 곳까지
    top, end = int((90 - 11) / 180 * h), int((90 + 3) / 180 * h)
    sky = np.zeros((h, w), 'f4'); sky[:top] = 1
    mean, open_ = lum[top - 12:top].mean(0), np.ones(w, bool)
    for y in range(top, end):
        open_ &= lum[y] > mean * .9
        sky[y] = open_
        mean = mean * .9 + np.where(open_, lum[y], mean) * .1
    land = np.minimum(lum, 1.6) * (1 - sky)
    # 흐릴 때 하늘의 0이 숲의 밝기에 섞이지 않도록, 흐린 다음 가려진 만큼으로 나눕니다
    b = np.dstack([land, sky])
    def out(r, W, n):
        q = lens(b, W, W // 2, r, n, False)
        cover = 1 - q[..., 1]
        grey = np.where(cover > .02, q[..., 0] / np.maximum(cover, .02), .2)
        return np.dstack([pack(grey), q[..., 1], np.zeros_like(cover)])
    save('snow.webp', out(.26, 4096, 90), 90, use_sharp_yuv=True)
    save('snow-soft.webp', out(1.35, 2048, 220), 86, use_sharp_yuv=True)
    return b


def glow(st, sn):
    """왼쪽 반은 승강장, 오른쪽 반은 눈밭. 거칠수록 작은 그림이면 됩니다"""
    rows = []
    for W, how in ((512, 3.2), (256, 110.), (128, 24.), (64, 1.)):
        row = []
        for a in (st, sn):
            if W == 512: q = lens(cv2.GaussianBlur(small(a, 512), (0, 0), 1.6, borderType=cv2.BORDER_REPLICATE), W, W // 2, how * 1.8, 160, True)   # 먼저 조금 흐려 두어야 등이 점점이 튀지 않습니다
            else: q = spread(small(a, 256 if W > 64 else 128), W, W // 2, how)
            if a is sn: q = np.dstack([pack(q[..., 0]), q[..., 1], np.zeros(q.shape[:2], 'f4')])      # 여기서는 땅의 밝기에 땅이 차지하는 몫이 이미 곱해져 있습니다
            else: q = pack(q)
            q = wrap(q); row.append(np.pad(q, ((0, 0), (0, 512 + 2 * PAD - q.shape[1]), (0, 0))))
        rows.append(np.concatenate(row, 1))
    a = np.concatenate(rows, 0)
    save('glow.webp', a, 92, use_sharp_yuv=True)


def train():
    a = np.minimum(load('metro_noord_8k.hdr'), 12)
    h, w = a.shape[:2]
    low, high, px = -.1875, .152, 1310          # 승강장 바닥과 지붕의 높이. 옆면까지의 거리를 1로 셉니다
    def side(s0, s1, flip=False):
        n = round((s1 - s0) * px)
        s = s0 + (np.arange(n) + .5) / n * (s1 - s0)
        if flip: s = s[::-1]
        y = high + (np.arange(444) + .5) / 444 * (low - high)
        S, Y = np.meshgrid(s, y); p = np.radians(PERP)
        X, Z = np.sin(p) + np.cos(p) * S, np.cos(p) - np.sin(p) * S
        u = (np.arctan2(X, Z) / (2 * np.pi) + .5) * w - .5
        v = (.5 - np.arctan2(Y, np.hypot(X, Z)) / np.pi) * h - .5
        return cv2.remap(a, (u % w).astype('f4'), v.astype('f4'), cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    bellows, wall, door, pane = (-.674, -.584), (-.584, -.4375), (-.4375, -.216), (-.216, .1925)
    car = np.concatenate([side(*bellows), side(*wall), side(*door), side(*pane), side(*door), side(*pane, True), side(*door), side(*pane), side(*door), side(*wall, True)], 1)
    LONG = car.shape[1] / px * 1.6 / -low       # 한 량의 길이 (m). 눈높이를 1.6m로 봅니다
    print('한 량의 길이', round(LONG, 2), 'm')
    W, H = 2048, 240
    car = cv2.resize(car, (W, H), interpolation=cv2.INTER_AREA)
    # 사진 속의 등에 가까운 칸이 더 밝습니다. 지붕과 처마의 밝기를 고르게 맞춥니다
    top = car[:48].mean((0, 2)); gain = np.median(top) / np.maximum(top, .05); fall = np.clip((62 - np.arange(H)) / 12, 0, 1)[:, None, None]
    car = car * (1 + (np.clip(gain, .5, 2.2)[None, :, None] - 1) * fall)
    car = np.concatenate([car] * 3, 1)
    car = cv2.GaussianBlur(car, (0, 0), 1.5)
    rows = []
    for metres in (0, .35, 1.2, 4):
        n = int(metres / LONG * W) | 1
        k = np.hanning(n + 2)[1:-1]; k = (k + .6) / (k + .6).sum()                 # 셔터가 열려 있는 동안 지나간 만큼 옆으로 번집니다
        q = cv2.filter2D(car, -1, k[None].astype('f4'))[:, W:2 * W]
        rows += [np.repeat(q[:1], 8, 0), q, np.repeat(q[-1:], 8, 0)]
    save('train.webp', pack(np.concatenate(rows, 0) * 1.0), 88, use_sharp_yuv=True)


if __name__ == '__main__':
    only = sys.argv[3:] or ['station', 'snow', 'train']
    got = {}
    if 'station' in only: got['st'] = station()
    if 'snow' in only: got['sn'] = snow()
    if len(got) == 2: glow(got['st'], got['sn'])
    if 'train' in only: train()
