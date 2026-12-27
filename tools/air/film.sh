#!/usr/bin/env bash
# 사용자가 제공한 B小町 「POP IN 2」 MV short. 전체 영상에서 소리와 메타데이터를 뺍니다.
set -euo pipefail
input=${1:?원본 MP4 파일 경로를 지정하세요}
out="$(dirname "$0")/../../assets/air"
ffmpeg -hide_banner -loglevel error -y -i "$input" -map 0:v:0 -an -map_metadata -1 \
  -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -g 48 -movflags +faststart "$out/pop-in-2.mp4"
ffmpeg -hide_banner -loglevel error -y -ss 5.32 -i "$input" -frames:v 1 -an \
  -c:v libwebp -quality 92 "$out/pop-in-2.webp"
# 재생 중 GPU에서 색을 읽지 않도록 1초에 여섯 번 평균 RGB를 미리 잽니다.
ffmpeg -hide_banner -loglevel error -y -i "$out/pop-in-2.mp4" \
  -vf 'fps=6,scale=1:1:flags=area,format=rgb24' -c:v rawvideo -f rawvideo "$out/pop-in-2.rgb"
