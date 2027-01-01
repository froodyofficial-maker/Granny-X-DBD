# the film set for the key art: Granny's House and garden at full scan resolution, real fog, film lights. Coordinates below are the game's (x, z on the ground, y up);
# V() turns them into Blender's. Needs PH=<Poly Haven folder> and GH=<folder with geo.npz from tools/maps/granny.py geo>
import bpy, math, os, io, re, tempfile, numpy as np
from PIL import Image
from mathutils import Vector
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import cast
PH, GH = os.environ['PH'], os.environ['GH']; D = bpy.data
V = lambda x, y, z: (x, -z, y)
SURF = {}; exec(re.search(r"^SURF = \{.*?^\}|^SURF = \{.*?\}\n(?=\S)", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../maps/granny.py')).read(), re.S | re.M).group(0), {}, None) if False else None
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../maps/granny.py')).read(); _i = _src.index('SURF = {'); _k = _i + 7; _d = 0
while True:
    c = _src[_k]; _d += c == '{'; _d -= c == '}'; _k += 1
    if _d == 0 and c == '}': break
SURF = eval(_src[_i + 7:_k])
def reset(w, h, spp):
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.resolution_x, S.render.resolution_y = w, h; S.cycles.samples = spp; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = .02
    S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 3; S.cycles.volume_bounces = 1; S.cycles.transparent_max_bounces = 12; S.cycles.sample_clamp_indirect = 4; S.cycles.sample_clamp_direct = 30; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast' if False else 'None'
    try: S.cycles.use_denoising = True; S.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception as e: print('no denoiser', e); S.cycles.use_denoising = False
    w_ = D.worlds.new('W'); S.world = w_; w_.use_nodes = True; b = w_.node_tree.nodes['Background'].inputs; b[0].default_value = (.10, .17, .34, 1); b[1].default_value = .05; return S
def im(path, col=True): i = D.images.load(path, check_existing=True); i.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; return i
def surf(name, tex, tint=(1, 1, 1), sat=1, val=1, rough=0, bump=1.0, wet=0, uv=True):
    m = D.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; t = f'{PH}/t/{tex}/'
    c = n.new('ShaderNodeTexImage'); c.image = im(t + 'diff.jpg'); hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; hs.inputs['Value'].default_value = val; l.new(c.outputs[0], hs.inputs['Color']); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; l.new(hs.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*tint, 1)
    # dirt in the corners and big uneven stains
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .5; ao.samples = 4; ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = .7; ns.inputs['Detail'].default_value = 8; g = n.new('ShaderNodeTexCoord'); l.new(g.outputs['Object'], ns.inputs[0]); mp = n.new('ShaderNodeMapRange'); mp.inputs[1].default_value, mp.inputs[2].default_value, mp.inputs[3].default_value, mp.inputs[4].default_value = .35, .7, .55, 1.05; l.new(ns.outputs[0], mp.inputs[0])
    mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; l.new(ao.outputs['AO'], mu.inputs[0]); l.new(mp.outputs[0], mu.inputs[1]); m2 = n.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; m2.inputs[0].default_value = .85; l.new(mx.outputs[2], m2.inputs[6]); l.new(mu.outputs[0], m2.inputs[7]); l.new(m2.outputs[2], b.inputs['Base Color'])
    nm = n.new('ShaderNodeTexImage'); nm.image = im(t + 'nor.jpg', False); nn = n.new('ShaderNodeNormalMap'); nn.inputs[0].default_value = bump; l.new(nm.outputs[0], nn.inputs[1]); l.new(nn.outputs[0], b.inputs['Normal'])
    if os.path.exists(t + 'arm.jpg'): r = n.new('ShaderNodeTexImage'); r.image = im(t + 'arm.jpg', False); s = n.new('ShaderNodeSeparateColor'); l.new(r.outputs[0], s.inputs[0]); a = n.new('ShaderNodeMath'); a.operation = 'ADD'; a.use_clamp = True; a.inputs[1].default_value = rough - wet; l.new(s.outputs[1], a.inputs[0]); l.new(a.outputs[0], b.inputs['Roughness'])
    return m
def mesh(name, P, UV, m, nor=None): # P (n, 3, 3) triangles in Blender's axes
    me = D.meshes.new(name); n = len(P); me.vertices.add(n * 3); me.vertices.foreach_set('co', P.reshape(-1).astype('f4')); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype='i4')); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype='i4')); u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', UV.reshape(-1).astype('f4')); me.materials.append(m); me.update(); me.validate()
    o = D.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def house(lit=9.0, seed=3, only=None):
    G = np.load(GH + '/geo.npz'); r = np.random.default_rng(seed)
    for k in [k[2:] for k in G.files if k.startswith('p_')]:
        p = G['p_' + k]; P = np.stack([p[..., 0], -p[..., 2], p[..., 1]], 2); u = G['u_' + k]
        if k in SURF: t, _, tint, sat, val, rough, _ = SURF[k]; m = surf(k, t, tint, sat, val * 1.1, 0, 1.3)
        else:
            f = f'{tempfile.gettempdir()}/gh_{re.sub("[^A-Za-z0-9]", "_", k)}.png'; key = 'i_' + k; m = D.materials.new(k); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .7; u = np.stack([u[..., 0], 1 - u[..., 1]], 2)
            if key in G.files and len(G[key]):
                I = Image.open(io.BytesIO(G[key].tobytes())).convert('RGBA'); I.save(f); x = n.new('ShaderNodeTexImage'); x.image = im(f); hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .55; hs.inputs['Value'].default_value = .8; l.new(x.outputs[0], hs.inputs['Color']); l.new(hs.outputs[0], b.inputs['Base Color'])
                if np.asarray(I)[..., 3].min() < 200 and 'glass' not in k: l.new(x.outputs[1], b.inputs['Alpha'])
            if 'glass' in k: # each window is lit, or not
                c = P.mean(1); cell = np.round(c / 2.2).astype(int); seen = {}; on = np.array([seen.setdefault(tuple(q), r.random() < .62) for q in cell]); b.inputs['Roughness'].default_value = .25
                m2 = m.copy(); b2 = m2.node_tree.nodes['Principled BSDF']; x2 = next(q for q in m2.node_tree.nodes if q.type == 'TEX_IMAGE') if any(q.type == 'TEX_IMAGE' for q in m2.node_tree.nodes) else None; b2.inputs['Emission Strength'].default_value = lit
                if x2: g = m2.node_tree.nodes.new('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = 1; m2.node_tree.links.new(x2.outputs[0], g.inputs[6]); g.inputs[7].default_value = (1, .42, .12, 1); m2.node_tree.links.new(g.outputs[2], b2.inputs['Emission Color'])
                else: b2.inputs['Emission Color'].default_value = (1, .42, .12, 1)
                mesh(k + 'W', P[on], u[on], m2); P, u = P[~on], u[~on]
        mesh(k, P, u, m)
# ---------- garden ----------
def _n(x, y): i, j = np.floor(x), np.floor(y); f, g = x - i, y - j; u, v = f * f * (3 - 2 * f), g * g * (3 - 2 * g); h = lambda a, b: np.modf(np.abs(np.sin(a * 127.1 + b * 311.7) * 43758.5453))[0]; return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v
fbm = lambda x, y: _n(x, y) * .5 + _n(x * 2.03 + 7, y * 2.03) * .3 + _n(x * 4.1, y * 4.1 + 3) * .2
def seg(x, z, a, b): dx, dz = b[0] - a[0], b[1] - a[1]; t = np.clip(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return np.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
def pathD(x, z, walk): q = np.min([seg(x + (_n(x * .5, z * .5) - .5) * 1.1, z + (_n(x * .5 + 9, z * .5) - .5) * 1.1, a, b) for a, b in zip(walk, walk[1:])], 0); return q + (_n(x * 2.2, z * 2.2) - .5) * .5
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def tx(f, x, z, s, col=False): a = np.asarray(Image.open(f).convert('RGB' if col else 'L'), float) / 255; h, w = a.shape[:2]; return a[np.floor(-z / s * h).astype(int) % h, np.floor(x / s * w).astype(int) % w]
def ground(x0, x1, z0, z1, walk, step=.02, wet=.25):
    X, Z = np.meshgrid(np.arange(x0, x1, step), np.arange(z0, z1, step)); q = pathD(X, Z, walk); hs = tx(f'{PH}/t/grey_stone_path/disp.jpg', X, Z, 2.7); hg = tx(f'{PH}/t/forrest_ground_01/disp.jpg', X, Z, 2.6); mp = 1 - sst(.75, 1.05, q + (.5 - hs) * .5); mu = np.clip(sst(2.0, 1.0, q) * .8 + sst(.55, .7, fbm(X * .3 + 20, Z * .3)), 0, 1)
    Y = mp * (hs * .07 - .035) + (1 - mp) * (hg * .05 + fbm(X * .7, Z * .7) * .07 - .03); h, w = X.shape; me = D.meshes.new('ground'); co = np.stack([X, -Z, Y], 2).reshape(-1, 3); idx = np.arange(h * w).reshape(h, w); f = np.stack([idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:], idx[:-1, :-1]], 2).reshape(-1, 4)
    me.vertices.add(len(co)); me.vertices.foreach_set('co', co.ravel().astype('f4')); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype('i4')); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype='i4')); me.polygons.foreach_set('use_smooth', np.ones(len(f), bool))
    a = me.color_attributes.new('k', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.stack([mp, mu, fbm(X * .16, Z * .16), np.ones_like(X)], 2).ravel().astype('f4')); me.update(); o = D.objects.new('ground', me); bpy.context.collection.objects.link(o)
    m = D.materials.new('ground'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; tc = n.new('ShaderNodeTexCoord'); at = n.new('ShaderNodeAttribute'); at.attribute_name = 'k'; sp = n.new('ShaderNodeSeparateColor'); l.new(at.outputs[0], sp.inputs[0])
    def T(t, s, f, col): mpn = n.new('ShaderNodeMapping'); mpn.inputs['Scale'].default_value = (1 / s,) * 3; l.new(tc.outputs['Object'], mpn.inputs[0]); x = n.new('ShaderNodeTexImage'); x.image = im(f'{PH}/t/{t}/{f}.jpg', col); l.new(mpn.outputs[0], x.inputs[0]); return x.outputs[0]
    def mix(f, a_, b_, mode='MIX'): x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = mode; (l.new(f, x.inputs[0]) if not isinstance(f, (int, float)) else setattr(x.inputs[0], 'default_value', f)); [l.new(v, x.inputs[i]) if not isinstance(v, tuple) else setattr(x.inputs[i], 'default_value', v) for i, v in ((6, a_), (7, b_))]; return x.outputs[2]
    g, d, s = mix(1, T('forrest_ground_01', 2.6, 'diff', True), (.34, .34, .25, 1), 'MULTIPLY'), mix(1, T('brown_mud', 2.2, 'diff', True), (.7, .6, .5, 1), 'MULTIPLY'), T('grey_stone_path', 2.7, 'diff', True); l.new(mix(sp.outputs[0], mix(sp.outputs[1], g, d), s), b.inputs['Base Color'])
    nr = mix(sp.outputs[0], mix(sp.outputs[1], T('forrest_ground_01', 2.6, 'nor', False), T('brown_mud', 2.2, 'nor', False)), T('grey_stone_path', 2.7, 'nor', False)); nn = n.new('ShaderNodeNormalMap'); nn.space = 'TANGENT'; l.new(nr, nn.inputs[1]); u = me.uv_layers.new(name='UV'); li = f.ravel(); u.data.foreach_set('uv', np.stack([co[li, 0], co[li, 1]], 1).ravel().astype('f4')); nn.uv_map = 'UV'; l.new(nn.outputs[0], b.inputs['Normal'])
    rr = mix(sp.outputs[0], mix(sp.outputs[1], (.9, .9, .9, 1), (.55 - wet * .5,) * 3 + (1,)), (.62 - wet,) * 3 + (1,)); l.new(rr, b.inputs['Roughness']); me.materials.append(m); return lambda x, z: 0
def grass(x0, x1, z0, z1, walk, n, avoid=(), seed=5, hk=1.0, cam=None): # every blade its own curve of five triangles
    r = np.random.default_rng(seed); x, z = r.uniform(x0, x1, n), r.uniform(z0, z1, n); q = pathD(x, z, walk); bare = sst(.55, .7, fbm(x * .3 + 20, z * .3)) * .8; d = sst(.95, 1.7, q) * (1 - bare) * (.5 + .7 * sst(.3, .6, fbm(x * .16, z * .16))); ins = np.zeros(n, bool)
    for a in ((-12.1, -1.8, -11.8, -2.7), (-10.6, -1.8, -2.8, 16.5), (-2, 8.1, -10.5, 6.9), (5.4, 13.8, -10.5, -2.7), (-7.7, -4.6, 16.4, 18.3)) + tuple(avoid): ins |= (x > a[0]) & (x < a[1]) & (z > a[2]) & (z < a[3])
    k = (r.random(n) < d) & ~ins; x, z, d = x[k], z[k], d[k]; n = len(x); e = fbm(x * .55 + 40, z * .55); cl = _n(x * 2.6, z * 2.6); h = (.16 + .30 * sst(.33, .68, e)) * (.55 + .6 * cl) * r.uniform(.6, 1.25, n) * hk; yaw, la = r.uniform(0, 6.283, n), np.pi * 4 * _n(x * .9 + 3, z * .9) + r.normal(0, .7, n); lean = h * (.15 + r.random(n) ** 2 * .9); w = r.uniform(.0028, .0062, n); dx, dz, lx, lz = np.cos(yaw), np.sin(yaw), np.cos(la), np.sin(la); pts = []
    for s in range(4): t = s / 3; cx, cz, cy = x + lx * lean * t * t, z + lz * lean * t * t, h * (t - .22 * t * t * lean / h) - .01; k2 = w * (1 - t * t * .96); pts += [(cx - dx * k2, cz - dz * k2, cy), (cx + dx * k2, cz + dz * k2, cy)]
    P = np.stack([np.stack([p[0], -p[1], p[2]], 1) for p in pts], 1); T = np.array([(0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4), (4, 5, 7), (4, 7, 6)]); me = D.meshes.new('grass'); me.vertices.add(n * 8); me.vertices.foreach_set('co', P.ravel().astype('f4')); F = (T[None] + np.arange(n)[:, None, None] * 8).reshape(-1, 3); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype('i4')); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype='i4')); me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    c0 = np.array([.030, .040, .014]); c1 = np.array([.19, .15, .06]); mixk = np.clip(sst(.34, .68, e) * .7 + r.random(n) * .35, 0, 1)[:, None]; col = (c0 * (1 - mixk) + c1 * mixk) * r.uniform(.6, 1.2, n)[:, None]; tt = np.repeat(np.arange(4) / 3, 2); C = np.concatenate([(col[:, None] * (.35 + .9 * tt)[None, :, None]), np.ones((n, 8, 1))], 2); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', C.ravel().astype('f4')); me.update(); o = D.objects.new('grass', me); bpy.context.collection.objects.link(o)
    m = D.materials.new('grass'); m.use_nodes = True; nt, l = m.node_tree.nodes, m.node_tree.links; b = nt['Principled BSDF']; at = nt.new('ShaderNodeAttribute'); at.attribute_name = 'c'; l.new(at.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; tr = nt.new('ShaderNodeBsdfTranslucent'); l.new(at.outputs[0], tr.inputs[0]); mx = nt.new('ShaderNodeMixShader'); mx.inputs[0].default_value = .35; l.new(b.outputs[0], mx.inputs[1]); l.new(tr.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], nt['Material Output'].inputs[0]); me.materials.append(m); print('blades', n, flush=True)
