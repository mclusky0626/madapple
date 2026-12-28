/* iPhone Air. 카메라의 한 화면 높이가 1, 스크롤도 한 화면이 1이다. */
import { T, Stage, RAD, Spring, Watch, picture, smooth, span, lerp, reduced } from './stage.js';
import { Family } from './family.js';
import { Cross } from './cross.js';
import { path } from './shots.js';
import { tint } from './site.js';
import { handset } from './float-phone.js';
import { pool } from './float-pool.js';
import { processor } from './float-chip.js';

const $ = q => document.querySelector(q);
const nav = $('#nav');
const stage = new Stage($('#stage'), { fov:18 });
stage.view.z = .5 / Math.tan(9*RAD);
stage.view.near = .25;
stage.fine = 1.42;
const cross = new Cross(stage, { come:1.45, go:.96 });
const watch = new Watch(), scroll = new Spring(scrollY,226,30);
const ramp = (s,a,b) => smooth(span(s,a,b));
const during = (s,a,b,c,d) => ramp(s,a,b)*(1-ramp(s,c,d));
const at = {};
let kin, move;
const text = [
  ['hero', -1,0,.32,.7],
  ['profile', .92,1.19,1.75,1.97],
  ['weight', 2.44,2.62,2.94,3.1],
  ['chip', 4.06,4.39,4.98,5.22],
  ['screen', 5.85,6.09,6.47,6.62],
  ['lens', 7.2,7.36,7.66,7.85],
  ['photo', 8.12,8.4,9.39,9.59],
  ['finish', 10.04,10.36,12,13],
].map(([name,...stops])=>[$('.'+name),stops]);
const stills = [0,1.5,2.77,4.65,6.27,7.42,8.68,11];

const sky = [[.728,.833,.946],[.847,.861,.913],[.96,.863,.736],[.65,.698,.784]];
const paints = sky.map((_,i) => new Spring(+(i===0),98,20));
const wash = new T.Vector3(), paper = new T.Vector3(.926,.959,.997);
const zoom = new Spring(0,100,20);
let manual;
function buttons(name, onPick) {
  const group = [...$(name).querySelectorAll('button')];
  const press = n => {
    group.forEach((el,i) => el.setAttribute('aria-pressed', i===n));
    onPick(n,group[n]);
  };
  group.forEach((el,i) => el.addEventListener('click',()=>{
    if (name==='.zoom') manual = i;
    press(i);
    stage.wake();
  }));
  return press;
}
buttons('.swatches',(n,btn)=>{
  $('#color').textContent=btn.getAttribute('aria-label');
  paints.forEach((p,i) => p.to = +(i===n));
});
const select = buttons('.zoom', n=>{
  $('#focal').textContent=n?'52mm · 12MP 망원':'26mm · 48MP 메인';
});
$('.source').addEventListener('click',()=> $('dialog').showModal());

