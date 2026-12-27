#!/usr/bin/env bash
# 저장소 루트에서 실행합니다. Apple의 14형 MacBook Pro AR 모델에서 배경화면 원본을 꺼냅니다.
set -euo pipefail
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
curl -fsSL 'https://www.apple.com/105/media/us/macbook-pro/2025/785e1bc4-d1bd-4cf4-b1b3-94b9411c9e74/ar/macbook-pro-14-in-space-black-variant.usdz' -o "$work/mac.usdz"
unzip -p "$work/mac.usdz" '*/BpRGnHiBWCtcdeB.png' > "$work/wall-m5.png"
mv "$work/wall-m5.png" assets/mac/
