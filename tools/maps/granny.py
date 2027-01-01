# 2.0: Granny's House rebuilt on its own shape (so stairs, collision and bots stay true): every wall, floor, roof and beam gets a scanned surface, cut
# from the old model by which part of its picture sheet a triangle used; then Cycles bakes the light of the night into it.
#   PH=<scans> python3 granny.py <workdir> geo            -> geo.npz (surfaces, both uv sets)
#   PH=<scans> python3 granny.py <workdir> bake 2048 64   -> lm_base.npy (sky, windows, lamps, the moon's bounce), lm_moon.npy (the moon itself)
#   PH=<scans> python3 granny.py <workdir> pack           -> public/models/granny_house.bin
import sys, os, json, struct, io, math
import numpy as np
from PIL import Image, ImageFilter
PH, W, MODE = os.environ['PH'], sys.argv[1], sys.argv[2]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); SRC = ROOT + '/public/models/granny_map.glb'; os.makedirs(W, exist_ok=True)
# surface: scan, metres per tile, tint, saturation, value, roughness, overlay (damask colour)
SURF = {
 'siding': ('blue_painted_planks', 1.9, (1.02, 1.0, .96), .28, .92, .85, None), 'beam': ('dark_wooden_planks', 2.0, (.96, .88, .8), .7, .95, .85, None), 'wbrick': ('whitewashed_brick', 2.2, (.86, .84, .8), .6, .72, .9, None),
 'paperA': ('decrepit_wallpaper', 2.4, (.62, .74, .68), .8, 1.0, .85, (.40, .46, .44)), 'paperB': ('decrepit_wallpaper', 2.4, (.90, .80, .60), .8, 1.08, .85, (.52, .46, .40)), 'paperC': ('decrepit_wallpaper', 2.4, (.78, .70, .58), .8, .95, .85, (.46, .42, .38)), 'paperD': ('decrepit_wallpaper', 2.4, (.62, .70, .84), .8, 1.0, .85, (.45, .46, .52)),
 'pale': ('wood_peeling_paint_weathered', 0.9, (1.25, 1.18, 1.08), .25, .95, .8, None), 'bluewall': ('worn_plaster_wall', 2.8, (.72, .82, .96), .55, 1.0, .9, None), 'stone': ('old_stone_wall', 2.4, (.8, .8, .8), .5, .68, .92, None),
 'parquet': ('old_wooden_floor_02', 2.2, (.92, .82, .74), .6, .95, .45, None), 'ceil': ('worn_plaster_wall', 3.2, (1.0, .96, .9), .5, .9, .95, None), 'tiles': ('large_floor_tiles_02', 1.8, (.92, .92, .9), .5, .85, .45, None), 'boards': ('weathered_planks', 1.8, (1.25, 1.15, 1.05), .6, 1.0, .85, None),
 'slate': ('roof_slates_02', 2.6, (.56, .6, .68), .35, .62, .8, None), 'brick': ('brick_wall_006', 2.4, (.66, .56, .52), .55, .6, .92, None), 'yard': ('red_brick_plaster_patch_02', 2.6, (.68, .6, .56), .5, .62, .92, None), 'rust': ('rusty_metal_02', 1.2, (.5, .42, .36), .6, .6, .6, None),
}
# picture-sheet regions -> surface: (u0, u1, v0, v1)
R_ = {
 'PL1Walls_Old': [(.385, 1, .5, 1, 'siding'), (.49, 1, 0, .5, 'paperA'), (0, .49, .145, .5, 'wbrick'), (0, .385, .5, .615, 'pale'), (0, .49, 0, .145, 'beam'), (0, .385, .615, 1, 'paperC')],
 'PL2Walls_Old': [(.385, 1, .5, 1, 'siding'), (.49, 1, 0, .5, 'paperB'), (0, .385, .615, 1, 'paperD'), (0, .49, 0, .145, 'beam'), (0, .245, .145, .5, 'paperC'), (.245, .49, .145, .5, 'ceil'), (0, .385, .5, .615, 'pale')],
 'PL3Walls_Old': [(.385, 1, .5, 1, 'siding'), (.49, 1, 0, .5, 'bluewall'), (0, .385, .615, 1, 'stone'), (0, .49, 0, .145, 'beam'), (.245, .49, .145, .5, 'ceil'), (0, .245, .145, .5, 'beam'), (0, .385, .5, .615, 'pale')],
 'Floors_Old': [(0, .525, .465, 1, 'parquet'), (.525, 1, 0, .5, 'ceil'), (.525, 1, .5, 1, 'tiles'), (0, .525, 0, .465, 'beam')],
 'Tak_Torn_Old': [(0, .62, 0, .5, 'siding'), (.62, .875, 0, .5, 'boards'), (.875, 1, 0, .5, 'pale'), (0, .5, .5, 1, 'slate'), (.5, 1, .5, 1, 'boards')],
 'Veranda_Old': [(0, .5, 0, .25, 'beam'), (.5, 1, 0, .5, 'ceil'), (0, .5, .25, .5, 'boards'), (0, .25, .5, .75, 'beam'), (.25, .62, .5, .75, 'stone'), (.62, .9, .5, .75, 'stone'), (0, .25, .75, 1, 'slate'), (.25, .5, .75, 1, 'pale'), (.5, .76, .75, 1, 'parquet')],
 'Kitchen': [(0, .26, .49, 1, 'boards'), (0, 1, 0, 1, '*Kitchen')],
 'Skorsten': [(0, 1, 0, 1, 'brick')], 'PlankaWalk': [(0, 1, 0, 1, 'beam')], 'PlankaWalk_NoLightmap': [(0, 1, 0, 1, 'beam')], 'WoodPlanksFloors0029_18_S': [(0, 1, 0, 1, 'beam')],
 'Window_Stupranna': [(.40, .79, .245, .39, 'pale'), (.40, .79, 0, .245, 'beam'), (.79, 1, 0, 1, 'rust'), (0, .79, .255, 1, '*glass')],
 'Gate_Bro': [(0, .46, 0, .46, 'rust'), (.46, 1, 0, .46, 'boards'), (0, 1, .46, 1, 'yard')], 'Gate_Bro_1': [(0, .46, 0, .46, 'rust'), (.46, 1, 0, .46, 'boards'), (0, 1, .46, 1, 'yard')],
 'Ground_Mur': [(0, 1, 0, 1, None)],
}
DROP = {'Trees', 'TexturesCom_MetalBare0095_S', 'CamPicGateClosed', 'TexturesCom_MetalBare0154_2_S'}
DULL = {'Mattor': (.62, .7), 'Kitchen': (.55, 1.9), 'Furniture1': (.6, .6), 'TV_room': (.6, .6), 'Old_Car': (.7, .85), 'Drawer': (.6, .62), 'GrannyFurnitures': (.6, .62), 'Hurts': (.55, .55), 'Generator': (.55, .6)}
def glb():
    b = open(SRC, 'rb').read(); l = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + l]); bo = 28 + l
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
        if not v['byteLength']: return None
        t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]; return np.frombuffer(b, t, a['count'] * n, bo + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    for n in j['nodes']:
        p = j['meshes'][n['mesh']]['primitives'][0]; I = acc(p['indices'])
        if I is None or n['name'] in DROP: continue
        m = j['materials'][p['material']]
        if 'baseColorTexture' not in m.get('pbrMetallicRoughness', {}): print('no picture', n['name']); continue
        t = j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]; im = j['images'][t['source']]; v = j['bufferViews'][im['bufferView']]
        yield n['name'], I.reshape(-1, 3), acc(p['attributes']['POSITION']), acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']), b[bo + v['byteOffset']:bo + v['byteOffset'] + v['byteLength']]
