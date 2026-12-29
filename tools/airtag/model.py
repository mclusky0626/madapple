"""AirTag와 열쇠를 만듭니다: python model.py airtag.usdz 작업폴더

   pip install usd-core bpy shapely numpy

   AirTag의 윤곽, 로고, 둘레의 글자는 Apple이 제품 페이지에서 AR로 보여 주는 모델의 것입니다. 원본은 원을 84각형으로 그려 가까이서 모가 보이므로,
   단면만 읽어 200각형으로 다시 돌립니다. 건전지와 그 자리, 고리, 열쇠는 AR 모델에 없어 치수(CR2032는 지름 20mm, 두께 3.2mm)에 맞춰 새로 만들었습니다.
   단위는 미터, AirTag는 스테인리스 쪽이 위로 가게 바닥에 누워 있습니다. 바닥의 그늘도 함께 굽습니다."""
import sys, math
import numpy as np
import bpy, bmesh
from pxr import Usd, UsdGeom
from shapely.geometry import Point, Polygon, box, LineString
from shapely.ops import unary_union
from shapely import affinity

usdz, out = sys.argv[1], sys.argv[2]
N = 200
CM = .01
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.scene.collection

mats = {}
def mat(name, rgb, rough, metal):
    m = mats[name] = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m
mat('white', (.86, .86, .87), .16, 0)
mat('steel', (.80, .80, .81), .15, 1)
mat('mark', (.60, .60, .62), .52, 1)
mat('rim', (.55, .55, .57), .5, 1)
mat('well', (.80, .80, .81), .5, 0)
mat('gold', (.92, .68, .36), .28, 1)
mat('cell', (.74, .74, .75), .27, 1)
mat('etch', (.42, .42, .44), .55, 1)
mat('loop', (.88, .115, .035), .46, 0)
mat('nickel', (.70, .70, .69), .24, 1)
mat('brass', (.80, .56, .25), .27, 1)

def add(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.materials.append(mats[m])
    o = bpy.data.objects.new(name, me); COL.objects.link(o)
    if smooth: me.shade_smooth()
    return o
def sharp(o, deg=32):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    o.data.set_sharp_from_angle(angle=math.radians(deg)); o.select_set(False)
    return o
def lathe(name, prof, m, n=N, deg=32):
    """prof는 [반지름, 높이] (cm). 아래쪽 가운데에서 시작해 바깥으로, 위로 돕니다"""
    v, f, k = [], [], len(prof)
    for i in range(n):
        a = 2 * math.pi * i / n
        v += [(r * CM * math.cos(a), r * CM * math.sin(a), z * CM) for r, z in prof]
    for i in range(n):
        j = (i + 1) % n
        f += [(i * k + s, j * k + s, j * k + s + 1, i * k + s + 1) for s in range(k - 1)]
    o = add(name, v, f, m)
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7); bmesh.ops.dissolve_degenerate(b, edges=b.edges, dist=1e-8); b.to_mesh(o.data); b.free()
    return sharp(o, deg)
def arc(cx, cz, r, a0, a1, n=8): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

# ---------- Apple의 모델에서 단면과 글자를 읽습니다. 높이는 바닥이 0이 되게 0.4cm 올립니다 ----------
LIFT = .4001
st = Usd.Stage.Open(usdz)
src = {}
xf = UsdGeom.XformCache()
for p in st.Traverse():
    if p.IsA(UsdGeom.Mesh):
        g = UsdGeom.Mesh(p); a = np.array(g.GetPointsAttr().Get(), float); src[p.GetName()] = ((np.c_[a, np.ones(len(a))] @ np.array(xf.GetLocalToWorldTransform(p)))[:, :3], np.array(g.GetFaceVertexCountsAttr().Get()), np.array(g.GetFaceVertexIndicesAttr().Get()))
def profile(name):
    pts = src[name][0]
    a = np.degrees(np.arctan2(pts[:, 1], pts[:, 0])); r = np.hypot(pts[:, 0], pts[:, 1])
    pick = pts[(np.abs(a) < 1.2) | (r < 1e-3)]
    return sorted({(round(float(np.hypot(x, y)), 4), round(float(z) + LIFT, 4)) for x, y, z in pick}, key=lambda q: (q[1], q[0]))
def smoothline(prof, n):
    """단면의 점들을 매끈한 곡선으로 잇습니다"""
    from scipy.interpolate import PchipInterpolator
    p = np.array(prof); t = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    u = np.linspace(0, t[-1], n)
    return list(zip(PchipInterpolator(t, p[:, 0])(u), PchipInterpolator(t, p[:, 1])(u)))
