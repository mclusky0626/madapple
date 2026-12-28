"""Mac mini가 달리며 읽는 책 열여덟 쪽을 찍습니다: python3 tools/macmini/pages.py 작업폴더

『이상한 나라의 앨리스』(루이스 캐럴, 1865년, 저작권이 끝난 글)의 첫머리입니다. 글은 NLTK가 나누는 구텐베르크 묶음에서 옵니다.
  https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/gutenberg.zip → 작업폴더/gut
쪽마다 680×962, 여섯 쪽씩 세 줄로 이어 작업폴더/pages.png에 담습니다. Playwright가 있어야 합니다.
"""
import html, re, subprocess, sys
from pathlib import Path

work = Path(sys.argv[1]).resolve()
text = (work / 'gut/gutenberg/carroll-alice.txt').read_text().split('CHAPTER VI.')[0]
body = []
for part in re.split(r'\n\s*\n', text)[1:]:
    part = part.strip()
    if not part or set(part) <= set('* \n'):
        continue
    if part.startswith('CHAPTER'):
        body.append(f'<h1>{html.escape(part)}</h1>')
    else:
        line = html.escape(' '.join(part.split()), quote=False)
        line = re.sub(r"(^|[\s(\-])'", r'\1‘', line).replace("'", '’').replace('--', '—')
        body.append(f'<p>{re.sub(r"_([^_]+)_", r"<i>\1</i>", line)}</p>')
(work / 'pages.html').write_text(f'''<!doctype html><meta charset=utf-8><style>
body {{ margin: 0; width: 4080px; background: #fff; }}
main {{ height: 830px; width: 4080px; columns: 6; column-gap: 132px; column-fill: auto; box-sizing: border-box; padding: 0 66px; margin-top: 66px; height: 830px; }}
section {{ width: 4080px; height: 962px; overflow: hidden; position: relative; }}
section main {{ position: absolute; left: 0; top: 0; }}
h1 {{ font: 700 30px/1.3 "Liberation Serif", serif; margin: 0 0 24px; }}
p {{ font: 21.5px/1.5 "Liberation Serif", serif; margin: 0; text-indent: 1.3em; text-align: justify; hyphens: auto; }}
</style><html lang=en><body>''' + ''.join(f'<section><main style="left:{-4080 * i}px">{"".join(body)}</main></section>' for i in range(3)))
shot = work / 'pages.cjs'
shot.write_text('''const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 4080, height: 2886 } });
await p.goto('file://' + process.argv[2] + '/pages.html'); await p.screenshot({ path: process.argv[2] + '/pages.png' }); await b.close(); })();''')
subprocess.run(['node', shot, work], check=True)
