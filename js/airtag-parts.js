/* =====================================================================
   AirTag 페이지에만 있는 것들: 열쇠에 달린 AirTag와 건전지, 의자, 바닥에 퍼지는 신호, 위치를 나르는 실, 지구, 휴대폰 화면.
   길이는 모두 미터이고, AirTag는 언제나 원점에 누워 있습니다.
   ===================================================================== */
import { T, glb } from './stage.js';

/** 재질에 진하기(fade)와 밝기(gain)를 답니다. 투명해지지 않고 바탕으로 스며들어, 겹친 부품이 서로 비치지 않습니다 */
function soak(m, fade, gain) {
  m.dithering = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFade: fade, uGain: gain });
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFade, uGain;')
      .replace('#include <opaque_fragment>', 'outgoingLight *= uGain;\n#include <opaque_fragment>')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor *= uFade;');
  };
  m.customProgramCacheKey = () => 'airtag-soak';
}
/** 파일에서 부품 하나를 꺼내 제 진하기와 밝기를 가진 묶음으로 만듭니다 */
function part(file, name) {
  const root = new T.Group(), fade = { value: 1 }, gain = { value: 1 }, own = new Map();
  const node = name ? file.getObjectByName(name) : file;
  node.traverse((o) => {
    if (!o.isMesh) return;
    if (!own.has(o.material)) { const m = o.material.clone(); if (m.name === 'etch') m.color.setScalar(.09); soak(m, fade, gain); own.set(o.material, m); }
    o.material = own.get(o.material);
  });
  root.add(node);
  root.fade = fade;
  root.gain = gain;
  root.look = (k) => { fade.value = k; root.visible = k > .004; };
  return root;
}

export const TALL = .008, SEAT = .00336;                        // AirTag의 두께와, 끼운 건전지의 한가운데 높이
export async function tag() {
  const { scene } = await glb('assets/airtag/airtag.glb');
  return Object.fromEntries(['body', 'cover', 'coin', 'keys'].map((n) => [n, part(scene, n)]));
}
export async function chair() {
  const o = part((await glb('assets/airtag/chair.glb')).scene);
  o.traverse((n) => { if (n.isMesh) n.material.aoMapIntensity = 1; });
  return o;
}

/* ---------- 바닥 ---------- */
/** 구워 둔 그늘 (tools/airtag/shade.py). size는 그림 한 변의 길이 */
export function shade(map, size, x = 0, z = 0, order = -3) {
  const u = { uMap: { value: map }, uDark: { value: 1 } };
  const o = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vU; void main() { vU = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; uniform sampler2D uMap; uniform float uDark; void main() { gl_FragColor = vec4(.05, .05, .07, texture2D(uMap, vU).r * uDark); }',
  }));
  o.position.set(x, .0002, z);
  o.renderOrder = order;
  o.look = (k) => { u.uDark.value = k; o.visible = k > .004; };
  return o;
}

/** 바닥에 퍼지는 물결과, AirTag까지의 길. 물결은 원점에서 퍼집니다.
    ring 물결의 진하기, way 퍼져 나간 거리 (m), gap 물결 사이의 거리, reach 물결이 닿는 끝, hue 색
    line 길의 진하기, to 길이 끝나는 자리(x, z), flow 길 위를 흘러간 거리 */
