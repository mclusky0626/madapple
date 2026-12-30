/* 모형의 중심을 앞유리 뒤쪽으로 잡는다. 원본의 +Z는 유리 쪽, -Z는 착용자 쪽이다. */
import { T, glb, unpack } from './stage.js';

// 앞유리에 비치는 넓은 면광원 두 개와 가느다란 테두리 빛. 시선을 돌리면 반사각도 변한다.
const glassVertex = `
  varying vec3 point, eye, norm;
  void main(){
    point = position;
    vec4 v = modelViewMatrix * vec4(position,1.);
    norm = normalMatrix * normal;
    eye = -v.xyz;
    gl_Position = projectionMatrix * v;
  }`;

function glass() {
  return new T.ShaderMaterial({
    vertexShader:glassVertex,
    transparent:true, depthWrite:false,
    fragmentShader:`
      varying vec3 point, eye, norm;
      float light(float t){return exp(-t*t);}
      void main(){
        vec3 N=normalize(norm), V=normalize(eye);
        vec3 r=reflect(-V,N);
        float edge=1.-abs(dot(N,V));
        vec2 p=(point.xy+vec2(0.,.004))*vec2(12.,22.);
        float u=r.x, v=r.y;
        vec3 ink=vec3(.008,.009,.021);
        ink+=vec3(.013,.017,.023)*light((p.y-.12)*1.7);
        ink+=vec3(.032,.041,.060)*light((p.y+.15)*2.9)*light((abs(p.x)-.46)*3.);
        float h=v+.24*u+.035;
        vec3 a=vec3(.89,.93,1.), b=vec3(.49,.59,.85);
        float sky=smoothstep(.08,.85,h);
        ink+=a*(.21*sky+.14*light((h-.53)*2.9))*smoothstep(-.3,.6,r.z);
        ink+=a*.17*light((u+.51)*4.8)*smoothstep(-.48,.25,h);
        ink+=b*.139*light((v+.53+.22*u)*6.)*(1.-smoothstep(-.7,.5,u));
        ink+=vec3(.6,.56,.75)*.046*light((v+.41-.3*u)*4.)*smoothstep(-.4,.6,u);
        float y=h-.59;
        float strip=(1.-smoothstep(-.009,.005,y))*exp(min(0.,y*16.))*smoothstep(-.4,.7,r.z);
        ink+=a*strip*.96;
        ink+=a*.91*light((r.z-.14)*21.)*smoothstep(.1,.7,v);
        ink+=a*.15*light((r.z-.1)*5.)*light((v+.19)*2.);
        ink+=b*.52*light((r.z+.15)*22.)*smoothstep(.25,.92,-u-.48*h);
        ink+=vec3(.81,.75,.79)*.64*light((r.z+.17)*32.)*smoothstep(.3,.87,u+.38*h);
        ink+=a*.83*pow(max(0.,edge),3.8);
        ink+=a*.4*light((r.z+.34)*34.)*smoothstep(.24,.92,v);
        gl_FragColor=vec4(ink,.76+.2*edge);
      }`
  });
}

function lens() {
  return new T.ShaderMaterial({
    vertexShader:glassVertex,side:T.DoubleSide,
    fragmentShader:`
      varying vec3 point, eye, norm;
      void main(){
        vec3 N=normalize(norm),V=normalize(eye);
        vec3 r=reflect(-V,N);
        vec2 q=vec2(abs(point.x)-.034,point.y+.012)*vec2(49.,60.);
        vec3 c=vec3(.037,.03,.058)+vec3(.04,.095,.21)*smoothstep(-.4,.82,r.y+.22*r.x);
        c+=vec3(.32,.16,.44)*exp(-6.*length(q+vec2(.24,.58)));
        c+=vec3(.35,.48,.67)*(1.-smoothstep(.0,.12,abs(r.y-.23+.12*r.x)))*.37;
        c+=vec3(.21,.25,.4)*smoothstep(.6,1.15,length(q));
        gl_FragColor=vec4(c,1.);
      }`
  });
}

export async function headset() {
  const {scene} = await glb('assets/vision/headset.glb');
  const root = new T.Group(), layers = {};
  const visor = glass(), optic = lens();
  scene.traverse(mesh => {
    if (!mesh.isMesh) return;
    const [layer, kind] = mesh.name.split('_');
    if (!layers[layer]) {
      layers[layer] = new T.Group();
      root.add(layers[layer]);
    }
    const geo = unpack(mesh);
    let mat = mesh.material;
    if (kind === 'glass') mat = visor;
    else if (kind === 'lens') mat = optic;
    else if (kind.startsWith('fabric')) {
      mat.envMapIntensity = .34;
      mat.normalScale?.setScalar(.66);
    } else if (kind === 'white') mat.envMapIntensity = .48;
    else if (kind === 'metal') mat.envMapIntensity = .66;
    else mat.envMapIntensity = .32;
    layers[layer].add(new T.Mesh(geo,mat));
  });
  return {root,layers};
}
