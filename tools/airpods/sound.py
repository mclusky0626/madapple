"""AirPods 페이지에서 나는 소리를 만듭니다: 케이스의 '탁', 도시의 소음, 누군가 부르는 목소리.

    pip install numpy scipy supertonic        # 그리고 ffmpeg
    python sound.py 원본폴더 ../../assets/airpods

원본은 모두 Freesound의 CC0 녹음입니다(번호가 곧 파일 이름, 출처는 README). 목소리는 Supertonic 3로 합성했습니다.
도시 소음은 20초마다 이음매 없이 되풀이됩니다. 어느 순간 어디서 무엇이 울렸는지도 함께 적어, 화면의 도시가 같은 때에 반응합니다.
"""
import base64, json, subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
R = 44100

def load(n, a=0, b=None):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(SRC / f'{n}.mp3'), '-ac', '2', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, '<f4').reshape(-1, 2).astype('f8')
    return x[int(a * R):int(b * R) if b else None].copy()
def fade(x, i=.01, o=.05):
    n, m = int(i * R), int(o * R); x = x.copy(); x[:n] *= np.linspace(0, 1, n)[:, None] ** 2; x[-m:] *= np.linspace(1, 0, m)[:, None] ** 2; return x
def band(x, lo=None, hi=None):
    if lo: x = sosfilt(butter(2, lo, 'high', fs=R, output='sos'), x, axis=0)
    if hi: x = sosfilt(butter(2, hi, 'low', fs=R, output='sos'), x, axis=0)
    return x
def pitch(x, k): return resample_poly(x, 100, round(100 * k), axis=0)          # k배 높게 (그만큼 짧아집니다)
def pan(x, p):
    """p가 숫자면 그 자리, 짝이면 그 사이를 지나갑니다. -1 왼쪽, 1 오른쪽"""
    m = x.mean(1); q = np.linspace(*p, len(m)) if isinstance(p, tuple) else np.full(len(m), p); t = (q + 1) * np.pi / 4
    return np.stack([m * np.cos(t), m * np.sin(t)], 1) * 1.2
def save(name, x, kbps):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', str(x.shape[1]), '-i', '-', '-c:a', 'aac', '-b:a', f'{kbps}k', '-movflags', '+faststart', str(OUT / name)], input=np.clip(x, -1, 1).astype('<f4').tobytes(), check=True)
    print(name, round(len(x) / R, 2), '초', round((OUT / name).stat().st_size / 1024), 'KB', '최대', np.abs(x).max().round(2))
def peak(x): return int(np.abs(x).max(1).argmax())

note = {}

# ---------- 케이스 ----------
# 한 파일에 나란히 담아 한 번에 받습니다. 파일마다 앞에 붙는 침묵을 없애려고, 소리가 가장 센 순간을 정해진 자리에 맞춥니다
def put(track, x, at, gain=1.):
    k = int(at * R) - peak(x); a = max(0, k); x = x[a - k:]; n = min(len(x), len(track) - a); track[a:a + n] += x[:n] * gain
def thump(f0, f1, sec, gain):
    t = np.arange(int(sec * R)) / R; p = 2 * np.pi * np.cumsum(f1 + (f0 - f1) * np.exp(-t * 38)) / R; y = np.sin(p) * np.exp(-t * 26) * np.minimum(1, t * 900) * gain; return np.stack([y, y], 1)