export function signal() {
  const u = { uRing: { value: 0 }, uWay: { value: 0 }, uGap: { value: .2 }, uReach: { value: 1 }, uHue: { value: new T.Color() }, uFirst: { value: 0 }, uLine: { value: 0 }, uTo: { value: new T.Vector2(0, 1) }, uFlow: { value: 0 }, uBurst: { value: -1 }, uCore: { value: .02 } };
  const o = new T.Mesh(new T.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uRing, uWay, uGap, uReach, uLine, uFlow, uBurst, uCore; uniform vec3 uHue; uniform vec2 uTo;
      void main() {
        float r = length(vP), w = fwidth(r), a = 0.;
        // 물결: 앞은 또렷하고 뒤는 옅게 꼬리를 끕니다
        float t = (uWay - r) / uGap, f = fract(t), far = smoothstep(uReach, uReach * .12, r) * smoothstep(uCore * .8, uCore * 1.3, r);
        float seen = max(fwidth(t), 1e-4);
        float wave = mix(pow(1. - f, 5.) * smoothstep(0., seen * 1.2, f), .17, smoothstep(.25, .7, seen));
        a += step(0., t) * wave * far * uRing;
        // 누를 때마다 한 번 더 크게 퍼지는 물결
        if (uBurst >= 0.) { float d = uBurst - r, k = smoothstep(2.4, .3, uBurst); a += k * (d > 0. ? exp(-d / .05) : 1. - smoothstep(0., w * 1.5, -d)) * smoothstep(uCore * .8, uCore * 1.3, r); }
        // 길
        float len = length(uTo); vec2 dir = uTo / max(len, 1e-4); float along = dot(vP, dir), side = abs(dot(vP, vec2(-dir.y, dir.x)));
        float half_ = .011, sw = fwidth(side), dash = .11, s = fract((along + uFlow) / dash), dw = fwidth(along / dash);
        float on = (1. - smoothstep(half_ - sw, half_ + sw, side)) * smoothstep(uCore * 1.6, uCore * 3.2, along) * smoothstep(len, len - .35, along);
        on *= mix(smoothstep(.0, dw, s) * smoothstep(.56 + dw, .56, s), .56, smoothstep(.4, 1.2, dw));
        a = max(a, on * uLine);
        gl_FragColor = vec4(uHue, clamp(a, 0., 1.));
      }`,
  }));
  o.position.y = .0005;
  o.renderOrder = -1;
  o.u = u;
  return o;
}

/* ---------- 위치를 나르는 실 ----------
   세 점(from, over, to)을 지나는 휜 선. draw까지 그려지고 그 끝에 밝은 점이 달립니다. thick은 화면에서의 굵기 (px) */
export function thread(hue, thick = 2.4) {
  const N = 72, pos = [], idx = [];
  for (let i = 0; i <= N; i++) pos.push(i / N, -1, 0, i / N, 1, 0);
  for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const u = { uA: { value: new T.Vector3() }, uB: { value: new T.Vector3() }, uC: { value: new T.Vector3() }, uDraw: { value: 0 }, uTail: { value: 0 }, uShow: { value: 1 }, uSize: { value: new T.Vector2(1, 1) }, uHue: { value: new T.Color(hue) }, uThick: { value: thick } };
  const o = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: `uniform vec3 uA, uB, uC; uniform vec2 uSize; uniform float uDraw, uThick; varying float vT, vS;
      vec4 at(float t) { return projectionMatrix * viewMatrix * vec4(mix(mix(uA, uB, t), mix(uB, uC, t), t), 1.); }
      void main() {
        float t = position.x; vec4 p = at(t), q = at(t + .01), o = at(t - .01);
        vec2 d = normalize((q.xy / q.w - o.xy / o.w) * uSize), n = vec2(-d.y, d.x);
        float fat = uThick * (1. + 2.6 * exp(-abs(t - uDraw) * 60.));
        p.xy += n * position.y * fat / uSize * p.w; vT = t; vS = position.y; gl_Position = p;
      }`,
    fragmentShader: `uniform float uDraw, uTail, uShow; uniform vec3 uHue; varying float vT, vS;
      void main() {
        float on = 1. - smoothstep(uDraw - .002, uDraw + .012, vT); float head = exp(-max(uDraw - vT, 0.) * 9.);
        float a = on * max(.62 * smoothstep(uTail - .1, uTail + .1, vT), head * step(uDraw, .999)) * (1. - smoothstep(.55, 1., abs(vS)));
        gl_FragColor = vec4(mix(uHue, vec3(1.), head * .55 * step(uDraw, .999)), a * uShow);
      }`,
  }));
  o.frustumCulled = false;
  o.renderOrder = 4;
  o.u = u;
  o.set = (a, b, c, draw, show = 1, tail = 0) => { u.uA.value.copy(a); u.uB.value.copy(b); u.uC.value.copy(c); u.uDraw.value = draw * 1.02; u.uTail.value = tail; u.uShow.value = show; o.visible = show > .004 && draw > 0; };
  return o;
}

/* ---------- 지구 ---------- */
const lonlat = (lon, lat, r = 1) => { const [a, b] = [lon * Math.PI / 180, lat * Math.PI / 180]; return new T.Vector3(Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)).multiplyScalar(r); };
export const SEOUL = lonlat(126.98, 37.55);
/** 반지름 1인 지구. 경도 0도가 +z를 봅니다. sun은 해가 있는 쪽, wave는 서울에서 퍼져 나간 각도 (라디안) */
export function globe(blank) {
  const [M, N] = [144, 80], pos = [], uv = [], idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= M; i++) {
    const p = lonlat(i / M * 360 - 180, 90 - j / N * 180);
    pos.push(p.x, p.y, p.z); uv.push(i / M, j / N);
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < M; i++) { const a = j * (M + 1) + i, b = a + M + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const u = { uDay: { value: blank }, uNight: { value: blank }, uSun: { value: new T.Vector3(0, 0, 1) }, uShow: { value: 0 }, uWave: { value: -1 }, uSeoul: { value: SEOUL }, uEye: { value: new T.Vector3() }, uCalm: { value: 1 } };
  const root = new T.Group();
  const ball = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vU; varying vec3 vN, vW, vP; void main() { vU = uv; vP = position; vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vN, vW, vP; uniform sampler2D uDay, uNight; uniform vec3 uSun, uSeoul, uEye; uniform float uShow, uWave, uCalm;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 4375.5); }
      void main() {
        vec3 n = normalize(vN), e = normalize(uEye - vW); float day = dot(n, uSun), light = smoothstep(-.10, .32, day);
        vec3 d = texture2D(uDay, vU).rgb, k = texture2D(uNight, vU).rgb;
        float city = smoothstep(.2, .8, max(k.r, k.g)); vec3 g = textureLod(uNight, vU, 3.2).rgb; float glow = smoothstep(.14, .6, max(g.r, g.g));   // 불빛과, 그 둘레로 번진 빛
        float sea = smoothstep(.02, .16, d.b - d.r);
        vec3 c = d * d * 1.7 * light + d * vec3(.007, .012, .026);
        vec3 h = normalize(uSun + e); c += sea * light * vec3(.9, .8, .65) * pow(max(dot(n, h), 0.), 42.) * .35;
        // 도시의 불빛. 물결이 지나간 자리의 불은 찾는 기기가 되어 초록으로 켜집니다
        float r = acos(clamp(dot(normalize(vP), uSeoul), -1., 1.)), got = smoothstep(0., .12, uWave - r);
        float spark = step(.35, hash(floor(vU * vec2(1400., 700.)))) * .7 + .6;
        vec3 lamp = mix(vec3(1., .72, .40) * 1.25, vec3(.30, 1., .50) * 3. * spark, got);
        c += lamp * (city * 2.1 + glow * mix(.5, .34, got)) * (1. - .86 * light);
        float front = exp(-pow((uWave - r) / .035, 2.)) * step(0., uWave) * smoothstep(3.1, 2.2, uWave);
        c += vec3(.25, .95, .5) * front * .55;
        float rim = pow(1. - max(dot(n, e), 0.), 3.2); c += vec3(.22, .48, 1.) * rim * (.12 + .95 * light);
        c = c / (1. + max(max(c.r, c.g), c.b) * .28);
        gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.) * uShow;
      }`,
  }));
  // 대기. 지구보다 조금 큰 공의 안쪽 면에, 가장자리일수록 옅게
  const air = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.BackSide, blending: T.AdditiveBlending,
    vertexShader: 'varying vec3 vN, vW; void main() { vN = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec3 vN, vW; uniform vec3 uSun, uEye; uniform float uShow; void main() { vec3 n = normalize(vN), e = normalize(uEye - vW); float a = pow(clamp(-dot(n, e) * 2.4, 0., 1.), 2.4); float l = .1 + .9 * smoothstep(-.35, .5, dot(n, uSun)); gl_FragColor = vec4(vec3(.24, .5, 1.) * a * l * uShow * .8, a * l * uShow * .6); }',
  }));
  air.scale.setScalar(1.085);
  root.add(ball, air);
  root.u = u;
  root.look = (k) => { u.uShow.value = k; root.visible = k > .004; };
  return root;
}

