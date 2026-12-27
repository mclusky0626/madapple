#!/usr/bin/env bash
# Apple 코리아 iPad Air의 블루와 퍼플 AR 모델에서 화면 텍스처를 그대로 꺼냅니다.
# 원본은 세로 1024×2048입니다. 가로 화면에서는 셰이더가 반시계 방향으로 90도 돌려 읽습니다.
set -euo pipefail
out="$(dirname "$0")/../../assets/air"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
base="https://www.apple.com/105/media/us/ipad-air/2025/e184d49a-4015-42ae-8a8b-db06bfeabd75/ar"

extract_wallpaper() {
  local color="$1" texture="$2" target="$3"
  curl -fsSL "$base/ipad-air-$color-with-accessories.usdz" -o "$work/$color.usdz"
  unzip -p "$work/$color.usdz" "*/$texture" > "$work/$target"
  mv "$work/$target" "$out/$target"
}

extract_wallpaper blue nFWileyadbmIxXF.jpg wallpaper.jpg
extract_wallpaper purple LzAMTYarUdIvvpG.jpg wallpaper-purple.jpg
