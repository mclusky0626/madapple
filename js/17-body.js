import { T, texture } from './stage.js';
import { crop } from './family.js';

// assets/home/family.json의 i17. 무광 유리, 알루미늄, 렌즈에 같은 광원을
// 서로 다른 폭으로 비춘다. 렌즈의 중심과 조명 거리는 모델의 mm 좌표.
const vertexShader = `
attribute vec2 _mat;
flat varying int id;
varying float ao;
varying vec3 p, N, V;
void main(){
  id = int(_mat.x*255.+.5);
  ao = _mat.y;
  p = position*1000.;
  N = normalMatrix*normal;
  vec4 pos = modelViewMatrix*vec4(position,1.);
  V = -pos.xyz;
  gl_Position = projectionMatrix*pos;
}`;

const fragmentShader = `
flat varying int id;
varying float ao;
varying vec3 p, N, V;
uniform vec3 enamel;
uniform float phase;
float bell(float x){return exp(-x*x);}

vec3 lens(vec2 q,vec3 r){
  float d=length(q);
  vec2 a=q+.07*r.xy;
  // 광학 코팅 뒤로 물러난 입구동과 가장자리의 동심원
  float stop=p.y>127.29 ? .265 : .239;
  float iris=length(a)/stop;
  vec3 c=vec3(.059,.055,.062)+.023*bell(3.*(d-.68))+.008*sin(49.*d);
  c+=.068*bell(6.*(d-.33))-.048*bell(34.*(d-.415));
  c=mix(vec3(.014,.012,.032),c,smoothstep(.82,1.,iris));
  c+=vec3(.062,.076,.17)*bell(11.*(iris-.94));
  c+=vec3(.164,.233,.453)*bell(10.*length(a-vec2(-.092,.10)-.06*r.xy));
  c+=vec3(.31,.22,.45)*bell(14.*length(a-vec2(.102,-.125)+.21*r.xy));
  c+=vec3(.31,.38,.45)*bell(21.*length(q-vec2(.01,.082)+.17*r.xy));
  c+=vec3(.088,.12,.24)*bell(15.*(iris-.75))*smoothstep(-.1,.14,-a.y);
  c+=.047*bell(26.*(d-.46))*smoothstep(.05,.3,q.y);
  c+=.09*bell(38.*(d-.947));
  c+=.093*bell(31.*(d-.38))*bell(4.*(q.x+.12));
  c+=.051*bell(54.*(d-.51))*bell(2.*(q.y-.4));
  c+=.043*bell(15.*(d-.81))*smoothstep(-.5,.8,q.y);
  c+=vec3(.39,.46,.68)*bell(33.*length(a-vec2(-.08,.1)-.06*r.xy));
  float band=q.x-.43*q.y+.72*r.x;
  c+=.039*bell(6.*(band-.19))+.042*bell(12.*(d-.92))+.019*bell(1.9*band);
  return c+.18*bell(7.*(r.y+.21*q.y-.08*q.x-.44));
}

void main(){
  vec3 n=normalize(N), v=normalize(V), r=reflect(-v,n);
  float edge=1.-clamp(dot(n,v),0.,1.);
  float key=dot(n,normalize(vec3(-.36,.72,.61)));
  float y=p.y/149.8-.5;
  float beam=p.x*.006+y-.29*r.x+.21*sin(.8*phase);
  float panel=r.y-.21*r.x+.07*r.z+.17*beam;
  float light=.41+.30*smoothstep(-.31,.27,panel);
  light+=.33*bell(7.*(panel+.38))+.58*bell(11.*(panel-.69));
  light+=.26*bell(22.*(panel-.09))-.18*bell(7.*(panel+.6));
  float shine=.42*bell(6.*(beam-.39))+.26*bell(10.*(beam+.35));
  vec3 anodized=1.34*enamel-.34*vec3(dot(enamel,vec3(.333)));
  vec3 alloy=anodized*(.38+.48*light)+vec3(.101,.089,.104)*(light+shine);
  vec3 c=vec3(.022,.021,.028);
  vec2 cam=p.xy-vec2(22.07,p.y>127.29 ? 136.165 : 118.415);
  float black=1.-smoothstep(.14,.62,enamel.b);
  if(id==27 || id==25 || id==24 || id==26){
    float l=.922+.055*key+.095*y+.056*bell(3.3*beam);
    c=enamel*l+.024*light+.017*edge+black*(.057*bell(4.1*beam)-.018);
    // 유리 위로 솟은 렌즈 두 개와 아래쪽 모서리에 번지는 그림자
    vec2 q=p.xy-vec2(22.07,127.29);
    q.y-=clamp(q.y,-8.875,8.875);
    float d=length(q);
    if (d<13. && p.z< -2.22){
      vec3 lip=(mix(c,alloy,.84)+.052*light)*(.5+.5*ao);
      vec2 shadow=p.xy-vec2(21.52,126.65);
      shadow.y=abs(shadow.y)-8.875;
      vec3 island=c*(.959-.266*bell((length(shadow)-7.55)*.67));
      island+=.127*bell((d-9.35)*3.5)+.051*shine;
      island=mix(island,lip,smoothstep(-4.03,-3.92,p.z));
      c=mix(island,c,smoothstep(-2.36,-2.247,p.z));
    }
    vec2 spill=p.xy-vec2(21.31,126.35);
    spill.y-=clamp(spill.y,-8.875,8.875);
    float back=smoothstep(-2.48,-2.247,p.z);
    c*=1.-.32*back*exp(-.47*max(0.,length(spill)-10.3));
    c+=.087*back*bell(3.*(d-11.62));
    float border=p.z+2.247;
    c+=.142*bell((border-.037)*57.);
    c*=1.-.4*smoothstep(.044,.10,border);
    c+=.06*edge;
  }else if(id==28 || id==29){
    c=anodized*(.742+.077*light)+.035*shine+.053*bell((beam-.18)*9.);
    c+=.185*black;
  }else if(id==11 || id==7){
    float side=p.z-1.726;
    c=alloy*(.52+.53*ao+.145*key)+.058*shine;
    if(p.z< -2.3){
      // 곡률이 큰 금속 테두리에는 광원을 넓게 비춘다.
      float ring=.53+.21*smoothstep(-.46,.73,panel)+.16*bell((panel-.39)*2.5);
      c=anodized*ring+.173*ring+.137*bell((panel+.3)*3.6);
      c*=.52+.48*smoothstep(7.04,7.31,length(cam));
      c+=.111*bell((length(cam)-7.42)*7.);
    }else{
      c+=.34*bell((abs(side)-3.39)*4.)+.15*bell((abs(side)-2.91)*3.);
      c*=1.-.32*bell((abs(side)-3.75)*12.);
      c+=vec3(.11,.093,.086)*bell(5.*(beam-.17))*edge;
      if(abs(p.x)>35.42 && abs(side)<1.7) {
        c*=.63+.37*ao;
        c*=1.-.49*smoothstep(35.67,35.73,abs(p.x))*(1.-smoothstep(35.81,36.12,abs(p.x)));
      }
    }
  }else if(id==10){
    c+=.17*light+.037*shine;
  }else if(id==8 || id==9 || id==13 || id==14){
    if(p.z< -2.4) c=lens(cam/6.52,r);
    else c+=.011*light;
  }else if(id==2 || id==3 || id==4 || id==5 || id==6){
    vec2 q=(p.xy-vec2(5.31,127.29))/3.04;
    float d=length(q);
    c=vec3(1.,.93,.874)*(.91+.073*light+.039*cos(9.*d));
    c+=.28*bell(9.*length(q+vec2(.08,-.1)+r.xy*.16));
    c+=.047*bell(18.*(d-.67));
    c*=1.-.38*smoothstep(.84,.99,d);
  }else if(id==19 || id==15 || id==16 || id==17 || id==18 || id==1){
    c=alloy*(.61+.28*ao);
  }else if(id==23){
    c=alloy*ao*.49;
  }else if(id==30){
    c+=.022*light+.35*edge*edge;
  }else if(id==33 || id==32){
    c*=.38;
  }
  gl_FragColor=vec4(c,1.);
}`;

