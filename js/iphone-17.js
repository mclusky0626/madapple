import { T, Stage, Watch, Spring, RAD, picture, lerp, smooth, span, reduced } from './stage.js';
import { Family } from './family.js';
import { Cross } from './cross.js';
import { path } from './shots.js';
import { ink, tint } from './site.js';
import { body } from './17-body.js';
import { chiffon } from './17-chiffon.js';

const $ = q=>document.querySelector(q);
const main=$('#main'), nav=$('#nav');
const stage=new Stage($('#stage'),{fov:18,lit:false});
stage.view.z=.5/Math.tan(9*RAD);
stage.fine=1.5;
const cross=new Cross(stage,{come:1.4,go:.95});
const scroll=new Spring(scrollY,202,29), zoom=new Spring(1,110,21);
const watch=new Watch(), at={};
const ramp=(s,a,b)=>smooth(span(s,a,b));
const stops=[0,1.5,3,4.5,6,7.58,9.5];
const sections=[...main.querySelectorAll('section')];
const palette=[
  // 바탕, 실의 색, 자락을 당기는 쪽, 광택
  [0xfcf4ef,0xb381d1,0,0],
  [0xf5f4e9,0x748d68,1,.12],
  [0xeff5fc,0x739dd4,0,.18],
  [0xf5eee5,0xc0b6ae,1,.42],
  [0x252126,0x08050d,0,.75],
  [0xfff5ee,0xd20b17,1,.42],
].map(([paper,dye,mirror,sheen])=>{
  const rgb=n=>new T.Vector3(n>>16,n>>8&255,n&255);
  return {paper:rgb(paper),dye:rgb(dye).divideScalar(255),mirror,sheen};
});
const finish={paper:new T.Vector3(),dye:new T.Vector3(),mirror:0,sheen:.1};
const selection=palette.slice(0,5).map((_,i)=>new Spring(+(i===0),110,21));
const backdrop=new T.Vector3(), shadow=new T.Vector4();
const seamIn=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(
  0,-1,0,0, 0,0,-1,0, 1,0,0,0, 0,0,0,1));
const seamOut=new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,0,0));
let kin, move, manual;

function choices(selector, change) {
  const items=[...document.querySelectorAll(selector+' button')];
  const press=i=>items.forEach((item,j)=>item.setAttribute('aria-pressed',i===j));
  items.forEach((item,i)=>item.addEventListener('click',()=>{
    press(i);
    change(i,item);
    stage.wake();
  }));
  return press;
}
choices('.swatches',(i,item)=>{
  $('#color').textContent=item.getAttribute('aria-label');
  selection.forEach((spring,j)=>spring.to=+(i===j));
});
const lens=$('#lens'), focal=$('#focal');
const mainMM=Number(lens.min), teleMM=Number(lens.max);
const scale=lens.parentElement;
for(let mm=mainMM;mm<=teleMM;mm++) scale.prepend(document.createElement('span'));
const selectZoom=choices('.zoom',i=>manual=i+1);
lens.addEventListener('input',()=>{
  manual=lens.valueAsNumber/mainMM;
  zoom.jump(manual);
  stage.wake();
});

// 드래그, 두 배율 단추, 스크롤이 모두 같은 화각과 눈금을 쓴다.
function frameLens(){
  const mm=Math.round(zoom.v*mainMM);
  scale.style.setProperty('--position', (zoom.v-1)*100+'%');
  if(mm===at.mm) return;
  at.mm=mm;
  lens.value=mm;
  const end=mm===mainMM ? 0 : mm===teleMM ? 1 : -1;
  selectZoom(end);
  focal.textContent=mm+' mm'+(end===0 ? ' · Main' : end===1 ? ' · Telephoto' : '');
  lens.setAttribute('aria-valuetext',focal.textContent);
}
$('.source').addEventListener('click',()=>$('dialog').showModal());

