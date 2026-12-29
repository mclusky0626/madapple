"""청취 모드가 바뀔 때 나는 두 소리를 만듭니다: python tones.py ../../assets/airpods-max

    pip install numpy        # 그리고 ffmpeg

Apple의 공식 영상(AirPods 5, 2026)에서 자막이 [ACTIVE NOISE CANCELLATION TONE]과 [TRANSPARENCY CHIME]이라고 짚어 주는 순간을 찾아,
음악 위로 새로 솟는 음의 높이와 크기, 길이를 10ms마다 쟀습니다. 영상의 소리는 쓰지 않고, 잰 값만으로 사인파를 쌓아 다시 만듭니다.

  노이즈 캔슬링: 도(523Hz)와 한 옥타브 위의 도, 아래의 솔(196Hz)이 함께 0.1초쯤 울리고 닫힙니다. 문이 푹신하게 닫히는 소리입니다.
  주변음 허용:   도(523Hz)가 먼저 울리고 0.09초 뒤에 솔(784Hz)이 위로 얹혀 0.4초 동안 열립니다.
"""
import subprocess, sys
from pathlib import Path
import numpy as np

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
R = 48000
db = lambda v: 10 ** (np.asarray(v, float) / 20)

def note(f, keys, rise=.006, fall=.03):
    """keys는 [초, dB]. 사이는 dB로 곧게 잇습니다"""
    t, v = np.array(keys, float).T; n = int((t[-1] + fall) * R); x = np.arange(n) / R
    env = db(np.interp(x, t, v)) * np.clip(x / rise, 0, 1) ** 1.5 * np.clip((t[-1] + fall - x) / fall, 0, 1) ** 2
    return np.sin(2 * np.pi * f * x) * env
def lay(track, at, x): i = int(at * R); track[i:i + len(x)] += x

HOLD = [(0, 0), (.1, -1), (.13, -5), (.16, -8), (.19, -12), (.22, -15), (.25, -19), (.3, -25), (.38, -36), (.46, -48)]   # 다 같이 머물다가 다 같이 닫힙니다
quiet = [(523.25, -19), (1046.5, -26), (196., -19), (392., -38), (2093., -40)]
FIRST = [(0, -19), (.03, -17), (.12, -17), (.17, -19), (.23, -22), (.26, -24), (.29, -30), (.36, -40)]
SECOND = {784.: [(0, -12), (.03, -15), (.09, -17), (.15, -19), (.21, -20), (.27, -23), (.33, -23), (.4, -25), (.44, -31), (.48, -40)],
          1046.5: [(0, -18), (.03, -22), (.09, -24), (.12, -25), (.15, -30), (.18, -33), (.21, -38), (.26, -48)],
          1568.: [(0, -21), (.03, -26), (.06, -29), (.09, -32), (.15, -34), (.21, -39), (.3, -46)],
          2093.: [(0, -28), (.03, -36), (.06, -38), (.12, -42), (.18, -50)]}

track = np.zeros(int(2.0 * R))
for f, v in quiet: lay(track, .1, note(f, [(t, d + v) for t, d in HOLD]))           # 0.1초: 노이즈 캔슬링
lay(track, 1.1, note(523.25, FIRST, rise=.012))                                       # 1.1초: 주변음 허용
for f, k in SECOND.items(): lay(track, 1.1 + .09, note(f, k, rise=.004))
track *= .8 / np.abs(track).max()
x = np.stack([track, track], 1).astype('<f4')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', str(OUT / 'tones.m4a')], input=x.tobytes(), check=True)
print('tones.m4a', (OUT / 'tones.m4a').stat().st_size, '바이트')
