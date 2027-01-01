# scanned props (Poly Haven, CC0) cut down for the game: PH=<dir> python3 tools/maps/props.py  ->  public/models/props.bin
import bpy, bmesh, os, io, json, struct, numpy as np
from PIL import Image
PH = os.environ['PH']; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/props.bin')
#       model                    triangles picture  colour (gain, saturation)
L = {'chest': ('treasure_chest', 3200, 512, .8, .6), 'generator': ('portable_generator', 4200, 768, .85, .55), 'lamp': ('street_lamp_01', 1700, 512, 1.5, .8), 'walllamp': ('street_lamp_02', 1300, 384, 1.5, .8), 'crate': ('old_military_crate', 1100, 512, 1.1, .75), 'crate2': ('wooden_crate_02', 700, 384, 1.1, .75), 'barrel': ('wine_barrel_01', 1100, 512, 1.1, .75), 'drum': ('barrel_03', 700, 384, 1.1, .7), 'tyre': ('old_tyre', 700, 256, 1.3, .6), 'boulder': ('namaqualand_boulder_02', 1000, 512, .8, .35), 'stump': ('tree_stump_01', 1300, 512, 1.05, .6), 'trunk': ('dead_tree_trunk', 1300, 512, 1.05, .5), 'rocker': ('Rockingchair_01', 1100, 384, .8, .6), 'bucket': ('wooden_bucket_01', 500, 256, .9, .6), 'bookshelf': ('wooden_bookshelf_worn', 1500, 512, .9, .7), 'console': ('ClassicConsole_01', 1100, 512, .9, .7), 'oillamp': ('vintage_oil_lamp', 1000, 256, .9, .7), 'gclock': ('vintage_grandfather_clock_01', 1700, 512, .9, .7), 'sofa': ('sofa_02', 1300, 512, .7, .55), 'sidetable': ('side_table_tall_01', 600, 256, .9, .7), 'gtable': ('gothic_coffee_table', 1300, 384, .9, .7), 'tv': ('Television_01', 900, 512, .9, .8), 'table': ('wooden_table_02', 196, 512, .85, .7), 'chair': ('dining_chair_02', 800, 384, .85, .7), 'armchair': ('ArmChair_01', 1400, 512, .46, .8), 'daybed': ('vintage_day_bed', 1300, 512, .7, .55), 'cabinet': ('painted_wooden_cabinet', 900, 512, .75, .6), 'commode': ('GothicCommode_01', 1000, 512, .9, .7), 'gbed': ('GothicBed_01', 2200, 512, .75, .6), 'wardrobe': ('GothicCabinet_01', 1500, 512, .9, .7), 'pot': ('brass_pot_01', 500, 256, .7, .7), 'candle': ('wooden_candlestick', 400, 256, .9, .7), 'wheelchair': ('wheelchair_01', 2400, 512, .8, .6), 'bat': ('baseball_bat', 900, 512, .95, .9), 'torch': ('vintage_flashlight', 900, 256, .9, .8), 'bulb': ('lightbulb_01', 1500, 256, 1, 1),
 'lantern': ('wooden_lantern_01', 900, 256, 1.2, .8)}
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
            mat = o.material_slots[t.material_index].material.name if o.material_slots else ''; kind = 'glass' if 'glass' in mat or 'flame' in mat else 'bulb' if 'bulb' in mat else 'lid' if lid else 'body'; A = done.setdefault(kind, [])
            for li, vi in zip(t.loops, t.vertices): p = M @ e.vertices[vi].co; q = (R @ cn[li].vector).normalized(); A.append((p.x, p.z, -p.y, q.x, q.z, -q.y, uv[li].uv[0], 1 - uv[li].uv[1]))
    for kind, A in done.items():
        V, I = np.unique(np.round(np.array(A, 'f4'), 4), axis=0, return_inverse=True); assert len(V) < 65535
        parts.append(dict(n=name, k=kind, c=len(V), t=len(I) // 3, lo=[round(float(v), 3) for v in V[:, :3].min(0)], hi=[round(float(v), 3) for v in V[:, :3].max(0)], v=put(V.astype('<f4').tobytes()), i=put(I.astype('<u2').tobytes()))); print(name, kind, len(V), len(I) // 3, parts[-1]['lo'], parts[-1]['hi'])
    TD = f'{PH}/m/{src}/textures/'; pick = lambda w, alt=None: next((TD + f for f in sorted(os.listdir(TD)) if w in f and 'glass' not in f and 'flame' not in f and 'paper' not in f), None)
    a = np.asarray(Image.open(pick('diff')).convert('RGB').resize((px, px), Image.LANCZOS), float) / 255; g = a.mean(2, keepdims=True); a = np.clip((g + (a - g) * sat) * gain, 0, 1)
    if name in ('generator', 'drum', 'lamp', 'walllamp', 'chest'): # years outside: rust and dirt worked in, unevenly
        r = np.asarray(Image.open(f'{PH}/t/rusty_metal_02/diff.jpg').convert('RGB').resize((px, px), Image.LANCZOS), float) / 255; w = np.clip((r.mean(2, keepdims=True) - .18) * 2.4, .12, .8) * (.85 if name == 'generator' else .6); a = (a * (1 - w) + r * .8 * w) * (.55 + .6 * np.clip(g * 1.6, 0, 1))
    arm = Image.open(pick('arm') or pick('rough')).convert('RGB').resize((px // 2, px // 2), Image.LANCZOS)
    if name == 'bat': # years of use: blood soaked into the thick end, running down towards the grip, flecks further down. Painted where the wood really is
        from scipy.ndimage import zoom, distance_transform_edt as edt
        A = np.array(done['body'], 'f8').reshape(-1, 3, 8); pos = np.full((px, px, 3), np.nan)
        for t in A:
            uv = t[:, 6:8] * px; x0, y0 = np.floor(uv.min(0)).astype(int) - 1; x1, y1 = np.ceil(uv.max(0)).astype(int) + 1; X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); a_, b_, c_ = uv; dd = (b_[0] - a_[0]) * (c_[1] - a_[1]) - (c_[0] - a_[0]) * (b_[1] - a_[1])
            if abs(dd) < 1e-9: continue
            u = ((X - a_[0]) * (c_[1] - a_[1]) - (c_[0] - a_[0]) * (Y - a_[1])) / dd; v = ((b_[0] - a_[0]) * (Y - a_[1]) - (X - a_[0]) * (b_[1] - a_[1])) / dd; m = (u > -.06) & (v > -.06) & (u + v < 1.06); pos[Y[m].astype(int) % px, X[m].astype(int) % px] = (t[0, :3] + u[m][:, None] * (t[1, :3] - t[0, :3]) + v[m][:, None] * (t[2, :3] - t[0, :3]))
        bad = np.isnan(pos[..., 0]); ix = edt(bad, return_distances=False, return_indices=True); pos = pos[ix[0], ix[1]]; rr = np.random.default_rng(3); N3 = rr.random((40, 40, 40)); from scipy.ndimage import map_coordinates as mc, gaussian_filter as gf
        ns = lambda f, s=(1, 1, 1): mc(N3, [(pos[..., i] * f * s[i] + 7.3 * i) for i in range(3)], order=1, mode='wrap'); yy = pos[..., 1]; lo, hi = yy.min(), yy.max(); rad = lambda w: np.hypot(pos[..., 0], pos[..., 2])[w].max(); top = rad(yy > hi - .12) > rad(yy < lo + .12); h = (yy - lo) / (hi - lo) if top else (hi - yy) / (hi - lo)
        n1 = ns(38) * .5 + ns(90) * .3 + ns(210) * .2; run = ns(110, (1, .07, 1)); wet = np.clip((h - .60 + (n1 - .5) * .34 + (run - .5) * .42) * 4.2, 0, 1); fl = np.clip((ns(260) * .6 + ns(150) * .4 - .80) * 14, 0, 1) * np.clip((h - .25) * 3, 0, 1); k = np.clip(wet + fl, 0, 1); thick = np.clip(wet * (.45 + n1), 0, 1); bc = np.stack([.27 - .17 * thick, .030 - .018 * thick, .024 - .014 * thick], 2); a = a * (1 - .25 * np.clip(h * 1.5 - .3, 0, 1))[..., None]; a = a * (1 - k[..., None] * .96) + bc * k[..., None] * .96
        ar = np.asarray(arm, float) / 255; kk = np.asarray(Image.fromarray((k * 255).astype('u1')).resize((px // 2, px // 2), Image.LANCZOS), float) / 255; ar[..., 1] = ar[..., 1] * (1 - kk) + (.22 + .25 * (1 - kk)) * kk; arm = Image.fromarray((ar * 255).astype('u1')); print('bat thick end', 'top' if top else 'bottom', 'blood', k.mean().round(2))
    for suf, im, q in (('', Image.fromarray((a * 255).astype('uint8')), 80), ('_n', Image.open(pick('nor_gl')).convert('RGB').resize((px, px), Image.LANCZOS), 82), ('_a', arm, 78)):
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); img[name + suf] = put(b.getvalue())
h = json.dumps(dict(parts=parts, img=img), separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 4) % 4); open(OUT, 'wb').write(struct.pack('<I', len(h)) + h + blob.getvalue()); print('props.bin %.2f MB' % (os.path.getsize(OUT) / 1e6))
