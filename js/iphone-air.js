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
  ['hero', -1,0,.39,.83],
  ['profile', .89,1.23,1.76,2.02],
  ['weight', 2.33,2.6,3,3.19],
  ['chip', 4.06,4.39,4.98,5.22],
  ['screen', 5.85,6.09,6.51,6.72],
  ['lens', 7.13,7.3,7.61,7.78],
  ['photo', 8.12,8.4,9.42,9.73],
  ['finish', 10.02,10.28,10.97,11.2],
  ['end', 16.34,16.76,18,19],
].map(([name,...stops])=>[$('.'+name),stops]);
const stills = [0,1.5,2.77,4.65,6.27,7.39,8.68,10.5,12.4,13.7,15.15,17];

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
  const hero = { x:.5,y:(tall ? .576 : small ? .598 : .57)*low/h, size:fit(tall ? .878 : .815,1.16)*(tall ? Math.min(1,low/w) : low/h), bank:tall ? lerp(-18,-9,ramp(a,.48,.96)) : -8,pan:7,tip:tall ? lerp(-48,-65,ramp(a,.48,.96)) : -66,roll:90,flip:180,
    focus:0, water:1, gap:.021, angle:11, wave:.37, silk:1 };
  Object.assign(at,{w,h,tall});
  move = path([
    [0,hero],
    [.36,{tip:-68,bank:-6,gap:.012,wave:.76}],
    [.91,{y:.633,size:fit(.86,1.36),tip:-84,bank:-1.6,pan:0,water:0,silk:.32}],
    [1.41,{y:.645,tip:-90,bank:0,size:fit(.86,1.44),silk:0}],
    [1.8,{}],
    [2.5,{x:right,y:mid,size:portrait,bank:0,tip:-11,roll:7,pan:21}],
    [3.06,{tip:4,pan:-8,roll:3}],
    [3.68,{x:.5,y:.53,size:fit(2.4,3.17),tip:-27,roll:-9,pan:8,focus:1}],
    [4.03,{x:left,y:mid,size:fit(3,3.65),tip:-10,pan:-4,roll:-4}],
    [5.18,{size:fit(1.6,1.45),tip:14,pan:-36,roll:0,focus:0,flip:0}],
    [5.46,{x:.5,y:.5,size:fit(1.12,1.15),pan:-27}],
    [5.98,{x:right,y:mid,size:portrait,tip:3,pan:-14,roll:-7}],
    [6.53,{tip:0,pan:10,roll:3}],
    [7.19,{x:left,y:mid,size:tall ? fit(1.7,1.87) : fit(.965,1.52),tip:-20,pan:0,flip:165,roll:5,focus:1}],
    [7.62,{size:tall ? fit(1.83,2.08) : fit(1.01,1.64),tip:-7,flip:184,roll:-4}],
    [8.27,{x:left,y:mid,size:portrait,tip:1,pan:5,flip:0,roll:0,focus:0}],
    [9.45,{pan:-5,tip:-3}],
    [10.24,{x:right,size:portrait,tip:-4,pan:0,flip:202,roll:9}],
    [11.04,{flip:177,tip:5,roll:3}],
    // 다시 긴 변을 눕혀 빛이 비치는 수면으로 내려온다.
    [11.74,{x:.5,y:.45,size:fit(.85,1.05),tip:-38,roll:90,flip:180,bank:-19,pan:16,gap:.19,silk:1}],
    [12.4,{y:.46,size:fit(.855,1.29),tip:tall ? -53 : -65,bank:tall ? -18 : -10,pan:7,water:1,gap:.039,wave:.55}],
    [13.02,{y:.497,size:fit(.915,1.48),tip:-73,bank:-3,pan:-9,gap:0,wave:1,angle:14}],
    [13.67,{y:.503,size:fit(1.38,2.46),tip:-81,pan:-13,bank:5,gap:.014,wave:.74,angle:8}],
    [14.27,{y:.47,size:fit(1.18,1.74),tip:-77,pan:-4,bank:7,gap:.096,wave:.28,water:0,silk:.47}],
    [15.08,{y:.497,size:fit(2.7,3.18),tip:-54,bank:13,pan:-13,focus:1,silk:0}],
    [15.65,{size:fit(1.74,1.99),tip:-47,bank:3,pan:7,focus:.63}],
    [16.48,{x:right,y:mid,size:portrait,tip:1,roll:11,pan:28,bank:0,focus:0,silk:.55}],
    [17,{tip:-5,roll:6,pan:18,silk:.73}],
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
  const night = during(s,3.38,3.97,5.48,5.9)+during(s,14.18,14.93,15.52,16.28);
  const dim = during(s,3.52,3.83,5.47,5.77)+during(s,14.24,14.97,15.48,16.15)*.92;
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
  place(p,group,wash,s,night,reveal*during(s,4.03,4.25,5.1,5.41));
  stage.view.sx=(p.x-.5)*w;
  stage.view.sy=(p.y-.5)*h;
  stage.canvas.style.opacity=1-ramp(line,.85,1);
  nav.classList.toggle('is-away',s>11.34 && s<16.22 || s>3.09 && s<4.06);
  nav.classList.toggle('is-light',night>.56);
  tint(night>.55?'#080c12':'');
}

function frame(dt){
  const quiet=reduced();
  const y=Math.max(0,scrollY);
  if (quiet || Math.abs(y-scroll.v)>at.h*2.5) scroll.jump(y);
  scroll.to=y;
  let s=Math.min(17,scroll.step(dt)/at.h);
  if(quiet) s=stills.find((t,i)=>s<(t+stills[i+1])*.5)??17;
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
