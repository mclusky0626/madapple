"""A18 Pro가 실린 두 기판: python3 tools/neo/boards.py MacBook_Neo_75.jpg MacBook_Neo_77.jpg   (opencv-python-headless, numpy, pillow)
사진은 iFixit(https://www.ifixit.com/News/116152/, CC BY-NC-SA 3.0). 75는 iPhone 16 Pro의 기판과 Neo의 기판을 같은 배율로 찍은 사진, 77은 Neo의 기판 전체입니다.
흰 바탕을 지우고, 77을 75의 배율로 키운 위에 또렷한 75를 겹칩니다. 그래서 두 결과물의 칩은 같은 크기입니다. 칩의 한가운데는 js/neo.js의 BOARD에 적습니다."""
import sys, cv2, numpy as np
from PIL import Image

near, whole = (cv2.imread(p) for p in sys.argv[1:3])
CHIP = {'phone': (873, 264), 'mac': (880, 812)}          # 75에서 잰 칩의 한가운데

def cut(img):
    """가장자리에서 이어진 흰 바탕을 지웁니다"""
    h, w = img.shape[:2]
    pale = ((img.min(2) > 205) & (img.max(2).astype(int) - img.min(2) < 26)).astype(np.uint8)
    pale = cv2.copyMakeBorder(pale, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1)
    _, label = cv2.connectedComponents(pale, connectivity=4)
    back = (label == label[0, 0])[1:-1, 1:-1].astype(np.uint8)
    back = cv2.dilate(back, np.ones((5, 5), np.uint8))      # 흰 테두리가 남지 않게 두 픽셀 안으로 들어갑니다
    return cv2.GaussianBlur(255 - back * 255, (0, 0), .9)

def save(name, bgr, alpha, chip):
    ys, xs = np.where(alpha > 40)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    Image.fromarray(np.dstack([bgr[y0:y1, x0:x1, ::-1], alpha[y0:y1, x0:x1]])).save(f'assets/neo/board-{name}.webp', quality=84, method=6)
    print(name, (x1 - x0, y1 - y0), 'chip', (round(chip[0] - x0), round(chip[1] - y0)))

save('phone', near[:500], cut(near[:500]), CHIP['phone'])

part = near[540:]
sift = cv2.SIFT_create(8000)
(ka, da), (kb, db) = sift.detectAndCompute(part, None), sift.detectAndCompute(whole, None)
good = [p for p, q in cv2.BFMatcher().knnMatch(da, db, k=2) if p.distance < .7 * q.distance]
M, _ = cv2.estimateAffinePartial2D(np.float32([kb[p.trainIdx].pt for p in good]), np.float32([ka[p.queryIdx].pt for p in good]), ransacReprojThreshold=4)
W, H, dx, dy = 4300, 760, 1000, 70
M[:, 2] += dx, dy
big = cv2.warpAffine(whole, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))
alpha = cv2.warpAffine(cut(whole), M, (W, H), flags=cv2.INTER_CUBIC)
h, w = part.shape[:2]
h = min(h, H - dy)
seam = np.zeros((H, W), np.float32)
seam[dy + 12:dy + h - 12, dx + 60:dx + w - 60] = 1
seam = cv2.GaussianBlur(seam, (0, 0), 9)[..., None]
sharp = np.full_like(big, 255)
sharp[dy:dy + h, dx:dx + w] = part[:h]
own = np.zeros((H, W), np.uint8)
own[dy:dy + h, dx:dx + w] = cut(part)[:h]
mix = (sharp * seam + big * (1 - seam)).astype(np.uint8)
save('mac', mix, (own * seam[..., 0] + alpha * (1 - seam[..., 0])).astype(np.uint8), (CHIP['mac'][0] + dx, CHIP['mac'][1] - 540 + dy))
