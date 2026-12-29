"""페이지의 카메라가 서는 자리에서 본 승강장을, 빛의 길을 따라가며 그립니다. 같은 자리에서 빛만 바꾼 그림들입니다.

    python -I plates.py <그림> <wide|ball> <너비> <표본 수> <놓을 파일.exr> [조각의 수 무늬의 크기 몇 번째 조각]

    lamps   빈 승강장, 천장의 등을 다 켰을 때
    banks   같은 그림을 작게. 여덟 무리의 등이 저마다 비추는 빛을 따로 담습니다
    night   등을 다 껐을 때: 굴의 작은 등과 신호등만 남습니다
    train   문을 연 열차가 서 있을 때. 천장의 등과 열차의 빛을 따로 담습니다
    sweep   문도 창도 없는 차체를 선로 끝까지 늘여 놓았을 때. 지나가는 열차에 비치는 것과, 열차가 승강장에 드리우는 것

wide는 페이지에 보이는 쪽, ball은 헤드폰의 자리에서 본 사방(금속에 비칠 그림)입니다.
"""
import os, sys, time, math, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
import scene, train_mats as TM
UNIT, FLOOR, RAIL = scene.UNIT, scene.FLOOR, scene.RAIL
Y0, Q, EYE = -150.0, 3.3, 1.6              # 헤드폰이 떠 있는 자리: 승강장을 따라(파일의 단위), 선로 가운데에서(m), 바닥에서(m)
BACK, SIDE = 0.95, 0.0                     # 그림은 헤드폰에서 이만큼 뒤에서 그립니다 (m)
LON, LAT = (-32., 58.), (-25.5, 21.5)        # wide에 담는 방위와 높이(도). 0이 선로를 따라가는 쪽, +가 선로 쪽입니다
BANKS = [-6., 2., 9., 17., 26., 36., 48.]  # 등 여덟 무리의 경계. 헤드폰에서 저편으로 (m)
JOINT = 7.2                               # 선 열차의 가장 가까운 이음매가 놓이는 자리 (m)
K = TM.SCALE / UNIT

def frame():
    """헤드폰의 자리와, 승강장 파일에서 본 페이지의 축: 오른쪽(선로 쪽), 위, 앞"""
    x0, m = scene.track(Y0); L = math.hypot(1, m)
    f = Vector((-m / L, -1 / L, 0)); r = Vector((-1 / L, m / L, 0))
    return Vector((x0, Y0, FLOOR + EYE / UNIT)) - r * (Q / UNIT), r, Vector((0, 0, 1)), f

def ahead(y): return -np.sign(y - Y0) * path_length(Y0, y)
def path_length(a, b):
    n = max(2, int(abs(b - a) / 2)); ys = np.linspace(a, b, n); p = np.array([[scene.track(float(y))[0], y] for y in ys]); return float(np.hypot(*np.diff(p, axis=0).T).sum()) * UNIT

def banks(sc, split=True):
    """천장의 등 두 줄을 따로 셀 수 있는 여덟 무리로 자릅니다"""
    if not split:
        for n in ('Lamp', 'Lamp.001'): bpy.data.objects[n].lightgroup = 'Z0'
        return 'whole'
    dg = bpy.context.evaluated_depsgraph_get()
    ys = {}
    for n in ('Lamp', 'Lamp.001'):
        o = bpy.data.objects[n]; me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        c = np.empty(len(me.polygons) * 3, 'f'); me.polygons.foreach_get('center', c); y = c.reshape(-1, 3)[:, 1]
        neon = [i for i, s in enumerate(o.material_slots) if s.material.name in ('Neon', 'Glowing White')][0]
        mi = np.empty(len(me.polygons), 'i'); me.polygons.foreach_get('material_index', mi)
        t = np.sort(y[mi == neon]); g = [a.mean() for a in np.split(t, np.where(np.diff(t) > 4)[0] + 1)]
        g = np.array(sorted(g)); which = np.abs(y[:, None] - g[None]).argmin(1)
        zone = np.array([sum(ahead(float(v)) > b for b in BANKS) for v in g]); z = zone[which]
        ys[n] = [(round(ahead(float(v)), 1), int(k)) for v, k in zip(g, zone)]
        for k in range(8):
            if not (z == k).any(): continue
            m = me.copy(); bm = bmesh.new(); bm.from_mesh(m); bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if z[f.index] != k], context='FACES'); bm.to_mesh(m); bm.free()
            q = bpy.data.objects.new('%s.bank%d' % (n, k), m); sc.collection.objects.link(q); q.lightgroup = 'Z%d' % k
        bpy.data.objects.remove(o, do_unlink=True)
    return ys

