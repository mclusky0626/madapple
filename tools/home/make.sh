#!/bin/sh
# 첫 화면에 서는 기기 열여섯을 만듭니다: sh make.sh USDZ폴더 작업폴더
#
#   pip install usd-core numpy pillow scipy embreex
#   (작업폴더에서) npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
#
# USDZ는 Apple이 제품 페이지에서 AR로 보여 주는 파일 그대로이며, 저장소에는 담지 않습니다. 아래 목록은 이 저장소에서 부르는 이름과 파일의 이름입니다.
# 뒤의 세 줄(ipadpro, mbp, 두 벌의 맥 프로)까지 다 받아 두어야 바닥의 그늘과 맥 프로의 속이 나옵니다.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); USDZ=$1; WORK=$2; TO="$HERE/../../assets/home"
mkdir -p "$WORK/ex" "$TO"
while read -r name file; do python -I "$HERE/extract.py" "$USDZ/$file.usdz" "$WORK/ex/$name"; done <<LIST
air iphone-air-e-sim
i17 iphone-17-e-sim
i17e iphone-17e-e-sim-soft-pink
ipad ipad-11-pink
mini ipad-mini-purple
ipadair ipad-air-blue-with-accessories
mba13 macbook-air-13in-sky-blue
mba15 macbook-air-15in-sky-blue
neo macbook-neo
imac imac-with-accessories-blue
macmini mac-mini-silver
macstudio mac-studio-studio
sd studio-display
sdx studio-display-xdr
pdx display
ipadpro ipad-pro-space-black
mbp macbook-pro-14-in-space-black-variant
pro-on case-on
pro-off case-off
LIST
for c in Blush Indigo Silver; do python -I "$HERE/extract.py" "$USDZ/macbook-neo.usdz" "$WORK/ex/neo-$c" "Color=$c"; done
python "$HERE/family.py" "$WORK/ex" "$USDZ" "$WORK/raw"          # 세우고, 나누고, 보이지 않는 속을 덜어 냅니다
MODULES=$WORK node "$HERE/thin.mjs" "$WORK/raw" "$WORK/mid"      # 면을 줄입니다. 윤곽과 면의 방향이 눈에 띄게 달라지지 않는 데까지만
python "$HERE/bake.py" "$WORK/raw" "$WORK/mid" "$WORK/fin"       # 꼭짓점마다 그늘을 재고, 그늘이 갑자기 바뀌는 자리는 면을 더 쪼갭니다
MODULES=$WORK node "$HERE/pack.mjs" "$WORK/fin" "$TO"            # 무리마다 파일 하나로 묶고, 멀리서 쓸 성긴 면을 함께 담습니다
python "$HERE/shade.py" "$WORK/raw" "$WORK/ex" "$TO"             # 바닥에 드리우는 그늘
# 색이 여럿인 기기의 다른 옷. iPhone 17의 다섯 가지 색은 apple.com/iphone-17의 제품 사진(colors_색.jpg)을 $WORK/swatch에 받아 두고 잽니다
python -I "$HERE/wear.py" "$WORK/ex" "$WORK/swatch" "$TO/family.json"
