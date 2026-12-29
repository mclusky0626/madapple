"""승강장 파일의 모디파이어를 모두 적용한 모양을 배열로 적습니다. 파일 안의 스크립트는 실행하지 않습니다.

    python -I st_eval.py $SUBWAY/station/Subway_Station_v1.blend $SUBWAY/station/eval.pkl
"""
import sys, bpy, numpy as np, json, pickle
bpy.ops.wm.open_mainfile(filepath=sys.argv[1], use_scripts=False, load_ui=False)
sc = bpy.context.scene
sc.render.use_simplify = True; sc.render.simplify_subdivision = 1; sc.render.simplify_subdivision_render = 1
dg = bpy.context.evaluated_depsgraph_get()
res = {}
for o in sc.objects:
    if o.type not in ('MESH', 'CURVE', 'FONT') or o.name.startswith('Coffee cup'): continue
    e = o.evaluated_get(dg)
    try: me = e.to_mesh()
    except Exception as x: print('no mesh', o.name, x); continue
    if me is None or not len(me.vertices): continue
    v = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    M = np.array(o.matrix_world); v = v @ M[:3, :3].T + M[:3, 3]
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('vertices', t)
    mi = np.empty(len(me.loop_triangles), 'i'); me.loop_triangles.foreach_get('material_index', mi)
    res[o.name] = dict(v=v, t=t.reshape(-1, 3), m=mi, mats=[s.material.name if s.material else None for s in o.material_slots], uvs=[u.name for u in me.uv_layers])
    e.to_mesh_clear()
pickle.dump(res, open(sys.argv[2], 'wb'))
tot = 0
for n, r in sorted(res.items(), key=lambda k: -len(k[1]['t'])):
    tot += len(r['t'])
    if len(r['t']) > 3000: print(n.ljust(30), len(r['v']), len(r['t']), np.round(r['v'].min(0), 2), np.round(r['v'].max(0), 2), r['uvs'])
print('total', tot)
for n in ('Station Path', 'Path out', 'Path out 2'):
    o = bpy.data.objects[n]; print(n, [[round(c, 3) for c in o.matrix_world @ p.co] + [round(c, 3) for c in o.matrix_world @ p.handle_left] + [round(c, 3) for c in o.matrix_world @ p.handle_right] for s in o.data.splines for p in s.bezier_points], [(s.type, len(s.points)) for s in o.data.splines])