NAMES = {'steel': 'ZMTLeetXDlzjjKR', 'logo': 'OJzseWZJgjULMnB', 'white': 'hoGkSRQHsZzLDLM', 'text': 'ATHGftAkbIHPTyb'}
def flat(name, group, m):
    """로고와 글자는 원본의 세모를 그대로 씁니다"""
    pts, fc, fi = src[NAMES[group]]
    f, k = [], 0
    for c in fc: f.append(tuple(int(x) for x in fi[k:k + c])); k += c
    o = add(name, [(x * CM, y * CM, (z + LIFT) * CM) for x, y, z in pts], f, m)
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-7); b.to_mesh(o.data); b.free()
    return sharp(o, 30)
def join(name, *parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = parts[0].data.name = name
    return parts[0]
def plate(name, shape, z0, z1, bevel, m, seg=4):
    """도면(shapely, cm)을 모서리가 둥근 판으로 세웁니다"""
    v, f = [], []
    def rings(poly): return [np.array(poly.exterior.coords)[:-1]] + [np.array(i.coords)[:-1] for i in poly.interiors]
    import mapbox_earcut as earcut
    poly = shape
    def offs(ring, d, hole):
        # 꼭짓점마다 두 변의 가운데 방향으로 안쪽(재료 쪽)으로 물립니다
        a, b, c = np.roll(ring, 1, 0), ring, np.roll(ring, -1, 0)
        t1, t2 = b - a, c - b
        t1 /= np.linalg.norm(t1, axis=1)[:, None]; t2 /= np.linalg.norm(t2, axis=1)[:, None]
        n1, n2 = np.c_[t1[:, 1], -t1[:, 0]], np.c_[t2[:, 1], -t2[:, 0]]
        n = n1 + n2; n /= np.maximum((n * n1).sum(1), .35)[:, None] / 1
        return b - n * d
    from shapely.geometry.polygon import orient
    poly = orient(poly, 1)
    prof = [(bevel * (1 - math.sin(math.pi / 2 * i / seg)), z0 + bevel * (1 - math.cos(math.pi / 2 * i / seg))) for i in range(seg + 1)]
    prof += [(d, z0 + z1 - z) for d, z in reversed(prof)]
    base = []
    for r in rings(poly):
        n = len(r); at = len(v); base.append((at, n))
        for d, z in prof: v += [(x * CM, y * CM, z * CM) for x, y in offs(r, d, False)]
        for s in range(len(prof) - 1):
            for i in range(n):
                j = (i + 1) % n
                f.append((at + s * n + i, at + s * n + j, at + (s + 1) * n + j, at + (s + 1) * n + i))
    top = (len(prof) - 1)
    flat_ = np.array([v[a + i][:2] for a, n in base for i in range(n)]) / CM
    ends = np.cumsum([n for _, n in base])
    tri = earcut.triangulate_float64(flat_, ends.astype(np.uint32)).reshape(-1, 3)
    ids = [a + i for a, n in base for i in range(n)]
    up = [a + top * n + i for a, n in base for i in range(n)]
    for a, b, c in tri:
        p, q, r = flat_[a], flat_[b], flat_[c]
        ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0
        t = (a, b, c) if ccw else (a, c, b)
        f.append(tuple(up[i] for i in t)); f.append(tuple(ids[i] for i in reversed(t)))
    return sharp(add(name, v, f, m), 40)
def cut(o, tool):
    mod = o.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = tool; mod.solver = 'EXACT'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='cut')
    bpy.data.objects.remove(tool); return o

# ---------- AirTag ----------
dome = smoothline(profile(NAMES['white']), 56)
body = [lathe('shell', dome + [(1.40, .5703)] + [(1.392, .562), (1.392, .5428)], 'white')]
# 덮개 둘레의 금속 테와, 덮개를 열면 보이는 건전지 자리
body.append(lathe('rim', [(1.392, .5428), (1.392, .5640), (1.386, .5700), (1.292, .5703), (1.286, .564), (1.286, .550), (1.262, .550), (1.262, .540), (1.286, .540), (1.286, .40)], 'rim'))
body.append(lathe('well', [(1.286, .40), (1.10, .40), (1.085, .392), (1.045, .392), (1.035, .382), (1.035, .165), (1.02, .15), (0, .15)], 'well', deg=20))
for i in range(3):                                                 # 옆에서 건전지를 무는 접점 셋과 바닥의 접점
    a = math.radians(90 + 120 * i)
    s = affinity.rotate(affinity.translate(box(-.17, -.045, .17, .045).buffer(.02), 0, .985), math.degrees(a) - 90, origin=(0, 0))
    body.append(plate(f'g{i}', s, .15, .36, .015, 'gold', 2))
    s = affinity.rotate(affinity.translate(box(-.2, -.055, .2, .055).buffer(.02), 0, 1.19), math.degrees(a) - 30, origin=(0, 0))
    body.append(plate(f's{i}', s, .4, .43, .01, 'rim', 2))
