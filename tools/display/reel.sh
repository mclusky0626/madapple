#!/bin/sh
# 디스플레이에 트는 영상 세 편과, 영상을 못 틀 때 대신 보이는 사진 세 장을 만듭니다.
#   sh tools/display/reel.sh
# 원본은 Netflix와 Production I.G의 「Sol Levante」(2020, CC BY 4.0)입니다. 16GB짜리 파일에서 필요한 몇 초만 읽어 옵니다.
#   불: 화산과 새        별: 행성 너머로 뜨는 해 (느리게, 앞뒤로 되풀이)        빛깔: 다섯 장면을 이은 것
set -e
SRC=https://s3.amazonaws.com/download.opencontent.netflix.com/SolLevante/sdr/SolLevante_SDR_UHD_24fps.mov
OUT=$(cd "$(dirname "$0")/../../assets/display" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# 이름, 시작 (초), 길이 (장)
cut() {
  ffmpeg -v error -y -ss "$2" -i "$SRC" -frames:v "$3" -an -vf "scale=1600:900:flags=lanczos,setsar=1" -c:v libx264 -preset ultrafast -crf 6 -pix_fmt yuv420p "$TMP/$1.mp4"
}
# 이름, 화질 (낮을수록 고움), 사진으로 쓸 때 (초), 넣을 것
pack() {
  name=$1; Q=$2; at=$3; shift 3
  ffmpeg -v error -y "$@" -an -r 24 -c:v libx264 -preset slow -crf "$Q" -maxrate 6M -bufsize 9M -profile:v high -pix_fmt yuv420p -g 48 \
    -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -map_metadata -1 -movflags +faststart "$OUT/$name.mp4"
  ffmpeg -v error -y -ss "$at" -i "$OUT/$name.mp4" -frames:v 1 -c:v libwebp -quality 82 "$OUT/$name.webp"
}
join() { name=$1; q=$2; at=$3; shift 3; for n in "$@"; do echo "file '$TMP/$n.mp4'"; done > "$TMP/$name.txt"; pack "$name" "$q" "$at" -f concat -safe 0 -i "$TMP/$name.txt"; }

cut fire1 91.05 82 & cut fire2 100.56 70 & cut star 161.5 39 & wait
cut hue1 19.1 58 & cut hue2 87 64 & cut hue3 118.55 44 & cut hue4 56.9 44 & cut hue5 181.75 38 & wait

join fire 27 0 fire1 fire2
join hue 27 2.2 hue1 hue2 hue3 hue4 hue5
pack star 24 0 -i "$TMP/star.mp4" -filter_complex "setpts=2*PTS,minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,split[a][b];[b]reverse[c];[a][c]concat"
