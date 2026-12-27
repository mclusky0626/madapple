#!/bin/sh
# 동영상 변환 장면의 필름. 국제우주정거장에서 찍은 오로라 스물네 초에서 스무 장을 고르게 뽑아 한 장에 붙입니다.
#
#   sh tools/pro/film.sh
#
# 원본은 지구가 위에 있습니다. 태양 전지판을 잘라 내고 뒤집어 오로라가 지평선 위에 서게 하고, 누런 빛을 덜어 냅니다.
set -e
id=jsc2023m000111_Earth_in_4K_Space_Station_Expedition_67_68_Edition
out="$(dirname "$0")/../../assets/pro/film.webp"
ffmpeg -v error -y -ss 211 -t 24 -i "https://images-assets.nasa.gov/video/$id/$id~large.mp4" \
  -vf "fps=20/24,crop=1290:725:330:0,hflip,vflip,colorbalance=rm=-.16:rh=-.10:bm=.12:bh=.10:bs=.06,eq=contrast=1.25:brightness=-0.05:saturation=1.5,scale=1000:562:flags=lanczos,tile=4x5" \
  -frames:v 1 -c:v libwebp -quality 82 "$out"