body.append(plate('g', box(-.42, -.09, .42, .09).buffer(.05), .15, .175, .01, 'gold', 2))
shell = join('body', *body)

lid = profile(NAMES['steel'])
# 거울 같은 면이라 점을 그대로 이으면 비친 빛이 울퉁불퉁해집니다. 윗면은 r²과 r⁴의 매끈한 곡선에 맞추고, 모서리는 둥글게 굴립니다
P = np.array(lid[6:]); a4 = np.linalg.lstsq(np.c_[P[:, 0] ** 2, P[:, 0] ** 4], .7999 - P[:, 1], rcond=None)[0]
def crown(r): return .7999 - a4[0] * r ** 2 - a4[1] * r ** 4
R0, E = 1.2745, .022
slope = math.degrees(math.atan(2 * a4[0] * (R0 - E) + 4 * a4[1] * (R0 - E) ** 3))
ez = crown(R0 - E + E * math.sin(math.radians(slope))) - E * math.cos(math.radians(slope))
top = [(1.2696, .6104), (R0, .6154)] + arc(R0 - E, ez, E, 0, 90 - slope, 8) + [(float(r), float(crown(r))) for r in np.linspace(R0 - E + E * math.sin(math.radians(slope)), 0, 36)[1:]]
under = [(0, .60), (1.12, .60), (1.135, .598), (1.15, .56), (1.165, .553), (1.18, .56), (1.19, .60), (1.245, .60), (1.25, .553), (1.262, .553), (1.266, .6085)]
c = [lathe('c', under + top, 'steel', deg=24)]
c += [flat('logo', 'logo', 'mark'), flat('text', 'text', 'mark')]
for i in range(3):
    s = affinity.rotate(affinity.translate(box(-.18, -.05, .18, .05).buffer(.015), 0, 1.175), 120 * i, origin=(0, 0))
    c.append(plate(f't{i}', s, .545, .60, .012, 'steel', 2))
lid = join('cover', *c)

# ---------- CR2032. 가운데가 원점이고 양극이 위로 갑니다 ----------
b = [lathe('can', [(0, -.16), (.86, -.16), (.875, -.15)] , 'cell'),
     lathe('seal', [(.875, -.15), (.905, -.142)], 'well'),
     lathe('plus', [(.905, -.142), (.955, -.147)] + arc(.955, -.103, .045, -90, 0, 6) + arc(.955, .115, .045, 0, 90, 8) + [(.80, .16), (.785, .154), (0, .154)], 'cell', deg=20)]
def words(txt, size, y, m='etch', arcr=None):
    cu = bpy.data.curves.new(txt, 'FONT'); cu.body = txt; cu.size = size * CM; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .0008 * CM; cu.resolution_u = 6
    cu.font = bpy.data.fonts.load(FONT); o = bpy.data.objects.new(txt, cu); COL.objects.link(o)
    o.location = (0, y * CM, .1552 * CM)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o.data.materials.clear(); o.data.materials.append(mats[m]); o.select_set(False)
    return o
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if len(sys.argv) < 4 else sys.argv[3]
b += [words('+', .62, .40), words('CR2032', .30, -.04), words('3V', .22, -.36)]
coin = join('coin', *b)

# ---------- 고리: AirTag를 무는 테와 끈 ----------
tab = LineString([(1.7, 0), (2.62, 0)]).buffer(.52, quad_segs=24)
neck = Polygon([(1.2, 1.35), (2.3, .5), (2.3, -.5), (1.2, -1.35)])
holder = unary_union([Point(0, 0).buffer(1.86, quad_segs=48), tab, neck]).buffer(-.25, quad_segs=16).buffer(.25, quad_segs=16).buffer(.25, quad_segs=16).buffer(-.25, quad_segs=16)
holder = holder.difference(Point(0, 0).buffer(1.575, quad_segs=48)).difference(Point(2.62, 0).buffer(.27, quad_segs=20))
holder = plate('strap', holder.simplify(.0008), .20, .52, .085, 'loop', 6)
eye = lathe('eye', arc(.29, .53, .035, 180, 0, 6) + arc(.29, .19, .035, 0, -180, 6) + [(.255, .53)], 'nickel', 48); eye.location = (2.62 * CM, 0, 0)
bpy.context.view_layer.objects.active = eye; eye.select_set(True); bpy.ops.object.transform_apply(location=True); eye.select_set(False)
keys = [holder, eye]

