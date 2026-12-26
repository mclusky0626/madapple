"""iMac의 USDZ 일곱 개를 페이지에서 쓸 도형 하나와 색 표 하나로 다듬습니다. 차례는 make.sh에 있습니다.

    python model.py shape 더미폴더 USDZ폴더 나올폴더     세우고, 나누고, 보이지 않는 속을 덜어 냅니다 (tools/home/family.py)
    python model.py colors 더미폴더 구운폴더             일곱 가지 색을 구운폴더/imac.json에 더합니다

도형은 일곱 색이 모두 같아 파란색에서만 가져옵니다. 파일마다 재질의 이름은 다르지만 차례는 같아, 차례로 짝을 찾습니다.
"""
import json, sys
from pathlib import Path
import numpy as np

COLORS = 'blue purple pink orange yellow green silver'.split()
what, ex = sys.argv[1], Path(sys.argv[2])
if what == 'shape':
    sys.argv = ['family.py', *sys.argv[2:5]]
    sys.path.insert(0, str(Path(__file__).parent.parent / 'home'))
    import family
    CORD = {'wSsed', 'culik', 'mOZBi', 'EnhYr', 'Rjezm'}       # 바닥에서 끊긴 전원선과 그 플러그는 두고 옵니다
    family.SPEC['imac']['part'] = lambda q: None if q['name'] in CORD else family.imac(q)
    family.build('imac', family.SPEC['imac'])
else:
    book = Path(sys.argv[3]) / 'imac.json'; j = json.loads(book.read_text())
    all_ = {c: json.loads((ex / f'imac-{c}.json').read_text())['mats'] for c in COLORS}
    val = lambda v, alt: alt if v is None else v.get('mean', alt) if isinstance(v, dict) else v
    one = lambda v, alt: float(np.mean(val(v, alt)))
    dye = lambda m: np.array(val(m.get('diffuseColor'), [.18] * 3), 'f8')
    at = {m['name'][:5]: i for i, m in enumerate(all_['blue'])}; wear = [[] for _ in COLORS]
    for row, m in enumerate(j['mats']):
        i = at[m['name']]; base = all_['blue'][i]
        if all(np.abs(dye(all_[c][i]) - dye(base)).max() < .01 for c in COLORS): continue
        for k, c in enumerate(COLORS):
            q = all_[c][i]; metal = m['metal'] + one(q.get('metallic'), 0) - one(base.get('metallic'), 0)
            wear[k].append([row, *(round(float(x), 3) for x in np.clip(np.array(m['color']) * dye(q) / np.maximum(dye(base), 1e-3), 0, 1.3)), m['rough'], round(metal, 3)])
    j['wear'] = wear; book.write_text(json.dumps(j)); print('색', len(wear), '벌, 바뀌는 재질', len(wear[0]))
