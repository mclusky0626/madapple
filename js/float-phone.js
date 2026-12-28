import { T, texture, smooth, span } from './stage.js';

// assets/home/family.json의 air 재질 번호. 본체와 단추의 티타늄은 같은 방을 비추고
// 반투명한 카메라 유리와 뒷면의 무광 코팅은 서로 다른 폭으로 빛을 퍼뜨린다.
const vertexShader = `
attribute vec2 _mat;
flat varying int id;
varying vec3 pos, N, V;
varying float shade;
void main(){
  id = int(_mat.x*255.+.5);
  shade = _mat.y;
  pos = position*1000.;
  N = normalMatrix*normal;
  vec4 view = modelViewMatrix*vec4(position,1.);
  V = -view.xyz;
  gl_Position=projectionMatrix*view;
}`;

const fragmentShader = `
flat varying int id;
varying vec3 pos, N, V;
varying float shade;
uniform vec4 weights;
uniform float phase, dim, hidden;
float g(float v){return exp(-v*v);}
float box(float x,float size,float blur){return 1.-smoothstep(size-blur,size+blur,abs(x));}
void main(){
  vec3 n=normalize(N), v=normalize(V), r=reflect(-v,n);
  float grazing=1.-clamp(dot(n,v),0.,1.);
  float z=pos.y*.00638-.5;
  float x=pos.x*.013;
  float t=.37*sin(phase*.65);
  float key=dot(n,normalize(vec3(-.34,.78,.63)));
  vec3 body=vec3(.712,.78,.874)*weights.x + vec3(.935,.938,.956)*weights.y
    + vec3(.95,.866,.738)*weights.z + vec3(.135,.143,.162)*weights.w;
  vec3 metal=vec3(.8,.88,.96)*weights.x + vec3(.919,.916,.928)*weights.y
    + vec3(1.,.868,.68)*weights.z + vec3(.265,.28,.31)*weights.w;
  float room=r.y-.18*r.x+.09*r.z+.13*z+.035*t;
  float strips=.073+.48*smoothstep(-.78,-.29,room)+.38*smoothstep(.04,.78,r.y);
  strips+=.51*box(room+.42,.147,.029)+.63*box(room-.37,.17,.066);
  strips-=.41*box(r.x+.06*r.y-.11*z+.07*t,.152,.09);
  strips+=.53*box(room-.073,.036,.018);
  strips=clamp(strips,.085,1.44);
  float beam = x*.38+z-r.x*.26+t;
  float glint= g(6.*(beam-.31))+.78*g(18.*(beam+.41));
  vec3 c;
  float a=1.;
  if(id==18||id==4||id==25||id==24||id==1) {
    // 광택을 낸 긴 옆면을 지나는 두 개의 소프트박스
    float soft = .20+.76*strips;
    soft += (.18+.22*glint)*smoothstep(-.77,-.52,room)*(1.-smoothstep(-.4,-.2,room));
    c=metal*soft*(.94+.128*cos(beam*11.))+.05;
    c+=vec3(.51,.46,.39)*glint*(.32+strips*.44)+.11*pow(grazing,4.);
    if(id==25||id==1) c=mix(c,metal*.61,.6);
    if(id==24)c*=.73;
  }else if(id==32||id==33||id==34||id==16||id==31){
    float shadow=.97+.095*key+.048*z-.052*x;
    float diff=g((beam+.20)*5.)+.5*g((beam-.44)*8.);
    c=body*shadow + (.074*diff+.042*grazing+.017*strips)*(1.-weights.w*.54);
    if(id==34||id==16) c*=.94+.088*key;
    if(id==31) { a=.6; c+=.04*glint; }
    if(pos.y>125.){
      float lip=length(pos.xy-vec2(21.095,140.3))-7.38;
      c*=1.-.28*g(lip*.63);
    }
  }else if(id==27||id==28) {
    c=mix(body*.72,metal*strips,.31)+weights.w*.19;
    if(id==27)a=.9;
  }else if(id==7||id==23||id==2||id==3){
    c=metal*.35+.065*strips;
  }else if(id==29||id==30||id==11||id==8||id==9||id==10||id==12){
    c=vec3(1.,.954,.89)*(.91+.095*key);
    if(id==30||id==10)c*=.86;
  }else if(id==19||id==17||id==13||id==15){
    vec2 q=(pos.xy-vec2(21.095,140.30))/6.62;
    float radius=length(q);
    vec3 glass=vec3(.089,.103,.134)+vec3(.115,.15,.184)*g(2.9*(r.y+.39));
    glass+=.011*cos(radius*67.)*smoothstep(.28,.64,radius);
    glass+=vec3(.07,.083,.093)*box(r.x-.28*r.y,.26,.12);
    glass=mix(glass,vec3(.013,.024,.053),1.-smoothstep(.35,.378,radius));
    glass+=vec3(.09,.23,.44)*g(36.*(radius-.33));
    glass+=vec3(.20,.43,.812)*g(length(q+vec2(-.13,.10)+r.xy*.15)*10.);
    glass+=vec3(.24,.313,.384)*g(length(q+vec2(.06,-.22)+r.xy*.09)*16.);
    glass+=vec3(.32,.11,.3)*g(length(q-vec2(-.16,.105)+r.xy*.13)*20.);
    if(id==17)glass*=.67;
    float reflection=.18*g(5.*(q.x-.67*q.y+r.x*1.6-.25))+.14*g(7.*(r.y-.52));
    c=glass+reflection*smoothstep(.12,.92,radius);
  }else{
    c=vec3(.018,.021,.026)+.015*strips;
    if(id==22)c*=.33;
  }
  if ((id==32 || id==33) && pos.z<.6 && pos.y<129.) {
    float dx=max(0.,abs(pos.x)-20.8);
    float d=length(vec2(dx,140.3-pos.y))-11.86;
    c*=1.-.18*exp(-.51*max(0.,d));
  }else c*=.52+.48*shade;
  // 암실에서는 프레임에 비치는 가느다란 광원만 남긴다.
  vec3 rim=vec3(1.,.955,.888)*(.09+.91*g(beam*2.4))*
    (g((room-.32)*18.)+.37*g((room+.49)*13.)+.6*pow(grazing,2.));
  vec3 dark=c*.068+rim*1.46;
  if (id==19||id==13||id==15) dark+=c*.75;
  c=mix(c,dark,dim);
  gl_FragColor=vec4(mix(c,vec3(.024,.033,.05),hidden),a);
}`;

