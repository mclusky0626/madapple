/* 화면 좌표에서 수면까지 광선을 쏜다. 수면의 법선을 기준으로 기기를 한 번 더
   그려 두고, 잔물결의 기울기만큼 반사광의 위치를 옮긴다. */
import { T, RAD } from './stage.js';

const studio = `
varying vec2 uv0;
uniform sampler2D mirror;
uniform vec2 aspect, center;
uniform vec3 hue, normalWater, origin;
uniform float eye, distanceWater, scale, phase, amount, silk, wave, night, halo;
float bell(float x) { return exp(-x*x); }
float grain(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(.06711056,.00583715))));
}

// 반투명 천을 따라 흐르는 주름. 날실에 맺히는 빛은 사선으로 보일 때 가장 밝다.
vec3 voile(vec3 bg, vec2 p, float k) {
  float x = p.x, t = phase*.34+k;
  float edge = .75-.32*x+.105*sin(4.2*x+t)+.055*sin(7.7*x-t*.7);
  float y = (p.y-edge)/(.30+.135*cos(4.*x-.6*t));
  float mask = smoothstep(-.04,.016,y);
  float folds = y+.20*sin(y*3.+3.4*x-t)+.12*sin(3.*x+2.*y+t);
  float crest = .5+.5*sin(9.*folds-3.*x+1.3*t);
  float weft = .5+.5*cos(31.*folds+3.5*x+t);
  float light = .14+.29*crest+.15*pow(weft,4.)+.20*bell(14.*y);
  float hem = .5*bell(128.*y) + .16*bell(72.*(y-.026));
  float thread = .014*(grain(gl_FragCoord.xy)-.5)+.008*sin(391.*folds);
  vec3 cloth = mix(vec3(.83,.885,.955),vec3(1.06,1.035,1.02),light+hem);
  float weight = mask*(.16+light)+hem*.57;
  return mix(bg,cloth+thread,weight*silk*(1.-smoothstep(.62,1.65,y)));
}

vec3 pool(vec3 air, vec2 ray, vec2 uv) {
  vec3 r = vec3(ray,-eye);
  float dy = -dot(r,normalWater);
  if(dy<=.0) return air;
  float t = (distanceWater + normalWater.z*eye)/dy;
  vec3 hit = (vec3(0.,0.,eye) + r*t)/scale;
  vec2 p = hit.xz-origin.xz;
  float far = 1.-smoothstep(.38,2.4,-hit.z);
  if(far<=.0) return air;
  float radius = length(p);
  vec2 dir = p/max(.001,radius);
  float bend = .002*sin(26.*p.x+18.*p.y+phase)+.003*sin(13.*p.x-9.*p.y-phase);
  float dist = radius + bend;
  // 파면 안쪽부터 서로 다른 주기의 둥근 파동이 번진다.
  float h = 117.*dist - phase*4.;
  float fall = smoothstep(.003,.06,radius)*exp(-2.9*radius);
  float ring = sin(h)*.46+sin(h*.52+wave*3.)*.56+.18*sin(1.68*h);
  float boost = .49+wave*.36;
  vec2 slope = dir*fall*ring*boost;
  float low = sin(hit.x*6.2 + 3.*sin(hit.z*3.+phase*.2)+hit.z*22.-phase+.42*sin(hit.x*18.+hit.z*26.));
  float high = cos(hit.z*67.+hit.x*16.-phase*.8+1.7*low);
  slope += vec2(.014*sin(29.*hit.x+high), .034*low+.019*high);
  float band = slope.y*.65+slope.x*.32;
  float sun = bell((hit.x+.51+hit.z*.095+slope.x*.6)*5.);
  float glare = pow(max(0.,cos(band*6.+2.*low+high*.6)),10.);
  vec3 tint = mix(vec3(.68,.80,.916),hue,.32);
  vec3 c = mix(tint,vec3(.963,.978,1.),.46+.108*low+band*.95);
  c += .125*band + .14*bell(16.*(band-.175));
  c += vec3(.194,.128,.077)*sun*(.77+glare);
  c += vec3(.17,.125,.07)*fall*bell((ring-.51)*9.);
  c -= vec3(.17,.14,.105)*bell(hit.x*1.7)*bell(hit.z*4.6);
  vec2 delta = vec2(slope.x*.024, slope.y*.043)*scale/aspect;
  vec2 at = uv+delta;
  vec2 blur = vec2(.0008,.0022)*(1.+max(hit.z,0.)*6.);
  vec4 m = texture2D(mirror,at)*.4 +
    (texture2D(mirror,at+blur)+texture2D(mirror,at-blur)+
     texture2D(mirror,at+vec2(blur.x,-blur.y))+texture2D(mirror,at+vec2(-blur.x,blur.y)))*.15;
  // 반사 텍스처의 테두리도 투명도가 곱해진 상태다.
  c = c*(1.-m.a*.53) + m.rgb*.53;
  return mix(air,c,amount*far);
}

void main() {
  vec2 uv = uv0, q = (uv-.5)*aspect;
  vec2 cloth = vec2(.5+q.x/max(1.,aspect.x),uv.y);
  float warm = bell((cloth.x+.1)*2.25)*bell((cloth.y-.56)*3.);
  vec3 base = mix(vec3(1.),hue,clamp(.82*uv.y+.34*cloth.x-.19,0.,1.));
  vec3 c = mix(base,vec3(1.,.934,.867),warm*.83*silk);
  if(silk>0.){
    c = voile(c,cloth,0.);
    c = voile(c,vec2(1.13-cloth.x,cloth.y+.13),2.8);
  }
  if(amount>0.) c=pool(c,(uv-center)*aspect,uv);
  vec2 d = (uv-center)*aspect;
  vec3 dark = vec3(.024,.033,.05)+vec3(.19,.222,.27)*bell(length(d)*2.1)*halo;
  c = mix(c,dark,night);
  gl_FragColor=vec4(c+(grain(gl_FragCoord.xy)-.5)*.005,1.);
}`;

