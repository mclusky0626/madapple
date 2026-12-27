# 두 iPhone이 그리는 장면. 구슬이 꽃밭을 굴러 내려오는 순간을 Blender Cycles로 렌더링합니다.
#
#   pip install bpy pillow numpy
#   python tools/a20/render.py <받은 것을 둘 폴더> [견본: 가로 픽셀과 광선 수, 예 180 24] [그릴 순간, 예 4,17]
#
# 꽃, 풀, 하늘은 Poly Haven(CC0)에서 받습니다. 구슬과 땅은 여기서 만듭니다.
# 구슬이 길을 다 내려오는 시간을 35로 나누면, 한 대는 7칸마다 다섯 장, 다른 한 대는 5칸마다 일곱 장을 마칩니다. 5 : 7이 40% 차이입니다.
# assets/a20/frames.webp  순간 열한 장을 가로로 이은 그림
import json, math, os, random, sys, urllib.request

import bpy
from mathutils import Vector
from PIL import Image, ImageEnhance

PH = os.path.abspath(sys.argv[1])
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/a20')
WIDE, RAYS = (int(v) for v in sys.argv[2:4]) if len(sys.argv) > 3 else (360, 72)
MOMENTS = sorted({7 * k for k in range(1, 6)} | {5 * k for k in range(1, 8)})
SKY = 'kloofendal_48d_partly_cloudy_puresky'
PLANTS = ['flower_gazania', 'flower_ursinia', 'flower_heliophila', 'grass_medium_01', 'grass_medium_02', 'celandine_01', 'dandelion_01', 'moss_01']


def ask(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'curl/8'})).read()


def fetch(url, path):
    if os.path.exists(path):
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = ask(url)
    with open(path, 'wb') as f:
        f.write(data)


for name in PLANTS:
    file = json.loads(ask(f'https://api.polyhaven.com/files/{name}'))['gltf']['1k']['gltf']
    fetch(file['url'], f'{PH}/{name}/{name}.gltf')
    for path, part in file['include'].items():
        fetch(part['url'], f'{PH}/{name}/{path}')
fetch(json.loads(ask(f'https://api.polyhaven.com/files/{SKY}'))['hdri']['2k']['hdr']['url'], f'{PH}/{SKY}.hdr')
ground = json.loads(ask('https://api.polyhaven.com/files/forrest_ground_01'))
fetch(ground['Diffuse']['1k']['jpg']['url'], f'{PH}/ground.jpg')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random.seed(20)

