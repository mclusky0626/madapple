/* =====================================================================
   AirPods Max의 도형과 그림, 다섯 가지 마감. 제 페이지(js/max.js)와 첫 페이지(js/home-max.js)가 저마다의 재질로 그립니다.

     const { forms, maps } = await parts();
     const it = assemble(forms, 속이 찬 재질, 그물의 재질);      헤드폰 한 대. 도형은 여럿이 나눠 씁니다
     it.tilt(-20);                                             이어컵을 기울입니다. 놓여 있을 때는 아래가 안으로 모이고(0), 쓰면 바로 섭니다(-20)
     it.press(1);                                              청취 모드 버튼을 누릅니다. 0 – 1

   길이는 cm, 원점은 두 이어컵의 한가운데입니다. 오른쪽 이어컵이 +x에 있고, 쓴 사람은 -z를 봅니다.
   꼭짓점의 color.r에는 부품의 번호(tools/airpods-max/model.py의 PART)가, uv에는 천의 결이(16을 곱해 씁니다), uv1에는 그늘 그림의 자리가 적혀 있습니다.
   ===================================================================== */
import { T, RAD, glb, picture, unpack } from './stage.js';

export const MID = 0.52;                                  // 모델의 좌표에서 이어컵 한가운데의 높이
export const JOINT = [7.8, 4.25 - MID, 0];                // 이어컵이 기우는 축. 스테인리스 스틸 팔과 이어컵이 만나는 곳입니다
export const BUTTON = { at: [7.892, 4.359 - MID, -1.836], out: [0.4489, 0.8265, -0.3397] };   // 청취 모드 버튼의 한가운데와 바깥쪽
export const CROWN = { at: [7.916, 4.41 - MID, 1.786], out: [0.4522, 0.8338, 0.3167] };

/* 다섯 가지 마감 (빛의 세기). 알루미늄, 안쪽 테, 헤드밴드의 테, 크라운의 윗면, 드라이버를 덮은 천, 쿠션의 골과 결, 그물의 골과 결 */
export const FINISHES = [
  { id: 'midnight', name: '미드나이트', tones: [[0.111, 0.127, 0.15], [0.045, 0.055, 0.069], [0.026, 0.031, 0.04], [0.01, 0.013, 0.016], [0.022, 0.023, 0.028], [0.001, 0.001, 0.001], [0.199, 0.221, 0.264], [0.018, 0.02, 0.022], [0.045, 0.048, 0.056]] },
  { id: 'starlight', name: '스타라이트', tones: [[0.85, 0.705, 0.578], [0.62, 0.514, 0.422], [0.9, 0.758, 0.657], [0.9, 0.803, 0.684], [0.48, 0.385, 0.31], [0.36, 0.27, 0.18], [0.996, 0.934, 0.848], [0.614, 0.463, 0.372], [1, 0.841, 0.674]] },
  { id: 'blue', name: '블루', tones: [[0.429, 0.573, 0.65], [0.384, 0.532, 0.6], [0.124, 0.162, 0.19], [0.738, 0.833, 0.9], [0.046, 0.07, 0.092], [0.026, 0.041, 0.049], [0.514, 0.642, 0.709], [0.074, 0.098, 0.109], [0.211, 0.286, 0.331]] },
  { id: 'purple', name: '퍼플', tones: [[0.716, 0.62, 0.85], [0.506, 0.438, 0.6], [0.829, 0.792, 0.88], [0.829, 0.792, 0.88], [0.152, 0.128, 0.285], [0.193, 0.173, 0.223], [0.849, 0.796, 0.989], [0.403, 0.383, 0.434], [0.84, 0.794, 0.906]] },
  { id: 'orange', name: '오렌지', tones: [[1, 0.51, 0.4], [0.7, 0.357, 0.28], [1, 0.461, 0.276], [1, 0.764, 0.65], [0.945, 0.131, 0.028], [0.557, 0.113, 0.07], [0.988, 0.944, 0.652], [0.764, 0.171, 0.072], [0.982, 0.44, 0.246]] },
];

const map = (img, repeat = true) => Object.assign(new T.Texture(img), { colorSpace: T.NoColorSpace, flipY: false, anisotropy: 8, wrapS: repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping, wrapT: repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping, needsUpdate: true });

export async function parts() {
  const [file, ...pics] = await Promise.all([glb('assets/airpods-max/max.glb'), ...['shade', 'knit', 'net', 'net-in'].map((n) => picture(`assets/airpods-max/${n}.webp`))]);
  const forms = {};
  for (const n of ['left', 'right', 'button', 'crown', 'band', 'net']) { forms[n] = unpack(file.scene.getObjectByName(n)); forms[n].translate(0, -MID, 0); }
  // 움직이는 부품은 제 축이 원점에 오게 옮겨 둡니다
  const pivot = (g, [x, y, z]) => g.translate(-x, -y, -z);
  pivot(forms.left, [-JOINT[0], JOINT[1], JOINT[2]]); pivot(forms.right, JOINT); pivot(forms.button, BUTTON.at); pivot(forms.crown, CROWN.at);
  return { forms, maps: { shade: map(pics[0], false), knit: map(pics[1]), net: map(pics[2]), netIn: map(pics[3]) } };
}

export function assemble(forms, solid, thin) {
  const mesh = (n) => new T.Mesh(forms[n], n === 'net' ? thin : solid);
  const root = new T.Group(), left = new T.Group(), right = new T.Group(), button = mesh('button'), crown = mesh('crown');
  left.position.set(-JOINT[0], JOINT[1], JOINT[2]); right.position.set(...JOINT);
  button.position.fromArray(BUTTON.at).sub(right.position); crown.position.fromArray(CROWN.at).sub(right.position);
  left.add(mesh('left')); right.add(mesh('right'), button, crown);
  root.add(left, right, mesh('band'), mesh('net'));
  root.traverse((o) => { o.frustumCulled = false; });
  const rest = button.position.clone();
  return {
    root, left, right, button, crown,
    tilt(deg) { left.rotation.z = deg * RAD; right.rotation.z = -deg * RAD; },
    press(k) { button.position.fromArray(BUTTON.out).multiplyScalar(-0.055 * k).add(rest); },
  };
}
