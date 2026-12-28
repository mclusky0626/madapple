# Mac mini 페이지의 디스플레이에 뜨는 체스판. 카메라가 말 사이를 도는 열한 순간을 Blender Cycles로 렌더링합니다.
#
#   pip install bpy pillow
#   python tools/macmini/render.py <받은 것을 둘 폴더> [가로 픽셀과 광선 수, 예 480 24] [그릴 차례, 예 0,10]
#
# 체스 말과 판, 하늘은 Poly Haven(CC0)에서 받습니다. 말의 유리와 금속은 여기서 입힙니다.
# 컷마다 <폴더>/chess/차례.png로 남고, 모두 모이면 이어 붙입니다.
# assets/macmini/chess.webp    열한 컷을 네 칸씩 세 줄로 이은 그림. 마지막 칸은 광선 한 줄기로 그린 첫 컷입니다
import json, math, os, sys, urllib.request

import bpy
from mathutils import Vector
from PIL import Image

PH = os.path.abspath(sys.argv[1])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/macmini')
WIDE, RAYS = (int(v) for v in sys.argv[2:4]) if len(sys.argv) > 3 else (960, 40)
TALL = round(WIDE * 9 / 8)                      # 화면 반쪽의 비율
SHOTS = 11
SKY = 'the_sky_is_on_fire'


def ask(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'curl/8'})).read()


def fetch(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(ask(url))


file = json.loads(ask('https://api.polyhaven.com/files/chess_set'))['gltf']['2k']['gltf']
fetch(file['url'], f'{PH}/chess_set/chess_set.gltf')
for path, part in file['include'].items():
    fetch(part['url'], f'{PH}/chess_set/{path}')
fetch(json.loads(ask(f'https://api.polyhaven.com/files/{SKY}'))['hdri']['4k']['hdr']['url'], f'{PH}/{SKY}.hdr')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=f'{PH}/chess_set/chess_set.gltf')
bpy.context.view_layer.update()


def stuff(name, **values):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in values.items():
        b.inputs[k.replace('_', ' ')].default_value = v
    return m


glass = stuff('glass', Base_Color=(.93, .98, 1, 1), Roughness=.015, IOR=1.5, Transmission_Weight=1)
metal = stuff('metal', Base_Color=(.93, .42, .16, 1), Metallic=1, Roughness=.13)
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    kind = o.material_slots[0].material.name
    if 'white' in kind or 'black' in kind:
        o.material_slots[0].material = glass if 'white' in kind else metal
        for p in o.data.polygons:
            p.use_smooth = True
    else:                                       # 판은 원래의 나무결에 광택만 더합니다
        b = next(n for n in o.material_slots[0].material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        for link in list(b.inputs['Roughness'].links):
            o.material_slots[0].material.node_tree.links.remove(link)
        b.inputs['Roughness'].default_value = .09

corners = [o.matrix_world @ Vector(b) for o in bpy.data.objects if o.type == 'MESH' for b in o.bound_box]
size = max(c.x for c in corners) - min(c.x for c in corners)

world = scene.world = bpy.data.worlds.new('sky')
world.use_nodes = True
t = world.node_tree
env = t.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(f'{PH}/{SKY}.hdr')
turn = t.nodes.new('ShaderNodeMapping')
turn.inputs['Rotation'].default_value[2] = math.radians(200)
t.links.new(t.nodes.new('ShaderNodeTexCoord').outputs['Generated'], turn.inputs['Vector'])
t.links.new(turn.outputs['Vector'], env.inputs['Vector'])
t.links.new(env.outputs['Color'], t.nodes['Background'].inputs['Color'])
t.nodes['Background'].inputs['Strength'].default_value = 1

lens = bpy.data.cameras.new('lens')
eye = scene.camera = bpy.data.objects.new('eye', lens)
scene.collection.objects.link(eye)
lens.sensor_fit = 'VERTICAL'
lens.lens, lens.sensor_height = 34, 24
lens.clip_start = size * .01
lens.dof.use_dof = True
lens.dof.aperture_fstop = 5.6 / max(size, .01) * .45

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 14
scene.cycles.transmission_bounces = 12
scene.cycles.sample_clamp_indirect = 8
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = WIDE, TALL
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.view_settings.exposure = .05


def shoot(k, rays, name, clean=True):
    a = math.radians(-38 + 76 * k / (SHOTS - 1))
    r = size * .74
    eye.location = (r * math.sin(a), -r * math.cos(a), size * .3)
    aim = Vector((0, 0, size * .045))
    eye.rotation_euler = (aim - eye.location).to_track_quat('-Z', 'Y').to_euler()
    lens.dof.focus_distance = (aim - eye.location).length * .72
    scene.cycles.samples = rays
    scene.cycles.use_denoising = clean
    scene.render.filepath = f'{PH}/chess/{name}.png'
    bpy.ops.render.render(write_still=True)


for k in ([int(v) for v in sys.argv[4].split(',')] if len(sys.argv) > 4 else range(SHOTS)):
    if len(sys.argv) < 5 and os.path.exists(f'{PH}/chess/{k}.png'):
        continue                                # 그리다 멈췄으면 남은 컷부터 이어 그립니다
    shoot(k, RAYS, k)
    if k == 0:
        shoot(0, 1, 'raw', False)

names = [*range(SHOTS), 'raw']
if len(sys.argv) < 5 and all(os.path.exists(f'{PH}/chess/{n}.png') for n in names):
    sheet = Image.new('RGB', (WIDE * 4, TALL * 3))
    for i, n in enumerate(names):
        sheet.paste(Image.open(f'{PH}/chess/{n}.png').convert('RGB'), (i % 4 * WIDE, i // 4 * TALL))
    os.makedirs(OUT, exist_ok=True)
    sheet.save(f'{OUT}/chess.webp', quality=84, method=5)
