# 두 iPad가 나란히 그리는 그림. 빛의 길을 실제로 따라가는 Blender Cycles로 렌더링합니다.
#
#   pip install bpy pillow numpy
#   python tools/pro/render.py <받은 것을 둘 폴더>
#
# 바위, 나무, 하늘은 Poly Haven(CC0)에서 받습니다. 유리구슬과 물은 여기서 만듭니다.
# assets/pro/island.webp    다 그린 그림. 픽셀마다 빛 160줄기를 따라가고 남은 잡티를 지웁니다.
# assets/pro/island-1.webp  막 그리기 시작한 그림. 빛 한 줄기라 잡티투성이입니다.
import json, math, os, sys, urllib.request

import bpy
from mathutils import Vector
from PIL import Image, ImageEnhance

PH = os.path.abspath(sys.argv[1])
OUT = os.path.join(os.path.dirname(__file__), '../../assets/pro')
SKY = 'qwantani_sunset_puresky'


def ask(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'curl/8'})).read()


def fetch(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(ask(url))


for name in ['coast_rocks_05', 'island_tree_02', 'namaqualand_boulder_05']:
    file = json.loads(ask(f'https://api.polyhaven.com/files/{name}'))['gltf']['2k']['gltf']
    fetch(file['url'], f'{PH}/{name}/{name}.gltf')
    for path, part in file['include'].items():
        fetch(part['url'], f'{PH}/{name}/{path}')
fetch(json.loads(ask(f'https://api.polyhaven.com/files/{SKY}'))['hdri']['4k']['hdr']['url'], f'{PH}/{SKY}.hdr')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# size가 양수면 가로 길이를, 음수면 키를 그만큼으로 맞춥니다. sink만큼 바닥에 묻습니다
def load(name, size, at, turn, sink):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{PH}/{name}/{name}.gltf')
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ Vector(b) for o in new if o.type == 'MESH' for b in o.bound_box]
    lo = Vector([min(c[i] for c in corners) for i in range(3)])
    hi = Vector([max(c[i] for c in corners) for i in range(3)])
    k = size / max((hi - lo)[:2]) if size > 0 else -size / (hi - lo).z
    root = bpy.data.objects.new(name, None)
    scene.collection.objects.link(root)
    for o in new:
        if o.parent is None:
            o.parent = root
    mid = (lo + hi) / 2
    root.scale = (k,) * 3
    root.rotation_euler = (0, 0, math.radians(turn))
    root.location = Vector(at) - root.rotation_euler.to_matrix() @ Vector((mid.x * k, mid.y * k, lo.z * k + sink))


def material(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    for key, value in inputs.items():
        m.node_tree.nodes['Principled BSDF'].inputs[key.replace('_', ' ')].default_value = value
    return m


load('coast_rocks_05', 9, (0, 0, 0), 200, .55)
load('island_tree_02', -6, (-.55, 0, 1.95), 220, .12)
load('namaqualand_boulder_05', 2.2, (-6.2, 3.2, 0), 70, .35)
load('namaqualand_boulder_05', 1.5, (5.4, -2.2, 0), 160, .3)

glass = material('glass', Base_Color=(1, 1, 1, 1), Roughness=0, IOR=1.45, Transmission_Weight=1)
rose = material('rose', Base_Color=(1, .42, .38, 1), Roughness=0, IOR=1.45, Transmission_Weight=1)
chrome = material('chrome', Base_Color=(.96, .95, .94, 1), Metallic=1, Roughness=.015)
for radius, at, skin in [
    (1.55, (4.3, -1.2, 2.9), glass), (.8, (-4.5, -2.2, 1.35), chrome), (.42, (-2.9, -3.6, .95), rose),
    (.5, (2, -3.7, .8), chrome), (.95, (-5.6, 1.5, 5.1), glass), (.34, (3.2, -4.4, 1.75), glass),
    (.6, (6.6, 2.6, 6.2), chrome),
]:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=80, radius=radius, location=at)
    bpy.ops.object.shade_smooth()
    bpy.context.object.data.materials.append(skin)

# 잔물결 두 겹이 이는 물
bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, 0))
water = material('water', Base_Color=(.004, .014, .022, 1), Roughness=.02, IOR=1.33)
bpy.context.object.data.materials.append(water)
tree = water.node_tree
where = tree.nodes.new('ShaderNodeTexCoord')
last = None
for size, strength, stretch in [(1.1, .07, .35), (5, .035, .6)]:
    mapping = tree.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (size * stretch, size, size)
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Detail'].default_value = 4
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = strength
    bump.inputs['Distance'].default_value = .4
    tree.links.new(where.outputs['Object'], mapping.inputs[0])
    tree.links.new(mapping.outputs[0], noise.inputs['Vector'])
    tree.links.new(noise.outputs[0], bump.inputs['Height'])
    if last:
        tree.links.new(last.outputs[0], bump.inputs['Normal'])
    last = bump
tree.links.new(last.outputs[0], tree.nodes['Principled BSDF'].inputs['Normal'])

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
tree = world.node_tree
sky = tree.nodes.new('ShaderNodeTexEnvironment')
sky.image = bpy.data.images.load(f'{PH}/{SKY}.hdr')
mapping = tree.nodes.new('ShaderNodeMapping')
mapping.inputs['Rotation'].default_value = (0, 0, math.radians(90))
where = tree.nodes.new('ShaderNodeTexCoord')
tree.links.new(where.outputs['Generated'], mapping.inputs[0])
tree.links.new(mapping.outputs[0], sky.inputs[0])
tree.links.new(sky.outputs[0], tree.nodes['Background'].inputs[0])
tree.nodes['Background'].inputs[1].default_value = 1.05

lens = bpy.data.cameras.new('camera')
lens.lens, lens.sensor_width = 36, 30
camera = bpy.data.objects.new('camera', lens)
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (0, -17, 2.1)
camera.rotation_euler = (Vector((0, 0, 3.15)) - camera.location).to_track_quat('-Z', 'Y').to_euler()

scene.render.engine = 'CYCLES'
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
cycles = scene.cycles
cycles.device = 'CPU'
cycles.use_adaptive_sampling = False
cycles.max_bounces = cycles.transmission_bounces = 12
cycles.sample_clamp_indirect = 8
cycles.blur_glossy = .3
cycles.denoiser = 'OPENIMAGEDENOISE'


def shoot(name, width, height, samples, clean, quality):
    scene.render.resolution_x, scene.render.resolution_y = width, height
    cycles.samples, cycles.use_denoising = samples, clean
    scene.render.filepath = f'{PH}/{name}.png'
    bpy.ops.render.render(write_still=True)
    image = Image.open(f'{PH}/{name}.png').convert('RGB')
    ImageEnhance.Color(image).enhance(1.18).save(f'{OUT}/{name}.webp', quality=quality, method=6)


shoot('island', 1376, 1032, 160, True, 86)
shoot('island-1', 640, 480, 1, False, 70)