function layout(){
  const {w,h,low}=stage;
  const a=w/h, tall=w<=h, short=h<700, fit=(x,y)=>Math.min(a*x,y);
  const left=tall ? .5 : .279, right=tall ? .5 : .723;
  const mid=tall ? (short ? .714 : .67) : .46;
  const size=tall ? fit(.94,short ? .445 : .505) : fit(.618,.767);
  const full=tall ? size*.965 : size;
  const cover={
    x:tall ? .5 : .611, y:(tall ? .617 : .48)*low/h,
    size:tall?fit(1.16,.539*low/h):fit(.541,.765*low/h),
    tip:-4, yaw:157, bank:-16, focus:0,
  };
  // 로고를 중심으로 돌다가 마지막 검은 기기에서 렌즈의 중심으로 다가간다.
  move=path([
    [0,cover],
    [.45,{tip:-8,yaw:167,bank:-12}],
    [.77,{x:.48,y:tall ? .56 : .48,size:size*1.23,yaw:210,tip:-18,bank:9}],
    [1.36,{x:left,y:mid,size,tip:6,yaw:201,bank:12}],
    [1.76,{tip:3,yaw:182,bank:9}],
    [2.25,{x:.51,size:size*1.22,tip:-4,yaw:100,bank:-17}],
    [2.83,{x:right,size:full,tip:4,yaw:13,bank:-9}],
    [3.25,{tip:0,yaw:-5,bank:-4}],
    [3.75,{x:.5,size:size*1.31,yaw:-100,tip:15,bank:25}],
    [4.38,{x:left,size,tip:-23,yaw:-146,bank:23}],
    [4.74,{tip:-9,yaw:-170,bank:11}],
    [5.26,{x:.52,y:.54,size:size*1.16,tip:-12,yaw:-201,bank:-11,focus:.43}],
    [5.86,{x:right,y:tall ? .71 : .523,size:tall?fit(2.07,1.23):fit(1.18,1.92),tip:-17,yaw:-171,bank:-16,focus:1}],
    [6.21,{tip:6,yaw:-190,bank:-5}],
    [6.66,{x:.55,y:.51,size:fit(1.65,1.45),tip:-11,yaw:-272,bank:14,focus:.54}],
    [7.21,{x:left,y:mid,size:full,tip:3,yaw:-355,bank:3,focus:0}],
    [7.68,{yaw:-360,tip:0,bank:0}],
    [8.22,{yaw:-364,tip:-2}],
    [8.64,{x:.5,size:size*1.1,yaw:-445,bank:-14}],
    [9.11,{x:right,y:tall?(low<690 ? .592 : .56)*low/h:.47,
      size:tall?fit(.99,(low<690 ? .354 : .424)*low/h):size,tip:5,yaw:-521,bank:-10}],
    [9.5,{tip:-4,yaw:-552,bank:-5}],
  ],cover);
  watch.a.length=0;
  cross.measure();
}

function place(s,colors,entry,exit){
  const {w,h,low}=stage, {group,light,drape}=kin;
  const p=move(s), line=entry+exit;
  const turn=1-colors.reduce((sum,v)=>sum+v*v,0);
  group.rotation.set(p.tip*RAD,p.yaw*RAD+.44*turn,p.bank*RAD,'ZYX');
  if(line && cross.goal){
    const g=cross.goal;
    p.x=lerp(p.x,g.x/w,line);
    p.y=lerp(p.y,g.y/h,line);
    p.size=lerp(p.size,exit ? g.w/h/.492 : g.w/(h+.16*g.w/stage.view.z),line);
    group.quaternion.slerp(exit?seamOut:seamIn,line);
    cross.show(ramp(line,.91,1));
  }
  group.scale.setScalar(p.size);
  group.position.set(-.056,-.35,.04).multiplyScalar(p.focus*p.size).applyQuaternion(group.quaternion);
  stage.view.sx=(p.x-.5)*w;
  stage.view.sy=(p.y-.5)*h;
  stage.canvas.style.opacity=1-ramp(line,.86,1);
  light(colors,s,ramp(s,5.2,6.6),zoom.v);

  // 옷자락 아래에 다음 색이 있을 때 바탕과 글자를 바꾼다.
  const i=Math.min(4,Math.floor(s/1.5));
  const lift=ramp(s,i*1.5+.12,i*1.5+1.34);
  const style=s<7.5?palette[i]:palette[5];
  let under=palette[i+1], progress=ramp(lift,.36,.57), travel=lift;
  if(s>=7.5){
    finish.paper.set(0,0,0);
    finish.dye.set(0,0,0);
    colors.forEach((c,j)=>{
      finish.paper.addScaledVector(palette[j===4 ? 0 : j].paper,c);
      finish.dye.addScaledVector(palette[j].dye,c);
    });
    under=finish;
    travel=progress=ramp(s,8.22,9.14);
  }
  backdrop.copy(style.paper).lerp(under.paper,progress);
  const paint='#'+backdrop.toArray().map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
  main.style.backgroundColor=paint;
  tint(paint);
  nav.classList.toggle('is-away',s<.92 || (travel>.12 && travel<.87));
  ink(backdrop.x<148);
  const top=lerp(low/h,1,ramp(s,.12,1.45));
  const length=p.size/top;
  const cast=smooth(span(p.focus,0,.73));
  shadow.set(p.x+.004,p.y/top+.563*length+cast,.105*length/(w/h),.018*length);
  // 움직이는 폭은 앞에, 새로 들어오는 옷감은 발밑에 놓인다.
  drape(s,travel,style,under,shadow,top,1-line);
}

