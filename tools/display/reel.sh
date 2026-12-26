#!/bin/sh
# 디스플레이에 트는 우주 영상과, 영상을 못 틀 때 대신 보이는 사진을 만듭니다.
#   sh tools/display/reel.sh
# 원본은 Netflix와 Production I.G의 「Sol Levante」(2020, CC BY 4.0)입니다. 16GB짜리 파일에서 필요한 몇 초만 읽어 옵니다.
# 행성 너머로 뜨는 해 1.6초를 느리게 늘려 앞뒤로 되풀이합니다.
set -e
SRC=https://s3.amazonaws.com/download.opencontent.netflix.com/SolLevante/sdr/SolLevante_SDR_UHD_24fps.mov
OUT=$(cd "$(dirname "$0")/../../assets/display" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

ffmpeg -v error -y -ss 161.5 -i "$SRC" -frames:v 39 -an -vf "scale=1600:900:flags=lanczos,setsar=1" -c:v libx264 -preset ultrafast -crf 6 -pix_fmt yuv420p "$TMP/star.mp4"
ffmpeg -v error -y -i "$TMP/star.mp4" -filter_complex "setpts=2*PTS,minterpolate=fps=24:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,split[a][b];[b]reverse[c];[a][c]concat" \
  -an -r 24 -c:v libx264 -preset slow -crf 24 -maxrate 6M -bufsize 9M -profile:v high -pix_fmt yuv420p -g 48 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -map_metadata -1 -movflags +faststart "$OUT/star.mp4"
ffmpeg -v error -y -i "$OUT/star.mp4" -frames:v 1 -c:v libwebp -quality 82 "$OUT/star.webp"
