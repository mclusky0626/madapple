"""페이지에 놓을 열차의 반쪽: 승강장에서 보이지 않는 면을 버리고, 객실 안을 판판하게 펴서 실내등의 빛을 구워 둡니다.

    python -I car.py <놓을 폴더> <그림의 크기> <표본 수>

    car.npz   세모꼴: p 자리(열차의 m. 앞머리가 -y, 승강장이 -x), n 법선, uv, k 나눈 번호, w 문짝(0 아님, 1 -y로 열림, 2 +y로 열림)
    car.exr   객실에 닿는 빛
"""
import os, sys, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, numpy as np
from mathutils import Vector
import train_mats as TM
OUT, SIZE, SPP = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
hs = TM.meshes(0.)
L = 2 * TM.HALF
import pickle
W = pickle.load(open(TM.BASE + '/train/half.pkl', 'rb'))['w']
me = hs[0].copy(); me.name = 'car'
bm = bmesh.new(); bm.from_mesh(me); lay = bm.faces.layers.int.new('w'); bm.faces.ensure_lookup_table()
for f in bm.faces: f[lay] = int(W[f.index])
K = {n: i for i, n in enumerate(TM.CLASS)}
bm.normal_update(); gone = []
for f in bm.faces:
    k, c, n = f.material_index, f.calc_center_median(), f.normal
    out = k in (K['steel'], K['roof'], K['skirt'], K['door'], K['mask'], K['rubber'], K['under'], K['wheel'])
    if c.y < -11.9:                                                                  # 앞머리는 앞에서도 보이므로 양쪽을 다 남깁니다
        if k == K['mask'] and max(v.co.z for v in f.verts) < 1.02 and c.y < -13.2: gone.append(f)              # 범퍼 밑의 가는 막대
        continue
    if k == K['wheel'] or (k == K['under'] and c.y > -12.3): gone.append(f)
    elif k == K['skirt'] and c.y > -11: gone.append(f)
    elif out and k != K['mask'] and n.x > .35 and c.x > 1.05: gone.append(f)          # 굴 쪽 옆면
    elif out and k in (K['steel'], K['roof']) and c.z > 3.0 and c.x > .5 and c.y > -12: gone.append(f)      # 지붕의 먼 반쪽
    elif k == K['mask'] and c.y > -11.5 and c.x > 0: gone.append(f)
# 창틀과 문틀: 겉과 안쪽 벽 사이의 좁은 면
for f in bm.faces:
    c, n = f.calc_center_median(), f.normal
    if f.material_index == K['steel'] and abs(n.x) < .5 and abs(c.x) > 1.1 and 1.0 < c.z < 3.1 and c.y > -11.9: f.material_index = K['sign']
# 의자: 옅은 틀 위에 방석이 놓여 있습니다. 방석은 손잡이 봉과 한데 묶여 있었습니다
seen = set(); cushions = 0
for f in bm.faces:
    if f.material_index != K['pole'] or f in seen: continue
    isle, todo = [], [f]; seen.add(f)
    while todo:
        a = todo.pop(); isle.append(a)
        for v in a.verts:
            for b in v.link_faces:
                if b.material_index == K['pole'] and b not in seen: seen.add(b); todo.append(b)
    q = np.array([v.co for a in isle for v in a.verts]); lo, hi = q.min(0), q.max(0)
    if sum(a.calc_area() for a in isle) > .12 and .25 < np.abs(q[:, 0]).min() and np.abs(q[:, 0]).max() < 1.24 and lo[2] > 1.36 and hi[2] < 2.0 and hi[0] - lo[0] > .3:
        for a in isle: a[lay] = a[lay]; a.tag = True
        cushions += 1
for f in bm.faces:
    if f.material_index == K['seat']: f.material_index = K['wall']
for f in bm.faces:
    if f.tag and f.material_index == K['pole']: f.material_index = K['seat']
print('cushions', cushions)
bmesh.ops.delete(bm, geom=gone, context='FACES'); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
print('faces', len(me.polygons), {TM.CLASS[int(k)]: int(v) for k, v in zip(*np.unique([p.material_index for p in me.polygons], return_counts=True))})
o = bpy.data.objects.new('car', me); sc.collection.objects.link(o)
# 객실 안을 폅니다. 다른 면에는 그림의 자리를 주지 않습니다
INSIDE = [K[k] for k in ('wall', 'ceiling', 'floor', 'seat', 'door', 'cab', 'bellows', 'rubber', 'sign')]
uv = me.uv_layers.new(name='uv')
bpy.context.view_layer.objects.active = o; o.select_set(True)
flat = np.array([p.material_index in INSIDE or (p.material_index == K['steel'] and abs(p.center.x) < 1.29 and p.center.y > -11.9 and p.normal.x * p.center.x < .5 * abs(p.center.x)) for p in me.polygons])
P = np.array([v.co for v in me.vertices]); idx = np.array([p.vertices[:] for p in me.polygons]); tri = np.array([p.loop_indices[:] for p in me.polygons]); fn = np.array([p.normal for p in me.polygons]); mi = np.array([p.material_index for p in me.polygons])
# 조각: 맞닿아 있고 같은 쪽을 보는 면들
way = np.abs(fn).argmax(1) * 2 + (np.take_along_axis(fn, np.abs(fn).argmax(1)[:, None], 1)[:, 0] > 0); up = list(range(len(idx)))
def root(i):
    while up[i] != i: up[i] = up[up[i]]; i = up[i]
    return i
