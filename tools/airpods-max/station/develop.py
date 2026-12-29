"""Blender가 쓴 여러 겹의 EXR을 읽습니다. passes(파일)은 {겹의 이름: 세로 x 가로 x 빛깔}을 돌려줍니다."""
import sys, numpy as np, OpenEXR
from PIL import Image
def passes(f):
    """{겹의 이름: 세로 x 가로 x 빛깔}"""
    out = {}
    with OpenEXR.File(f, separate_channels=True) as x:
        for part in x.parts:
            for k, c in part.channels.items():
                n, s = k.rsplit('.', 1); n = n.split('.')[-1] if '.' in n else n; out.setdefault(n, {})[s] = np.asarray(c.pixels, 'f')
    return {n: np.stack([d[s] for s in (('R', 'G', 'B') if 'R' in d else ('X', 'Y', 'Z') if 'X' in d and 'Y' in d else sorted(d))], -1) for n, d in out.items()}
def film(c, e=1.):
    c = np.maximum(c, 0) * e; c = np.clip(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0, 1)
    return np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-5) ** (1 / 2.4) - .055)
if __name__ == '__main__':
    T = []
    for a in sys.argv[3:]:
        f, _, p = a.partition(':'); P = passes(f)
        if len(sys.argv) > 4 or p == '?': print(f.split('/')[-1], {k: (v.shape[-1], round(float(v.mean()), 4)) for k, v in P.items()})
        T.append((film(P[p or 'Combined'][..., :3], float(sys.argv[2])) * 255).astype('uint8'))
    Image.fromarray(np.concatenate(T)).save(sys.argv[1], quality=92)