snap = np.zeros((int(3.2 * R), 2))
click, flick, shut, thud = load(871536, 1.04, 1.45), load(520955, .24, .62), load(871536, .47, 1.04), load(520954, .11, .5)
put(snap, fade(click / np.abs(click).max(), .002, .2), .1, .34); put(snap, fade(flick / np.abs(flick).max(), .004, .1), .1, .4); put(snap, thump(240, 120, .16, 1), .104, .2)   # 0.1초: 열림
put(snap, fade(shut / np.abs(shut).max(), .002, .2), 1.1, .72); put(snap, fade(thud / np.abs(thud).max(), .004, .15), 1.1, .42); put(snap, thump(210, 95, .2, 1), 1.104, .34)      # 1.1초: 닫힘
tick = band(load(871536, 2.16, 2.4), 900); tick = fade(tick / np.abs(tick).max(), .002, .08)
put(snap, pitch(tick, 1.35), 2.1, .22); put(snap, pitch(tick, .82), 2.6, .3); put(snap, thump(330, 210, .07, 1), 2.603, .12)                                                         # 2.1초: 나옴, 2.6초: 자석이 끌어당김
save('snap.m4a', snap * .9, 96)
note['snap'] = dict(open=.1, shut=1.1, out=2.1, back=2.6)

# ---------- 도시 ----------
LOOP, LAP = 20., 1.2
n, lap = int((LOOP + LAP) * R), int(LAP * R)
city = np.zeros((n, 2)); events = []
def lay(x, at, gain):
    a = int(at * R); m = min(len(x), n - a); city[a:a + m] += x[:m] * gain
def loud(x, to): return x * to / np.sqrt((x ** 2).mean())
lay(loud(load(345026, 44, 44 + LOOP + LAP), .075), 0, 1)                                       # 서울의 거리: 사람들과 자동차
lay(loud(band(load(345020, .8, 12.4), 50, 2600), .06), 0, 1); lay(fade(loud(band(load(345020, 76, 88.5), 50, 2600), .055), 1, 1), 8.6, 1)   # 지나가는 차
lay(fade(loud(load(405399, 13.2, 16.6), .06), .3, .6), 6.3, 1); lay(fade(loud(load(405399, 26.4, 29.2), .055), .2, .5), 16.2, 1)            # 시장에서 외치는 소리
horn = band(load(182474, 1.2, 2.62), 180); short, long1 = fade(horn[:int(.3 * R)], .012, .08), fade(horn[int(.42 * R):], .012, .16)
def beep(at, kind, k, p, g, spot):
    x = pan(pitch(short if kind == 's' else long1, k), p); lay(loud(x, .13), at, g); events.append(dict(t=round(at, 2), n='horn', s=round(len(x) / R, 2), at=spot, g=g))
beep(.5, 's', 1., -.6, 1., [-9, 6]); beep(.86, 's', 1., -.6, 1., [-9, 6]); beep(2.3, 'l', .84, .55, .95, [11, -5]); beep(4.6, 's', 1.18, .1, .9, [2, -13]); beep(7.2, 'l', 1.06, -.75, 1., [-16, -4])
beep(9.4, 's', .84, .7, 1., [14, 8]); beep(9.8, 's', .84, .7, 1., [14, 8]); beep(12.1, 'l', 1.18, -.2, .85, [-4, 12]); beep(14.8, 's', 1., .5, 1., [9, -12]); beep(17.6, 'l', .92, -.5, 1., [-10, -10]); beep(19.2, 's', 1.1, .3, .8, [6, 9])
yelp = band(load(184623, 1.2, 13.2), 300); x = fade(pan(yelp, (-.9, .9)), 2.2, 3.4); lay(loud(x, .085), 3.4, 1); events.append(dict(t=3.4, n='siren', s=12, at=[-40, 0], to=[40, 0]))
drill = band(load(271662, 11.2, 14.6), 140, 5200)
for at, a, b, p in ((1.5, 0, 1.3, .8), (10.4, .4, 2.2, .75), (13.1, 1., 2.1, .8), (18.1, 0, 1.5, .78)):
    lay(loud(fade(pan(drill[int(a * R):int(b * R)], p), .02, .06), .07), at, 1); events.append(dict(t=at, n='drill', s=round(b - a, 2), at=[17, 3]))