export function body(phone, images) {
  const group = new T.Group();
  phone.root.scale.setScalar(1/phone.size[1]);
  phone.root.position.set(0,-.5,-.001726/phone.size[1]);
  group.add(phone.root);
  // 라벤더, 세이지, 미스트 블루, 화이트, 블랙 순서로 섞는다.
  const colors = [
    [.883,.807,.947], [.735,.799,.702], [.755,.81,.887],
    [.929,.924,.902], [.145,.14,.15],
  ].map(rgb=>new T.Vector3(...rgb));
  const enamel = colors[0].clone();
  const uniforms = { enamel:{value:enamel}, phase:{value:0} };
  const shell = new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader });
  for (const name of ['body','glass:body']) {
    const mesh = phone.part[name];
    mesh.material = shell;
    mesh.clear();
  }
  const screen = { shot:{value:0}, zoom:{value:1} };
  for (const name of ['wall','photo']) {
    const map = texture(images[name]);
    screen[name] = { value:map };
    screen[name+'UV'] = { value:crop(new T.Vector4(),map,phone.face.w/phone.face.h) };
  }
  phone.part.screen.material = new T.ShaderMaterial({
    uniforms:screen,
    vertexShader:`varying vec2 st;
      void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D wall, photo;
      uniform vec4 wallUV, photoUV;
      uniform float shot,zoom;
      void main(){
        vec3 a=texture2D(wall,wallUV.xy+st*wallUV.zw).rgb;
        // scarlet.webp의 얼굴이 확대할 때도 프레임에 남는 중심점
        vec2 focus=vec2(.40,.36);
        vec3 b=texture2D(photo,photoUV.xy+(focus+(st-focus)/zoom)*photoUV.zw).rgb;
        gl_FragColor=vec4(mix(a,b,shot),1.);
        #include <colorspace_fragment>
      }`,
  });
  function light(weights, s, shot=0, zoom=1){
    enamel.set(0,0,0);
    colors.forEach((c,i)=>enamel.addScaledVector(c,weights[i]));
    uniforms.phase.value=s;
    screen.shot.value=shot;
    screen.zoom.value=zoom;
  }
  return { group, light };
}
