"""Mac Studio 페이지에서 한꺼번에 돌아가는 영상 서른세 개를 한 장에 모읍니다: python3 -I tools/studio/streams.py 작업폴더 assets/studio

작업폴더에는 NASA의 영상(images.nasa.gov)을 아래 이름의 .mp4로 받아 둡니다. ~mobile.mp4면 충분합니다.
화면 가장자리의 검은 줄이 들지 않게 5%씩 당겨 자릅니다. 한 칸은 384 × 216이고 가로 여섯, 세로 여섯 칸입니다. 마지막 세 칸은 비어 있습니다. 8초마다 되풀이되며, 끝의 반 초가 처음과 겹쳐 이음매가 보이지 않습니다.
"""
import subprocess, sys
from pathlib import Path

SOURCES = {
    'launch': 'KSC-04012026-C4829',
    'x59': 'AFRC-2025-14544-X-59_First_Flight_4K_MEDIA_BROLL_v4_10-28-25YT',
    'eagle': 'KSC-20260313-MH-JBS01-0001-Wildlife_Video_Bald_Eagles_BROLL-M19993',
    'turtle': 'KSC-20210226-MH-CSH01-0001-Rescued_Sea_Turtles_Arrival_at_LLF_Released_at_Playalinda_Beach-3269767',
    'diver': 'jsc2023m000161_CosmicCareers_Diving _NBL UPDATE_MP4',
    'earth23': 'jsc2023m000111_Earth_in_4K_Space_Station_Expedition_67_68_Edition',
    'earth21': 'jsc2021m000138_4K_Earth_Views_Extended_Cut_for_Earth_Day_ 2021_210422-4KMP4',
    'helene': 'jsc2024m000168-Additional_Views_of_Hurricane_Helene_from_the_International_Space_Station',
    'artemis': 'jsc2022m000285-Artemis_I_Mission_Highlights_MP4',
}
# 놓이는 차례대로 [영상, 시작하는 때(초), 빠르기]. 닮은 장면이 이웃하지 않게 섞었습니다
CUTS = [
    ('earth23', 2320, 4), ('diver', 634, 1), ('launch', 50, 1.5), ('earth21', 841, 3), ('x59', 120, 1), ('earth23', 1943, 4), ('eagle', 55, 1),
    ('x59', 284.5, 1), ('earth23', 2100, 4), ('diver', 409, 1), ('artemis', 718, 1), ('turtle', 73.2, .85), ('earth23', 630, 4),
    ('launch', 318, 1.5), ('diver', 255.2, .78), ('earth23', 2888, 4), ('launch', 60, 1.5), ('x59', 60.8, .7), ('diver', 724, 1), ('earth21', 1262, 4),
    ('earth23', 2730, 2), ('eagle', 90, 1), ('launch', 86, 3), ('earth23', 525, 4), ('x59', 330, 1), ('diver', 830, 1),
    ('helene', 150, 2), ('x59', 171, 1), ('turtle', 169, 1), ('earth23', 1838, 3), ('diver', 756, 1), ('artemis', 1272, 1), ('x59', 377, 1),
]
W, H, FPS, LONG, FADE = 384, 216, 24, 8, .5
src, out = map(Path, sys.argv[1:3])
args, graph = [], []
for i, (name, at, speed) in enumerate(CUTS):
    args += ['-ss', str(at), '-t', str((LONG + FADE) * speed + 1), '-i', str(src / f'{name}.mp4')]
    graph.append(f'[{i}:v]setpts=(PTS-STARTPTS)/{speed},fps={FPS},scale={W * 1.05:.0f}:{H * 1.05:.0f}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},tpad=stop_mode=clone:stop_duration=3,trim=duration={LONG + FADE},setsar=1,format=yuv420p[c{i}]')
graph.append(''.join(f'[c{i}]' for i in range(len(CUTS))) + f'xstack=inputs={len(CUTS)}:fill=black:layout=' + '|'.join(f'{i % 6 * W}_{i // 6 * H}' for i in range(len(CUTS))) + ',split[a][b]')
graph.append(f'[a]trim={FADE}:{LONG + FADE},setpts=PTS-STARTPTS[a1];[b]trim=0:{FADE},setpts=PTS-STARTPTS[b1];[a1][b1]xfade=transition=fade:duration={FADE}:offset={LONG - FADE},format=yuv420p[v]')
subprocess.run(['ffmpeg', '-v', 'error', '-y', *args, '-filter_complex', ';'.join(graph), '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-g', '48', '-movflags', '+faststart', str(out / 'streams.mp4')], check=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(out / 'streams.mp4'), '-frames:v', '1', '-quality', '78', str(out / 'streams.webp')], check=True)
