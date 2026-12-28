"""성능 페이지에서 화면에 거는 사진: python3 tools/neo/screens.py <Pexels 원본이 있는 폴더>   (numpy, opencv-python-headless, pillow)
원본의 이름은 Pexels의 번호입니다. 주소와 찍은 이는 README.md의 출처에 있습니다."""
import sys, cv2, numpy as np
from PIL import Image

SRC, OUT = sys.argv[1], 'assets/neo/'

def crop(im, w, h, at=(.5, .5), zoom=1.):
    k = max(w / im.width, h / im.height) * zoom
    cw, ch = w / k, h / k
    x, y = max(0, im.width - cw) * at[0], max(0, im.height - ch) * at[1]
    return im.resize((w, h), Image.LANCZOS, box=(x, y, min(im.width, x + cw), min(im.height, y + ch)))

def take(n, *a, **k): return crop(Image.open(f'{SRC}/{n}.jpg').convert('RGB'), 1600, 1000, *a, **k)
def save(im, name, q=84): im.save(f'{OUT}{name}.webp', quality=q, method=6)

save(take(37827279, (.5, .6)), 'edit')
save(take(16559772, (.3, .55), zoom=1.12), 'rainbow')
save(take(36582891, (.6, .5)), 'dusk')

# 양귀비밭의 배경 흐림. 앞의 꽃은 두고, 지평선까지 멀어질수록 크게 흐립니다. 거리는 세로 자리로 짐작했습니다
sharp = take(37855628, (.3, 1.), zoom=1.08)
save(sharp, 'poppy')
px = np.asarray(sharp).astype(np.float32) / 255
lin = px ** 2.2
levels = [0, 4, 9, 16, 24]
stack = [lin]
for r in levels[1:]:
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    disc = (xx * xx + yy * yy <= r * r).astype(np.float32)
    glow = lin * (1 + 3 * np.clip(lin.max(2, keepdims=True) - .7, 0, 1))
    stack.append(cv2.filter2D(glow, -1, disc / disc.sum(), borderType=cv2.BORDER_REFLECT))
y = np.linspace(0, 1, 1000)[:, None]
FOCUS, FAR = .62, .40
want = np.interp(np.clip((FOCUS - y) / (FOCUS - FAR), 0, 1), [0, .35, 1], [0, 7, 24])      # 흐린 원의 반지름
want = np.repeat(want, 1600, 1)[..., None]
out = stack[0]
for i in range(1, len(levels)):
    k = np.clip((want - levels[i - 1]) / (levels[i] - levels[i - 1]), 0, 1)
    out = out * (1 - k) + stack[i] * k
save(Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)), 'poppy-soft')

# 웹 서핑: 이 저장소의 다른 페이지에 걸린 사진들을 세 줄로 쌓은 긴 웹 페이지
pics = ['home/lavender.webp', 'duo/balloons.webp', 'home/salt.webp', 'home/island.webp', 'display/canyon.webp', 'home/peak.webp', 'neo/edit.webp', 'home/night.webp', 'home/dune.webp', 'home/glacier.webp', 'neo/dusk.webp', 'home/clouds.webp', 'home/river.webp', 'neo/rainbow.webp', 'neo/poppy.webp', 'neo/tulips.webp']
W, H, GAP = 1200, 4200, 18
page = Image.new('RGB', (W, H), (255, 255, 255))
col = (W - GAP * 4) // 3
top = [GAP] * 3
shape = [1.25, .72, .95, .66, 1.3, .8, 1.05, 1.35, .7]
i = 0
while min(top) < H:
    c = top.index(min(top))
    im = Image.open(f'assets/{pics[i % len(pics)]}').convert('RGB')
    h = int(col * shape[i % len(shape)])
    page.paste(crop(im, col, h), (GAP + c * (col + GAP), top[c]))
    top[c] += h + GAP
    i += 1
save(page, 'web', 80)
