# the game's characters, posed by the game (tools/test/posedump-page.js), as Blender meshes with film materials
import bpy, json, struct, base64, os, tempfile, numpy as np
from mathutils import Vector
D = bpy.data
def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); base = 4 + n
    g = lambda o, t: np.frombuffer(b, t, o[1], base + o[0]); return h, [dict(m, P=g(m['pos'], '<f4').reshape(-1, 3), U=g(m['uv'], '<f4').reshape(-1, 2), I=g(m['ix'], '<u4').reshape(-1, 3)) for m in h['meshes']]
def image(h, k, col=True):
    p = f'{tempfile.gettempdir()}/cast_{k}.png'
    if not os.path.exists(p): open(p, 'wb').write(base64.b64decode(h['pics'][k]))
    i = D.images.load(p, check_existing=True); i.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; return i
def add(path, at=(0, 0, 0), yaw=0, film=None, sub=1, name='c'): # at: (x, y, floor) in Blender's axes; three.js (x, y, z) = (x, -z, y)
    h, M = load(path); out = []; e = D.objects.new(name, None); bpy.context.collection.objects.link(e)
    for k, m in enumerate(M):
        P = np.stack([m['P'][:, 0], -m['P'][:, 2], m['P'][:, 1]], 1); me = D.meshes.new(m['n'] or 'm'); me.from_pydata(P.tolist(), [], m['I'].tolist()); uv = me.uv_layers.new(name='UV'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); U = m['U'][li].copy(); U[:, 1] = U[:, 1] if m['flip'] else 1 - U[:, 1]; uv.data.foreach_set('uv', U.ravel())
        import bmesh; bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
        o = D.objects.new(me.name, me); bpy.context.collection.objects.link(o); o.parent = e; me.materials.append((film or plainmat)(h, m)); o['mat'] = m['mat'] or ''
        if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
        out.append(o)
    e.location = at; e.rotation_euler = (0, 0, yaw); return e, out
def plainmat(h, m):
    t = D.materials.new(m['mat'] or 'x'); t.use_nodes = True; n, l = t.node_tree.nodes, t.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .6; b.inputs['Base Color'].default_value = (*m['col'], 1)
    if m['map']: x = n.new('ShaderNodeTexImage'); x.image = image(h, m['map']); l.new(x.outputs[0], b.inputs['Base Color']); (m['aT'] or m['tr']) and l.new(x.outputs[1], b.inputs['Alpha'])
    return t
