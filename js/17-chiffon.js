// 시폰 세 겹을 재단한다. 아래에서 걷어 올린 자락이 렌즈를 지나갈 때
// 뒤쪽에 다음 폭을 깔아 둔다. 재생 시계 없이 스크롤로 같은 주름을 되짚는다.
import { T, smooth, span } from './stage.js';

const vertexShader = `
uniform float travel, layer, time, aspect, mirror, top, portrait;
varying vec2 sheet, screen;
varying vec3 normalSilk;
varying float bend;
float bell(float v){ return exp(-v*v); }

vec3 weaveAt(float u, float v, out float ridges){
  float t=time*.89, l=layer, a=travel;

  float sway=sin(a*3.14159);
  float x=mix(u,1.-u,mirror);
  // 오른쪽 귀가 먼저 들리고, 가운데의 느슨한 부분이 뒤따른다.
  float hem=.909-.45*pow(max(x,0.),6.)+.023*sin(13.7*x-t+.35*l)
    -.057*bell((x-.356-.035*sin(t))*9.)-.062*bell((x-.70)*10.);
  hem+=.037*l+.024*sin(17.*x-1.7*l+t*.86)+portrait*(.06*max(0.,x)-.052);
  float fold=v+.114*sin(x*4.6+t*.64+v*2.3+l*.89)+.17*x;
  float f=26.*fold+2.1*sin(6.3*x+4.*v-t*.42)+l*2.7+1.16*t;
  float g=1.83*f+5.*sin(3.*x+t*.67+v*4.7)+l;
  float h=3.72*f+2.4*sin(x*9.+v*4.-t);
  ridges=sin(f)+.37*sin(g)+.085*sin(h);
  float puff=sin(8.3*x+3.9*v-t+1.4*l);
  float loose=.7+.3*sin(x*8.+v*4.-t);
  float z=loose*(.067*ridges+.093*puff)+.044*sin(v*9.-6.*x+t);
  // 주름의 양쪽 경사면이 서로 다른 각도로 빛을 받고, 바람을 탄 끝은 말려 들어간다.
  float side=.028*sin(f*.36+1.5*t)+.007*ridges;
  float px=u+(1.-2.*mirror)*(.04*puff+.033*z+side*.37+.1*sway*(v-.71));
  float py=hem+v+.011*loose*cos(f)+.004*sin(g);
  py+=sway*(.23*(.47-x)+.095*sin(5.*x+v*2.-t)+.084*l-.19);
  py-=3.21*a;
  py=mix(py,py-.25*v*sin(2.9*x+t),sway);
  py=py*top;
  return vec3(px,py,z);
}

void main(){
  float u=uv.x*1.42-.21, v=(1.-uv.y)*1.81;
  float spare;
  vec3 p=weaveAt(u,v,bend);
  // 접힌 모서리에서도 면의 경계가 보이지 않도록 두 접선에서 꼭짓점의 법선을 구한다.
  vec3 scale=vec3(aspect,-1.,1.);
  vec3 x=(weaveAt(u+.0008,v,spare)-p)*scale;
  vec3 y=(weaveAt(u,v+.0008,spare)-p)*scale;
  normalSilk=normalize(cross(y,x));
  sheet=vec2(u,v);
  // 화면 기준으로 옷감을 걸어 두어 카메라가 휴대폰의 가장자리를 훑어도 폭이 유지된다.
  screen=p.xy;
  gl_Position=vec4(2.*p.x-1.,1.-2.*p.y,.12*p.z,1.);
}`;

const fragmentShader = `
varying vec2 sheet, screen;
varying float bend;
varying vec3 normalSilk;
uniform vec3 dye;
uniform vec4 contact;
uniform float layer, travel, opacity, sheen;

float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
  vec3 n=normalize(normalSilk);
  float side=abs(n.z);
  float key=dot(n,normalize(vec3(-.43,.74,.52)));
  float edge=1.-side;
  float light=.27+.177*key+.058*bend+.14*edge;
  float shine=pow(max(0.,dot(n,normalize(vec3(-.18,.56,.84)))),16.);
  float spec=pow(1.-abs(dot(n,vec3(.25,.095,.955))),3.);
  light+=shine*(.083+sheen*.22)+spec*(.157+sheen*.21);
  light*=1.-.46*sheen;
  vec3 c=mix(dye,vec3(1.,.975,1.),light);
  float selvage=min(sheet.y,1.81-sheet.y);
  float seam=1.-smoothstep(.0003,.0018+fwidth(selvage),selvage);
  // 실 한 올의 폭이 픽셀보다 좁아지면 직조 무늬 대신 섬유의 입자만 남긴다.
  vec2 thread=sheet*vec2(632.,355.);
  vec2 weave=sin(6.283*thread)*(1.-smoothstep(.23,.68,fwidth(thread)));
  float floss=grain(gl_FragCoord.xy)-.5;
  c+=.012*(weave.x+weave.y)+.064*floss+.043*seam;
  vec2 r=(screen-contact.xy)/contact.zw;
  c*=1.-.37*exp(-dot(r,r))*(1.-smoothstep(.0,.085,travel));
  float a=.255+.17*edge+.205*pow(edge,3.)+.11*seam+.11*sheen;
  a+=.18*smoothstep(.0,.16,selvage)+.173*smoothstep(.08,.33,travel);
  gl_FragColor=vec4(c,opacity*min(.78,a));
}`;

export function chiffon(stage) {
  const geometry=new T.PlaneGeometry(1,1,149,126);
  function bolt(order) {
    const u={};
    for(const key of ['travel','time','aspect','mirror','top','portrait','opacity','sheen']) u[key]={value:0};
    u.dye={value:new T.Vector3()};
    u.contact={value:new T.Vector4()};
    const layers=[0,1,2].map(layer=>{
      const material=new T.ShaderMaterial({
        uniforms:{...u,layer:{value:layer}},vertexShader,fragmentShader,
        side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:false,
      });
      material.forceSinglePass=true;
      const cloth=new T.Mesh(geometry,material);
      cloth.frustumCulled=false;
      cloth.renderOrder=order+layer;
      stage.scene.add(cloth);
      return cloth;
    });
    return (s,travel,opacity,style,contact,top)=>{
      for (const mesh of layers) mesh.visible=opacity>.001;
      if (opacity<=.001) return;
      u.time.value=s;
      u.aspect.value=stage.w/stage.h;
      u.portrait.value=+(stage.w<=stage.h);
      u.top.value=top;
      u.travel.value=travel;
      u.opacity.value=opacity;
      u.contact.value.copy(contact);
      u.dye.value.copy(style.dye);
      u.mirror.value=style.mirror;
      u.sheen.value=style.sheen;
    };
  }
  const next=bolt(10), current=bolt(20);
  return (s,lift,style,under,contact,top,opacity)=>{
    next(s,0,opacity*smooth(span(lift,.18,.41)),under,contact,top);
    current(s,lift,opacity*(1-smooth(span(lift,.91,1))),style,contact,top);
  };
}