function layout() {
  const { w,h,low } = stage, a = w/h, tall = a<=1;
  const small = h<=690, fit=(x,y)=>Math.min(a*x,y);
  const left = tall ? .5 : .267, right = tall ? .5 : .72;
  const mid = tall ? (small ? .712 : .686) : .53;
  const portrait = tall ? fit(.96,small ? .441 : .505) : fit(.57,.776);
  const hero = {
    x:.5, y:(tall ? .576 : small ? .598 : .57)*low/h,
    size:fit(tall ? .878 : .815,1.16)*(tall ? Math.min(1,low/w) : low/h),
    bank:tall ? lerp(-18,-9,ramp(a,.48,.96)) : -8, pan:7,
    tip:tall ? lerp(-48,-65,ramp(a,.48,.96)) : -66, roll:90, flip:180,
    focus:0, water:1, gap:.021, angle:11, wave:.37, silk:1,
  };
  const lift = tall ? fit(.82,.49) : fit(.47,.8);
  const afloat = tall ? mid-.033 : .472;
  const full = tall ? portrait*.91 : portrait*.89;
  const lens = tall ? fit(2,.99) : fit(1.025,1.68);
  // 세로 화면의 마지막 장면은 위쪽 색상 단추와 아래쪽 링크 사이에 둔다.
  const endY = tall ? (low<=690 ? .587 : .56)*low/h : .467;
  const endSize = tall ? fit(.97,(low<=690 ? .354 : .42)*low/h) : full;
  Object.assign(at,{w,h,tall});
  move = path([
    [0,hero],
    // 5.64mm. 수면을 스치는 긴 옆날과 그 반사가 같은 수평선으로 모인다.
    [.46,{tip:-71,bank:-5,pan:3,gap:.006,wave:.8}],
    [.87,{y:.609,size:fit(1.21,1.97),tip:-81,bank:2.4,pan:-10,angle:8,gap:0,wave:1,silk:.67}],
    [1.41,{y:.61,size:fit(.87,1.42),tip:-90,bank:0,pan:0,angle:4,wave:.21,silk:.32}],
    [1.77,{gap:.009,wave:.33}],
    // 165g. 한쪽 끝이 먼저 들리고 그 아래에 물결이 남는다.
    [2.08,{y:.53,size:fit(.81,1.18),tip:-67,bank:-9,pan:5,angle:10,gap:.02,wave:.95,silk:.72}],
    [2.5,{x:tall ? .5 : .73,y:afloat,size:lift,tip:-51,bank:-22,pan:14,gap:.048,silk:1}],
    [2.95,{y:afloat-.033,tip:-41,bank:-29,pan:7,gap:.093,wave:.45}],
    [3.32,{x:tall ? .5 : .621,y:.52,size:portrait,tip:-20,bank:0,roll:16,pan:-9,gap:.17,water:0,silk:.52}],
    // 상단의 카메라 옆으로 들어가면 A19 Pro가 드러난다.
    [3.68,{x:.5,y:.53,size:fit(2.4,3.17),tip:-27,roll:-9,pan:8,focus:1,silk:0}],
    [4.03,{x:left,y:mid,size:fit(3,3.65),tip:-10,pan:-4,roll:-4}],
    [5.18,{size:fit(1.6,1.45),tip:14,pan:-36,roll:0,focus:0,flip:0}],
    [5.46,{x:.5,y:.5,size:fit(1.12,1.15),pan:-27,gap:.022}],
    [5.98,{x:right,y:afloat,size:full,tip:3,pan:-14,roll:-7,water:.63,silk:.42,angle:8}],
    [6.58,{tip:0,pan:10,roll:3,gap:.034}],
    // 렌즈 테두리를 훑는 빛을 따라 돌아서면 같은 기기 앞면에 돛이 들어온다.
    [6.94,{x:.5,y:.53,size:fit(1.77,1.6),tip:-16,roll:22,pan:0,flip:87,water:0,silk:.1}],
    [7.21,{x:tall ? .5 : .245,y:mid,size:lens,tip:-43,flip:166,roll:15,focus:1,silk:0}],
    [7.62,{size:lens*1.03,tip:-23,flip:186,roll:3}],
    [7.96,{size:full*1.28,tip:-10,pan:4,flip:265,roll:-4,focus:0,gap:.05}],
    [8.27,{x:left,y:afloat,size:full,tip:1,pan:5,flip:360,roll:0,water:.86,silk:.48,wave:.32}],
    [9.45,{pan:-5,tip:-3,gap:.02,wave:.68}],
    // 사진을 담은 기기를 뒤집어 바로 마감 색을 고른다.
    [9.86,{x:.5,y:.52,size:full,pan:0,flip:456,roll:-11,silk:.71}],
    [10.32,{x:right,y:endY,size:endSize,tip:-7,flip:562,roll:10,silk:.94,water:1,gap:.025}],
    [11,{flip:527,tip:-2,roll:5,gap:.043,wave:.43}],
  ],hero);
  watch.a.length=0;
  cross.measure();
  stage.wake();
}

