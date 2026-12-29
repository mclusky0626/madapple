"""승강장의 소리 둘을 만듭니다: 열차가 쉬지 않고 지나가는 소리(rush)와, 열차가 서고 떠나는 승강장(station).

    pip install numpy scipy        # 그리고 ffmpeg
    python -I sound.py <녹음 폴더> ../../assets/airpods-max

녹음 폴더에는 npm 꾸러미 sounds-for-focus 0.1.0(MIT)의 audio/ 를 넣어 둡니다. 쓰는 것은 두 개입니다.
    transport/train.mp3            지나가는 열차
    places/subway-station.mp3      열차가 들어와 서고, 문을 여닫고, 떠나는 지하철역

화면의 열차는 이 소리와 같은 시계로 움직입니다. 머리가 언제 곁을 지나고 언제 서고 떠나는지는 sound.json에 함께 적습니다.
station의 열차는 전동기 소리의 높낮이에서 빠르기를 읽어, 들리는 대로 줄이고 들리는 대로 떠납니다.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
R = 44100
PRE = .25          # 압축이 앞뒤에 남기는 틈을 버리려고 덧대는 길이


def load(name, a, b):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(SRC / name), '-ac', '2', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype('f8')[int(a * R):int(b * R)].copy()
def band(x, lo=None, hi=None, n=2):
    if lo: x = sosfilt(butter(n, lo, 'high', fs=R, output='sos'), x, axis=0)
    if hi: x = sosfilt(butter(n, hi, 'low', fs=R, output='sos'), x, axis=0)
    return x
def rms(x): return np.sqrt((x ** 2).mean())
def step(t, a, b): x = np.clip((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x)
def pan(x, p):
    """p(-1 왼쪽 ~ 1 오른쪽)는 때마다의 값. 두 귀의 차이를 조금 남겨 넓이를 지킵니다"""
    m, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2; q = (p + 1) * np.pi / 4
    return np.stack([m * np.cos(q) * 1.3 + side * .6, m * np.sin(q) * 1.3 - side * .6], 1)
def save(name, x, kbps):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'aac', '-aac_pns', '0', '-b:a', f'{kbps}k', '-movflags', '+faststart', str(OUT / name)], input=np.clip(x, -1, 1).astype('<f4').tobytes(), check=True)
    print(name, round(len(x) / R, 2), '초', (OUT / name).stat().st_size // 1024, 'KB, 가장 큰 값', np.abs(x).max().round(2))

rng = np.random.default_rng(7)
def tunnel(sec=1.7, n=2.6):
    """굴의 울림: 높은 소리부터 먼저 사라지는 잔향"""
    t = np.arange(int(n * R)) / R; out = 0
    for lo, hi, life in ((90, 400, 1.15), (400, 1600, 1.), (1600, 5200, .55)):
        out = out + band(rng.standard_normal((len(t), 2)), lo, hi) * np.exp(-6.9 * t / (sec * life))[:, None]
    out[:int(.012 * R)] *= np.linspace(0, 1, int(.012 * R))[:, None]
    return out / np.sqrt((out ** 2).sum(0))
IR = tunnel()
def ring(x, wet):
    """처음과 끝이 이어진 채로 울립니다. 되풀이할 때 잔향이 끊기지 않습니다"""
    n = len(x); y = fftconvolve(np.concatenate([x, x]), IR, axes=0)[n:2 * n]
    return x + y * wet

# ---------- 지나가는 열차 ----------
LOOP, COME = 16., 3.                                   # 되풀이하는 길이, 첫 열차가 멀리서 다가오는 동안
UNIT, UNITS, SPEED = 30.51, 7, 15.647                  # 두 량을 이은 한 대의 길이(m)와 이은 수, 빠르기(m/s). 길이는 js/max-sound.js와 같습니다
AT, LONG = .6, UNITS * UNIT / SPEED                    # 머리가 헤드폰 옆을 지나는 때, 다 지나가는 데 걸리는 시간
HEAD, TAIL = 3., 1.4                                   # 머리가 오기 전과 꼬리가 지난 뒤에 이 열차가 들리는 동안
n, lead = int(LOOP * R), int(COME * R)
x = load('transport/train.mp3', 7.2 - HEAD, 7.2 + LONG + TAIL); x /= rms(x)
m = len(x); s = np.arange(m) / R - HEAD                # 머리가 지나는 때를 0으로
env = .05 * step(s, -2.9, -1.5) + .2 * step(s, -1.6, -.25) + .75 * step(s, -.22, .1)
env *= 1 - .22 * step(s, .8, 5) + .1 * step(s, LONG - 4, LONG - .4)                          # 바람이 지나간 만큼 잦아들고, 꼬리가 다가오면 조금 돌아옵니다
env *= 1 - step(s, LONG - .1, LONG + 1.2) ** .7        # 꼬리가 지나면 멀어집니다
far = band(x, None, 420)                               # 굴 저편에서는 낮은 소리만 먼저 옵니다
x = far * (1 - step(s, -1.1, .05))[:, None] * 1.5 + x * step(s, -1.1, .05)[:, None]
g = load('places/subway-station.mp3', 10.6, 15.4); w = np.zeros_like(x); a = int((HEAD - .7) * R); w[a:a + len(g)] = g / rms(g)
w = band(w, 60, 1900) * (np.exp(-((s - .15) / .62) ** 2) * (s < .15) + np.exp(-((s - .15) / 1.5) ** 2) * (s >= .15))[:, None]      # 머리가 밀고 오는 바람
side = -.12 * (1 - step(s, -2.4, -.5)) + .62 * step(s, -1.2, .15) - .22 * step(s, .5, 4) + .16 * step(s, LONG - 1.2, LONG)       # 굽이 저편에서 와서 오른쪽 곁을 지나 뒤로 갑니다
x = pan(x * env[:, None] + w * 1.15, side)
air = load('places/subway-station.mp3', 28, 28 + LOOP + 1.5); k = int(1.5 * R); f = np.sqrt(np.linspace(0, 1, k))[:, None]
air[:k] = air[:k] * f + air[n:n + k] * f[::-1]; air = air[:n] / rms(air) * .05               # 처음과 끝이 이어진 승강장의 바탕 소리
rush = air.copy(); np.add.at(rush, (np.arange(m) + int((AT - HEAD) * R)) % n, x)
rush = ring(band(np.tile(rush, (2, 1)), 34)[n:], .34)
first = np.zeros((lead + n, 2)); a = lead + int((AT - HEAD) * R); q = x[max(-a, 0):]; a = max(a, 0); q = q[:len(first) - a]; first[a:a + len(q)] = q     # 앞선 열차 없이 처음 다가오는 한 대
first += np.concatenate([air[-lead:], air]); first = band(first, 34); first = first + fftconvolve(first, IR, axes=0)[:len(first)] * .34
come = first[:lead] * step(np.arange(lead) / R, 0, 1.6)[:, None]; k = int(.5 * R); f = np.linspace(0, 1, k)[:, None]
come[-k:] = come[-k:] * (1 - f) + rush[-k:] * f                                                  # 되풀이하는 소리의 처음으로 이어집니다
loud = rms(rush); squeeze = lambda v: np.tanh(v / loud * .30) * .9
rush, come = squeeze(rush), squeeze(come)
pre = int(PRE * R)
save('rush.m4a', np.concatenate([np.zeros((pre, 2)), come, rush, rush[:pre * 2]]), 96)

# ---------- 서는 열차 ----------
NAME, LAP = 'places/subway-station.mp3', 1.
parts = [(19.4, 33.6), (111.6, 138.4), (6.4, 20.4)]          # 문이 열리고 / 문이 닫히고 떠나고 / 다음 열차가 들어와 섭니다
seg = [load(NAME, a, b) for a, b in parts]; lap = int(LAP * R); f = np.sin(np.linspace(0, np.pi / 2, lap))[:, None]
out = seg[0]; start = [0.]
for s in seg[1:]:
    start.append((len(out) - lap) / R)
    out = np.concatenate([out[:-lap], out[-lap:] * f[::-1] + s[:lap] * f, s[lap:]])
m = len(out) - lap; out[:lap] = out[:lap] * f + out[-lap:] * f[::-1]; out = out[:m]
when = lambda part, sec: round(start[part] + sec - parts[part][0], 2)
bright = np.tile(out, (2, 1)); bright = (band(bright, 45) + band(bright, 2600) * .5)[m:]
loud = np.abs(bright).max(1); e = np.sqrt(sosfiltfilt(butter(2, .8, 'low', fs=R, output='sos'), np.tile(loud ** 2, 3)))[m:2 * m]
station = bright / (e[:, None] / np.median(e)) ** .42                                              # 들어오고 떠날 때만 너무 크지 않게 고릅니다
def tame(x, lo, limit):
    """바퀴가 선로를 긁는 날카로운 소리를 누릅니다. lo보다 높은 소리가 평소의 limit배를 넘으면 넘은 만큼 줄입니다"""
    q = np.tile(x, (3, 1)); high = sosfiltfilt(butter(4, lo, 'high', fs=R, output='sos'), q, axis=0)
    e = np.sqrt(np.maximum(sosfiltfilt(butter(2, 9, 'low', fs=R, output='sos'), (high ** 2).mean(1)), 1e-12)); top = np.median(e) * limit
    return (q - high * (1 - np.minimum(1, top / e))[:, None])[len(x):2 * len(x)]
station = tame(tame(station, 3000, 1.4), 1500, 2.8)
station = np.tanh(station / rms(station) * .17) * .95
save('station.m4a', np.concatenate([station[-pre:], station, station[:pre * 2]]), 64)

# ---------- 화면이 읽을 값 ----------
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
def bands(x, rate=20):
    """네 음역의 세기 (1초에 20번). tools/airpods/sound.py와 같은 방법입니다"""
    q = x.mean(1); hop = R // rate; rows = []
    for lo, hi in ((30, 160), (160, 700), (700, 2600), (2600, 9000)):
        y = sosfilt(butter(3, (lo, hi), 'band', fs=R, output='sos'), q); v = np.sqrt([(y[i:i + hop] ** 2).mean() for i in range(0, len(y) - hop + 1, hop)])
        rows.append(np.round(np.clip((v / np.percentile(v, 98)) ** .7, 0, 1) * 63).astype(int))
    return ''.join(ABC[v] for row in zip(*rows) for v in row)
note = dict(
    rush=dict(pre=PRE, come=COME, loop=LOOP, speed=SPEED, at=AT, units=UNITS, bands=bands(rush)),
    station=dict(pre=PRE, loop=round(m / R, 4), doors=when(0, 22.5), shut=when(1, 117.5), go=when(1, 119.8), speedup=1.1, stop=when(2, 20.6), slow=1.3, units=4, bands=bands(station)),
    tones=dict(quiet=.1, open=1.1),
)
(OUT / 'sound.json').write_text(json.dumps(note, separators=(',', ':')))
print({k: ({a: b for a, b in v.items() if a != 'bands'}) for k, v in note.items()}, (OUT / 'sound.json').stat().st_size, '바이트')
