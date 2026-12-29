"""헤드폰의 자리에서 본 사방의 그림 넷을 배열 하나로 묶습니다.

    python -I ball_npy.py <그림 폴더> <이름의 앞 글자> <놓을.npz>
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from develop import passes
f = lambda n: '%s/%s-%s.exr' % (sys.argv[1], sys.argv[2], n)
s = passes(f('sweep-ball-clean'))
d = dict(lamps=passes(f('lamps-ball'))['Combined'][..., :3], night=passes(f('night-ball'))['Combined'][..., :3], pas=s['Combined_Z0'][..., :3], gleam=s['Combined_T'][..., :3])
np.savez(sys.argv[3], **d); print({k: (v.shape, round(float(v.mean()), 4), round(float(v.max()), 2)) for k, v in d.items()})
