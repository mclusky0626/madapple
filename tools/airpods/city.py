"""도시의 .blend에서 건물 여덟 채를 꺼내 웹에서 쓸 GLB로 바꿉니다.

    pip install bpy numpy
    python city.py 도시.blend 작업폴더
    node pack.mjs 작업폴더/city-raw.glb ../../assets/airpods/city.glb

원본의 도시는 여덟 채를 크기와 방향만 바꿔 수천 번 심은 것이라, 그 여덟 채만 담고 심는 일은 js/city.js가 합니다.
원본의 창은 노드로 그린 무늬라 GLB에 담기지 않습니다. 대신 창을 그릴 때 쓸 값을 꼭짓점마다 적습니다.

    TEXCOORD_0  면 안의 자리 (왼쪽 아래가 0, 오른쪽 위가 1)
    _SIZE       면의 가로와 세로 (건물의 높이를 1로)
    _SHADE      물러난 단과 홈에 지는 그늘 (1이면 하늘이 다 열림)과, 네모반듯한 면인지 (1 또는 0)

건물의 높이는 1, 원점은 바닥의 가운데, 위는 y입니다. 원본에 함께 든 비행기와 자동차는 다른 작품의 디자인이라 꺼내지 않습니다.
"""
import json, math, struct, sys
from pathlib import Path
import bpy, bmesh          # bmesh는 bpy를 먼저 불러야 보입니다
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

SRC, OUT = sys.argv[1], Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=SRC, use_scripts=False, load_ui=False)

rng = np.random.default_rng(7)
u, v = (np.arange(96) + .5) / 96, rng.random(96)
RAYS = [Vector((math.sqrt(a) * math.cos(2 * math.pi * b), math.sqrt(a) * math.sin(2 * math.pi * b), math.sqrt(1 - a))) for a, b in zip(u, v)]

def building(obj):
    bm = bmesh.new(); bm.from_mesh(obj.data); bm.transform(obj.matrix_world)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(.5), verts=bm.verts, edges=bm.edges)   # 한 벽은 한 면으로
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    co = np.array([q.co for q in bm.verts]); lo, hi = co.min(0), co.max(0); k = 1 / (hi[2] - lo[2])
    mid = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    for q in bm.verts: q.co = (q.co - mid) * k
    bm.faces.ensure_lookup_table(); bm.normal_update()
    tree = BVHTree.FromBMesh(bm)
    P, N, UV, S, A, I = [], [], [], [], [], []
    for f in bm.faces:
        n = f.normal
        if f.calc_area() < 1e-8 or (n.z < -.9 and f.calc_center_median().z < 1e-3): continue        # 바닥에 닿는 면은 보이지 않습니다
        across = Vector((1, 0, 0)) if abs(n.z) > .95 else Vector((0, 0, 1)).cross(n).normalized()
        up = n.cross(across)
        q = np.array([(l.vert.co.dot(across), l.vert.co.dot(up)) for l in f.loops]); a, b = q.min(0), q.max(0); size = np.maximum(b - a, 1e-6)
        at = len(P); mid_f = f.calc_center_median()
        spin = n.to_track_quat('Z', 'Y')
        square = float(f.calc_area() > .97 * size[0] * size[1])       # 비스듬히 잘린 면에서는 창을 칸으로 나누지 않습니다
        for l, xy in zip(f.loops, q):
            p = l.vert.co.lerp(mid_f, .06) + n * 2e-3
            open_ = 0
            for r in RAYS:
                hit = tree.ray_cast(p, spin @ r, .3)
                open_ += 1 if hit[0] is None else (hit[3] / .3) ** 2
            c = l.vert.co
            P.append((c.x, c.z, -c.y)); N.append((n.x, n.z, -n.y)); UV.append((xy - a) / size); S.append(size); A.append((open_ / len(RAYS), square))
        I += tri(f, at)
    bm.free()
    return dict(name=obj.name, P=np.array(P, 'f4'), N=np.array(N, 'f4'), UV=np.array(UV, 'f4'), S=np.array(S, 'f4'), A=np.array(A, 'f4'), I=np.array(I, 'u4'))

def tri(f, at):
    from mathutils.geometry import tessellate_polygon
    out = []
    for t in tessellate_polygon([[l.vert.co for l in f.loops]]):
        a, b, c = (f.loops[i].vert.co for i in t)
        out += [at + i for i in (t if (b - a).cross(c - a).dot(f.normal) > 0 else t[::-1])]
    return out

items = [building(o) for o in sorted(bpy.data.collections['buildings'].objects, key=lambda o: o.name)]

# ---------- GLB ----------
blob, views, access, meshes, nodes = b'', [], [], [], []
def add(a, kind, target):
    global blob
    blob += b'\0' * (-len(blob) % 4)
    views.append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target)); blob += a.tobytes()
    d = dict(bufferView=len(views) - 1, componentType=5125 if a.dtype == np.uint32 else 5126, count=len(a), type=kind)
    if kind == 'VEC3': d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
    access.append(d); return len(access) - 1
for i, b in enumerate(items):
    meshes.append(dict(name=f'b{i}', primitives=[dict(indices=add(b['I'], 'SCALAR', 34963), attributes=dict(POSITION=add(b['P'], 'VEC3', 34962), NORMAL=add(b['N'], 'VEC3', 34962), TEXCOORD_0=add(b['UV'], 'VEC2', 34962), _SIZE=add(b['S'], 'VEC2', 34962), _SHADE=add(b['A'], 'VEC2', 34962)))]))
    nodes.append(dict(name=f'b{i}', mesh=i))
    w = np.ptp(b['P'], 0)
    print(f"b{i} {b['name']:12s} 면 {len(b['I']) // 3:4d}  가로 {w[0]:.3f} 세로 {w[2]:.3f}  그늘 {b['A'][:, 0].min():.2f}~{b['A'][:, 0].max():.2f}")
blob += b'\0' * (-len(blob) % 4)
js = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=access, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode()
js += b' ' * (-len(js) % 4)
(OUT / 'city-raw.glb').write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)