function frame(dt){
  const quiet=reduced(), y=Math.max(0,scrollY);
  if(quiet||Math.abs(y-scroll.v)>2.45*stage.h) scroll.jump(y);
  scroll.to=y;
  let s=Math.max(0,Math.min(stops.at(-1),scroll.step(dt)/stage.h));
  if(quiet) s=stops.find((t,i)=>s<(t+stops[i+1])/2)??stops.at(-1);
  if(s>.05 && cross.in<1) cross.settle();
  cross.step(dt);
  const step=p=>quiet?p.jump(p.to).v:p.step(dt);
  const selected=selection.map(step);
  if(s<6.9||s>8.57) manual=undefined;
  zoom.to=manual??1+ramp(s,7.61,8.02);
  step(zoom);
  if(!watch.moved([s,cross.in,cross.out,zoom.v],selected)) return false;
  at.s=s;
  frameLens();
  const index=Math.min(4,Math.floor(s/1.5));
  const t=ramp(s-index*1.5,.5,.72);
  const colors=[0,0,0,0,0];
  colors[index]=1-t;
  colors[Math.min(index+1,4)]+=t;
  const last=ramp(s,8.45,8.94);
  for(let i=0;i<colors.length;i++) colors[i]=lerp(colors[i],selected[i],last);
  const entry=1-smooth(cross.in), exit=smooth(cross.out);
  place(s,colors,entry,exit);
  sections.forEach((el,i)=>{
    const start=i===6?8.81:i*1.5-.69;
    const end=i===5?8.31:i*1.5+.36;
    const opacity=(i===0?1:ramp(s,start,start+.33))*(i===6?1:1-ramp(s,end,end+.28))*(1-entry-exit);
    el.style.opacity=opacity;
    el.inert=opacity<.01;
  });
  return true;
}

function fallback(e){
  if(e instanceof Error) console.warn(e);
  stage.onframe=stage.onresize=null;
  main.className='flat';
  main.style.backgroundColor='';
  ink(false);
  tint('');
  nav.classList.remove('is-away');
  for(const el of sections){ el.inert=false; el.style.opacity=''; }
}
stage.host.addEventListener('stage-lost',fallback,{once:true});
stage.onresize=()=>{if(kin){ layout();frame(.001); }};
stage.start(async st=>{
  const family=new Family();
  const [photo,wall]=await Promise.all([
    picture('assets/iphone-17/scarlet.webp'),picture('assets/iphone-17/blue.webp'),family.load('iphone'),
  ]);
  kin={...body(family.of.i17,{photo,wall}),drape:chiffon(st)};
  st.scene.add(kin.group);
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(()=>{
  cross.start();
  watch.a.length=0;
  let last=performance.now();
  stage.onframe=dt=>{
    const now=performance.now();
    const t=Math.min(.19,Math.max(dt,(now-last)/1000));
    last=now;
    return frame(t);
  };
  document.documentElement.dataset.ready='';
  window.__ready=true;
}).catch(fallback);
function tick(n=60){ for(let i=0;i<n;i++)frame(1/60); stage.draw(); }
window.__page={stage,scroll,at,cross,tick,get kin(){return kin;}};
