# the bare tree as a real thing for the yard: PH=.. python3 tree3d.py <out.npz> <triangles of trunk> <of branches>
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../rooms'))
from common import *
import numpy as np, bmesh
KEEP = float(sys.argv[4]) if len(sys.argv) > 4 else 3.2
S = reset(); D2 = bpy.data; n = 'jacaranda_tree'; bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{n}/{n}.gltf'); o = next(q for q in D2.objects if q.type == 'MESH'); bpy.context.view_layer.objects.active = o; o.select_set(True); R = {}
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
for q in [q for q in D2.objects if q.type == 'MESH']:
    k = q.material_slots[0].material.name.split('_')[-1]; print(k, len(q.data.polygons), flush=True)
    if k == 'leaves': continue
    bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    if k == 'branches': # thin twigs cost thousands of triangles each: keep the bigger limbs
        seen, kill = set(), []
        for v in bm.verts:
            if v in seen: continue
            st, comp = [v], []; seen.add(v)
            while st:
                a = st.pop(); comp.append(a)
                for e in a.link_edges:
                    b = e.other_vert(a)
                    if b not in seen: seen.add(b); st.append(b)
            lo = [min(c.co[i] for c in comp) for i in range(3)]; hi = [max(c.co[i] for c in comp) for i in range(3)]
            if max(hi[i] - lo[i] for i in range(3)) < KEEP: kill += comp
        bmesh.ops.delete(bm, geom=kill, context='VERTS')
    bm.to_mesh(q.data); bm.free(); T = int(sys.argv[2] if k == 'trunk' else sys.argv[3]); m = q.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, T / max(1, len(q.data.polygons))); m.use_collapse_triangulate = True
    e = q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); M = q.matrix_world; uv = e.uv_layers.active.data; cn = e.corner_normals; A = []
    for t in e.loop_triangles:
        for li, vi in zip(t.loops, t.vertices): p = M @ e.vertices[vi].co; c = M.to_3x3() @ cn[li].vector; A.append((p.x, p.z, -p.y, c.x, c.z, -c.y, uv[li].uv[0], 1 - uv[li].uv[1]))
    R[k] = np.array(A, 'f4'); print(' ->', len(A) // 3, R[k][:, :3].min(0), R[k][:, :3].max(0), flush=True)
np.savez(sys.argv[1], **R)