export function pool(stage, phone) {
  const target = new T.WebGLRenderTarget(1,1);
  const u = {
    mirror:{value:target.texture}, aspect:{value:new T.Vector2()}, center:{value:new T.Vector2()},
    hue:{value:new T.Vector3()}, normalWater:{value:new T.Vector3()}, origin:{value:new T.Vector3()},
    eye:{value:stage.view.z}, distanceWater:{value:0}, scale:{value:1}, phase:{value:0},
    amount:{value:0}, silk:{value:1}, wave:{value:0}, night:{value:0}, halo:{value:0},
  };
  const backdrop = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms:u, depthWrite:false, depthTest:false,
    vertexShader:'varying vec2 uv0; void main(){ uv0=uv; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader:studio,
  }));
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10;
  stage.scene.add(backdrop);
  const reflection = new T.Scene(), mirror = new T.Group();
  for (const key of ['body','screen','glass:body']) {
    const mesh = phone.part[key];
    const copy = new T.Mesh(mesh.geometry,mesh.material);
    copy.renderOrder = mesh.renderOrder;
    mirror.add(copy);
  }
  mirror.matrixAutoUpdate = false;
  reflection.add(mirror);
  const reflect = new T.Matrix4();
  stage.onrender = (gl, camera) => {
    if(u.amount.value<=0 || !phone.root.visible) return;
    const k = Math.min(.72,1200/stage.w,980/stage.h);
    target.setSize(Math.ceil(stage.w*k),Math.ceil(stage.h*k));
    phone.part.body.updateWorldMatrix(true,false);
    mirror.matrix.multiplyMatrices(reflect,phone.part.body.matrixWorld);
    mirror.matrixWorldNeedsUpdate = true;
    gl.setRenderTarget(target);
    gl.render(reflection,camera);
    gl.setRenderTarget(null);
  };

  const axis = new T.Vector3(), point = new T.Vector3(), inverse = new T.Quaternion();
  return function place(p,group,hue,phase,night,halo) {
    u.aspect.value.set(stage.w/stage.h,1);
    u.center.value.set(p.x,1-p.y);
    u.hue.value.copy(hue);
    u.phase.value = phase;
    u.amount.value = p.water;
    u.silk.value = p.silk;
    u.wave.value = p.wave;
    u.night.value = night;
    u.halo.value = halo;
    if(!p.water) return;
    const normal = u.normalWater.value.set(0,1,Math.tan(p.angle*RAD)).normalize();
    // 기기 좌표에서 수면에 가장 가까운 모서리를 찾아 파원의 중심을 옮긴다.
    axis.copy(normal).applyQuaternion(inverse.copy(group.quaternion).invert());
    point.set(-Math.tanh(70*axis.x)*.213,-Math.tanh(28*axis.y)*.463,-Math.tanh(40*axis.z)*.018);
    const depth = (.024 + p.gap - point.dot(axis))*p.size;
    u.origin.value.copy(point).applyQuaternion(group.quaternion);
    u.distanceWater.value = depth;
    u.scale.value = p.size;
    const { y, z } = normal;
    reflect.set(1,0,0,0, 0,1-2*y*y,-2*y*z,-2*depth*y, 0,-2*y*z,1-2*z*z,-2*depth*z, 0,0,0,1);
  };
}
