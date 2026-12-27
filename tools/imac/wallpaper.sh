#!/usr/bin/env bash
# Apple 코리아 iMac AR 모델에서 화면용 JPEG를 그대로 꺼냅니다.
# bash tools/imac/wallpaper.sh assets/imac/wall [USDZ폴더]
# 원본이 이미 있다면 두 번째 인자로 imac-with-accessories-색.usdz가 있는 폴더를 지정합니다.
# 텍스처는 2048×1024이며, 16:9 화면의 네 모서리에 바로 맞춥니다.
set -euo pipefail
out=${1:?출력 폴더를 지정하세요}
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
base="https://www.apple.com/105/media/us/imac/2026/0911ce49-99a8-4b75-a2da-ef3de434e5f9/ar"
mkdir -p "$out"
while read -r color texture; do
  name="imac-with-accessories-$color.usdz"
  if [[ -n "${2:-}" ]]; then
    package="$2/$name"
  else
    package="$work/$name"
    curl --retry 2 -fsSL "$base/$name" -o "$package"
  fi
  unzip -p "$package" "*/$texture.jpg" > "$work/$color.jpg"
  mv "$work/$color.jpg" "$out/$color.jpg"
done <<'COLORS'
blue JahuqepLPGIquNx
purple xEeHHsKKFfzJEpO
pink ILoADnQqMxFscZV
orange jOyoULwydoMhpED
yellow WqWPlJWZTuuojty
green tvGzCvbvMxDNild
silver LnLvtYAsBVjGaym
COLORS