same = {tuple(np.round(p, 4)): i for i, p in enumerate(P)}; join = np.array([same[tuple(np.round(p, 4))] for p in P]); edge = {}
for i in np.where(flat)[0]:
    v = join[idx[i]]
    for a_, b_ in ((0, 1), (1, 2), (2, 0)):
        e = (min(v[a_], v[b_]), max(v[a_], v[b_]), way[i], mi[i])
        if e in edge: up[root(i)] = root(edge[e])
        else: edge[e] = i
piece = {}
for i in np.where(flat)[0]: piece.setdefault(root(i), []).append(i)
q = np.full((len(me.loops), 2), 2.); box = []
for r_, fs in piece.items():
    ax = way[fs[0]] // 2; keep = [(1, 2), (0, 2), (0, 1)][ax]
    xy = P[idx[fs]][:, :, keep]; lo, hi = xy.reshape(-1, 2).min(0), xy.reshape(-1, 2).max(0); turn = (hi - lo)[1] > (hi - lo)[0]
    w = (hi - lo)[::-1] if turn else hi - lo; dense = 1. if max(w) > .5 else .8
    box.append([fs, xy - lo if not turn else (xy - lo)[..., ::-1], w * dense, dense])
box.sort(key=lambda t: -t[2][1])
def lay(scale, put=False):
    """조각을 차곡차곡 놓습니다. 다 들어가면 참"""
    pad = 5; free = [[0, 0, SIZE]]; top = 0; spots = []
    # 쌓인 높이를 칸마다 적어 두고, 가장 낮은 곳에 놓습니다
    sky = np.zeros(SIZE, int)
    for fs, xy, w, dense in box:
        W, H = int(np.ceil(w[0] * scale)) + pad, int(np.ceil(w[1] * scale)) + pad
        if W > SIZE: return False
        step = max(1, W // 24); xs = np.arange(0, SIZE - W + 1, step); ys = np.lib.stride_tricks.sliding_window_view(sky, W)[xs].max(1); j = ys.argmin(); x, y = int(xs[j]), int(ys[j])
        if y + H > SIZE: return False
        sky[x:x + W] = y + H; spots.append((x, y))
    if put:
        for (fs, xy, w, dense), (x, y) in zip(box, spots): q[tri[fs]] = (xy * dense * scale + np.array([x, y]) + pad / 2) / SIZE
    return True
lo_, hi_ = 5., 400.
for _ in range(14):
    m_ = (lo_ + hi_) / 2
    if lay(m_): lo_ = m_
    else: hi_ = m_
lay(lo_, True); print('laid out', int(flat.sum()), 'faces in', len(piece), 'pieces,', round(lo_, 1), 'dots a metre')
uv.data.foreach_set('uv', q.astype('f4').ravel())
N = np.array([l.vector for l in me.corner_normals])
np.savez(OUT + '/car.npz', p=P[idx], n=N[tri], uv=q[tri], k=mi, flat=flat, w=np.array([d.value for d in me.attributes['w'].data]))
if SPP:
    area = 0.
    for i in np.where(flat)[0]: a = q[tri[i]]; area += abs(np.cross(a[1] - a[0], a[2] - a[0])) / 2 if False else abs((a[1][0] - a[0][0]) * (a[2][1] - a[0][1]) - (a[1][1] - a[0][1]) * (a[2][0] - a[0][0])) / 2
    print('atlas filled', round(area, 3))
    # 둘레에 놓는 나머지 열차
    other = bpy.data.objects.new('b', hs[1]); sc.collection.objects.link(other)
    for u in (-1, 1):
        for h in hs: b = bpy.data.objects.new('n', h); sc.collection.objects.link(b); b.location = (0, u * L, 0)
    im = bpy.data.images.new('light', SIZE, SIZE, float_buffer=True, alpha=True)
    for m in me.materials:
        if not m or not m.use_nodes: continue
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = im; m.node_tree.nodes.active = n
    r = sc.render; r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SPP; sc.cycles.max_bounces = 10; sc.cycles.diffuse_bounces = 8; sc.cycles.use_adaptive_sampling = False
    r.bake.use_pass_direct = r.bake.use_pass_indirect = True; r.bake.use_pass_color = False; r.bake.margin = 6; r.bake.use_clear = True
    t = time.time(); bpy.ops.object.bake(type='DIFFUSE'); print('baked', round(time.time() - t, 1), 's', flush=True)
    im.filepath_raw = OUT + '/car.exr'; im.file_format = 'OPEN_EXR'; im.save()
