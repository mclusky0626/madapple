"""바닥에 드리우는 그늘을 굽습니다: python shade.py 작업폴더 의자.gltf 그림폴더

   흰 바닥에 고른 하늘과 넓은 조명 하나를 비추어, 바닥의 밝기가 줄어든 만큼을 진하기로 적습니다.
   의자는 Poly Haven의 Modern Arm Chair 01 (CC0)입니다."""
import sys, os
import numpy as np
import bpy
from mathutils import Vector
from PIL import Image
work, chair, out = sys.argv[1:4]
def scene():
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.use_denoising = False; s.render.bake.use_pass_direct = s.render.bake.use_pass_indirect = True; s.render.bake.use_pass_color = False; s.render.bake.margin = 0
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    return s
def bake(name, x, y, size, px, samples, lamp):
    s = scene(); s.cycles.samples = samples
    l = bpy.data.lights.new('l', 'SUN'); l.energy = 1.1; l.angle = lamp; o = bpy.data.objects.new('l', l); o.rotation_euler = (Vector((0, 0, 0)) - Vector((-.35, -.1, 1))).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=size, location=(x, y, 0)); p = bpy.context.object
    m = bpy.data.materials.new('floor'); m.use_nodes = True; p.data.materials.append(m)
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.8, .8, .8, 1); b.inputs['Specular IOR Level'].default_value = 0; b.inputs['Roughness'].default_value = 1
    im = bpy.data.images.new('b', px, px, float_buffer=True); n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT'); p.select_set(True); bpy.context.view_layer.objects.active = p
    bpy.ops.object.bake(type='DIFFUSE')
    a = np.array(im.pixels[:]).reshape(px, px, 4)[::-1, :, :3].mean(2)
    edge = np.concatenate([a[:4].ravel(), a[-4:].ravel(), a[:, :4].ravel(), a[:, -4:].ravel()]); d = np.clip(1 - a / np.percentile(edge, 70), 0, 1)
    from scipy.ndimage import gaussian_filter
    d = gaussian_filter(d, .8)
    g = np.linspace(-1, 1, px); far = np.maximum(np.abs(g)[:, None], np.abs(g)[None]); d *= np.clip((1 - far) / .12, 0, 1)
    Image.fromarray((d * 255 + .5).astype('uint8')).save(f'{out}/shade-{name}.webp', quality=88, method=6)
    print(name, d.max())
which = sys.argv[4]
if which == 'chair':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=chair)
    v = np.array([o.matrix_world @ Vector(c) for o in bpy.data.objects if o.type == 'MESH' for c in o.bound_box]); print('chair', v.min(0), v.max(0))
    bake('chair', 0, 0, 2.2, 512, 96, .5)
else:
    bpy.ops.wm.open_mainfile(filepath=f'{work}/airtag.blend')
    D = bpy.data.objects; D['coin'].hide_render = True
    if which == 'tag': D['keys'].hide_render = True; bake('tag', 0, 0, .08, 256, 128, .7)
    else: bake('set', .025, -.012, .16, 512, 128, .7)
