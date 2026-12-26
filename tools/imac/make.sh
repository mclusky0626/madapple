#!/bin/sh
# iMac 일곱 가지 색을 만듭니다: sh make.sh USDZ폴더 작업폴더
#
#   pip install usd-core numpy pillow scipy embreex
#   (작업폴더에서) npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
#
# USDZ는 Apple이 제품 페이지에서 AR로 보여 주는 imac-with-accessories-색.usdz 일곱 개이며, 저장소에는 담지 않습니다.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); USDZ=$1; WORK=$2; TO="$HERE/../../assets/imac"; HOME_="$HERE/../home"
mkdir -p "$WORK/ex" "$TO"
for c in blue purple pink orange yellow green silver; do python3 -I "$HOME_/extract.py" "$USDZ/imac-with-accessories-$c.usdz" "$WORK/ex/imac-$c"; done
cp "$WORK/ex/imac-blue.npz" "$WORK/ex/imac.npz"; cp "$WORK/ex/imac-blue.json" "$WORK/ex/imac.json"
python3 "$HERE/model.py" shape "$WORK/ex" "$USDZ" "$WORK/raw"
MODULES=$WORK node "$HOME_/thin.mjs" "$WORK/raw" "$WORK/mid" imac:26000
python3 "$HOME_/bake.py" "$WORK/raw" "$WORK/mid" "$WORK/fin" imac
python3 "$HERE/model.py" colors "$WORK/ex" "$WORK/fin"
MODULES=$WORK node "$HERE/pack.mjs" "$WORK/fin" "$TO"
