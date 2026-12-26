#!/bin/sh
# 디스플레이에 띄우는 사진 다섯 장을 만듭니다. 가로 2048, 세로 1152로 자르고 줄입니다.
#   sh tools/display/photos.sh
# 찍은 사람과 이용 조건은 README.md의 출처에 있습니다.
set -e
OUT=$(cd "$(dirname "$0")/../../assets/display" && pwd)
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
UBUNTU=http://archive.ubuntu.com/ubuntu/pool

for d in main/u/ubuntu-wallpapers/ubuntu-wallpapers-resolute universe/u/ubuntu-wallpapers/ubuntu-wallpapers-trusty; do
  curl -sf -o "$TMP/a.deb" "$UBUNTU/${d}_26.04.2_all.deb"
  dpkg-deb -x "$TMP/a.deb" "$TMP"
done
curl -sf -o "$TMP/canyon.jpg" "https://raw.githubusercontent.com/elementary/wallpapers/main/backgrounds/Ashim%20DSilva.jpg"

# 이름, 원본, 자르는 자리
make() {
  convert "$2" -auto-orient -colorspace sRGB -resize 2048x1152^ -gravity "$3" -extent 2048x1152 -strip "$TMP/$1.png"
  ffmpeg -v error -y -i "$TMP/$1.png" -c:v libwebp -quality 88 -compression_level 6 "$OUT/$1.webp"
}
B=$TMP/usr/share/backgrounds
make aurora "$B/mizuno-as-Big_Dipper.jpg" center
make storm "$B/vale1ntin0omf-Electric_Veins_of_the_Storm.jpg" center
make canyon "$TMP/canyon.jpg" center
make jelly "$B/Jelly_Fish_by_RaDu_GaLaN.jpg" center
make lake "$B/Mono_Lake_by_Angela_Henderson.jpg" center
