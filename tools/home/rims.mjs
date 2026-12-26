// 재질과 재질이 맞닿은 자리의 꼭짓점에 1을 적습니다. thin.mjs와 pack.mjs가 면을 줄일 때 이 점들은 그대로 둡니다.
// 로고처럼 한 면 위에서 색만 갈리는 테두리는 점이 빠져도 모양이 어긋난 것으로 세지지 않아, 그대로 두면 각이 집니다.
// at은 꼭짓점의 자리 (셋씩), look은 꼭짓점마다 wide개씩 적힌 수이고 그 첫째가 재질의 번호입니다
export function rims(at, look, wide = 3) {
  const [lock, seen] = [new Uint8Array(at.length / 3), new Map()];
  for (const turn of [0, 1]) {
    for (let i = 0; i < lock.length; i++) {
      const [key, mat] = [`${Math.round(at[i * 3] * 1e6)},${Math.round(at[i * 3 + 1] * 1e6)},${Math.round(at[i * 3 + 2] * 1e6)}`, look[i * wide]];
      if (turn) lock[i] = +(seen.get(key) === -1); else seen.set(key, seen.has(key) && seen.get(key) !== mat ? -1 : mat);
    }
  }
  return lock;
}