def trees(spots, keep=('trunk', 'branches'), model='jacaranda_tree'): # spots: (x, z, scale, yaw)
    before = set(D.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{model}/{model}.gltf'); o = [q for q in D.objects if q not in before and q.type == 'MESH'][0]; me = o.data
    if keep:
        import bmesh; ix = [i for i, s in enumerate(o.material_slots) if any(w in s.material.name for w in keep)]; mi = np.zeros(len(me.polygons), 'i4'); me.polygons.foreach_get('material_index', mi); bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in ix], context='FACES'); bm.to_mesh(me); bm.free()
    for s in o.material_slots:
        b = next((q for q in s.material.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None)
        if b: b.inputs['Roughness'].default_value = .85
    for k, (x, z, s, yaw) in enumerate(spots): q = o if k == 0 else D.objects.new('tree', me); k and bpy.context.collection.objects.link(q); q.parent = None; q.rotation_mode = 'XYZ'; q.location = V(x, -.15, z); q.rotation_euler = (0, 0, yaw); q.scale = (s,) * 3
def fog(x0, x1, z0, z1, h, dens, col=(.86, .92, 1), g=.45, noise=0, name='fog'):
    me = D.meshes.new(name); v = [V(x, y, z) for x in (x0, x1) for y in (-.3, h) for z in (z0, z1)]; me.from_pydata(v, [], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]); o = D.objects.new(name, me); bpy.context.collection.objects.link(o); m = D.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.remove(n['Principled BSDF']); s = n.new('ShaderNodeVolumeScatter'); s.inputs['Color'].default_value = (*col, 1); s.inputs['Density'].default_value = dens; s.inputs['Anisotropy'].default_value = g; l.new(s.outputs[0], n['Material Output'].inputs[1])
    if noise: # rolling, thinning out upwards
        tc = n.new('ShaderNodeTexCoord'); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = .38; ns.inputs['Detail'].default_value = 4; ns.inputs['Distortion'].default_value = .6; l.new(tc.outputs['Object'], ns.inputs[0]); mr = n.new('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value, mr.inputs[3].default_value, mr.inputs[4].default_value = .38, .72, 0, 1; l.new(ns.outputs[0], mr.inputs[0]); sx = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sx.inputs[0]); hr = n.new('ShaderNodeMapRange'); hr.inputs[1].default_value, hr.inputs[2].default_value, hr.inputs[3].default_value, hr.inputs[4].default_value = h, 0, 0, 1; l.new(sx.outputs[2], hr.inputs[0]); a = n.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; l.new(mr.outputs[0], a.inputs[0]); l.new(hr.outputs[0], a.inputs[1]); b = n.new('ShaderNodeMath'); b.operation = 'MULTIPLY'; b.inputs[1].default_value = dens * noise; l.new(a.outputs[0], b.inputs[0]); l.new(b.outputs[0], s.inputs['Density'])
    me.materials.append(m); return o
def light(kind, at, to, power, col, size=.3, **k):
    L = D.lights.new('L', kind); L.energy = power; L.color = col; o = D.objects.new('L', L); bpy.context.collection.objects.link(o); o.location = V(*at); o.rotation_euler = (Vector(V(*to)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'SUN': L.angle = size
    elif kind == 'AREA': L.size = size; L.shape = 'RECTANGLE' if 'h' in k else 'SQUARE'; L.size_y = k.pop('h', size)
    else: L.shadow_soft_size = size
    for a, v in k.items(): setattr(L, a, v)
    return o
def camera(at, to, mm, focus=None, f=2.8, roll=0, shift=(0, 0)):
    c = D.cameras.new('C'); o = D.objects.new('C', c); bpy.context.collection.objects.link(o); o.location = V(*at); q = (Vector(V(*to)) - o.location).to_track_quat('-Z', 'Y'); o.rotation_euler = q.to_euler(); o.rotation_euler.rotate_axis('Z', roll); c.lens = mm; c.shift_x, c.shift_y = shift; c.clip_start = .03; c.clip_end = 300; bpy.context.scene.camera = o
    if focus: c.dof.use_dof = True; c.dof.focus_distance = (Vector(V(*focus)) - o.location).length; c.dof.aperture_fstop = f; c.dof.aperture_blades = 7
    return o
# ---------- skin, cloth, bat ----------
def film(h, m):
    if (m['mat'] or '') == 'GrannyBakeLight11' and os.environ.get('SKIN'): # her own full-size sheets (grannyskin.py)
        t = D.materials.new('granny'); t.use_nodes = True; n, l = t.node_tree.nodes, t.node_tree.links; b = n['Principled BSDF']; q = os.environ['SKIN']; c = n.new('ShaderNodeTexImage'); c.image = im(q + '/new.png'); l.new(c.outputs[0], b.inputs['Base Color']); x = n.new('ShaderNodeTexImage'); x.image = im(q + '/newn.png', False); nm = n.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = 1.5; l.new(x.outputs[0], nm.inputs[1]); l.new(nm.outputs[0], b.inputs['Normal'])
        r = n.new('ShaderNodeTexImage'); r.image = im(q + '/newr.png', False); l.new(r.outputs[0], b.inputs['Roughness']); b.inputs['Subsurface Weight'].default_value = .06; b.inputs['Subsurface Radius'].default_value = (.01, .004, .002); b.inputs['Sheen Weight'].default_value = .12; return t
    t = D.materials.new(m['mat'] or 'x'); t.use_nodes = True; n, l = t.node_tree.nodes, t.node_tree.links; b = n['Principled BSDF']; k = m['mat'] or ''; b.inputs['Base Color'].default_value = (*m['col'], 1); cloth = k == 'GrannyBakeLight11'; skin = k in ('material', 'GrannyLeg', 'ASHSEN_2') or 'head' in k; src = None
    if m['map']:
        x = n.new('ShaderNodeTexImage'); x.image = cast.image(h, m['map']); x.interpolation = 'Cubic'; src = x.outputs[0]; hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = .85 if cloth else 1.0; hs.inputs['Value'].default_value = .9 if cloth else .95; l.new(src, hs.inputs['Color']); cur = hs.outputs[0]; tc = n.new('ShaderNodeTexCoord')
        if cloth: # old cotton: weave, creases, grime rising from the hem, brown stains
            ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 4.5; ns.inputs['Detail'].default_value = 9; ns.inputs['Roughness'].default_value = .65; l.new(tc.outputs['Object'], ns.inputs[0]); mr = n.new('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value = .55, .75; l.new(ns.outputs[0], mr.inputs[0]); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; l.new(mr.outputs[0], mx.inputs[0]); l.new(cur, mx.inputs[6]); mx.inputs[7].default_value = (.42, .31, .20, 1); cur = mx.outputs[2]
            sx = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sx.inputs[0]); hm = n.new('ShaderNodeMapRange'); hm.inputs[1].default_value, hm.inputs[2].default_value, hm.inputs[3].default_value, hm.inputs[4].default_value = .75, 0, 0, .9; l.new(sx.outputs[2], hm.inputs[0]); m3 = n.new('ShaderNodeMix'); m3.data_type = 'RGBA'; m3.blend_type = 'MULTIPLY'; l.new(hm.outputs[0], m3.inputs[0]); l.new(cur, m3.inputs[6]); m3.inputs[7].default_value = (.20, .15, .10, 1); cur = m3.outputs[2]
        l.new(cur, b.inputs['Base Color'])
        if m['aT'] or m['tr']: l.new(x.outputs[1], b.inputs['Alpha'])
        # relief: what is painted in the picture, and fine grain the picture is too small to hold
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55 if skin else .35; bp.inputs['Distance'].default_value = .006; bw = n.new('ShaderNodeRGBToBW'); l.new(src, bw.inputs[0]); fi = n.new('ShaderNodeTexNoise'); fi.inputs['Scale'].default_value = 260 if skin else 420 if cloth else 180; fi.inputs['Detail'].default_value = 5; l.new(tc.outputs['Object'], fi.inputs[0]); ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .22 if skin else .16; l.new(fi.outputs[0], ad.inputs[0]); l.new(bw.outputs[0], ad.inputs[2]); hh = ad.outputs[0]
        if skin and h['pose']['who'] == 'granny': vo = n.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value = 120; l.new(tc.outputs['Object'], vo.inputs[0]); a2 = n.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; a2.inputs[1].default_value = .35; l.new(vo.outputs[0], a2.inputs[0]); l.new(hh, a2.inputs[2]); hh = a2.outputs[0]
        if cloth: wn = n.new('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 7; wn.inputs['Detail'].default_value = 3; wn.inputs['Distortion'].default_value = 1.4; mpn = n.new('ShaderNodeMapping'); mpn.inputs['Scale'].default_value = (1, 1, .22); l.new(tc.outputs['Object'], mpn.inputs[0]); l.new(mpn.outputs[0], wn.inputs[0]); a2 = n.new('ShaderNodeMath'); a2.operation = 'MULTIPLY_ADD'; a2.inputs[1].default_value = 3.0; l.new(wn.outputs[0], a2.inputs[0]); l.new(hh, a2.inputs[2]); hh = a2.outputs[0]
        l.new(hh, bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = .9 if cloth else .42 if skin else .45
    if skin: b.inputs['Subsurface Weight'].default_value = .18; b.inputs['Subsurface Radius'].default_value = (.012, .005, .003); b.inputs['Subsurface Scale'].default_value = 1
    if cloth: b.inputs['Sheen Weight'].default_value = .25
    if 'Tand' in k: b.inputs['Roughness'].default_value = .18; b.inputs['Coat Weight'].default_value = .6
    if k == 'Blood': b.inputs['Roughness'].default_value = .12; b.inputs['Coat Weight'].default_value = .5
    return t
def render(path): S = bpy.context.scene; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_depth = '16'; S.render.filepath = path; bpy.ops.render.render(write_still=True)