// 세로로 세운 iPhone 길이가 1. 유리가 앞(+Z), 본체 중앙을 회전축으로 한다.
export function handset(phone, pictures) {
  const group = new T.Group();
  phone.root.position.set(0,-.07832,-.00284).divideScalar(.15664);
  phone.root.scale.setScalar(1/.15664);
  group.add(phone.root);
  const weights = new T.Vector4(1,0,0,0);
  const u = { weights:{value:weights}, phase:{value:0}, dim:{value:0}, hidden:{value:0} };
  for (const key of ['body','glass:body']) {
    const glass = key !== 'body';
    const mesh = phone.part[key];
    mesh.material = new T.ShaderMaterial({ uniforms:u, vertexShader, fragmentShader,
      transparent:glass, depthWrite:!glass });
    mesh.clear();
  }
  const screen = { weights:u.weights, shot:{value:0}, zoom:{value:0}, dim:u.dim, hidden:u.hidden };
  for(const [name,img] of Object.entries(pictures)) screen[name] = { value:texture(img) };
  const crop = .46*pictures.sail.height/pictures.sail.width;
  phone.part.screen.material = new T.ShaderMaterial({
    uniforms:screen,
    vertexShader:`varying vec2 st;
      void main(){ st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      varying vec2 st;
      uniform vec4 weights;
      uniform float shot, zoom, dim, hidden;
      uniform sampler2D blue, white, gold, black, sail;
      void main(){
        vec3 c=texture2D(blue,st).rgb*weights.x+texture2D(white,st).rgb*weights.y+
          texture2D(gold,st).rgb*weights.z+texture2D(black,st).rgb*weights.w;
        vec2 p=.5+(st-.5)*vec2(${Math.min(crop,1).toFixed(5)},${Math.min(1/crop,1).toFixed(5)})/(1.+zoom);
        c=mix(c,texture2D(sail,p).rgb,shot);
        gl_FragColor=vec4(c*(1.-dim),1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.024,.033,.05),hidden);
      }`,
  });
  function light(s,colors,zoom,dim,hidden){
    u.hidden.value=hidden;
    weights.fromArray(colors);
    screen.shot.value=smooth(span(s,7.53,8.08))*(1-smooth(span(s,9.65,10.07)));
    screen.zoom.value=zoom;
    u.dim.value=dim;
    u.phase.value=s;
  }
  return { group, light };
}