if MODE == 'geo':
    out = {}; pics = {}
    for name, I, P, N, UV, pic in glb():
        T, Q, S = P[I], UV[I], N[I]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(fn, axis=1); ok = ln > 1e-7; T, Q, S, fn, ln = T[ok], Q[ok], S[ok], fn[ok], ln[ok]; fn = fn / ln[:, None]; c = Q.mean(1) ; c = np.where((c < 0) | (c > 1), c - np.floor(c), c); left = np.ones(len(T), bool)
        for u0, u1, v0, v1, key in R_.get(name, [(-9, 9, -9, 9, '*' + name)]):
            m = left & (c[:, 0] >= u0) & (c[:, 0] <= u1) & (c[:, 1] >= v0) & (c[:, 1] <= v1); left &= ~m
            if key is None or not m.any(): continue
            t, q, s, f = T[m], Q[m], S[m], fn[m]
            if key[0] != '*': # laid in metres along the surface itself: across the wall, and up it (or up the slope of a roof)
                flat = np.abs(f[:, 1]) > .96; ud = np.stack([f[:, 2], 0 * f[:, 0], -f[:, 0]], 1); L = np.linalg.norm(ud, axis=1); ud[L > 1e-6] /= L[L > 1e-6, None]; ud[flat] = (1, 0, 0); big = np.argmax(np.abs(ud[:, [0, 2]]), 1); sg = np.sign(np.where(big == 0, ud[:, 0], ud[:, 2])); sg[sg == 0] = 1; ud *= sg[:, None]; vd = np.cross(f, ud); vd *= np.sign(np.where(flat, vd[:, 2], vd[:, 1]) + 1e-9)[:, None]; k = SURF[key][1]; q = np.stack([(t * ud[:, None]).sum(2), (t * vd[:, None]).sum(2)], 2) / k
            out.setdefault(key, []).append((t, s, q)); 
            if key[0] == '*' and key not in pics: pics[key] = pic
        if left.any() and name in R_: print('left over', name, int(left.sum()))
    # the old model is open between its storeys: a belt of boards closes it
    RING = [(-12.0, -2.8), (-12.0, -10.4), (-10.5, -10.4), (-10.5, -11.7), (-1.9, -11.7), (-1.9, -10.4), (13.7, -10.4), (13.7, -2.8), (5.5, -2.8), (5.5, 2.6), (-1.9, 2.6), (-1.9, 16.4), (-10.5, 16.4), (-10.5, -2.8)]
    BAYS = [(-12.0, None, -8.5, -4.7), (13.7, None, -8.1, -5.0), (None, -11.7, -8.3, -4.0), (None, 16.4, -8.1, -4.5)]
    for y0, y1 in ((3.85, 5.25), (9.42, 9.86)):
        for (xa, za), (xb, zb) in zip(RING, RING[1:] + RING[:1]):
            along = 0 if abs(xb - xa) > abs(zb - za) else 1; a, b = ((xa, xb) if along == 0 else (za, zb)); cuts = [(min(a, b), max(a, b))]
            for bx, bz, u, v in BAYS:
                if (along == 1 and bx == xa) or (along == 0 and bz == za): cuts = [c for p, q in cuts for c in ((p, max(p, min(q, u))), (min(q, max(p, v)), q)) if c[1] - c[0] > .05]
            for p0, p1 in cuts:
                A, B = ((p0, za), (p1, za)) if along == 0 else ((xa, p0), (xa, p1)); q = np.array([(A[0], y0, A[1]), (B[0], y0, B[1]), (B[0], y1, B[1]), (A[0], y1, A[1])], float); nn = np.array([0, 0, 1.] if along == 0 else [1., 0, 0]); uv = np.array([(p0, y0), (p1, y0), (p1, y1), (p0, y1)]) / SURF['beam'][1]; t = [[0, 1, 2], [0, 2, 3]]; sg = 1
                ctr = np.array([(A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2]); e = ctr + nn * .4; inn = any(a0 < e[0] < b0 and c0 < e[2] < d0 for a0, b0, c0, d0 in ((-12, -1.9, -11.7, -2.8), (-10.5, -1.9, -2.9, 16.4), (-2, 5.5, -10.4, 2.6), (5.4, 13.7, -10.4, -2.8)))
                if inn: nn = -nn
                g = q[t]; f = np.cross(g[0, 1] - g[0, 0], g[0, 2] - g[0, 0]); g = g if f @ nn > 0 else g[:, ::-1]; u2 = uv[t] if f @ nn > 0 else uv[t][:, ::-1]; out['beam'].append((g, np.broadcast_to(nn, (2, 3, 3)).copy(), u2))
    D = {}
    for k, l in out.items(): D['p_' + k] = np.concatenate([a[0] for a in l]).astype(np.float32); D['n_' + k] = np.concatenate([a[1] for a in l]).astype(np.float32); D['u_' + k] = np.concatenate([a[2] for a in l]).astype(np.float32); print(k, len(D['p_' + k]), 'tris')
    for k, b in pics.items(): D['i_' + k] = np.frombuffer(b, np.uint8)
    # the light's own layout: everything unwrapped together onto one sheet
    import bpy; bpy.ops.wm.read_factory_settings(use_empty=True); obs = []
    for k in [k[2:] for k in D if k.startswith('p_') and k != 'p_*Trees']:
        p = D['p_' + k].reshape(-1, 3); me = bpy.data.meshes.new(k); me.from_pydata(np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1).tolist(), [], np.arange(len(p)).reshape(-1, 3).tolist()); me.uv_layers.new(name='L'); o = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(o); obs.append(o); o.select_set(True)
        # triangles that share an edge are one piece of wall
        import bmesh; bm = bmesh.new(); bm.from_mesh(me); idl = bm.faces.layers.int.new('id'); [f.__setitem__(idl, i) for i, f in enumerate(bm.faces)]; bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(me); bm.free(); print(k, len(p) // 3, '->', len(me.polygons), flush=True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0008, area_weight=0, correct_aspect=True, scale_to_bounds=False, margin_method='FRACTION'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', scale=True, margin_method='FRACTION', margin=.0007, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    used = 0
    for o in obs:
        me = o.data; n = len(D['p_' + o.name]); uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers['L'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2); ids = np.zeros(len(me.polygons), np.int32); me.attributes['id'].data.foreach_get('value', ids); vi = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi].reshape(-1, 3, 3); src = D['p_' + o.name][ids]; src = np.stack([src[..., 0], -src[..., 2], src[..., 1]], 2)
        # (the corners may come back turned round: put each light corner with the point it belongs to)
        d = np.linalg.norm(src[:, :, None] - co[:, None], axis=3); pick = d.argmin(2); L = np.zeros((n, 3, 2), np.float32); L[ids] = np.take_along_axis(uv, pick[..., None], 1); D['l_' + o.name] = L; keep = np.zeros(n, bool); keep[ids] = True
        for x in 'pnul': D[x + '_' + o.name] = D[x + '_' + o.name][keep]
        e = L[keep]; used += np.abs((e[:, 1, 0] - e[:, 0, 0]) * (e[:, 2, 1] - e[:, 0, 1]) - (e[:, 2, 0] - e[:, 0, 0]) * (e[:, 1, 1] - e[:, 0, 1])).sum() / 2
    np.savez(W + '/geo.npz', **D); print('sheet used %.0f%%' % (used * 100))

