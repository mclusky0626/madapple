// node tools/basic/pages.cjs (playwright, Chromium, Noto Sans CJK KR, sharp)
// 앱 도구와 A4 문서는 서로 다른 속도로 움직이므로 따로 굽는다.
const { chromium } = require('playwright');
const sharp = require('sharp');
const fs = require('node:fs');
const directory = __dirname + '/../../assets/basic/';
const read = file => fs.readFileSync(__dirname + '/' + file, 'utf8');
const src = name => 'data:image/webp;base64,' + fs.readFileSync(directory + name + '.webp').toString('base64');

let html = read('editor.html');
const path=d=>'<path d="'+d+'"/>'
let paths={
back:'M15.5 3.8L7 12l8.5 8.2',
sidebar:'M7.8 3.4v17M4.7 7h.45m-.45 3h.45m-.45 3h.45 M6 3.2h12Q22 3.2 22 7v10q0 4-4 4H6q-4 0-4-4V7q0-3.8 4-3.8Z',
down:'M6 10l6 6 6-6', right:'M9 4l8 8-8 8',
list:'M8 5.7h13.5M8 12h13.5M8 18.3h13.5M3.8 5.7h.4M3.8 12h.4M3.8 18.3h.4',
layout:'M7 1h10M5 4h14M5 7h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V9q0-2 2-2Z',
shapes:'M6.9 17a7.4 7.4 0 1 1 8-10.1M10.5 7.4h9q3 0 3 3v8.7q0 3-3 3h-9q-3 0-3-3v-8.7q0-3 3-3Z',
table:'M9 18H4q-2 0-2-2V4q0-2 2-2h12q2 0 2 2v2M2 7h10M7 2v16M2 12h7M16 8v7l4.9 5m-4.9-5 6.2-3.6M23 15a7 7 0 1 0-14 0 7 7 0 1 0 14 0Z',
clip:'M11 18.6 20.8 9a4.5 4.5 0 0 0-6.4-6.4L3.6 13.5a5.6 5.6 0 0 0 8 7.9l9.7-9.7M18 6.7l-9.9 9.9a1.4 1.4 0 1 1-2-2l9.5-9.4',
brush:'M10 8 15.6 2q.8-1 1.8 0l5.1 5q.8.7-.1 1.7l-6 5.9M13.1 17.6l-1.6 1.5-2-2-3.8 4.7c-2.1 2.4-5.3-.7-3-2.8l4.8-3.9-2.2-2.2L7 11.3M6.7 9.7l2-2 8.6 8.6-2.2 2.1Z',
undo:'M8 3.5 2.2 9.2 8 15M2.8 9.2h11.7c9.6 0 9.4 11.5.9 11.5H11',
share:'M8 8H5q-2 0-2 2v10q0 2 2 2h14q2 0 2-2V10q0-2-2-2h-3M12 15V1M8 5l4-4 4 4',
check:'M4 12l6 8L20 4',add:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM12 8v8M8 12h8'
}
const svg=Object.fromEntries(Object.entries(paths).map(([name,p])=>[name,path(p)]))
const disk=(x,y,r)=>'<circle fill="currentColor" stroke="none" cx="'+x+'" cy="'+y+'" r="'+r+'"/>'
svg.more=[5,12,19].map(x=>disk(x,12,1.65)).join('')
svg.dots=Array.from({length:25},(_,i)=>disk(3+i%5*4.5,3+Math.floor(i/5)*4.5,1.04)).join('')
svg.magic=path('M11 4H3Q1 4 1 6v13q0 2 2 2h16q2 0 2-2v-8')+disk(6,9,2)+'<path stroke="none" fill="currentColor" d="M1 17l5-4 3 2 5-5 7 7v4H1ZM16-2Q17 4 22 5Q17 6 16 11Q15 6 10 5Q15 4 16-2M22 0l.8 2 2 .8-2 .6-.8 2.3-.8-2.3-2-.6 2-.8Z"/>'
svg.wifi='<path fill="currentColor" stroke="none" d="M0 8Q12-2 24 8L21 11Q12 3 3 11ZM4 13Q12 6 20 13l-3 3q-5-4-10 0ZM8 17q4-3 8 0l-4 4Z"/>'
html=html.replace(/@([a-z]+)/g,(m,k)=>svg[k]?'<span class="key"><svg class="icon" viewBox="0 0 24 24">'+svg[k]+'</svg></span>':m)
 .replace('</style>','.drop .key,.status .key,.row .key{min-width:0;height:auto}.group.color .icon{stroke-width:2.1px}.wide>span.color{border-radius:50%}.wide>span.color .key{width:38px;height:35px}.status .key{margin-right:1px} </style>')

async function make() {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    const page = await b.newPage({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2 });
    const take = async name => {
      await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
      await sharp(await page.screenshot({ omitBackground: true })).webp({ quality: 93, smartSubsample: true, effort: 6 })
        .toFile(directory + name + '.webp');
    };
    await page.setContent(html);
    await page.evaluate(day => {
      for (let i = 0; i < 6; ++i) document.querySelector('#examples').insertAdjacentHTML('beforeend',
        '<div class="sample"><img alt="" src="' + day + '"></div>');
      for (const x of [0, 50, 100]) for (const y of [0, 50, 100]) if (x !== 50 || y !== 50)
        document.querySelector('#selection').insertAdjacentHTML('beforeend',
          '<i class="dot" style="left:' + x + '%;top:' + y + '%"></i>');
    }, src('day'));
    await take('edit');
    await page.evaluate(() => {
      document.querySelector('#editing').remove();
      document.querySelector('#drawing').style.opacity = 1;
    });
    await take('draw');
    await page.setViewportSize({ width: 846, height: 1196 });
    await page.setContent(read('letter.html').replace('%day%', src('day')).replace('%night%', src('night')));
    await take('letter');
  } finally { await b.close(); }
}
make().catch(err => { console.error(err); process.exitCode = 1; });