def dim(names, k):
    """빛나는 재질의 밝기에 k를 곱합니다"""
    for m in bpy.data.materials:
        if not m.use_nodes or not any(m.name == n or m.name.startswith(n + '.') for n in names): continue
        for n in m.node_tree.nodes:
            if n.type == 'EMISSION': n.inputs['Strength'].default_value *= k
            if n.type == 'BSDF_PRINCIPLED': n.inputs['Emission Strength'].default_value *= k
LAMPS = ('Neon', 'Glowing White', 'exterior')
NIGHT = ('Lamp.005', 'Lamp.006', 'LightColor_Red', 'LightColor_Green', 'LightColor_Yellow', 'Light', 'light', 'Price_Items_emitter', 'Inside lights', 'Pricedisplayscreen_emitter', 'TV_Led')

def lit(name, tint, power):
    """앞면으로만 나가는 빛. 다른 빛은 그대로 지나갑니다"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
    out, add, tr, em, ge, k = N('ShaderNodeOutputMaterial'), N('ShaderNodeAddShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeEmission'), N('ShaderNodeNewGeometry'), N('ShaderNodeMath')
    k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value, k.inputs[2].default_value = -power, power
    em.inputs[0].default_value = (*tint, 1); L(ge.outputs['Backfacing'], k.inputs[0]); L(k.outputs[0], em.inputs[1]); L(tr.outputs[0], add.inputs[0]); L(em.outputs[0], add.inputs[1]); L(add.outputs[0], out.inputs[0])
    return m

def sweep(sc, window=0.):
    """선로를 따라 늘인 차체. 문도 창도 끝도 없습니다. window는 창의 높이에서 새어 나오는 빛의 세기로, 카메라에는 보이지 않습니다"""
    from train_make_outline import outline
    prof = outline()                                       # 차체의 윤곽 (열차의 m)
    ys = [Y0 + 60]; 
    while ys[-1] > -780: ys.append(scene.walk(ys[-1], -1.2 / UNIT))
    V, F, M = [], [], []
    n = len(prof)
    for y in ys:
        x, m = scene.track(y); L = math.hypot(1, m)
        for px, pz in prof: V.append((x + px * K / L, y - px * K * m / L, RAIL + pz * K))
    for i in range(len(ys) - 1):
        for j in range(n - 1):
            F.append((i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)); z = (prof[j][1] + prof[j + 1][1]) / 2; M.append(1 if 1.80 < z < 2.94 and abs(prof[j][0]) > 1.1 else 2 if z < .86 else 0)
    me = bpy.data.meshes.new('sweep'); me.from_pydata(V, [], F)
    for m in (TM.principled('s.steel', (.60, .61, .63), 1., .30), TM.principled('s.band', (.006, .006, .007), 0., .08), TM.principled('s.skirt', (.045, .047, .05), .3, .5)): me.materials.append(m)
    me.polygons.foreach_set('material_index', M); me.validate(); me.update()
    o = bpy.data.objects.new('sweep', me); sc.collection.objects.link(o)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(24))
    if window:                                             # 창이 있는 띠 바로 밖에서 승강장을 비추는 빛
        V, F = [], []
        for y in ys:
            x, m = scene.track(y); L = math.hypot(1, m)
            for px, pz in ((1.345, 1.95), (1.345, 2.80)): V.append((x + px * K / L, y - px * K * m / L, RAIL + pz * K))
        F = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(ys) - 1)]
        me = bpy.data.meshes.new('strip'); me.from_pydata(V, [], F); me.materials.append(lit('s.strip', (1., .93, .82), window)); me.update()
        q = bpy.data.objects.new('strip', me); sc.collection.objects.link(q); q.visible_camera = False; q.visible_shadow = False; q.lightgroup = 'T'
    return o

def stand(sc, slide=1.):
    """서 있는 열차 네 대. 그 가운데 하나의 이음매가 JOINT에 놓입니다"""
    yj = scene.walk(Y0, -JOINT / UNIT); hs = TM.meshes(slide); obs = []
    for u in range(-1, 3): obs += TM.place(sc, scene.walk(yj, -u * 2 * TM.HALF * K), hs, scene.track, scene.walk, UNIT, RAIL, units=1, tag='train%d' % u)
    for o in obs: o.lightgroup = 'T'
    return obs

LAP = 32                                   # 이웃한 조각과 겹치는 화소
def camera(sc, view, width, strip=None):
    H, r, up, f = frame()
    c = bpy.data.objects.new('plate', bpy.data.cameras.new('plate')); sc.collection.objects.link(c); sc.camera = c
    c.data.type = 'PANO'; c.data.panorama_type = 'EQUIRECTANGULAR'; c.data.clip_start = .05; c.data.clip_end = 5000
    M = Matrix((r, up, -f)).transposed().to_4x4()          # 세로줄: 오른쪽, 위, 뒤
    lon, lat = (LON, LAT) if view == 'wide' else ((-180., 180.), (-90., 90.))
    M.translation = H - f * (BACK / UNIT) + r * (SIDE / UNIT) if view == 'wide' else H
    c.matrix_world = M
    c.data.longitude_min, c.data.longitude_max = [math.radians(v) for v in lon]; c.data.latitude_min, c.data.latitude_max = [math.radians(v) for v in lat]
    sc.render.resolution_x, sc.render.resolution_y = width, int(round(width * (lat[1] - lat[0]) / (lon[1] - lon[0]) / 2) * 2)
    if strip:                                              # (몇 번째, 모두 몇): 제 몫보다 조금 넓게 그립니다
        i, n = strip; a, b = max(0, width * i // n - LAP), min(width, width * (i + 1) // n + LAP); d = (lon[1] - lon[0]) / width
        c.data.longitude_min, c.data.longitude_max = math.radians(lon[0] + a * d), math.radians(lon[0] + b * d); sc.render.resolution_x = b - a

def ready(plate):
    sc = scene.load(); vl = sc.view_layers[0]
    for n in ['Z%d' % i for i in range(8)] + ['B', 'T']: vl.lightgroups.add(name=n)
    for o in sc.objects:
        if o.type in ('MESH', 'CURVE', 'FONT'): o.lightgroup = 'B'
    print('banks', str(banks(sc, plate == 'banks'))[:60])
    if plate == 'night': dim(LAMPS, 0.)
    else: dim(NIGHT, 0.)
    if plate == 'train': stand(sc)
    if plate == 'sweep': sweep(sc, 2.2)
    return sc

def shoot(sc, width, spp, out, view, tex='OFF', clean=(), strip=None):
    """clean: 따로 잡티를 없애 곁에 적을 겹들 (이름-clean.exr)"""
    camera(sc, view, width, strip); vl = sc.view_layers[0]
    sc.cycles.samples = spp; sc.cycles.texture_limit_render = tex
    vl.use_pass_position = True
    s = sc.render.image_settings; s.media_type = 'MULTI_LAYER_IMAGE'; s.file_format = 'OPEN_EXR_MULTILAYER'; s.color_depth = '16'; s.exr_codec = 'ZIP'
    if clean:
        vl.cycles.denoising_store_passes = True; sc.cycles.use_denoising = False
        g = bpy.data.node_groups.new('clean', 'CompositorNodeTree'); sc.compositing_node_group = g; sc.render.use_compositing = True; sc.render.compositor_device = 'CPU'; sc.render.compositor_precision = 'FULL'
        g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        rl, fo, go = g.nodes.new('CompositorNodeRLayers'), g.nodes.new('CompositorNodeOutputFile'), g.nodes.new('NodeGroupOutput')
        g.links.new(rl.outputs['Image'], go.inputs[0])
        fo.directory, fo.file_name = out.rsplit('/', 1)[0], out.rsplit('/', 1)[1].replace('.exr', '-clean'); fo.format.media_type = 'MULTI_LAYER_IMAGE'; fo.format.file_format = 'OPEN_EXR_MULTILAYER'; fo.format.color_depth = '16'; fo.format.exr_codec = 'ZIP'
        for n in clean:
            d = g.nodes.new('CompositorNodeDenoise'); d.inputs['HDR'].default_value = True
            g.links.new(rl.outputs[n], d.inputs['Image']); g.links.new(rl.outputs['Denoising Albedo'], d.inputs['Albedo']); g.links.new(rl.outputs['Denoising Normal'], d.inputs['Normal'])
            fo.file_output_items.new('RGBA', n); g.links.new(d.outputs[0], fo.inputs[n])
    sc.render.filepath = out; t = time.time(); bpy.ops.render.render(write_still=True); print('made', out, sc.render.resolution_x, sc.render.resolution_y, spp, round(time.time() - t, 1), 's', flush=True)

if __name__ == '__main__':
    plate, view, width, spp, out = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    n, tex = int(sys.argv[6]) if len(sys.argv) > 6 else 0, sys.argv[7] if len(sys.argv) > 7 else '1024'
    clean = ('Combined_Z0', 'Combined_T') if plate in ('train', 'sweep') else tuple('Combined_Z%d' % k for k in range(8)) if plate == 'banks' else ()
    if not n: sc = ready(plate); shoot(sc, width, spp, out, view, tex, clean)
    else:                                                  # 조각 하나: 이름-3of5.exr
        i, k = int(sys.argv[8]), n; sc = ready(plate); shoot(sc, width, spp, out.replace('.exr', '-%dof%d.exr' % (i, k)), view, tex, clean, (i, k))
