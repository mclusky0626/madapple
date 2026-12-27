/* 엽서 뒤에서 터지는 불꽃. 셔터를 열고 닫을 때의 입자 위치를 잇는다. */
import { T } from './stage.js';

function embers() {
  let seed = 1904;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const start = [], speed = [], light = [];
  function burst(x,y,z,when,count,power,hue) {
    for (let i=0;i<count;i++) {
      const a = (i+rand())*Math.PI*2/count;
      const d = rand()*2-1;
      const v = power*(.81+.24*rand()), w = v*Math.sqrt(1-d*d);
      start.push(x,y,z,when + rand()*.06);
      speed.push(Math.cos(a)*w, Math.sin(a)*w+.088, d*v, .87+.71*rand());
      light.push(.0017+.0013*rand(), .72+.51*rand(), .135+.17*rand(),hue+rand()*.28);
    }
  }
  burst(.208, .27, -1.51, -.13, 175, .34, 0);
  burst(-.236,.19, -1.32, .31, 145, .29, 1);
  burst(.064, .188, -2.24, 1.03, 206, .35, 2);
  burst(-.206,.23, -1.71, 1.75, 148, .32, 0);
  burst(.213, .21, -1.32, 2.16, 205, .36, 1);
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [key, data] of Object.entries({ start, speed, light })) {
    g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data), 4));
  }
  g.instanceCount = start.length / 4;
  return g;
}

const vertex = /* glsl */`
  attribute vec4 start, speed, light;
  uniform float time, cover, center;
  varying vec2 vPoint;
  varying vec4 vFire;
  // 선형 공기 저항을 받는 입자가 중력으로 처지는 거리.
  vec3 path(float t) {
    float free = (1. - exp(-1.41*t)) / 1.41;
    vec3 p = speed.xyz * free;
    p.y -= .142*(t-free);
    p.x -= .027*(t-free);
    p.xy *= mix(.58,1.,smoothstep(.34,1.35,cover));
    p.xy += vec2(start.x*min(cover,1.72),center-start.y);
    p.xy *= 1.-start.z/2.572;
    p.z += start.z;
    return (modelViewMatrix * vec4(p,1.)).xyz;
  }
  void main() {
    float age = time * 3.12 - start.w;
    if (age <= 0. || age >= speed.w) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    vec3 head = path(age);
    vec3 before = path(max(0.,age-light.z));
    vec2 stroke = head.xy - before.xy * (head.z / before.z);
    vec2 tangent = normalize(stroke + vec2(.000001,0.));
    vec2 side = vec2(tangent.y, -tangent.x);
    float close = smoothstep(.05,.3,age);
    float radius = light.x * (.86 + .34*close);
    float extent = length(stroke)/radius;
    vPoint = vec2(position.x * 5., mix(-extent-5., 5., .5+.5*position.y));
    gl_Position = projectionMatrix * vec4(head + vec3((side*vPoint.x + tangent*vPoint.y)*radius,0.),1.);
    float life = age/speed.w;
    float k = smoothstep(0.,.094,life) * (1.-smoothstep(.48,1.,life));
    k *= smoothstep(0.,.115,time) * (1.-smoothstep(.857,1.,time));
    float phase = fract(light.w)*251.;
    float pulse = .74 + .16*sin(phase + age*23.) + .10*cos(phase*2. + age*36.);
    vFire = vec4(extent, k*light.y*pulse, close, light.w);
  }`;

const fragment = /* glsl */`
  varying vec2 vPoint;
  varying vec4 vFire;
  void main() {
    vec2 p = vPoint;
    float s = clamp(-p.y / max(.001,vFire.x), 0., 1.);
    float edge = p.y + vFire.x*s;
    float d2 = p.x*p.x + edge*edge;
    float trail = (1.-s)*(1.-s);
    float spot = dot(p,p);
    float core = exp(-d2*2.05)*trail;
    float glow = exp(-spot*.19) + .5*exp(-d2*.26)*trail;
    float heat = exp(-spot*(1.63-vFire.z*.96));
    vec3 gold = vFire.w<1. ? vec3(1.,.66,.16) : vFire.w<2. ? vec3(1.,.20,.38) : vec3(.34,.75,1.);
    gold += .9*fract(vFire.w);
    vec3 rgb = gold * (core*1.05 + glow*.34) + vec3(1.,.875,.60)*heat;
    gl_FragColor = vec4(rgb*vFire.y,0.);
  }`;

export function sparks() {
  const uniforms = { time: { value: 0 }, cover: { value: 1 }, center: { value: .7 } };
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment,
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: T.AdditiveBlending,
  });
  const root = new T.Group();
  const cloud = new T.Mesh(embers(), material);
  cloud.frustumCulled = false;
  root.add(cloud);
  root.visible = false;
  function update(t, aspect, center) {
    root.visible = t > 0 && t < 1;
    uniforms.time.value = t;
    uniforms.cover.value = aspect;
    uniforms.center.value = center;
  }
  return { root, update };
}
