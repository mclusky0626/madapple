/* 밤하늘 사진에서 폭죽이 터진 자리를 기준으로 불씨를 날린다.
   한 불씨의 머리와 꼬리는 같은 포물선 위에서 셔터가 닫히고 열릴 때의 위치다. */
import { T } from './stage.js';

function embers() {
  let seed = 1904;
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const start = [], speed = [], light = [];
  function burst(px, py, z, when, count, power) {
    for (let i = 0; i < count; i++) {
      const a = (i + rand()) * Math.PI * 2 / count;
      const d = rand() * 2 - 1;
      const v = power * (.61 + .5 * rand()), w = v * Math.sqrt(1 - d * d);
      start.push((px - 1056) / 1408, (704 - py) / 1408, z, when + rand() * .085);
      speed.push(Math.cos(a) * w, Math.sin(a) * w + .143, d * v, 1.02 + .93 * rand());
      light.push(.00081 + .00107 * rand(), .39 + .61 * rand(), .055 + .096 * rand(), rand());
    }
  }
  burst(1060, 753, -.50, -.45, 61, .605);
  burst(1402, 674, -.91, .04, 81, .69);
  burst(607, 810, -.32, .71, 44, .43);
  burst(1094, 719, -.62, 1.27, 54, .635);
  burst(1389, 687, -.88, 1.95, 60, .673);
  // 렌즈 가까이 남은 불티. 초점이 맞는 종이보다 앞을 가로지를 때에는 흐릿하다.
  for (let i = 0; i < 45; i++) {
    start.push(rand() * 1.42 - .65, .44 * rand() - .14, .48 + 1.25 * rand(), rand() * 4.5 - 1.65);
    speed.push(-.24 * rand() - .02, .34 * rand() + .015, .15 + .26 * rand(), 1.14 + 1.48 * rand());
    light.push(.0013 + .0026 * rand(), .32 + .53 * rand(), .022 + .049 * rand(), rand());
  }
  // 세로 화면으로 잘렸을 때에도 먼 쪽 불씨 몇 개가 위쪽 하늘에 남는다.
  for (let i = 0; i < 22; i++) {
    start.push(rand() * .45 - .2, .27 + .22 * rand(), .17 + .66 * rand(), rand() * 4.6 - 1.52);
    speed.push(-.15 * rand() - .018, .21 * rand(), .14 + .35 * rand(), 1.32 + .99 * rand());
    light.push(.00119 + .0014 * rand(), .44 + .26 * rand(), .042 + .058 * rand(), rand());
  }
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
  uniform float time, cover;
  varying vec2 vPoint;
  varying vec4 vFire;
  // 선형 공기 저항을 받는 입자가 중력으로 처지는 거리.
  vec3 path(float t) {
    float free = (1. - exp(-1.41*t)) / 1.41;
    vec3 p = vec3(start.xy,0.) + speed.xyz * free;
    p.y -= .26*(t-free);
    p.x -= .027*(t-free);
    p.xy *= cover * (1.-start.z / 2.572);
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
    float close = smoothstep(.18,1.65,head.z+2.572);
    float radius = light.x * (.86 + .34*close);
    float extent = length(stroke)/radius;
    vPoint = vec2(position.x * 5., mix(-extent-5., 5., .5+.5*position.y));
    gl_Position = projectionMatrix * vec4(head + vec3((side*vPoint.x + tangent*vPoint.y)*radius,0.),1.);
    float life = age/speed.w;
    float k = smoothstep(0.,.094,life) * (1.-smoothstep(.48,1.,life));
    k *= smoothstep(0.,.115,time) * (1.-smoothstep(.857,1.,time));
    float phase = light.w*251.;
    float pulse = .74 + .16*sin(phase + age*23.) + .10*cos(phase*2. + age*36.);
    float center = length(head.xy * vec2(.8,1.35)) * 2.572 / -head.z;
    k *= mix(1., smoothstep(.14,.35,center),step(0.,head.z+2.572));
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
    vec3 gold = mix(vec3(1.,.32,.077),vec3(1.,.69,.26),vFire.w);
    vec3 rgb = gold * (core*.85 + glow*.25) + vec3(1.,.875,.60)*heat;
    gl_FragColor = vec4(rgb*vFire.y,0.);
  }`;

export function sparks() {
  const uniforms = { time: { value: 0 }, cover: { value: 1 } };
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
  function update(t, aspect) {
    root.visible = t > 0 && t < 1;
    uniforms.time.value = t;
    uniforms.cover.value = Math.max(1, aspect / 1.5) * (1.14 - .14*t);
  }
  return { root, update };
}
