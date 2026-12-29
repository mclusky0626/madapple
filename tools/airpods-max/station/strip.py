"""창으로 보이는 객실을, 두 량을 이은 한 대만큼 펴서 그립니다. 빠르게 지나가는 열차의 옆면에 쓰는 무늬입니다.

    python -I strip.py <놓을 파일.exr> <표본 수>

나란한 광선으로, 페이지에서 보는 각도로 찍습니다. 너비는 이음매에서 이음매까지(오른쪽이 저편), 높이는 레일에서 1.77 ~ 3.03m입니다.
"""
import os, sys, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Matrix, Vector
import train_mats as TM
OUT, SPP, W = sys.argv[1], int(sys.argv[2]), 4096
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
hs = TM.meshes(0.); A = math.radians(22); L = 2 * TM.HALF
for u in (-1, 0, 1):
    for h in hs: o = bpy.data.objects.new('h', h); sc.collection.objects.link(o); o.location = (0, u * L, 0)
def bare(m):
    """스스로 빛나는 것만 남깁니다"""
    nt = m.node_tree; nt.nodes.clear(); return nt
g = bpy.data.materials['t.glass']; nt = bare(g); o, t = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.86, .88, .88, 1); nt.links.new(t.outputs[0], o.inputs[0])
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
d = Vector((-math.sin(A), -math.cos(A), 0)); c.data.type = 'ORTHO'; c.data.ortho_scale = L * math.sin(A); c.data.clip_end = 200
c.location = Vector((1.33, 0, 2.40)) - d * 60; c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; r.resolution_x, r.resolution_y = W, round(W * 1.26 / (L * math.sin(A)) / 2) * 2
sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.cycles.use_adaptive_sampling = False; sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 6; sc.cycles.transparent_max_bounces = 12
s = r.image_settings; s.media_type = 'IMAGE'; s.file_format = 'OPEN_EXR'; s.color_depth = '16'
def shoot(n, spp): sc.cycles.samples = spp; r.filepath = OUT.replace('.exr', n + '.exr'); t = time.time(); bpy.ops.render.render(write_still=True); print('made', r.filepath, r.resolution_x, r.resolution_y, round(time.time() - t, 1), 's', flush=True)
shoot('', SPP)
# 창이 있는 자리(빨강)와 차체가 있는 자리(초록)
for m in bpy.data.materials:
    if not m.use_nodes: continue
    k = (1, 0, 0) if m.name == 't.glass' else (0, 1, 0) if m.name in ('t.steel', 't.roof', 't.door') else (0, 0, 0)
    nt = bare(m); o, e = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*k, 1); nt.links.new(e.outputs[0], o.inputs[0])
sc.cycles.use_denoising = False; shoot('-mask', 12)
