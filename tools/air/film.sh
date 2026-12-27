#!/usr/bin/env bash
# 제공받은 『최애의 아이』 B小町 「POP IN 2」 MV short 중 무대 장면만 사용합니다.
set -euo pipefail
input=${1:?원본 MP4 파일 경로를 지정하세요}
out="$(dirname "$0")/../../assets/air"
# 23.976fps 원본에서 타이틀과 야외 컷을 빼고, 5초 안에 끝나는 무음 컷을 만듭니다.
ffmpeg -hide_banner -loglevel error -y -i "$input" -an -map_metadata -1 \
  -filter_complex '[0:v]split[a][b];[a]trim=start_frame=205:end_frame=281,setpts=PTS-STARTPTS[stage];[b]trim=start_frame=107:end_frame=138,setpts=PTS-STARTPTS[close];[stage][close]concat=n=2:v=1:a=0[out]' \
  -map '[out]' -r 24000/1001 -c:v libx264 -preset medium -crf 17 -pix_fmt yuv420p -movflags +faststart "$out/graphics.mp4"
ffmpeg -hide_banner -loglevel error -y -ss 5.32 -i "$input" -frames:v 1 -an \
  -c:v libwebp -quality 92 "$out/graphics.webp"
# 재생 중 GPU에서 색을 읽지 않도록 1초에 여섯 번 평균 RGB를 미리 잽니다.
ffmpeg -hide_banner -loglevel error -y -i "$out/graphics.mp4" \
  -vf 'fps=6,scale=1:1:flags=area,format=rgb24' -c:v rawvideo -f rawvideo "$out/graphics.rgb"