def albedo(key):
    if key in SURF: t, _, tint, sat, val, _, _ = SURF[key]; a = np.asarray(Image.open(f'{PH}/t/{t}/diff.jpg').convert('RGB').resize((8, 8), Image.BOX), float).mean((0, 1)) / 255; a = a ** 2.2; g = a.mean(); a = (g + (a - g) * sat) * val * np.array(tint); return tuple(np.clip(a, .01, .8))
    return (.16, .13, .11)
# where something burns in the house (x, height, z, strength, colour): few, low and warm, so that there are dark rooms between them
WARM, EMBER = (1, .50, .20), (1, .33, .09)
LAMPS = [(-7.6, 2.55, -5.6, 30, WARM), (-4.4, 2.5, -7.0, 10, WARM), (1.6, 2.55, -.6, 26, WARM), (-6.2, 1.2, 14.6, 16, WARM), (11.6, 1.3, -9.2, 18, WARM), (-7.4, 5.35, 3.4, 30, WARM), (-6.1, 4.75, 11.9, 34, EMBER), (8.9, 4.75, -7.1, 30, EMBER), (2.2, 6.3, -.4, 14, WARM), (-7.4, 9.4, -6.6, 12, WARM), (-5.0, 9.3, 12.2, 20, WARM), (2.4, 9.6, -7.6, 10, WARM), (10.6, 9.5, -7.0, 9, WARM), (2.0, 15.2, -1.0, 14, WARM), (-15.4, 2.0, -17.6, 16, WARM), (3.0, 2.6, 4.6, 14, WARM)]
MOON, MOONC = (56, 32, 24), (.52, .69, 1.0)
if MODE == 'bake':
    import bpy; RES, SPP = int(sys.argv[3]), int(sys.argv[4]); D = np.load(W + '/geo.npz'); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; im = bpy.data.images.new('LM', RES, RES, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Linear Rec.709'
    def mat(name, c, emit=None):
        m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
        if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
        t = n.new('ShaderNodeTexImage'); t.image = im; n.active = t; return m
    P, L, MI, M = [], [], [], []
    for k in [k[2:] for k in D.files if k.startswith('p_') and k != 'p_*Trees']:
        p = D['p_' + k]; P.append(np.stack([p[..., 0], -p[..., 2], p[..., 1]], 2)); L.append(D['l_' + k]); MI.append(np.full(len(p), len(M))); M.append(mat(k, albedo(k), ((.42, .60, 1.0), .35) if k in ('*glass', '*TornWindows') else None))
    P, L, MI = np.concatenate(P), np.concatenate(L), np.concatenate(MI); me = bpy.data.meshes.new('house'); me.from_pydata(P.reshape(-1, 3).tolist(), [], np.arange(len(P) * 3).reshape(-1, 3).tolist()); me.uv_layers.new(name='L').data.foreach_set('uv', L.reshape(-1).astype(np.float32)); [me.materials.append(m) for m in M]; me.polygons.foreach_set('material_index', MI.astype(np.int32)); o = bpy.data.objects.new('house', me); bpy.context.collection.objects.link(o)
    # the yard's wall (drawn by yard.js) keeps the low moon off the ground floor
    YW = [(-30.2, -21.4), (-21.1, -30), (23.9, -29.8), (30.7, -23), (30.7, 20.4), (20.3, 30.5), (-21.2, 30.4), (-30.2, 21.4)]; wv, wf = [], []
    for (ax, az), (bx, bz) in zip(YW, YW[1:] + YW[:1]): i = len(wv); wv += [(ax, -az, 0), (bx, -bz, 0), (bx, -bz, 3), (ax, -az, 3)]; wf.append((i, i + 1, i + 2, i + 3))
    wm = bpy.data.meshes.new('yw'); wm.from_pydata(wv, [], wf); wm.materials.append(mat('yw', (.12, .09, .08))); bpy.context.collection.objects.link(bpy.data.objects.new('yw', wm))
    bpy.ops.mesh.primitive_plane_add(size=90, location=(0, 0, -.03)); g = bpy.context.object; g.data.materials.append(mat('g', (.07, .062, .05)))
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.20, .31, .56, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .17
    lamps = []
    from mathutils.bvhtree import BVHTree; bv = BVHTree.FromPolygons([tuple(v) for v in P.reshape(-1, 3)], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(P))])
    for i, (x, y, z, e, c) in enumerate(LAMPS): # (a lamp buried in a cupboard lights nothing: move it to the nearest free air)
        best = None
        for r in (0, .4, .8, 1.2, 1.6):
            for a in range(1 if r == 0 else 10):
                for dy in (0, .4, -.4):
                    q = (x + math.cos(a * .628) * r, y + dy, z + math.sin(a * .628) * r); h = bv.find_nearest((q[0], -q[2], q[1])); 
                    if h[3] is None: continue
                    free = h[3]; sees = sum(1 for k in range(12) if (bv.ray_cast((q[0], -q[2], q[1]), (math.cos(k * .5236), math.sin(k * .5236), 0))[3] or 9) > 1.6)
                    if free > .28 and (best is None or sees > best[0]): best = (sees, q)
            if best and best[0] >= 8: break
        if best and best[1] != (x, y, z): print('lamp', i, (x, y, z), '->', [round(v, 2) for v in best[1]], best[0]); LAMPS[i] = (*best[1], e, c)
    for x, y, z, e, c in LAMPS: l = bpy.data.lights.new('l', 'POINT'); l.energy = e * 9; l.color = c; l.shadow_soft_size = .08; q = bpy.data.objects.new('l', l); q.location = (x, -z, y); bpy.context.collection.objects.link(q); lamps.append(q)
    from mathutils import Vector # the night comes in through every window: a soft light just inside each pane, facing into the room
    IN = [(-12, -2, -11.8, -3.3), (-10.6, -2, -3.3, 16), (-2, 5.3, -10.4, 2.3), (5.3, 13.5, -10.4, -3.2)]; inside = lambda x, z: any(a < x < b and c < z < d for a, b, c, d in IN)
    p = D['p_*glass']; c = p.mean(1); fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); fn /= np.linalg.norm(fn, axis=1)[:, None] + 1e-9; done = []
    for a, f in zip(c, fn):
        if abs(f[1]) > .5 or any(np.linalg.norm((a - q) * [1, .8, 1]) < 1.15 for q in done): continue
        done.append(a); d = None
        for sg in (1, -1):
            if inside(a[0] + f[0] * sg * 1.1, a[2] + f[2] * sg * 1.1) and not (inside(a[0] - f[0] * sg * .9, a[2] - f[2] * sg * .9) and inside(a[0] + f[0] * sg * .9, a[2] + f[2] * sg * .9) is False): d = f * sg; break
        if d is None: continue
        l = bpy.data.lights.new('w', 'AREA'); l.energy = 26; l.color = (.40, .60, 1.0); l.size = .8; q = bpy.data.objects.new('w', l); e = a + d * .28; q.location = (e[0], -e[2], e[1]); q.rotation_euler = Vector((d[0], -d[2], d[1] - .35)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(q); lamps.append(q)
    print('windows lit', len(lamps) - len(LAMPS)); l = bpy.data.lights.new('moon', 'SUN'); l.energy = 2.4; l.color = MOONC; l.angle = .012; sun = bpy.data.objects.new('moon', l); sun.rotation_euler = Vector((-MOON[0], MOON[2], -MOON[1])).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(sun)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; sc.cycles.samples = SPP; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.sample_clamp_indirect = 6; sc.render.bake.margin = max(3, RES // 512); sc.render.bake.margin_type = 'EXTEND'; sc.cycles.use_denoising = False
    def bake(flt): bpy.ops.object.bake(type='DIFFUSE', pass_filter=flt, use_clear=True); a = np.empty(RES * RES * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(RES, RES, 4)[..., :3].copy()
    sun.hide_render = True; A = bake({'DIRECT', 'INDIRECT'}); print('base', A.mean(), flush=True); sun.hide_render = False; bg = w.node_tree.nodes['Background'].inputs[1]; bg.default_value = 0
    for q in lamps: q.hide_render = True
    for m in M: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0
    B = bake({'INDIRECT'}); C = bake({'DIRECT'}); print('moon', B.mean(), C.mean()); np.save(W + '/lm_base.npy', (A + B).astype(np.float16)); np.save(W + '/lm_moon.npy', C.astype(np.float16))
def webp(im, q): b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=5); return b.getvalue()
def surface(key, size=1024):
    t, _, tint, sat, val, _, dam = SURF[key]; a = np.asarray(Image.open(f'{PH}/t/{t}/diff.jpg').convert('RGB').resize((size, size), Image.LANCZOS), float) / 255
    g = a.mean(2, keepdims=True); a = (g + (a - g) * sat) * val * np.array(tint)
    if dam: # the paper's pattern, worn off in patches
        d = np.asarray(Image.open(PH + '/damask.png').convert('L').resize((size // 4, size // 4), Image.LANCZOS), float) / 255; d = np.tile(d, (4, 4)); rng = np.random.default_rng(len(key) + ord(key[-1])); n = sum(np.asarray(Image.fromarray((rng.random((k, k)) * 255).astype('uint8')).resize((size, size), Image.BICUBIC), float) / 255 * w for k, w in ((5, .5), (13, .3), (37, .2))); k = np.clip((n - .36) * 5, 0, 1) * d; a = a * (1 - k[..., None] * (1 - np.array(dam) * 1.25))
    # old: darker where it is low, a little uneven all over
    rng = np.random.default_rng(3); n = sum(np.asarray(Image.fromarray((rng.random((k, k)) * 255).astype('uint8')).resize((size, size), Image.BICUBIC), float) / 255 * w for k, w in ((4, .6), (11, .4))); n = (n + np.roll(n, size // 2, 0) + np.roll(n, size // 2, 1)) / 3; a *= (.80 + .34 * n)[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8'))
if MODE == 'pack':
    D = np.load(W + '/geo.npz'); head, blob = {'parts': [], 'img': {}}, bytearray()
    # furniture.js stands scanned pieces where the old ones were; the stone fireplaces and the shelf irons get a proper surface
    import furnish; D = {k: D[k] for k in D.files}
    for g in furnish.GONE:
        k = g[0]; m = ~furnish.hit(D['p_' + k].mean(1), 0, g)
        for q in 'pnul': D[q + '_' + k] = D[q + '_' + k][m]
    for k, x, z, hx, hz, to in furnish.RESURF:
        c = D['p_' + k].mean(1); nn = np.cross(D['p_' + k][:, 1] - D['p_' + k][:, 0], D['p_' + k][:, 2] - D['p_' + k][:, 0]); ln = np.linalg.norm(D['p_' + k][:, [1, 2, 0]] - D['p_' + k], axis=2).max(1); m = (abs(c[:, 0] - x) < hx) & (abs(c[:, 2] - z) < hz) & ((to != 'rust') | (c[:, 1] > 1.2))
        if not m.any(): continue
        P, N = D['p_' + k][m], nn[m]; ax = abs(N).argmax(1); sc = SURF[to][1]; U = np.stack([np.where((ax == 0)[:, None], P[..., 2], P[..., 0]), np.where((ax == 1)[:, None], P[..., 2], P[..., 1])], 2) / sc
        D['p_' + to], D['n_' + to], D['u_' + to], D['l_' + to] = [np.concatenate([D[q + '_' + to], v.astype(np.float32)]) for q, v in (('p', P), ('n', D['n_' + k][m]), ('u', U), ('l', D['l_' + k][m]))]
        for q in 'pnul': D[q + '_' + k] = D[q + '_' + k][~m]
    class _D(dict): files = property(lambda s: list(s))
    D = _D((k, v) for k, v in D.items() if not (k[:2] in ('p_', 'n_', 'u_', 'l_') and len(D['p_' + k[2:]]) == 0))
    def put(b): o = len(blob); blob.extend(b); blob.extend(b'\0' * (-len(blob) % 4)); return [o, len(b)]
    LM = 1.15
    def enc(a): m = a.max(2, keepdims=True) * LM + 1e-9; k = np.where(m > .55, .55 + .45 * (1 - np.exp(-(m - .55) / .45)), m) / m; return np.clip(a * LM * k, 0, 1) ** (1 / 2.2) * 255 # (bright spots roll off as a whole: channel by channel they turned green)
    def light(a, size):
        im = Image.fromarray(enc(a[::-1].astype(float)).astype('uint8')); return im if im.size[0] == size else im.resize((size, size), Image.LANCZOS)
    base, moon = np.load(W + '/lm_base.npy'), np.load(W + '/lm_moon.npy')
    for a in (base, moon): # the bake's grain: a small blur that stays inside each piece
        pass
    from scipy.ndimage import median_filter, gaussian_filter
    def calm(a): a = a.astype(float); m = (a.sum(2) > 1e-5).astype(float); b = np.stack([median_filter(a[..., i], 3) for i in range(3)], 2); w = gaussian_filter(m, 1.1) + 1e-6; return np.stack([gaussian_filter(b[..., i] * m, 1.1) / w for i in range(3)], 2)
    base = calm(base); head['lm'] = LM; head['img']['lm'] = put(webp(light(base, base.shape[0]), 84)); head['img']['lm2'] = put(webp(light(base + moon.astype(float), 2048 if base.shape[0] > 2048 else base.shape[0]), 84))
    lamps = np.array([l[:3] for l in LAMPS]); lo, hi = np.array([-46., -8, -46]), np.array([46., 28, 46]); head['lo'], head['hi'] = lo.tolist(), hi.tolist(); tris = 0
    def part(name, sel, k, **o):
        global tris
        p, n, u = (D[x + '_' + k][sel].reshape(-1, 3 if x != 'u' else 2) for x in 'pnu'); l = D['l_' + k][sel].reshape(-1, 2) if 'l_' + k in D.files else np.zeros((len(p), 2)); tris += len(p) // 3
        if k[0] == '*': u = u.copy()
        else: u = u.reshape(-1, 3, 2); u = u - np.floor(u.mean(1, keepdims=True)); u = u.reshape(-1, 2)
        us = max(1e-3, float(np.abs(u).max())); q = np.zeros(len(p), np.dtype([('p', '<u2', 4), ('n', 'i1', 4), ('u', '<i2', 2), ('l', '<u2', 2)])); q['p'][:, :3] = np.round((p - lo) / (hi - lo) * 65535); q['n'][:, :3] = np.round(np.clip(n, -1, 1) * 127); q['u'] = np.round(u / us * 32767); q['l'] = np.round(np.clip(l * [1, 1], 0, 1) * 65535)
        v, inv = np.unique(q, return_inverse=True); head['parts'].append({'n': name, 'v': put(v.tobytes()), 'i': put(inv.astype('<u4').tobytes()), 'c': len(v), 'us': us, **o})
    for k in [k[2:] for k in D.files if k.startswith('p_')]:
        al = np.ones(len(D['p_' + k]), bool)
        if k[0] != '*':
            head['img'][k] = put(webp(surface(k), 80)); im = Image.open(f'{PH}/t/{SURF[k][0]}/nor.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS); head['img'][k + '_n'] = put(webp(im, 82)); part(k, al, k, r=SURF[k][5]); continue
        n = k[1:]; im = Image.open(io.BytesIO(D['i_' + k].tobytes())); al4 = im.mode in ('RGBA', 'LA', 'P') and n in ('Trees', 'TornWindows', 'Mattor'); im = im.convert('RGBA' if al4 else 'RGB'); m = max(im.size); f = min(1, 768 / m); im = im.resize((max(4, int(im.size[0] * f)), max(4, int(im.size[1] * f))), Image.LANCZOS); sat, val = DULL.get(n, (.6, .55)); a = np.asarray(im, float); g = a[..., :3].mean(2, keepdims=True); a = a.copy(); a[..., :3] = (g + (a[..., :3] - g) * sat) * val; im = Image.fromarray(np.clip(a, 0, 255).astype('uint8')); head['img'][k] = put(webp(im, 82))
        if n == 'glass': c = D['p_' + k].mean(1); d = np.sqrt((((c[:, None] - lamps[None]) * [1, 1.6, 1]) ** 2).sum(2)).min(1); part('glassW', d < 5.2, k, im=k); part('glass', d >= 5.2, k, im=k)
        else: part(n, al, k, im=k, a=int(al4))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(ROOT + '/public/models/granny_house.bin', 'wb').write(struct.pack('<I', len(h)) + h + bytes(blob)); print(tris, 'tris', len(head['parts']), 'parts', round((len(blob)) / 1e6, 2), 'MB')
