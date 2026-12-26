"""색이 여럿인 기기의 다른 옷을 재질표에 더합니다: python wear.py 더미폴더 사진폴더 family.json

    neo   Apple의 AR 파일에 네 가지 색이 함께 들어 있습니다. extract.py로 색마다 풀어 둔 것에서 같은 이름의 재질을 찾아 옮깁니다
    i17   AR 파일에는 라벤더 하나뿐입니다. 제품 페이지에서 다섯 가지 색을 같은 자세로 찍은 사진(colors_색.jpg)에서 뒤판, 테두리, 로고의 색을 재고, 밝기는 라벤더의 사진과 모델이 어긋난 만큼 맞춥니다
           사진은 재는 데만 쓰고 저장소에는 담지 않습니다

적는 모양: "wear": [[[줄, r, g, b, 거칠기, 금속], …], …]. 줄은 재질표의 번호이고, 첫 벌은 지금 입고 있는 색입니다
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
EX, SHOT, BOOK = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]); book = json.loads(BOOK.read_text())
val = lambda v, alt: alt if v is None else v['mean'] if isinstance(v, dict) else v
one = lambda v, alt: float(np.mean(val(v, alt)))
r3 = lambda v: [round(float(x), 3) for x in v]

def neo():
    b, base = book['neo'], json.loads((EX / 'neo.json').read_text()); out = []
    for name in ('', 'Blush', 'Indigo', 'Silver'):
        j = json.loads((EX / f'neo-{name}.json').read_text()) if name else base; rows = []
        for i, short in enumerate(b['names']):
            p, q = (next(m for m in x['mats'] if m['name'][:5] == short) for x in (base, j)); c = b['mats'][i]
            other = [json.loads((EX / f'neo-{n}.json').read_text()) for n in ('Blush', 'Indigo', 'Silver')]
            if not any(np.abs(np.subtract(val(next(m for m in x['mats'] if m['name'][:5] == short).get('diffuseColor'), [0, 0, 0]), val(p.get('diffuseColor'), [0, 0, 0]))).max() > .02 for x in other): continue
            at, was = np.array(val(q.get('diffuseColor'), [0, 0, 0]), 'f8'), np.array(val(p.get('diffuseColor'), [0, 0, 0]), 'f8')
            rows.append([i, *r3(np.array(c[:3]) * at / np.maximum(was, 1e-3)), round(c[3] + one(q.get('roughness'), .5) - one(p.get('roughness'), .5), 3), round(min(1, max(0, c[4] + one(q.get('metallic'), 0) - one(p.get('metallic'), 0))), 3)])
        out.append(rows)
    return out

def i17():
    b = book['i17']; lin = lambda g: np.where(g <= .04045, g / 12.92, ((g + .055) / 1.055) ** 2.4)
    pic = {c: lin(np.asarray(Image.open(SHOT / f'colors_{c}.jpg').convert('RGB')).astype('f8') / 255) for c in ('lavender', 'mist_blue', 'sage', 'white', 'black')}
    spots = dict(back=(200, 480, 860, 1000), rim=(300, 410, 700, 712), logo=(615, 660, 875, 905))     # 사진 속 뒤판, 테두리, 로고 (위, 아래, 왼쪽, 오른쪽, px)
    read = {c: {k: np.median(p[a:b_, l:r].reshape(-1, 3), 0) for k, (a, b_, l, r) in spots.items()} for c, p in pic.items()}
    part = dict(BZMPi='rim', SSCOT='rim', qctyu='rim', lBQHE='rim', ThlRT='rim', sWPfd='logo', kqZba='logo', botRk='logo', KChxK='back', oKEip='logo', NWVRq='back', TeFnK='back', EbFQb='back'); out = []
    for c in pic:
        dye = lambda n, m: np.array(m[:3]) if c == 'lavender' else np.clip(read[c][part[n]] * np.mean(np.array(m[:3]) / read['lavender'][part[n]]), 0, 1)
        out.append([[i, *r3(dye(n, m)), round(m[3], 3), round(m[4], 3)] for i, (n, m) in enumerate(zip(b['names'], b['mats'])) if n in part])
        print('  i17', c, {k: r3(v) for k, v in read[c].items()})
    return out
book['neo']['wear'], book['i17']['wear'] = neo(), i17()
BOOK.write_text(json.dumps(book, separators=(',', ':')))
print({k: [len(w) for w in book[k]['wear']] for k in ('neo', 'i17')}, BOOK.stat().st_size)
