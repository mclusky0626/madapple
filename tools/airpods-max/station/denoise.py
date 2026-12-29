"""구워 낸 그림의 잡티를 Blender의 잡티 제거로 없앱니다.

    python -I denoise.py 원본.exr 놓을.exr
"""
import sys, bpy
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
im = bpy.data.images.load(sys.argv[1]); w, h = im.size
g = bpy.data.node_groups.new('clean', 'CompositorNodeTree'); sc.compositing_node_group = g; r = sc.render; r.use_compositing = True; r.compositor_device = 'CPU'; r.compositor_precision = 'FULL'
g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
a, d, o = g.nodes.new('CompositorNodeImage'), g.nodes.new('CompositorNodeDenoise'), g.nodes.new('NodeGroupOutput'); a.image = im; d.inputs['HDR'].default_value = True
g.links.new(a.outputs[0], d.inputs['Image']); g.links.new(d.outputs[0], o.inputs[0])
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c
r.engine = 'CYCLES'; sc.cycles.samples = 1; r.resolution_x, r.resolution_y = w, h; r.resolution_percentage = 100
s = r.image_settings; s.file_format = 'OPEN_EXR'; s.color_depth = '16'; r.filepath = sys.argv[2]; bpy.ops.render.render(write_still=True); print('clean', w, h)
