# scanned props (Poly Haven, CC0) cut down for the game: PH=<dir> python3 tools/maps/props.py  ->  public/models/props.bin
import bpy, bmesh, os, io, json, struct, numpy as np
from PIL import Image
PH = os.environ['PH']; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/props.bin')
#       model                    triangles picture  colour (gain, saturation)
L = {'chest': ('treasure_chest', 3200, 512, .8, .6), 'generator': ('portable_generator', 4200, 768, .85, .55), 'lamp': ('street_lamp_01', 1700, 512, 1.5, .8), 'walllamp': ('street_lamp_02', 1300, 384, 1.5, .8), 'crate': ('old_military_crate', 1100, 512, 1.1, .75), 'crate2': ('wooden_crate_02', 700, 384, 1.1, .75), 'barrel': ('wine_barrel_01', 1100, 512, 1.1, .75), 'drum': ('barrel_03', 700, 384, 1.1, .7), 'tyre': ('old_tyre', 700, 256, 1.3, .6), 'boulder': ('namaqualand_boulder_02', 1000, 512, .8, .35), 'stump': ('tree_stump_01', 1300, 512, 1.05, .6), 'trunk': ('dead_tree_trunk', 1300, 512, 1.05, .5), 'statue': ('gothic_statue', 2600, 512, .62, .2), 'rocker': ('Rockingchair_01', 1100, 384, .8, .6), 'bucket': ('wooden_bucket_01', 500, 256, .9, .6), 'lantern': ('wooden_lantern_01', 900, 256, 1.2, .8)}
parts, blob, img = [], io.BytesIO(), {}
def put(b): o = blob.tell(); blob.write(b); blob.write(b'\0' * (-len(b) % 4)); return [o, len(b)]
for name, (src, tris, px, gain, sat) in L.items():
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{src}/{src}.gltf'); bpy.context.view_layer.update()
    obs = [o for o in bpy.data.objects if o.type == 'MESH']; total = sum(len(p.vertices) - 2 for o in obs for p in o.data.polygons); done = {}
    for o in obs:
        n = sum(len(p.vertices) - 2 for p in o.data.polygons); k = max(tris / total, min(1, 60 / n)); bpy.context.view_layer.objects.active = o
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(o.data); bm.free() # (glTF splits every seam: weld, or the thinning tears it open)
        if k < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = k; m.use_collapse_triangulate = True
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); M = o.matrix_world; R = M.to_3x3().inverted().transposed(); uv = e.uv_layers.active.data; cn = e.corner_normals; lid = 'lid' in o.name
        for t in e.loop_triangles:
            mat = o.material_slots[t.material_index].material.name if o.material_slots else ''; kind = 'glass' if 'glass' in mat else 'bulb' if 'bulb' in mat else 'lid' if lid else 'body'; A = done.setdefault(kind, [])
            for li, vi in zip(t.loops, t.vertices): p = M @ e.vertices[vi].co; q = (R @ cn[li].vector).normalized(); A.append((p.x, p.z, -p.y, q.x, q.z, -q.y, uv[li].uv[0], 1 - uv[li].uv[1]))
    for kind, A in done.items():
        V, I = np.unique(np.round(np.array(A, 'f4'), 4), axis=0, return_inverse=True); assert len(V) < 65535
        parts.append(dict(n=name, k=kind, c=len(V), t=len(I) // 3, lo=[round(float(v), 3) for v in V[:, :3].min(0)], hi=[round(float(v), 3) for v in V[:, :3].max(0)], v=put(V.astype('<f4').tobytes()), i=put(I.astype('<u2').tobytes()))); print(name, kind, len(V), len(I) // 3, parts[-1]['lo'], parts[-1]['hi'])
    T = f'{PH}/m/{src}/textures/{src}_'
    a = np.asarray(Image.open(T + 'diff_1k.jpg').convert('RGB').resize((px, px), Image.LANCZOS), float) / 255; g = a.mean(2, keepdims=True); a = np.clip((g + (a - g) * sat) * gain, 0, 1)
    if name in ('generator', 'drum', 'lamp', 'walllamp', 'chest'): # years outside: rust and dirt worked in, unevenly
        r = np.asarray(Image.open(f'{PH}/t/rusty_metal_02/diff.jpg').convert('RGB').resize((px, px), Image.LANCZOS), float) / 255; w = np.clip((r.mean(2, keepdims=True) - .18) * 2.4, .12, .8) * (.85 if name == 'generator' else .6); a = (a * (1 - w) + r * .8 * w) * (.55 + .6 * np.clip(g * 1.6, 0, 1))
    for suf, im, q in (('', Image.fromarray((a * 255).astype('uint8')), 80), ('_n', Image.open(T + 'nor_gl_1k.jpg').convert('RGB').resize((px, px), Image.LANCZOS), 82), ('_a', Image.open(T + 'arm_1k.jpg').convert('RGB').resize((px // 2, px // 2), Image.LANCZOS), 78)):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); img[name + suf] = put(b.getvalue())
h = json.dumps(dict(parts=parts, img=img), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + blob.getvalue()); print('props.bin %.2f MB' % (os.path.getsize(OUT) / 1e6))
