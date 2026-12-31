# 2.0 rooms: shared helpers. Scanned CC0 materials, box-mapped in metres, with grime from ambient occlusion and damp from noise.
import bpy, math, os, random
from mathutils import Vector, Matrix
PH = os.environ['PH']; D = bpy.data
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.view_settings.view_transform = 'AgX'; return s
def img(p, col=False):
    i = D.images.load(p, check_existing=True); i.colorspace_settings.name = 'sRGB' if col else 'Non-Color'; return i
def mat(name, tex, scale=2.0, tint=(1, 1, 1), sat=1.0, val=1.0, rough=0.0, bump=1.0, grime=0.55, damp=0.0, rot=(0, 0, 0), over=None, spec=0.5, dirt=(0.035, 0.03, 0.024)):
    m = D.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; n.clear()
    out = n.new('ShaderNodeOutputMaterial'); b = n.new('ShaderNodeBsdfPrincipled'); l.new(b.outputs[0], out.inputs[0]); b.inputs['Specular IOR Level'].default_value = spec
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / scale,) * 3; mp.inputs['Rotation'].default_value = rot; l.new(tc.outputs['Object'], mp.inputs[0])
    def t(f, col=False):
        x = n.new('ShaderNodeTexImage'); x.image = img(f'{PH}/t/{tex}/{f}.jpg', col); x.projection = 'BOX'; x.projection_blend = 0.15; l.new(mp.outputs[0], x.inputs[0]); return x
    c = t('diff', True); hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = sat; hs.inputs['Value'].default_value = val; l.new(c.outputs[0], hs.inputs['Color'])
    mul = n.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1; l.new(hs.outputs[0], mul.inputs[6]); mul.inputs[7].default_value = (*tint, 1); cur = mul.outputs[2]
    if over: cur = over(n, l, tc, cur)
    if damp: # stains running down and blooming from corners
        ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 0.9; ns.inputs['Detail'].default_value = 9; ns.inputs['Roughness'].default_value = 0.68; ns.inputs['Distortion'].default_value = 0.5; mm = n.new('ShaderNodeMapping'); mm.inputs['Scale'].default_value = (1, 1, 0.45); l.new(tc.outputs['Object'], mm.inputs[0]); l.new(mm.outputs[0], ns.inputs[0])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.44; r.color_ramp.elements[1].position = 0.66; l.new(ns.outputs[0], r.inputs[0]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = damp; l.new(r.outputs[0], k.inputs[0])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; l.new(k.outputs[0], mx.inputs[0]); l.new(cur, mx.inputs[6]); mx.inputs[7].default_value = (0.30, 0.235, 0.16, 1); cur = mx.outputs[2]
    if grime:
        a = n.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 0.35; a.samples = 6; ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 6; ns.inputs['Detail'].default_value = 8; l.new(tc.outputs['Object'], ns.inputs[0])
        inv = n.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1; l.new(a.outputs['AO'], inv.inputs[1]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(inv.outputs[0], k.inputs[0]); l.new(ns.outputs[0], k.inputs[1]); k2 = n.new('ShaderNodeMath'); k2.operation = 'MULTIPLY'; k2.use_clamp = True; k2.inputs[1].default_value = 3.2 * grime; l.new(k.outputs[0], k2.inputs[0])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(k2.outputs[0], mx.inputs[0]); l.new(cur, mx.inputs[6]); mx.inputs[7].default_value = (*dirt, 1); cur = mx.outputs[2]
    l.new(cur, b.inputs['Base Color'])
    if os.path.exists(f'{PH}/t/{tex}/arm.jpg'):
        r = t('arm'); s = n.new('ShaderNodeSeparateColor'); l.new(r.outputs[0], s.inputs[0]); ad = n.new('ShaderNodeMath'); ad.operation = 'ADD'; ad.use_clamp = True; ad.inputs[1].default_value = rough; l.new(s.outputs[1], ad.inputs[0]); l.new(ad.outputs[0], b.inputs['Roughness'])
    f = 'disp' if os.path.exists(f'{PH}/t/{tex}/disp.jpg') else 'diff'; h = t(f); bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = min(1, bump); bp.inputs['Distance'].default_value = 0.012 * bump; l.new(h.outputs[0], bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    return m
def plain(name, c, rough=0.5, metal=0.0, emit=0):
    m = D.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*c, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def box(x0, x1, y0, y1, z0, z1, m, bev=0.0, name='b'):
    me = D.meshes.new(name); v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; me.from_pydata(v, [], f); me.materials.append(m); o = D.objects.new(name, me); bpy.context.collection.objects.link(o)
    if bev: q = o.modifiers.new('b', 'BEVEL'); q.width = bev; q.segments = 3; q.limit_method = 'NONE'; 
    return o
def profile(pts, a, b, m, name='mold'): # a moulding: outline pts (out, up) swept from a to b (horizontal), 'out' to the left of the way it runs
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); o = Vector((-d.y, d.x, 0)); v = []; k = len(pts)
    for p in (a, b): v += [tuple(p + o * q[0] + Vector((0, 0, q[1]))) for q in pts]
    f = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)] + [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))]; me = D.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); me.update(); ob = D.objects.new(name, me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(False); return ob
def model(n, at, yaw=0, h=None, tilt=(0, 0), dark=1.0): # a scanned prop standing at 'at' (its foot), h = height in metres
    before = set(D.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{n}/{n}.gltf'); new = [o for o in D.objects if o not in before]; bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]; lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)]); s = h / (hi.z - lo.z) if h else 1
    e = D.objects.new(n, None); bpy.context.collection.objects.link(e); c = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    for o in new:
        if o.parent is None: o.parent = e; o.matrix_parent_inverse = Matrix.Translation(-c)
    e.location = at; e.scale = (s,) * 3; e.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(yaw))
    for o in new:
        if o.type == 'MESH':
            for sl in o.material_slots:
                m = sl.material
                if m and m.use_nodes and dark != 1 and not m.get('dk'):
                    m['dk'] = 1; nt = m.node_tree; b = next((q for q in nt.nodes if q.type == 'BSDF_PRINCIPLED'), None); lk = b.inputs['Base Color'].links if b else None
                    if lk: src = lk[0].from_socket; h2 = nt.nodes.new('ShaderNodeHueSaturation'); h2.inputs['Value'].default_value = dark; h2.inputs['Saturation'].default_value = 0.8; nt.links.new(src, h2.inputs['Color']); nt.links.new(h2.outputs[0], b.inputs['Base Color'])
    return e, (hi - lo) * s
def light(kind, at, power, color, size=0.1, to=None, **k):
    L = D.lights.new('L', kind); L.energy = power; L.color = color
    if kind == 'SUN': L.angle = size
    elif kind == 'AREA': L.size = size
    else: L.shadow_soft_size = size
    for a, b in k.items(): setattr(L, a, b)
    o = D.objects.new('L', L); o.location = at; bpy.context.collection.objects.link(o)
    if to: o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o
def camera(at, to, vfov, aspect):
    c = D.cameras.new('C'); o = D.objects.new('C', c); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.sensor_fit = 'VERTICAL'; c.angle_y = math.radians(vfov); c.clip_start = 0.05; bpy.context.scene.camera = o; return o
def render(out, h, aspect, spp, exposure=0.0, look='AgX - Medium High Contrast', world=(0.012, 0.018, 0.032)):
    s = bpy.context.scene; s.render.resolution_y = h; s.render.resolution_x = int(h * aspect) // 2 * 2; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = 0.02; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 4; s.view_settings.exposure = exposure
    try: s.view_settings.look = look
    except Exception: pass
    w = s.world or D.worlds.new('W'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*world, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
    s.render.image_settings.file_format = 'PNG'; s.render.filepath = out; bpy.ops.render.render(write_still=True)
    # how far everything is (near = white), for the slight parallax in the menu
    m = D.materials.new('dep'); m.use_nodes = True; n = m.node_tree.nodes; n.clear(); o = n.new('ShaderNodeOutputMaterial'); e = n.new('ShaderNodeEmission'); g = n.new('ShaderNodeCameraData'); r = n.new('ShaderNodeMath'); r.operation = 'DIVIDE'; r.inputs[0].default_value = 1.0; m.node_tree.links.new(g.outputs['View Z Depth'], r.inputs[1]); m.node_tree.links.new(r.outputs[0], e.inputs[0]); m.node_tree.links.new(e.outputs[0], o.inputs[0])
    s.view_layers[0].material_override = m; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.view_settings.exposure = 0; s.cycles.samples = 4; s.cycles.use_denoising = False; s.render.resolution_y = 360; s.render.resolution_x = int(360 * aspect) // 2 * 2; s.camera.data.dof.use_dof = False; s.render.filepath = out.replace('.png', '_d.png'); bpy.ops.render.render(write_still=True)
def cobweb(a, b, c, m, n=9): # a sagging web in a corner between three points
    A, B, C = map(Vector, (a, b, c)); v = []; f = []
    def tri(p, q, r=0.0009):
        d = (q - p).normalized(); s = d.cross(Vector((0.3, 1, 0.2))).normalized() * r; i = len(v); v.extend([tuple(p - s), tuple(p + s), tuple(q + s), tuple(q - s)]); f.append((i, i + 1, i + 2, i + 3))
    rays = [A.lerp(B, t / 6).lerp(C, 0) * 0 + (B.lerp(C, t / 6)) for t in range(7)]
    for r in rays: tri(A, r)
    for k in range(1, n):
        t = k / n
        for i in range(6): p, q = A.lerp(rays[i], t), A.lerp(rays[i + 1], t); mid = (p + q) / 2 + (A - (p + q) / 2) * 0.08; tri(p, mid); tri(mid, q)
    me = D.meshes.new('web'); me.from_pydata(v, [], f); me.materials.append(m); o = D.objects.new('web', me); bpy.context.collection.objects.link(o)
