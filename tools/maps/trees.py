# scanned trees -> pictures for the wood behind the wall: PH=.. python3 trees.py <outdir> name:model[:bare] ...  (colour with clear background + a normal map, seen from the side)
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../rooms'))
from common import *
import numpy as np
OUT = sys.argv[1]
for a in sys.argv[2:]:
    name, n, *o = a.split(':'); S = reset(); D2 = bpy.data; bpy.ops.import_scene.gltf(filepath=f'{PH}/m/{n}/{n}.gltf'); bpy.context.view_layer.update(); obs = [o for o in D2.objects if o.type == 'MESH']
    print(n, [(q.name, [round(v, 1) for v in q.dimensions], len(q.data.polygons), [s.material.name for s in q.material_slots]) for q in obs][:12], flush=True)
    if 'list' in o: continue
    pick = [q for q in obs if not any(x.startswith('=') for x in o) or any(x[1:] in q.name for x in o if x.startswith('='))]
    for q in obs:
        if q not in pick: q.hide_render = True
    if 'bare' in o:
        for m in D2.materials:
            if any(w in m.name.lower() for w in ('leaf', 'leaves', 'twig', 'flower', 'foliage', 'branch_01')):
                m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); t = nt.nodes.new('ShaderNodeBsdfTransparent'); q = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(t.outputs[0], q.inputs[0])
    P = [q.matrix_world @ Vector(c) for q in pick for c in q.bound_box]; x0, x1, z0, z1 = min(p.x for p in P), max(p.x for p in P), min(p.z for p in P), max(p.z for p in P); H = z1 - max(z0, 0); W = x1 - x0; asp = 1 if W > H * .7 else .5; h = max(H, W / asp) * 1.01
    c = D2.cameras.new('c'); co = D2.objects.new('c', c); bpy.context.collection.objects.link(co); c.type = 'ORTHO'; c.ortho_scale = h; co.location = ((x0 + x1) / 2, -60, h / 2); co.rotation_euler = (math.pi / 2, 0, 0); S.camera = co; c.clip_end = 200
    S.render.film_transparent = True; S.render.resolution_x, S.render.resolution_y = (1024 if asp == 1 else 512, 1024); S.cycles.samples = 24; S.cycles.use_denoising = False; S.view_settings.view_transform = 'Standard'; S.cycles.transparent_max_bounces = 160; S.cycles.max_bounces = 3
    for m in D2.materials:
        b = next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None) if m.use_nodes else None
        if b: b.inputs['Roughness'].default_value = .95; b.inputs['Specular IOR Level'].default_value = 0
    w = D2.worlds.new('W'); S.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background'].inputs; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
    sun = D2.objects.new('s', D2.lights.new('s', 'SUN')); bpy.context.collection.objects.link(sun); sun.data.angle = .05
    def shot(k, amb, e, d): bg[0].default_value = (1, 1, 1, 1); bg[1].default_value = amb; sun.data.energy = e; sun.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'{OUT}/{name}_{k}.png'; bpy.ops.render.render(write_still=True)
    shot('amb', 1, 0, (0, 0, -1)) # colour x how open each bit is to the sky
    white = D2.materials # then lit from the right, the left and the front, one picture each: the game mixes them for wherever the moon stands
    shot('r', 0, 3, (-1, .25, -.5)); shot('l', 0, 3, (1, .25, -.5)); shot('f', 0, 3, (0, 1, -.5)); print('W', name, round(h, 2), round(W, 2), flush=True)