/** 지구가 도는 길. turn은 돈 바퀴 수, r은 반지름. 한 바퀴를 넘긴 만큼은 초록으로 덧그립니다 */
export function orbit(r) {
  const u = { uTurn: { value: 0 }, uShow: { value: 0 }, uR: { value: r } };
  const o = new T.Mesh(new T.PlaneGeometry(r * 2.6, r * 2.6).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; uniform float uTurn, uShow, uR;
      void main() {
        float d = length(vP), w = max(fwidth(d), 1e-6), t = fract(atan(vP.x, vP.y) / 6.28318), aw = w / (6.28318 * uR);
        float thin = 1. - smoothstep(w * .5, w * 1.5, abs(d - uR)), fat = 1. - smoothstep(uR * .011, uR * .011 + w * 1.4, abs(d - uR));
        float one = step(t, uTurn), two = step(t, uTurn - 1.);
        vec3 c = vec3(.45); float a = thin * .5;
        float head = exp(-fract(uTurn - t) * 5.);
        c = mix(c, mix(vec3(.55, .72, 1.), vec3(1.), head), one * fat); a = max(a, one * fat * (.55 + .45 * head));
        c = mix(c, vec3(.30, .95, .50), two * fat); a = max(a, two * fat);
        // 달마다의 눈금
        float m = abs(fract(t * 12. + .5) - .5) / 12.; float tick = (1. - smoothstep(aw * .6, aw * 1.6, m)) * step(abs(d - uR * 1.075), uR * .022);
        c = mix(c, vec3(.6), tick); a = max(a, tick * .6);
        gl_FragColor = vec4(c, a * uShow);
      }`,
  }));
  o.renderOrder = 1;
  o.look = (k) => { u.uShow.value = k; o.visible = k > .004; };
  o.u = u;
  return o;
}

/* ---------- 휴대폰 화면 ----------
   나의 찾기의 세 화면을 캔버스에 그립니다. 숫자나 화살표가 달라질 때만 다시 그립니다 */
const FACE = '"SF Pro KR", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const [W, H] = [600, 1308], GREEN = '#30d158';
function canvas() {
  const el = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const map = new T.Texture(el);
  map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter;
  return { x: el.getContext('2d'), map };
}
const put = (x, txt, px, py, size, weight = 600, fill = '#fff', align = 'left') => { x.font = `${weight} ${size}px ${FACE}`; x.fillStyle = fill; x.textAlign = align; x.letterSpacing = `${(-size * .03).toFixed(1)}px`; x.fillText(txt, px, py); };
const box = (x, px, py, w, h, r, fill) => { x.beginPath(); x.roundRect(px, py, w, h, r); x.fillStyle = fill; x.fill(); };
function speaker(x, cx, cy, k, fill) {
  x.save(); x.translate(cx, cy); x.scale(k, k); x.fillStyle = x.strokeStyle = fill; x.lineWidth = 3.4; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(-15, -5); x.lineTo(-8, -5); x.lineTo(1, -13); x.lineTo(1, 13); x.lineTo(-8, 5); x.lineTo(-15, 5); x.closePath(); x.fill(); x.stroke();
  for (const r of [9, 17]) { x.beginPath(); x.arc(2, 0, r, -.75, .75); x.stroke(); }
  x.restore();
}
function disc(x, cx, cy, r) {                                      // 목록에서 AirTag를 나타내는 열쇠 그림
  x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = '#fff'; x.fill();
  x.save(); x.translate(cx, cy); x.rotate(-.7); x.strokeStyle = '#1d1d1f'; x.lineWidth = r * .17; x.lineCap = 'round';
  x.beginPath(); x.arc(0, -r * .28, r * .24, 0, 7); x.stroke(); x.beginPath(); x.moveTo(0, -r * .04); x.lineTo(0, r * .56); x.moveTo(0, r * .5); x.lineTo(r * .2, r * .5); x.moveTo(0, r * .28); x.lineTo(r * .16, r * .28); x.stroke(); x.restore();
}

export class Screens {
  constructor() { this.call = canvas(); this.find = canvas(); this.map = canvas(); this.was = {}; }
  /** 소리 재생. play는 누른 뒤인지 */
  ring(play) {
    if (this.was.ring === play) return;
    this.was.ring = play;
    const { x, map } = this.call;
    x.fillStyle = '#f2f2f7'; x.fillRect(0, 0, W, H);
    disc(x, W / 2, 250, 84);
    put(x, '열쇠', W / 2, 410, 62, 750, '#1d1d1f', 'center');
    put(x, '내 주변', W / 2, 466, 34, 500, '#6e6e73', 'center');
    box(x, 40, 560, W - 80, 250, 52, play ? GREEN : '#fff');
    speaker(x, 112, 640, 1.7, play ? '#fff' : '#0071e3');
    put(x, '사운드 재생', 74, 744, 44, 700, play ? '#fff' : '#1d1d1f');
    put(x, play ? '재생 중' : '끔', 74, 786, 30, 500, play ? '#ffffffd0' : '#8a8a8f');
    box(x, 40, 840, W - 80, 250, 52, '#fff');
    x.save(); x.translate(112, 920); x.fillStyle = GREEN; x.beginPath(); x.moveTo(0, -30); x.lineTo(24, 26); x.lineTo(0, 13); x.lineTo(-24, 26); x.closePath(); x.fill(); x.restore();
    put(x, '찾기', 74, 1024, 44, 700, '#1d1d1f');
    put(x, '근처', 74, 1066, 30, 500, '#8a8a8f');
    map.needsUpdate = true;
  }
  /** 정밀 탐색. far는 남은 거리 (m), turn은 화살표가 가리키는 각도 (라디안, 0이 앞) */
  seek(far, turn) {
    const near = far < .7, n = far < 1 ? Math.round(far * 20) / 20 : Math.round(far * 10) / 10, a = Math.round(turn * 90) / 90, key = `${n}/${a}/${near}`;
    if (this.was.seek === key) return;
    this.was.seek = key;
    const { x, map } = this.find, ahead = Math.abs(a) < .32, ok = ahead || near;
    x.fillStyle = ok ? '#1faa49' : '#101012'; x.fillRect(0, 0, W, H);
    put(x, '찾는 중', 48, 150, 34, 600, '#ffffff99');
    put(x, '열쇠', 48, 212, 60, 750);
    const [cx, cy] = [W / 2, 560];
    if (near) {
      for (const [r, o] of [[205, .16], [150, .26], [92, 1]]) { x.globalAlpha = o; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fillStyle = '#fff'; x.fill(); }
      x.globalAlpha = 1;
    } else {
      x.save(); x.translate(cx, cy);
      x.fillStyle = '#ffffff38'; for (let i = 0; i < 40; i++) { x.save(); x.rotate(i / 40 * Math.PI * 2); x.beginPath(); x.arc(0, -232, 4.6, 0, 7); x.fill(); x.restore(); }
      x.rotate(a); x.strokeStyle = '#fff'; x.lineWidth = 44; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(0, 140); x.lineTo(0, -130); x.moveTo(-108, -26); x.lineTo(0, -134); x.lineTo(108, -26); x.stroke();
      x.restore();
    }
    put(x, near ? '바로 여기' : `${n.toFixed(1)}m`, 48, 992, near ? 84 : 124, 700);
    put(x, near ? `${n.toFixed(2).replace(/0$/, '')}m` : ahead ? '앞쪽에 있음' : a > 0 ? '오른쪽에 있음' : '왼쪽에 있음', 48, 1058, 46, 600, '#ffffffd9');
    for (const px of [96, W - 96]) { x.beginPath(); x.arc(px, 1190, 50, 0, 7); x.fillStyle = '#ffffff2e'; x.fill(); }
    x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(80, 1174); x.lineTo(112, 1206); x.moveTo(112, 1174); x.lineTo(80, 1206); x.stroke();
    speaker(x, W - 98, 1190, 1.25, '#fff');
    map.needsUpdate = true;
  }
  /** 위성 사진 위에 뜬 열쇠. photo는 밤의 서울, show는 열쇠의 진하기 */
  place(photo, on, show = 1) {
    show = Math.round(show * 12) / 12;
    const key = `${!!photo}/${on}/${show}`;
    if (this.was.place === key) return;
    this.was.place = key;
    const { x, map } = this.map;
    x.fillStyle = '#07080c'; x.fillRect(0, 0, W, H);
    if (photo) x.drawImage(photo, 0, 0, W, H);
    if (on && show) {
      x.globalAlpha = show;
      const [cx, cy] = [W / 2, 560];
      const g = x.createRadialGradient(cx, cy, 40, cx, cy, 190); g.addColorStop(0, '#30d15899'); g.addColorStop(1, '#30d15800'); x.fillStyle = g; x.fillRect(0, 300, W, 520);
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx - 26, cy + 58); x.lineTo(cx, cy + 96); x.lineTo(cx + 26, cy + 58); x.fill();
      disc(x, cx, cy, 72);
      x.globalAlpha = 1;
    }
    box(x, 24, 1046, W - 48, 208, 56, '#1c1c1ef2');
    disc(x, 106, 1150, 46);
    put(x, '열쇠', 178, 1140, 48, 700);
    put(x, on ? '방금 전' : '위치를 찾는 중', 178, 1190, 34, 500, on ? GREEN : '#98989d');
    map.needsUpdate = true;
  }
}
/** 지도에 뜬 열쇠의 자리 (화면 비율로) */
export const PIN = [.5, 560 / H];

/* ---------- 소리 ----------
   AirTag의 진짜 소리가 아니라, 짧은 종소리 다섯 번을 그 자리에서 만듭니다 */
let ear = null;
export function chirp() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ear ||= new Audio();
  ear.resume();
  const now = ear.currentTime + .02;
  [2093, 2637, 3136, 2637, 3136].forEach((hz, i) => {
    const [o, g, t] = [ear.createOscillator(), ear.createGain(), now + i * .13];
    o.type = 'triangle'; o.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + .2);
    o.connect(g).connect(ear.destination); o.start(t); o.stop(t + .24);
  });
}
