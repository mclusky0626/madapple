"""AirPods 페이지의 빗소리를 만듭니다. 녹음을 쓰지 않고 식으로만 짓습니다.

    pip install numpy        # 그리고 ffmpeg
    python tools/airpods/rain.py assets/airpods

비 한 방울이 내는 소리는 짧게 떨다 멎는 음 하나입니다. 작을수록 높습니다. 그 음 수만 개를 흩뿌리고, 하나하나 가려들을 수 없는
먼 비는 잡음으로 깝니다. 12초가 이음매 없이 되풀이되도록 끝을 넘어간 소리는 처음에 다시 얹습니다.
페이지는 소리의 빠르기를 비의 시계에 맞춥니다. 고요가 시작되면 소리도 함께 낮아지다 멎습니다 (js/score.js의 rain, js/rain.js).
"""
import subprocess
import sys

import numpy as np

OUT, R, LOOP, HEAD = sys.argv[1], 44100, 12, .25
N = R * LOOP
rng = np.random.default_rng(5)
f = np.fft.rfftfreq(N, 1 / R)


def noise(shape):
    """주파수마다의 세기만 정하고 위상은 흩뜨립니다. 처음과 끝이 저절로 이어집니다"""
    x = np.stack([np.fft.irfft(shape * np.exp(2j * np.pi * rng.random(len(f))), N) for _ in range(2)], 1)
    return x / x.std()


def bell(at, wide):
    return np.exp(-.5 * (np.log2(np.maximum(f, 1) / at) / wide) ** 2)


def swell(depth, waves):
    t = np.arange(N) / N * 2 * np.pi
    return (1 + depth * sum(np.sin(k * t + rng.random() * 7) for k in waves) / len(waves))[:, None]


rain = noise(bell(3400, 1.25) / np.sqrt(np.maximum(f, 1))) * .050 * swell(.34, (1, 2, 3, 5, 7))      # 앞쪽의 비
rain += noise(bell(520, .9) / np.sqrt(np.maximum(f, 1))) * .030 * swell(.4, (1, 2, 4))              # 물 위와 지붕의 먼 비
rain += noise(bell(95, .7) / np.sqrt(np.maximum(f, 1))) * .016                                      # 도시의 웅웅거림


def drops(many, low, high, long, loud, chirp=.0):
    for _ in range(many):
        pitch = low * (high / low) ** rng.random()
        n = int(R * long * (low / pitch) ** .5 * 6)
        t = np.arange(n) / R
        hit = np.sin(2 * np.pi * pitch * t * (1 + chirp * t / long)) * np.exp(-t / (long * (low / pitch) ** .5)) * np.minimum(1, t * 6000)
        hit[:60] += rng.normal(0, .5, 60) * np.linspace(1, 0, 60)
        side = (rng.random() + 0) * np.pi / 2
        where = (rng.integers(N) + np.arange(n)) % N
        rain[where] += hit[:, None] * loud * rng.random() ** 4 * np.array([np.cos(side), np.sin(side)])


drops(9000, 1800, 9000, .004, .16)
drops(1500, 900, 3600, .009, .20, .06)
drops(110, 420, 1150, .017, .34, .03)                                                              # 이어버드의 몸체에 떨어지는 굵은 방울
rain = np.tanh(rain * 1.5) / 1.5
rain *= .34 / np.sqrt((rain ** 2).mean()) * .34
head = int(HEAD * R)
track = np.concatenate([rain[-head:], rain, rain[:head * 2]])                                       # 압축을 풀 때 앞에 붙는 침묵과 상관없이 이어지도록 앞뒤를 여벌로 둡니다
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '2', '-i', '-', '-c:a', 'aac', '-aac_pns', '0', '-b:a', '96k', '-movflags', '+faststart', f'{OUT}/rain.m4a'], input=np.clip(track, -1, 1).astype('<f4').tobytes(), check=True)
print('rain.m4a', round(len(track) / R, 2), '초, 최대', np.abs(track).max().round(2), '평균', round(float(20 * np.log10(np.sqrt((track ** 2).mean()))), 1), 'dB')
