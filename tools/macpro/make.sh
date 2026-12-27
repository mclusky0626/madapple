#!/bin/sh
# 속까지 있는 Mac Pro를 만듭니다: sh make.sh 벗긴.usdz 작업폴더
#
#   pip install usd-core numpy pillow scipy embreex
#   (작업폴더에서) npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
#
# USDZ는 Apple이 AR로 보여 주던 케이스를 벗긴 Mac Pro (2019)이며, 저장소에는 담지 않습니다. 주소는 README.md의 출처에 있습니다.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); WORK=$2; TO="$HERE/../../assets/macpro"
export MODULES=$WORK
python3 "$HERE/model.py" shape "$1" "$WORK/raw"
node "$HERE/pack.mjs" thin "$WORK/raw" "$WORK/mid"
python3 "$HERE/model.py" shade "$WORK/mid" "$WORK/fin"
node "$HERE/pack.mjs" pack "$WORK/fin" "$TO"
node "$HERE/pack.mjs" case "$HERE/../../assets/home" "$TO"
