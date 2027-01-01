# scanned plants -> cards: PH=.. python3 plants.py <outdir> name ... (each seen from the side, neutral light, clear background)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT = sys.argv[1]
for n in sys.argv[2:]:
    S = reset(); D2 = bpy.data; bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{n}/{n}.gltf'); bpy.context.view_layer.update(); roots = [o for o in D2.objects if o.type == 'MESH']; print(n, [(o.name, [round(v, 2) for v in o.dimensions], len(o.data.polygons)) for o in roots][:8])
    # the files lay several plants side by side: stand them in one clump
    for i, o in enumerate(roots): o.location = ((i % 3 - 1) * .03 * max(1, o.dimensions.x), (i // 3) * .02, 0)
    bpy.context.view_layer.update(); P = [o.matrix_world @ Vector(c) for o in roots for c in o.bound_box]; x0, x1, z1 = min(p.x for p in P), max(p.x for p in P), max(p.z for p in P); w = max(x1 - x0, z1 * 1.0) * 1.02
    for m in D2.materials:
        if m.use_nodes:
            b = next((q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED'), None)
            if b: b.inputs['Roughness'].default_value = .9; b.inputs['Specular IOR Level'].default_value = .1
    c = D2.cameras.new('c'); o = D2.objects.new('c', c); bpy.context.collection.objects.link(o); c.type = 'ORTHO'; c.ortho_scale = w; o.location = ((x0 + x1) / 2, -20, w / 2); o.rotation_euler = (math.pi / 2, 0, 0); S.camera = o; c.clip_end = 60
    light('SUN', (0, 0, 5), 2.2, (1, 1, 1), .6, to=(1, 3, 0)); S.render.film_transparent = True; S.render.resolution_x = S.render.resolution_y = 512; S.cycles.samples = 48; S.cycles.use_denoising = False; S.view_settings.view_transform = 'Standard'; W = D2.worlds.new('W'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); W.node_tree.nodes['Background'].inputs[1].default_value = .8
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.filepath = f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True); print('W', n, round(w, 2), round(z1, 2))
