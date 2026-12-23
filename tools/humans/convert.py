# 1.9.0: Microsoft Rocketbox avatar (MIT, github.com/microsoft/Microsoft-Rocketbox) -> public/models/h_<name>.glb
#   python3 convert.py <Rocketbox root> <Avatar folder name> <out name> [texture size]        (needs: pip install bpy pillow numpy)
# Keeps the high-poly mesh and the whole skeleton; colour + normal + packed roughness as WebP; hair / lashes stay alpha-tested.
import bpy, sys, os, glob, tempfile
import numpy as np
from PIL import Image
root, av, name = sys.argv[1:4]; SZ = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
d = f'{root}/Assets/Avatars/Adults/{av}'; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models', f'h_{name}.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{av}.fbx')
for o in list(bpy.data.objects):
    if o.type not in ('MESH', 'ARMATURE'): bpy.data.objects.remove(o)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
arm.animation_data_clear()
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
for pb in arm.pose.bones: pb.matrix_basis.identity()
tmp = tempfile.mkdtemp()
def tex(kind, ch):
    f = glob.glob(f'{d}/Textures/*_{kind}_{ch}.tga'); return Image.open(f[0]) if f else None
def save(im, n, size, **k):
    im = im.resize((size, size), Image.LANCZOS) if im.width != size else im
    p = f'{tmp}/{n}.png'; im.save(p); i = bpy.data.images.load(p); i.name = n; return i
for m in bpy.data.materials:
    kind = 'body' if 'body' in m.name else 'head' if 'head' in m.name else 'opacity'
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    ou = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(bs.outputs[0], ou.inputs[0])
    c = tex(kind, 'color'); alpha = kind == 'opacity'
    ci = nt.nodes.new('ShaderNodeTexImage'); ci.image = save(c.convert('RGBA' if alpha else 'RGB'), f'{kind}_c', 1024 if alpha else SZ); nt.links.new(ci.outputs[0], bs.inputs['Base Color'])
    if alpha: nt.links.new(ci.outputs[1], bs.inputs['Alpha']); m.blend_method = 'CLIP'; m.alpha_threshold = 0.4
    n = tex(kind, 'normal')
    if n:
        ni = nt.nodes.new('ShaderNodeTexImage'); ni.image = save(n.convert('RGB'), f'{kind}_n', SZ // 2); ni.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(ni.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    s = tex(kind, 'specular')
    if s:
        g = np.asarray(s.convert('L').resize((SZ // 4, SZ // 4)), np.float32) / 255
        lo, hi = np.percentile(g, 2), np.percentile(g, 98); g = np.clip((g - lo) / max(.02, hi - lo), 0, 1)
        r = (0.62 - 0.24 * g) if kind == 'head' else (0.93 - 0.4 * g)      # skin 0.38-0.62, cloth 0.53-0.93
        rgb = np.zeros((*r.shape, 3), np.uint8); rgb[..., 0] = 255; rgb[..., 1] = (r * 255).astype(np.uint8)
        ri = nt.nodes.new('ShaderNodeTexImage'); ri.image = save(Image.fromarray(rgb), f'{kind}_r', SZ // 4); ri.image.colorspace_settings.name = 'Non-Color'
        sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(ri.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], bs.inputs['Roughness']); nt.links.new(sp.outputs[2], bs.inputs['Metallic'])
    else: bs.inputs['Roughness'].default_value = 0.6; bs.inputs['Metallic'].default_value = 0
# a second, light mesh on the same skeleton: phones always, computers from a distance
hi = [o for o in bpy.data.objects if o.type == 'MESH'][0]; hi.name = 'hi'
lo = hi.copy(); lo.data = hi.data.copy(); lo.name = 'lo'; bpy.context.scene.collection.objects.link(lo)
md = lo.modifiers.new('dec', 'DECIMATE'); md.ratio = 0.3; bpy.context.view_layer.objects.active = lo
while lo.modifiers[0].name != 'dec': bpy.ops.object.modifier_move_up(modifier='dec')
bpy.ops.object.modifier_apply(modifier='dec')
print('tris', len(hi.data.polygons), len(lo.data.polygons))
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=82, export_animations=False, export_skins=True, export_morph=False, export_yup=True, export_tangents=False)
print('OK', name, os.path.getsize(out) // 1024, 'KB')