walk = band(load(345020, 41.4, 45.6), 700, 7000)
for at in (15.6, 5.2): lay(fade(pan(walk, -.35), .05, .2), at, .9); events.append(dict(t=at, n='walk', s=4.2, at=[0, 0]))
w = np.sqrt(np.linspace(0, 1, lap))[:, None]; city[:lap] = city[:lap] * w + city[-lap:] * w[::-1]                        # 끝을 처음에 겹쳐 이음매를 없앱니다
city = city[:int(LOOP * R)]; city = np.tanh(city * 2.1) * .72
pad = int(.25 * R); save('city.m4a', np.concatenate([city[-pad:], city, city[:pad]]), 112)                                 # 압축이 앞뒤에 남기는 틈은 0.25초씩 덧댄 데서 버립니다
note['city'] = dict(from_=.25, loop=LOOP, events=sorted(events, key=lambda e: e['t']))

# ---------- 부르는 목소리 ----------
# 합성할 때마다 조금씩 달라지므로, 고른 것을 voice.npy로 남겨 두고 다시 씁니다
WORDS = '저기요. 이거 떨어뜨리셨어요.'
def speak():
    from supertonic import TTS
    t = TTS(model_dir=str(SRC / 'supertonic'), auto_download=True); w, _ = t.synthesize(WORDS, voice_style=t.get_voice_style('F1'), lang='ko', total_steps=16, speed=.9)
    return np.asarray(w, 'f8').reshape(-1)
if not (SRC / 'voice.npy').exists(): np.save(SRC / 'voice.npy', speak())
v = np.load(SRC / 'voice.npy')
SYLLABLES = dict(zip([(0, '저'), (1, '기'), (2, '요'), (3, '이'), (4, '거'), (5, '떨'), (6, '어'), (7, '뜨'), (8, '리'), (9, '셨'), (10, '어'), (11, '요')],
                     [.56, .75, .86, 1.25, 1.36, 1.525, 1.62, 1.77, 1.84, 1.91, 2.18, 2.28]))      # 스펙트로그램에서 읽은, 음절이 시작하는 때
cut = .46; v = v[int(cut * R):int(2.75 * R)]; v = band(v[:, None], 110)[:, 0]; v += .35 * band(v[:, None], 2200, 6500)[:, 0]   # 가까이서 말하는 것처럼 윗소리를 살립니다
late = int(.00032 * R); ear = np.stack([np.r_[np.zeros(late), v[:-late]] * .72, v], 1)                                              # 오른쪽에서 부릅니다: 왼쪽 귀에 조금 늦고 여리게
for sec, k in ((.011, .1), (.019, .07), (.031, .05)): d = int(sec * R); ear[d:] += ear[:-d, ::-1] * k                               # 벽에 부딪혀 돌아온 소리
ear = fade(ear / np.abs(ear).max() * .9, .01, .1); save('voice.m4a', ear, 96)
note['voice'] = dict(at=[round(t - cut, 3) for t in SYLLABLES.values()], end=round(2.46 - cut, 2))

# ---------- 화면이 읽을 값 ----------
ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
def bands(x, rate=20):
    m = x.mean(1) if x.ndim > 1 else x; step = R // rate; out = []
    for lo, hi in ((30, 160), (160, 700), (700, 2600), (2600, 9000)):
        y = sosfilt(butter(3, (lo, hi), 'band', fs=R, output='sos'), m); e = np.sqrt([(y[i:i + step] ** 2).mean() for i in range(0, len(y) - step + 1, step)]); e = np.clip((e / np.percentile(e, 98)) ** .7, 0, 1); out.append(np.round(e * 63).astype(int))
    return ''.join(ABC[v] for row in zip(*out) for v in row)
note['city']['bands'] = bands(city)
(OUT / 'sound.json').write_text(json.dumps(note, ensure_ascii=False, separators=(',', ':')).replace('from_', 'from'))
print('sound.json', (OUT / 'sound.json').stat().st_size, '바이트')
