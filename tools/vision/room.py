"""Reading Corner Interior의 렌더와 표면까지의 거리를 같은 카메라로 잰다.

Blender 5.1.2를 사용한다. 원본 메시와 개별 재질은 내보내지 않는다.
blender -b --factory-startup --disable-autoexec Reading_Corner_Interior.blend -P tools/vision/room.py -- /tmp/room
node tools/vision/room.cjs /tmp/room assets/vision/room
"""
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import numpy as np


def group(obj):
    name = obj.name
    if obj.type != 'MESH' or obj.hide_render or any('Old_Handmade' in c.name for c in obj.users_collection):
        return None
    if name.startswith(('modern_wooden_cabinet', 'book_', 'ceramic_vase')):
        return 'books'
    if name.startswith(('side_table', 'catalogue_')):
        return 'table'
    if name.startswith(('pachira_', 'planter_', 'PRP_Pot_')):
        return 'tree'
    if name.startswith('mid_century_lounge_chair'):
        return 'chair'
    return 'walls'


def surfaces(objects, camera):
    # 카메라 좌표에서 광선을 쏘므로 벽, 바닥뿐 아니라 가죽과 잎의 깊이도 남는다.
    vertices, faces = [], []
    deps = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        evaluated = obj.evaluated_get(deps)
        mesh = evaluated.to_mesh()
        matrix = camera.matrix_world.inverted() @ evaluated.matrix_world
        base = len(vertices)
        vertices.extend(matrix @ v.co for v in mesh.vertices)
        faces.extend(tuple(base + k for k in p.vertices) for p in mesh.polygons)
        evaluated.to_mesh_clear()
    return BVHTree.FromPolygons(vertices, faces)


def measure(name, tree):
    width, height = 288, 216
    distances = np.zeros((height + 1, width + 1), dtype='<u2')
    for row in range(height + 1):
        for col in range(width + 1):
            ray = Vector(((col / width - .5) * 2.48, (.5 - row / height) * 1.86, -1))
            hit = tree.ray_cast((0, 0, 0), ray.normalized())[0]
            if hit is not None:
                distances[row, col] = round(-hit.z * 10000)
    distances.tofile(out / (name + '.bin'))


out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
out.mkdir(exist_ok=True, parents=True)
scene = bpy.context.scene
# 액자 속 사진이 나중에 열리는 환경과 같다. 창 밖은 원본 장면의 HDRI다.
art = bpy.data.materials['hanging_picture_frame_01_artwork'].node_tree
art.nodes['Image Texture.003'].image = bpy.data.images.load(
    str(Path(__file__).resolve().parents[2] / 'assets/vision/lake.webp'))
glass = bpy.data.materials['MAT_Glass'].node_tree.nodes['Principled BSDF']
glass.inputs['Roughness'].default_value = .019
cam = scene.camera
cam.location = Vector((3.24, .19, 1.345))
cam.rotation_euler = (Vector((1.76, 2.45, 1.126)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.dof.use_dof = False
cam.data.shift_y = cam.data.shift_x = 0
cam.data.sensor_fit = 'HORIZONTAL'
cam.data.lens = cam.data.sensor_width / 2.48
bpy.context.view_layer.update()

render = scene.render
render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = int(os.environ.get('SAMPLES', '16'))
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 7
scene.cycles.diffuse_bounces = 4
scene.cycles.transmission_bounces = 4
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .03
scene.view_settings.exposure = .92
render.use_persistent_data = True
render.resolution_x = int(os.environ.get('WIDTH', '2880'))
render.resolution_y = render.resolution_x * 3 // 4
render.resolution_percentage = 100
render.image_settings.file_format = 'PNG'
render.image_settings.color_mode = 'RGBA'
render.image_settings.color_depth = '8'
render.use_sequencer = render.use_compositing = False

layers = {o: group(o) for o in scene.objects if group(o)}
for name in os.environ.get('LAYERS', 'walls chair books table tree').split():
    print('Layer', name, flush=True)
    # 카메라에서만 가린다. 의자가 사라져도 바닥에 드리운 그림자는 그 자리에 있다.
    for obj, layer in layers.items():
        obj.visible_camera = layer == name
    render.film_transparent = name != 'walls'
    tree = surfaces([o for o, layer in layers.items() if layer == name], cam)
    measure(name, tree)
    render.filepath = str(out / (name + '.png'))
    bpy.ops.render.render(write_still=True)
