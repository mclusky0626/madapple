/* 홈에서는 디스플레이 안쪽의 방과 풍경을 불러오지 않는다. */
import { T } from './stage.js';
import { headset } from './vision-headset.js';

export async function homeVision() {
  const model = await headset();
  const root = new T.Group();
  root.add(model.root);
  model.root.position.y = .0527;

  // 양쪽 광대에 닿는 쿠션과 뒤쪽 스트랩이 바닥에 닿는다.
  const shadow = { value: 0 };
  const under = new T.Mesh(new T.PlaneGeometry(.38, .42).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { shadow }, transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 floorXZ;
      void main(){
        floorXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 floorXZ;
      uniform float shadow;
      float spot(vec2 p, vec2 radius) { p /= radius; return exp(-dot(p,p)); }
      void main(){
        vec2 p = vec2(abs(floorXZ.x), floorXZ.y);
        float a = .18*spot(p, vec2(.083,.123));
        a += .25*spot(p-vec2(.012,.079), vec2(.064,.048));
        a += .39*spot(p-vec2(.045,.072), vec2(.023,.018));
        a += .4*spot(p-vec2(0.,-.105),vec2(.05,.018));
        gl_FragColor = vec4(.09,.095,.12,a*shadow);
      }`
  }));
  under.renderOrder = -2;
  return {
    root, under, fade: { value: 1 }, size: [.182, .146, .257], keep: 1, prop: { value: 1 }, detail() {},
    shade(x, y, z, yaw, lift, k) {
      under.position.set(x, y, z);
      under.rotation.y = yaw;
      shadow.value = k * Math.exp(-Math.max(0, lift) / .05);
      under.visible = shadow.value > .004;
    }
  };
}
