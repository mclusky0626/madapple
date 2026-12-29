// node tools/iphone-17/stills.cjs http://127.0.0.1:3000/ [Chromium 실행 파일]
// WebGL을 못 쓰는 브라우저를 위해 표지와 네 장면을 같은 카메라에서 찍는다.
const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');

async function render(){
  const url=new URL('iphone-17.html',process.argv[2]||'http://127.0.0.1:3000/');
  const browser=await chromium.launch({executablePath:process.argv[3],args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({viewport:{width:1152,height:720},deviceScaleFactor:1.5});
    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__ready);
    await page.evaluate(()=>{ __page.stage.onframe=()=>false; __page.cross.settle(); });
    for(const [s,name] of [[0,'lavender'],[1.5,'sage'],[3,'mist'],[4.5,'white'],[6,'black']]){
      if(s===1.5){
        await page.setViewportSize({width:720,height:900});
        await page.waitForFunction(()=>__page.stage.h===900);
      }
      const image=await page.evaluate(s=>{
        const a=__page, src=a.stage.canvas;
        scrollTo(0,s*a.stage.h);
        a.scroll.jump(scrollY);
        a.tick();
        if(!s) return src.toDataURL('image/webp',.94);
        const cut=document.createElement('canvas');
        cut.width=src.width;
        cut.height=Math.round(src.height*.68);
        cut.getContext('2d').drawImage(src,0,cut.height-src.height);
        return cut.toDataURL('image/webp',.92);
      },s);
      if(!image.startsWith('data:image/webp;base64,')) throw Error(name);
      writeFileSync(join(__dirname,'../../assets/iphone-17',name+'.webp'),Buffer.from(image.split(',')[1],'base64'));
    }
  } finally { await browser.close(); }
}
render().catch(e=>{console.error(e);process.exitCode=1});