# 받은 식물마다 들어 있는 포기를 하나씩 떼어, 뿌리가 원점에 오게 둡니다
kinds = {}
for name in PLANTS:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{PH}/{name}/{name}.gltf')
    bpy.context.view_layer.update()
    kinds[name] = []
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type != 'MESH':
            continue
        corners = [o.matrix_world @ Vector(b) for b in o.bound_box]
        lo, hi = (Vector([f(c[i] for c in corners) for i in range(3)]) for f in (min, max))
        o.data.transform(o.matrix_world)
        o.data.transform(__import__('mathutils').Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
        kinds[name].append((o.data, hi - lo))
    for o in [o for o in bpy.data.objects if o not in before]:
        bpy.data.objects.remove(o)
    print(name, [tuple(round(v, 2) for v in s) for _, s in kinds[name]])


def paint(m):
    """꽃잎(붉은 기가 초록보다 센 곳)만 포기마다 다른 빛깔로 물들이고, 잎은 밝힙니다"""
    tree = m.node_tree
    skin = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    if not skin.inputs['Base Color'].links:
        return
    source = skin.inputs['Base Color'].links[0].from_socket
    add = lambda kind, **k: (lambda n: [setattr(n, a, v) for a, v in k.items()] and n or n)(tree.nodes.new(kind))
    info, split = add('ShaderNodeObjectInfo'), add('ShaderNodeSeparateColor')
    less, gain = add('ShaderNodeMath', operation='SUBTRACT'), add('ShaderNodeMath', operation='MULTIPLY', use_clamp=True)
    gain.inputs[1].default_value = 7
    ramp = add('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    stops = [(0, .5), (.3, .47), (.45, .40), (.62, .33), (.78, .56)]          # 주황, 빨강, 분홍, 보라, 노랑
    while len(ramp.color_ramp.elements) < len(stops):
        ramp.color_ramp.elements.new(.5)
    for e, (at, hue) in zip(ramp.color_ramp.elements, stops):
        e.position, e.color = at, (hue,) * 3 + (1,)
    petal, leaf = add('ShaderNodeHueSaturation'), add('ShaderNodeHueSaturation')
    petal.inputs['Saturation'].default_value, petal.inputs['Value'].default_value = 1.25, 1.5
    leaf.inputs['Saturation'].default_value, leaf.inputs['Value'].default_value = 1.3, 2.4
    mix = add('ShaderNodeMix', data_type='RGBA')
    link = tree.links.new
    link(source, split.inputs[0])
    link(split.outputs[0], less.inputs[0])
    link(split.outputs[1], less.inputs[1])
    link(less.outputs[0], gain.inputs[0])
    link(info.outputs['Random'], ramp.inputs[0])
    link(ramp.outputs[0], petal.inputs['Hue'])
    link(source, petal.inputs['Color'])
    link(source, leaf.inputs['Color'])
    link(gain.outputs[0], mix.inputs['Factor'])
    link(leaf.outputs[0], mix.inputs[6])
    link(petal.outputs[0], mix.inputs[7])
    link(mix.outputs[2], skin.inputs['Base Color'])


for m in {m for list_ in kinds.values() for data, _ in list_ for m in data.materials}:
    paint(m)


def way(t):
    """구슬이 지나는 길. t = 0은 언덕 위, 1은 눈앞"""
    y = 7.2 - 9.1 * max(0, t) ** 1.12
    return Vector((1.05 * math.sin(t * 5.6 + .5) * (1 - .45 * t), y, hill(y)))


def hill(y):
    return .235 * max(0, y + 2.4) ** 1.12


def near(x, y):
    return min(math.hypot(x - p.x, y - p.y) for p in ROAD)


ROAD = [way(i / 60) for i in range(-6, 66)]


def plant(name, x, y, tall, tilt=8):
    data, size = random.choice(kinds[name])
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    o.scale = (min(tall / size.z, 1.5 * tall / max(size.x, size.y)),) * 3
    o.location = (x, y, hill(y) - .02)
    o.rotation_euler = (math.radians(random.uniform(-tilt, tilt)), math.radians(random.uniform(-tilt, tilt)), random.uniform(0, 6.28))


# 땅
rows, cols = 60, 40
verts = [(-9 + 18 * i / cols, -5 + 19 * j / rows, hill(-5 + 19 * j / rows) - .05 * max(0, 1 - near(-9 + 18 * i / cols, -5 + 19 * j / rows) / .5)) for j in range(rows + 1) for i in range(cols + 1)]
faces = [(j * (cols + 1) + i, j * (cols + 1) + i + 1, (j + 1) * (cols + 1) + i + 1, (j + 1) * (cols + 1) + i) for j in range(rows) for i in range(cols)]
mesh = bpy.data.meshes.new('ground')
mesh.from_pydata(verts, [], faces)
floor = bpy.data.objects.new('ground', mesh)
scene.collection.objects.link(floor)


def material(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    for key, value in inputs.items():
        m.node_tree.nodes['Principled BSDF'].inputs[key.replace('_', ' ')].default_value = value
    return m


soil = material('soil', Roughness=.9)
tree = soil.node_tree
photo = tree.nodes.new('ShaderNodeTexImage')
photo.image = bpy.data.images.load(f'{PH}/ground.jpg')
photo.projection = 'BOX'
where, mapping = tree.nodes.new('ShaderNodeTexCoord'), tree.nodes.new('ShaderNodeMapping')
mapping.inputs['Scale'].default_value = (.45, .45, .45)
tree.links.new(where.outputs['Object'], mapping.inputs[0])
tree.links.new(mapping.outputs[0], photo.inputs[0])
moss = tree.nodes.new('ShaderNodeMix')
moss.data_type, moss.blend_type = 'RGBA', 'MULTIPLY'
moss.inputs['Factor'].default_value, moss.inputs[7].default_value = 1, (.30, .42, .16, 1)
tree.links.new(photo.outputs[0], moss.inputs[6])
tree.links.new(moss.outputs[2], tree.nodes['Principled BSDF'].inputs['Base Color'])
mesh.materials.append(soil)

# 길 가까이에는 낮은 풀, 멀어질수록 키 큰 꽃
for _ in range(7000):
    y = random.uniform(-3.2, 13.8)
    x = random.uniform(-1, 1) * (2.2 + .42 * (y + 3.2))
    d = near(x, y)
    if d < .3:
        continue
    if d < .5:
        plant('moss_01' if random.random() < .3 else 'grass_medium_02', x, y, random.uniform(.07, .16))
        continue
    pick = random.random()
    if pick < .3:
        plant(random.choice(['grass_medium_01', 'grass_medium_02']), x, y, random.uniform(.18, .42))
    else:
        name = random.choice(['flower_gazania'] * 4 + ['flower_ursinia'] * 3 + ['flower_heliophila', 'celandine_01', 'dandelion_01'])
        plant(name, x, y, random.uniform(.28, .62) * (.7 if d < .8 else 1))

# 구슬. 크롬에 가까운 몸에 유리를 입혀 하늘과 꽃이 비칩니다
bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=.3)
bpy.ops.object.shade_smooth()
ball = bpy.context.object
ball.data.materials.append(material('ball', Base_Color=(.9, .93, 1, 1), Metallic=1, Roughness=.02, Coat_Weight=1))

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
tree = world.node_tree
sky = tree.nodes.new('ShaderNodeTexEnvironment')
sky.image = bpy.data.images.load(f'{PH}/{SKY}.hdr')
mapping, where = tree.nodes.new('ShaderNodeMapping'), tree.nodes.new('ShaderNodeTexCoord')
mapping.inputs['Rotation'].default_value = (0, 0, math.radians(200))
tree.links.new(where.outputs['Generated'], mapping.inputs[0])
tree.links.new(mapping.outputs[0], sky.inputs[0])
tree.links.new(sky.outputs[0], tree.nodes['Background'].inputs[0])
tree.nodes['Background'].inputs[1].default_value = 1.1

# 앞쪽 위에서 비추는 해. 꽃잎과 잎을 뚫고 나오는 빛까지 그립니다
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy, sun.data.angle, sun.data.color = 7, math.radians(1.2), (1, .93, .82)
sun.rotation_euler = (math.radians(38), math.radians(-32), 0)
scene.collection.objects.link(sun)

lens = bpy.data.cameras.new('camera')
lens.lens, lens.sensor_fit, lens.sensor_height = 34, 'VERTICAL', 36
camera = bpy.data.objects.new('camera', lens)
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = (0, -5.6, 2.5)
camera.rotation_euler = (Vector((0, 1.6, .85)) - camera.location).to_track_quat('-Z', 'Y').to_euler()

scene.render.engine = 'CYCLES'
scene.render.image_settings.file_format = 'PNG'
scene.render.resolution_x, scene.render.resolution_y = WIDE, round(WIDE * 2.1667)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Punchy'
scene.view_settings.exposure = .35
scene.render.use_persistent_data = True
cycles = scene.cycles
cycles.device = 'CPU'
cycles.samples = RAYS
cycles.max_bounces = 8
cycles.transparent_max_bounces = 24
cycles.sample_clamp_indirect = 6
cycles.use_denoising = True
cycles.denoiser = 'OPENIMAGEDENOISE'

os.makedirs(f'{PH}/frames', exist_ok=True)
only = [int(v) for v in sys.argv[4].split(',')] if len(sys.argv) > 4 else MOMENTS
for m in only:
    p = way(m / 35)
    ball.location = p + Vector((0, 0, .27))
    scene.render.filepath = f'{PH}/frames/{m:02}.png'
    bpy.ops.render.render(write_still=True)
if only == MOMENTS:
    os.makedirs(OUT, exist_ok=True)
    pictures = [ImageEnhance.Color(Image.open(f'{PH}/frames/{m:02}.png').convert('RGB')).enhance(1.28) for m in MOMENTS]
    w, h = pictures[0].size
    sheet = Image.new('RGB', (w * len(pictures), h))
    for i, p in enumerate(pictures):
        sheet.paste(p, (i * w, 0))
    sheet.save(f'{OUT}/frames.webp', quality=84, method=6)