# 두 겹으로 감긴 고리. 끈의 구멍을 지나며 비스듬히 눕습니다
R, W, H = 1.42, .075, .05                                          # 반지름, 납작한 철사의 너비와 두께의 반
TILT, HOLE = math.radians(13), np.array([2.62, 0, .36])
def onring(a, r=0, h=0):
    p = np.array([(R + r) * math.cos(a), (R + r) * math.sin(a), h])
    c, s = math.cos(TILT), math.sin(TILT)
    return HOLE + np.array([R + p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c])
v, f, M_, TURN = [], [], 260, 4 * math.pi - .35
sec = [(math.copysign(abs(math.cos(t)) ** .5, math.cos(t)) * W, math.copysign(abs(math.sin(t)) ** .5, math.sin(t)) * H) for t in np.linspace(0, 2 * math.pi, 16, endpoint=False)]
for i in range(M_ + 1):
    a = i / M_ * TURN; h = (a / TURN - .5) * .105 * 1.0
    lift = .105 * (np.tanh((a - 2 * math.pi) * 3) * .5)
    v += [tuple(onring(a + math.pi * .55, r, q + lift) * CM) for r, q in sec]
for i in range(M_):
    for j in range(16): k = (j + 1) % 16; f.append((i * 16 + j, i * 16 + k, (i + 1) * 16 + k, (i + 1) * 16 + j))
f += [tuple(range(16)), tuple(M_ * 16 + j for j in reversed(range(16)))]
keys.append(sharp(add('split', v, f, 'nickel'), 50))

# 열쇠. 날은 -y 쪽으로 뻗고 구멍이 원점입니다
def key(name, bow, cuts, m, long=3.0, wide=.42):
    y0 = -.92
    blade = [(-wide, y0), (-wide, y0 - .28), (-wide + .06, y0 - .34), (-wide + .06, y0 - long + .22), (-.02, y0 - long)]
    pts = [(.10, y0 - long)]
    x = wide - .05
    step = (long - .75) / len(cuts)
    for i, d in enumerate(reversed(cuts)):
        y = y0 - long + .34 + i * step
        pts += [(x - d * .055, y), (x - d * .055, y + step * .34), (x - .01, y + step * .67)]
    pts += [(wide, y0 - .36), (wide, y0)]
    s = unary_union([bow, Polygon(blade + pts).buffer(.012), box(-.42, y0 - .05, .42, -.5)]).buffer(-.07, quad_segs=8).buffer(.07, quad_segs=8).buffer(.05, quad_segs=8).buffer(-.05, quad_segs=8)
    s = s.difference(Point(0, 0).buffer(.27, quad_segs=16))
    o = plate(name, s.simplify(.001), 0, .2, .022, m, 3)
    for x_, w_, z_ in ((-.14, .055, .2), (.10, .05, .2), (-.02, .05, 0)):   # 날의 홈
        t = plate('t', box(x_ - w_, y0 - long - 1, x_ + w_, y0 + .12).buffer(.01), z_ - .06, z_ + .06, .001, m, 1)
        cut(o, t)
    return sharp(o, 35)
def put(o, at, turn, tip=0, roll=0):
    o.rotation_euler = (math.radians(tip), math.radians(roll), math.radians(turn)); o.location = tuple(np.array(at) * CM)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True); o.select_set(False)
    return o
round_ = Point(0, -.05).buffer(1.02, quad_segs=32)
hexa = affinity.rotate(Polygon([(1.08 * math.cos(math.radians(60 * i)), 1.08 * math.sin(math.radians(60 * i)) - .1) for i in range(6)]), 0).buffer(-.18, quad_segs=10).buffer(.18, quad_segs=10)
k1 = key('k1', round_, [3, 1, 4, 2, 5], 'nickel', 3.1)
k2 = key('k2', hexa, [2, 4, 1, 3], 'brass', 2.7, .39)
a1, a2 = math.radians(-62), math.radians(-14)
put(k1, onring(a1) * [1, 1, 0] + [0, 0, .02], 12, 0)
put(k2, onring(a2) * [1, 1, 0] + [0, 0, .235], 74, -2.4, 0)
keys += [k1, k2]
lost = join('keys', *keys)

for o in (shell, lid, coin, lost): print(o.name, len(o.data.vertices), len(o.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=f'{out}/airtag.blend')
bpy.ops.export_scene.gltf(filepath=f'{out}/airtag-raw.glb', export_format='GLB', export_apply=True, export_texcoords=False, export_yup=True)
