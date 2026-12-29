"""그림마다 함께 쓰는 장면: 쓰레기를 치운 승강장. 길이는 승강장 파일의 단위 그대로입니다(1단위 = 0.27075m)."""
import os, bpy, json, math, pickle, sys
from mathutils import Matrix, Vector, Euler
UNIT = 0.27075                      # 승강장 파일의 1단위 (m). 레일의 폭 5.300이 1.435m인 데서 셈했습니다
FLOOR = 1.835                       # 승강장의 높이
RAIL = -2.579                       # 레일의 높이
BASE = os.environ['SUBWAY']
PATH = json.load(open(BASE + '/station/path.json'))
def track(y):
    """y에서 선로 가운데의 x와 기울기 dx/dy"""
    P = PATH
    if y <= P[0][0]: i = 0
    else:
        i = next((k for k in range(len(P) - 1) if P[k + 1][0] > y), len(P) - 2)
    a, b = P[i], P[i + 1]; s = (b[1] - a[1]) / (b[0] - a[0])
    def slope(k):
        k = min(max(k, 1), len(P) - 2); return (P[k + 1][1] - P[k - 1][1]) / (P[k + 1][0] - P[k - 1][0])
    t = (y - a[0]) / (b[0] - a[0]); h = b[0] - a[0]; m0, m1 = slope(i), slope(i + 1)
    x = (2 * t ** 3 - 3 * t ** 2 + 1) * a[1] + (t ** 3 - 2 * t ** 2 + t) * h * m0 + (3 * t ** 2 - 2 * t ** 3) * b[1] + (t ** 3 - t ** 2) * h * m1
    return x, m0 + (m1 - m0) * min(max(t, 0), 1)
def walk(y, d):
    """선로를 따라 d만큼 간 자리의 y"""
    n = max(1, int(abs(d) / 4)); 
    for _ in range(n): y += d / n / math.hypot(1, track(y)[1])
    return y
LITTER = ('Coffee cup', 'Tweety', 'Hair', 'Eye', 'Wodka', 'closure', 'baby bottle', 'Baby', 'Paper Bag', 'White Paper cup', 'Coffee Paper Cups', 'Paper Coffee Cup', 'Circle', 'Newspaper', 'Plane.006', 'Plane.007', 'Plane.008', 'Plane.009', 'Plane.010', 'Plane.011', 'Plane.012')
def load(train=False, keep_curves=True):
    bpy.ops.wm.open_mainfile(filepath=BASE + '/station/Subway_Station_v1.blend', use_scripts=False, load_ui=False)
    sc = bpy.context.scene
    gone = []
    for o in list(bpy.data.objects):
        c = o.users_collection[0].name if o.users_collection else ''
        if o.hide_render or c in ('Coffee Cup', 'White Paper cup', 'Coffee Paper Cups', 'Paper Coffee Cup 12oz 400ml', 'Paper Bag', 'fashion magazines', 'Newspaper', 'Wodka bottle', 'Looney Tunes Tweety', 'Baby bottle'):
            gone.append(o.name); bpy.data.objects.remove(o, do_unlink=True)
    for o in list(bpy.data.objects):
        if o.users_collection and o.users_collection[0].name == 'Tv 2': bpy.data.objects.remove(o, do_unlink=True)      # 헤드폰 바로 위에 걸리는 화면
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    r = sc.render
    r.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_adaptive_sampling = False
    sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    sc.cycles.max_bounces = 7; sc.cycles.diffuse_bounces = 5; sc.cycles.glossy_bounces = 3; sc.cycles.transmission_bounces = 5; sc.cycles.volume_bounces = 0; sc.cycles.transparent_max_bounces = 8
    sc.cycles.sample_clamp_indirect = 6; sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    r.use_simplify = True; r.simplify_subdivision_render = 1
    r.use_persistent_data = True; r.use_compositing = False; r.use_sequencer = False
    r.image_settings.file_format = 'PNG'; r.resolution_percentage = 100
    return sc
