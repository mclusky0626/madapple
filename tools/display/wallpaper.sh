#!/bin/sh
# Apple 코리아의 2026년형 Studio Display XDR AR 모델에서 화면의 원본을 꺼냅니다.
# https://www.apple.com/kr/studio-display-xdr/
# 2048×1024 그림 전체가 가로 16:9를 채웁니다. 자르거나 돌리지 않습니다.
set -eu
out=${1:-"$(dirname "$0")/../../assets/display/wallpaper.jpg"}
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
url='https://www.apple.com/105/media/us/studio-display-xdr/2026/78048978-2c59-4ed2-b23e-a626af616f46/ar/studio-display-xdr.usdz'
curl -fsSL "$url" -o "$work/display.usdz"
unzip -p "$work/display.usdz" '*/BwMrcAuYACsCRyN.jpg' > "$work/wallpaper.jpg"
mv "$work/wallpaper.jpg" "$out"
