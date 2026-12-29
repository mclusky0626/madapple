"""열차에 재질을 입힙니다: 강철, 유리, 고무, 등. 받은 파일에는 모양만 있습니다."""
import os, bpy, bmesh, math, pickle, sys
import numpy as np
from mathutils import Matrix, Euler, Vector
BASE = os.environ['SUBWAY']
SCALE = 1.12                       # 이 승강장에는 열차가 조금 작습니다. 1.12배 하면 열차의 바닥이 승강장의 높이와 맞습니다
HALF = 13.62                       # 이음매에서 다음 차와의 연결기 가운데까지 (m, 키우기 전)
CLASS = ['steel', 'roof', 'skirt', 'door', 'mask', 'rubber', 'under', 'wheel', 'glass', 'shield', 'wall', 'ceiling', 'floor', 'seat', 'pole', 'cab', 'light', 'head', 'tail', 'sign', 'bellows']


def principled(name, base, metal=0., rough=.5, emit=None, power=0., coat=0.):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*base, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .06
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = power
    return m


def glass(name, tint):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out, mix, tr, gl, fr = N('ShaderNodeOutputMaterial'), N('ShaderNodeMixShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeBsdfGlossy'), N('ShaderNodeFresnel')
    tr.inputs[0].default_value = (*tint, 1)
    gl.inputs['Roughness'].default_value = .02
    ge, io = N('ShaderNodeNewGeometry'), N('ShaderNodeMapRange')            # 유리는 두 면입니다. 나갈 때 굴절률을 뒤집지 않으면 그 너머가 까매집니다
    io.inputs['To Min'].default_value, io.inputs['To Max'].default_value = 1.5, 1 / 1.5
    L(ge.outputs['Backfacing'], io.inputs['Value']); L(io.outputs['Result'], fr.inputs['IOR'])
    L(fr.outputs[0], mix.inputs[0]); L(tr.outputs[0], mix.inputs[1]); L(gl.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m


def steel(name):
    """결이 있는 강철. 창 둘레의 검은 띠와 판 사이의 가는 틈을, 열차의 높이와 길이로 가려 칠합니다"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out, b, co, sep = N('ShaderNodeOutputMaterial'), N('ShaderNodeBsdfPrincipled'), N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ')
    L(b.outputs[0], out.inputs[0]); L(co.outputs['Object'], sep.inputs[0])

    def op(kind, *a):
        n = N('ShaderNodeMath')
        n.operation = kind
        for i, v in enumerate(a):
            if hasattr(v, 'node'): L(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    x, y, z = sep.outputs
    ay, ax = op('ABSOLUTE', y), op('ABSOLUTE', x)
    band = op('MULTIPLY', op('MULTIPLY', op('GREATER_THAN', z, 1.80), op('LESS_THAN', z, 2.94)), op('MULTIPLY', op('GREATER_THAN', ax, 1.10), op('GREATER_THAN', ay, .56)))
    band = op('MAXIMUM', band, op('MULTIPLY', op('GREATER_THAN', ay, 12.05), op('GREATER_THAN', z, 1.42)))
    seam = None
    for s in (1.90, 4.48, 6.48, 8.47, 11.55):
        q = op('LESS_THAN', op('ABSOLUTE', op('SUBTRACT', ay, s)), .003)
        seam = q if seam is None else op('MAXIMUM', seam, q)
    seam = op('MULTIPLY', seam, op('LESS_THAN', z, 1.80))
    mp, no = N('ShaderNodeMapping'), N('ShaderNodeTexNoise')
    mp.inputs['Scale'].default_value = (1, .35, 260)
    no.inputs['Scale'].default_value, no.inputs['Detail'].default_value = 1., 3.
    L(co.outputs['Object'], mp.inputs[0]); L(mp.outputs[0], no.inputs['Vector'])
    rough = op('ADD', op('MULTIPLY', no.outputs[0], .16), .22)
    a, c = N('ShaderNodeMix'), N('ShaderNodeMix')
    a.data_type = c.data_type = 'RGBA'
    L(band, a.inputs['Factor']); a.inputs[6].default_value = (.60, .61, .63, 1); a.inputs[7].default_value = (.006, .006, .007, 1)
    L(seam, c.inputs['Factor']); L(a.outputs[2], c.inputs[6]); c.inputs[7].default_value = (.02, .02, .02, 1)
    L(c.outputs[2], b.inputs['Base Color'])
    L(op('SUBTRACT', 1., op('MAXIMUM', band, seam)), b.inputs['Metallic'])
    L(op('ADD', op('MULTIPLY', rough, op('SUBTRACT', 1., band)), op('MULTIPLY', band, .08)), b.inputs['Roughness'])
    return m


def materials():
    return {
        'steel': steel('t.steel'), 'roof': principled('t.roof', (.35, .36, .37), .2, .45), 'skirt': principled('t.skirt', (.045, .047, .05), .3, .5),
        'door': principled('t.door', (.66, .67, .68), 1., .30), 'mask': principled('t.mask', (.012, .012, .014), 0., .18, coat=1.), 'rubber': principled('t.rubber', (.012, .012, .012), 0., .7),
        'under': principled('t.under', (.03, .03, .032), .4, .6), 'wheel': principled('t.wheel', (.25, .24, .23), 1., .35),
        'glass': glass('t.glass', (.86, .88, .88)), 'shield': glass('t.shield', (.5, .54, .55)),
        'wall': principled('t.wall', (.70, .70, .68), 0., .38), 'ceiling': principled('t.ceiling', (.82, .82, .80), 0., .45), 'floor': principled('t.floor', (.10, .105, .115), 0., .42),
        'seat': principled('t.seat', (.03, .075, .15), 0., .75), 'pole': principled('t.pole', (.75, .75, .76), 1., .2), 'cab': principled('t.cab', (.05, .05, .055), 0., .5),
        'light': principled('t.light', (1, 1, 1), emit=(1., .90, .76), power=7.), 'head': principled('t.head', (1, 1, 1), emit=(1., .93, .80), power=1e-4),
        'tail': principled('t.tail', (.3, .01, .01), emit=(1., .04, .02), power=1e-4), 'sign': principled('t.sign', (.01, .01, .01), emit=(1., .55, .12), power=1e-4), 'bellows': principled('t.bellows', (.02, .02, .022), 0., .8),
    }


def meshes(slide=0.0):
    """반쪽 하나와 그 거울상. slide는 문이 열린 정도입니다 (0 닫힘, 1 열림)"""
    d = pickle.load(open(BASE + '/train/half.pkl', 'rb'))
    M = materials()
    out = []
    for flip in (1, -1):
        P = d['p'].copy()
        way = np.zeros(len(P))
        for f, w in zip(d['f'], d['w']):
            if w: way[f] = -1 if w == 1 else 1
        P[:, 1] = (P[:, 1] + way * slide * .60) * flip
        me = bpy.data.meshes.new('half%+d' % flip)
        me.from_pydata(P.tolist(), [], [f if flip > 0 else f[::-1] for f in d['f']])
        for k in CLASS: me.materials.append(M[k])
        me.polygons.foreach_set('material_index', d['c'].tolist())
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        g = [int(v) for v in d['g']]
        for f in bm.faces: f.smooth = g[f.index] != 0
        for e in bm.edges:
            lf = e.link_faces
            e.smooth = len(lf) == 2 and bool(g[lf[0].index] & g[lf[1].index])
        bm.to_mesh(me)
        bm.free()
        out.append(me)
    return out


def place(sc, y_joint, halves, track, walk, unit, rail, units=1, tag='train'):
    """선로에 열차를 놓습니다. y_joint는 첫 이음매가 서는 자리이고, 나머지는 +y로 이어집니다"""
    k = SCALE / unit
    obs = []
    for u in range(units):
        yj = walk(y_joint, u * 2 * HALF * k)
        for me, s in zip(halves, (1, -1)):
            yb = walk(yj, -s * 9.5 * k)
            a, b = Vector((track(yj)[0], yj, 0)), Vector((track(yb)[0], yb, 0))
            t = (a - b).normalized() * s                                # 차의 +y
            R = Matrix(((t.y, t.x, 0), (-t.x, t.y, 0), (0, 0, 1)))
            o = bpy.data.objects.new('%s.%d.%d' % (tag, u, s), me)
            sc.collection.objects.link(o)
            o.matrix_world = Matrix.Translation((a.x, a.y, rail)) @ R.to_4x4() @ Matrix.Scale(k, 4)
            obs.append(o)
    return obs
