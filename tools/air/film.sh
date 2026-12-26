#!/bin/sh
# iPad Air의 화면에 나오는 영상을 만듭니다: sh film.sh 작업폴더
#
#   https://images.nasa.gov/details/GSFC_20180124_m12825_ISS_Airglow 의 원본(~orig.mp4)을 작업폴더에 airglow.mp4로 받아 둡니다.
#   국제우주정거장이 중동에서 스리랑카까지 지나는 21초만 쓰고, 끝의 1초를 처음과 겹쳐 이어지게 합니다. 색은 그대로입니다.
#   안내 글이 나오는 때(js/air.js의 LINES)는 이 영상의 시각입니다.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); IN="$1/airglow.mp4"; TO="$HERE/../../assets/air"; mkdir -p "$TO"
ffmpeg -v error -y -i "$IN" -filter_complex "[0:v]trim=1:21,setpts=PTS-STARTPTS[a];[0:v]trim=0:1,setpts=PTS-STARTPTS[b];[a][b]xfade=transition=fade:duration=1:offset=19,format=yuv420p[v]" \
  -map "[v]" -an -c:v libx264 -preset slower -crf 26 -maxrate 3200k -bufsize 6400k -g 60 -movflags +faststart "$TO/night.mp4"
ffmpeg -v error -y -ss 9 -i "$TO/night.mp4" -frames:v 1 -c:v libwebp -quality 82 "$TO/night.webp"
ls -l "$TO"