const euler = new T.Euler(0,0,0,'ZYX'), turn = new T.Quaternion();
function pose(s,colors) {
  const { group, light, chip, place } = kin;
  const { w,h,tall } = at;
  const p = move(s);
  const line = 1-smooth(cross.in)+smooth(cross.out);
  if (line && cross.goal) {
    const g = cross.goal;
    p.x=lerp(p.x,g.x/w,line);
    p.y=lerp(p.y,g.y/h,line);
    p.size=lerp(p.size,g.w/h,line);
    p.tip=lerp(p.tip,-90,line);
    p.roll=lerp(p.roll,90,line);
    p.flip=lerp(p.flip,180*Math.round(p.flip/180),line);
    p.bank*=1-line;
    p.pan*=1-line;
    p.water*=1-line;
    cross.show(ramp(line,.89,1));
  }
  const spin = 1-colors.reduce((sum,x)=>sum+x*x,0);
  group.quaternion.setFromEuler(euler.set(p.tip*RAD,p.pan*RAD+.42*spin,p.bank*RAD));
  group.quaternion.multiply(turn.setFromEuler(euler.set(0,p.flip*RAD,p.roll*RAD)));
  group.scale.setScalar(p.size);
  // 카메라의 초점을 로고에서 렌즈와 칩이 놓인 상단으로 옮긴다.
  group.position.set(0,-.393,.03).multiplyScalar(p.focus*p.size).applyQuaternion(group.quaternion);
  const enter = ramp(s,3.69,4.2), exit = ramp(s,5.09,5.52);
  const reveal = enter*(1-exit);
  const night = during(s,3.38,3.97,5.48,5.9)+during(s,6.64,7.13,7.83,8.21);
  const dim = during(s,3.52,3.83,5.47,5.77)+during(s,6.73,7.2,7.65,8.14)*.83;
  const hidden = during(s,3.8,4.03,5.41,5.67);
  group.visible = hidden<1;
  chip.visible = reveal>0;
  if (chip.visible) {
    const size = tall?Math.min(w/h*.61,.318):Math.min(w/h*.355,.535);
    chip.scale.setScalar(size*reveal);
    chip.position.set(0,0,.355);
    chip.rotation.set(-.3+.23*(s-4.1),.61*(s-4.72),.11-.17*(s-4.38));
  }
  for (let j=0;j<3;j++) {
    wash.setComponent(j,colors.reduce((sum,c,i)=>sum+c*sky[i][j],0));
  }
  wash.lerp(paper, (1-p.silk)*.68);
  light(s,colors,zoom.v,dim,hidden);
  p.wave+=spin*.65;
  place(p,group,wash,s,night,reveal*during(s,4.03,4.25,5.1,5.41));
  stage.view.sx=(p.x-.5)*w;
  stage.view.sy=(p.y-.5)*h;
  stage.canvas.style.opacity=1-ramp(line,.85,1);
  nav.classList.toggle('is-away',s>3.09 && s<4.06 || s>6.7 && s<7.16);
  nav.classList.toggle('is-light',night>.56);
  tint(night>.55?'#080c12':'');
}

function frame(dt){
  const quiet=reduced();
  const y=Math.max(0,scrollY);
  if (quiet || Math.abs(y-scroll.v)>at.h*2.5) scroll.jump(y);
  scroll.to=y;
  const last=stills.at(-1);
  let s=Math.min(last,scroll.step(dt)/at.h);
  if(quiet) s=stills.find((t,i)=>s<(t+stills[i+1])*.5)??last;
  if(s>.08 && cross.in<1) cross.settle();
  cross.step(dt);
  const step=p=>quiet?p.jump(p.to).v:p.step(dt);
  const colors=paints.map(step);
  if(s<7.84||s>9.86) manual=undefined;
  zoom.to=manual??ramp(s,8.72,9.12);
  step(zoom);
  if(!watch.moved([s,cross.in,cross.out,zoom.v],colors)) return false;
  if((zoom.to>.5)!==at.close){
    at.close=zoom.to>.5;
    select(+at.close);
  }
  at.s=s;
  pose(s,colors);
  for(const [node,times] of text) {
    const opacity=during(s,...times)*(1-cross.out);
    node.style.opacity=opacity;
    node.inert=opacity<.01;
  }
  return true;
}

function fallback(e) {
  if(e instanceof Error) console.warn(e);
  stage.onframe=stage.onresize=null;
  nav.classList.remove('is-light','is-away');
  tint('');
  for(const [node] of text) {node.inert=false;node.style.opacity='';}
  readAir();
}
stage.host.addEventListener('stage-lost',fallback,{once:true});
stage.onresize=()=>{if(kin){layout();frame(.001);}};
stage.start(async st=>{
  const family=new Family();
  const load=name=>picture('assets/iphone-air/'+name);
  const maps=['blue','white','gold','black','sail'];
  const [images,stamp] = await Promise.all([
    Promise.all(maps.map(async name=>[name,await load((name==='sail'?'':'wall-')+name+'.webp')])),
    load('a19-pro.jpg'), family.load('iphone'),
  ]);
  const phone=family.of.air;
  const body=handset(phone,Object.fromEntries(images)), chip=processor(stamp);
  st.scene.add(body.group,chip);
  kin={...body,chip,place:pool(st,phone)};
  layout();
  scroll.jump(scrollY);
  frame(.001);
}).then(()=>{
  cross.start();
  watch.a.length=0;
  let last=performance.now();
  stage.onframe=dt=>{
    const now=performance.now();
    const t=Math.min(.22, Math.max(dt,(now-last)/1000));
    last=now;
    return frame(t);
  };
  document.documentElement.dataset.ready='';
  window.__ready=true;
}).catch(fallback);
function tick(n=60) { for(let i=0;i<n;i++) frame(1/60); stage.draw(); }
window.__page={stage,tick,scroll,cross,at,get kin(){return kin;}};
