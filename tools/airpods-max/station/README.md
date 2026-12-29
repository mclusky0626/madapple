# 승강장과 열차

`airpods-max.html`의 승강장은 사진이 아니라 3D 모델입니다. 다만 원본은 860MB라서 그대로 웹에 올릴 수 없습니다. 그래서 둘로 나눴습니다.

- **빛**은 Blender의 Cycles로 빛의 길을 따라가며 미리 그립니다. 카메라가 서는 자리에서 본 그림이고, 천장의 등을 켰을 때, 껐을 때, 열차가 서 있을 때, 지나갈 때를 따로 그립니다. 페이지는 이 그림들을 섞어 불을 켜고 끕니다.
- **모양**은 카메라가 다니는 자리에서 보이는 세모꼴만 남깁니다. 그림을 그 위에 되비추면, 카메라가 움직일 때 벽과 선로가 저마다의 거리만큼 어긋납니다.

## 준비물

원본 두 개는 저장소에 담지 않습니다. 출처와 이용 조건은 저장소의 `README.md`에 있습니다. 빈 폴더를 하나 만들어 환경 변수 `SUBWAY`에 적고, 다음처럼 둡니다.

    $SUBWAY/KS_3010_max.max                      열차 (3ds Max)
    $SUBWAY/station/Subway_Station_v1.blend      승강장 (Blender 2.93에서 저장한 것)

파이썬 꾸러미는 `bpy` 5.3, `numpy`, `OpenEXR`, `opencv-python-headless`, `pillow`, `trimesh`, `embreex`, `olefile`이고, `pack_glb.mjs`에는 `@gltf-transform/core`, `extensions`, `functions`와 `meshoptimizer`가 듭니다. 받은 파일에 든 스크립트가 실행되지 않도록 언제나 `python -I`로 부르고, 승강장은 `use_scripts=False`로 엽니다.

## 순서

    cd tools/airpods-max/station
    mkdir -p $SUBWAY/train $SUBWAY/plates $SUBWAY/web; OUT=../../../assets/airpods-max/station

    # 1. 열차: 3ds Max 파일에서 모양을 꺼내, 재질마다 나눕니다
    python -I maxls.py $SUBWAY/KS_3010_max.max $SUBWAY/train/streams
    python -I maxgeo2.py $SUBWAY/train/streams $SUBWAY/train/parts
    python -I train_make.py $SUBWAY/train/parts/geo.pkl $SUBWAY/train/half.pkl

    # 2. 승강장: 모양을 배열로 꺼내고, 굽은 선로의 가운데 선을 찾습니다
    python -I st_eval.py $SUBWAY/station/Subway_Station_v1.blend $SUBWAY/station/eval.pkl
    python -I st_path.py $SUBWAY/station/eval.pkl $SUBWAY/station/path.json

    # 3. 빛마다의 그림. lamps만 크게, 네 조각으로 나눠 그립니다
    for n in night sweep train; do python -I plates.py $n wide 2520 48 $SUBWAY/plates/f-$n.exr; done
    python -I plates.py banks wide 1440 64 $SUBWAY/plates/f-banks.exr
    for i in 0 1 2 3; do python -I plates.py lamps wide 5040 40 $SUBWAY/plates/f-lamps.exr 4 2048 $i; done
    for n in lamps night sweep; do python -I plates.py $n ball 1024 40 $SUBWAY/plates/m-$n-ball.exr; done
    python -I pack_plates.py $SUBWAY/plates f $OUT 5040 90

    # 4. 승강장의 모양과 선로
    python -I shell.py
    python -I pack_shell.py $SUBWAY/web -32 58 -25.5 21.5
    MODULES=node_modules가있는폴더 node pack_glb.mjs $SUBWAY/web/shell-raw.glb $OUT/shell.glb 14
    cp $SUBWAY/web/rail.json $OUT/

    # 5. 가까이서 보는 열차: 겉과 객실의 모양, 객실에 구운 빛
    python -I car.py $SUBWAY/web 2048 64
    python -I denoise.py $SUBWAY/web/car.exr $SUBWAY/web/car-clean.exr
    python -I pack_inside.py $SUBWAY/web/car-clean.exr $OUT/inside.webp
    python -I pack_car.py $SUBWAY/web/car.npz $SUBWAY/web/car-raw.glb
    MODULES=node_modules가있는폴더 node pack_glb.mjs $SUBWAY/web/car-raw.glb $OUT/car.glb 14

    # 6. 달리는 열차의 옆면에 흐르는 창의 빛
    python -I strip.py $SUBWAY/train/strip.exr 64
    python -I pack_strip.py $SUBWAY/train/strip.exr $OUT/strip.webp

    # 7. 헤드폰의 금속에 비칠 그림. 눈밭 한 칸은 ../places.py가 만든 glow.webp에서 옮깁니다
    python -I ball_npy.py $SUBWAY/plates m $SUBWAY/web/ball.npz
    python -I pack_ball.py $SUBWAY/web/ball.npz 눈밭이든/glow.webp ../../../assets/airpods-max

`scene.py`, `train_mats.py`, `train_parts.py`, `train_make_outline.py`, `develop.py`, `maxread.py`는 다른 스크립트가 불러 씁니다.

## 손본 것

- 승강장에 놓여 있던 술병과 커피잔, 신문과 잡지, 젖병, 만화 캐릭터 인형, 그리고 헤드폰 바로 위에 걸리는 화면 두 대는 뺐습니다.
- 받은 열차 파일에는 모양만 있어서 강철과 유리, 고무, 의자, 등의 재질은 새로 입혔습니다. 승강장의 높이에 맞춰 1.12배로 키웠고, 두 량을 이은 한 대를 서 있을 때는 네 대, 지나갈 때는 일곱 대 이었습니다.
- 승강장의 1단위는 0.27075m로 셉니다. 레일의 폭 5.300이 실제 표준궤 1.435m인 데서 나온 값입니다.
- 페이지에서 `js/max-cab.js`가 원래 운전실과 앞유리를 덜어 내고, 높이별 단면을 곡선으로 이어 만든 운전실을 붙입니다. 안쪽에는 와이퍼와 조명, 바깥에는 승강장의 반사를 그립니다. `js/max-station.js`에서 정차 중인 열차와 달리는 열차에 같은 높이로 도색을 입힙니다.
