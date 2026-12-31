# the hall: PH=<scans> python3 hall.py <out.png> [height] [samples]
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT, H, SPP = sys.argv[1], int((sys.argv + ['', '360'])[2] or 360), int((sys.argv + ['', '', '32'])[3] or 32); random.seed(4); S = reset(); ASP = 2.34
def damask(n, l, tc, cur): # faded pattern on the paper, worn away in patches
    im = img(os.environ.get('DAMASK', PH + '/damask.png')); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / 0.62,) * 3; l.new(tc.outputs['Object'], mp.inputs[0]); t = n.new('ShaderNodeTexImage'); t.image = im; t.projection = 'BOX'; l.new(mp.outputs[0], t.inputs[0])
    ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.7; ns.inputs['Detail'].default_value = 10; ns.inputs['Roughness'].default_value = 0.7; l.new(tc.outputs['Object'], ns.inputs[0]); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.36; r.color_ramp.elements[1].position = 0.6; l.new(ns.outputs[0], r.inputs[0])
    k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; l.new(t.outputs[0], k.inputs[0]); l.new(r.outputs[0], k.inputs[1]); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; l.new(k.outputs[0], mx.inputs[0]); l.new(cur, mx.inputs[6]); mx.inputs[7].default_value = (0.36, 0.42, 0.40, 1); return mx.outputs[2]
paper = mat('paper', 'decrepit_wallpaper', 2.4, (0.62, 0.72, 0.66), 0.75, 0.95, over=damask, damp=0.85, grime=0.8, bump=1.2)
floor = mat('floor', 'old_wooden_floor_02', 2.2, (0.55, 0.50, 0.46), 0.55, 0.62, rough=0.04, bump=1.4, grime=0.8, rot=(0, 0, math.pi / 2))
plaster = mat('ceil', 'dirty_concrete', 3, (0.8, 0.78, 0.7), 0.6, 0.8, damp=0.9, grime=0.6)
wood = mat('wood', 'dark_wood', 1.6, (0.42, 0.36, 0.33), 0.5, 0.5, bump=0.5, grime=0.9, rot=(0, math.pi / 2, 0)); woodh = mat('woodh', 'dark_wood', 1.6, (0.42, 0.36, 0.33), 0.5, 0.5, bump=0.5, grime=0.9, rot=(0, 0, math.pi / 2))
rug = mat('rug', 'dirty_carpet', 0.7, (0.62, 0.2, 0.17), 1.2, 1.3, bump=1.5, grime=0.5); dark = plain('dark', (0.004, 0.004, 0.005), 1); X, Y0, Y1, Z = 1.75, -1.6, 9.0, 3.05
box(-X - .3, X + .3, Y0, 14, -.1, 0, floor); box(-X - .3, X + .3, Y0, Y1, Z, Z + .1, plaster); box(-X - .2, -X, Y0, Y1, 0, Z, paper)
WY0, WY1, WZ0, WZ1 = 4.35, 5.85, 0.95, 2.62 # the window in the right wall
box(X, X + .28, Y0, WY0, 0, Z, paper); box(X, X + .28, WY1, Y1, 0, Z, paper); box(X, X + .28, WY0, WY1, 0, WZ0, paper); box(X, X + .28, WY0, WY1, WZ1, Z, paper)
DX0, DX1, DZ = -0.42, 0.78, 2.2 # the doorway at the end
box(-X, DX0, Y1, Y1 + .18, 0, Z, paper); box(DX1, X, Y1, Y1 + .18, 0, Z, paper); box(DX0, DX1, Y1, Y1 + .18, DZ, Z, paper)
box(-3, 3, 13.4, 13.5, 0, 3, paper); box(-3, -2.9, Y1, 13.5, 0, 3, paper); box(2.9, 3, Y1, 13.5, 0, 3, paper); box(-3, 3, Y1 + .18, 13.5, 3, 3.1, plaster) # the room beyond
# panelling: raised fields between stiles, a rail and a cap
def panel(side, y0, y1):
    s = -1 if side == 'L' else 1; x = s * X; n = max(1, round((y1 - y0) / 0.62)); w = (y1 - y0) / n; b = lambda a, c, y, yy, z, zz, bv=.004, m=wood: box(min(x - s * a, x - s * c), max(x - s * a, x - s * c), y, yy, z, zz, m, bv)
    b(0, .018, y0, y1, 0, .98, 0); b(.018, .034, y0, y1, .16, .24, .004, woodh); b(.018, .034, y0, y1, .86, .95, .004, woodh)
    for i in range(n + 1): yy = y0 + i * w; b(.018, .034, max(y0, yy - .045), min(y1, yy + .045), .24, .86)
    for i in range(n): b(.018, .030, y0 + i * w + .085, y0 + (i + 1) * w - .085, .285, .815, .012)
    base = [(0, 0), (.05, 0), (.05, .13), (.038, .15), (.034, .165), (0, .165)]; cap = [(0, .945), (.045, .945), (.062, .965), (.062, .985), (.05, 1.0), (0, 1.0)]
    A, B = ((x, y1, 0), (x, y0, 0)) if side == 'L' else ((x, y0, 0), (x, y1, 0)); [profile(p, A, B, woodh) for p in (base, cap)]
panel('L', Y0, Y1); panel('R', Y0, WY0 - .12); panel('R', WY1 + .12, Y1); crown = [(0, Z), (.13, Z), (.13, Z - .025), (.10, Z - .04), (.06, Z - .09), (.03, Z - .12), (.03, Z - .145), (0, Z - .145)]
profile(crown, (-X, Y1, 0), (-X, Y0, 0), woodh); profile(crown, (X, Y0, 0), (X, Y1, 0), woodh); profile(crown, (X, Y1, 0), (-X, Y1, 0), woodh)
for x0, x1, z0, z1 in ((DX0 - .13, DX0, 0, DZ + .02), (DX1, DX1 + .13, 0, DZ + .02), (DX0 - .16, DX1 + .16, DZ, DZ + .17)): box(x0, x1, Y1 - .035, Y1, z0, z1, wood, .008)
box(DX0, DX0 + .03, Y1, Y1 + .18, 0, DZ, wood); box(DX1 - .03, DX1, Y1, Y1 + .18, 0, DZ, wood)
door = [box(0, 1.1, -.02, .02, 0, 2.14, wood, .003)] + [box(.12 + i * .46, .5 + i * .46, -.034, .034, z0, z1, wood, .014) for i in (0, 1) for z0, z1 in ((.18, .82), (.98, 1.98))]; e = D.objects.new('door', None); bpy.context.collection.objects.link(e)
for o in door: o.parent = e
e.location = (DX0 + .02, Y1 + .16, .01); e.rotation_euler = (0, 0, math.radians(72))
bpy.ops.mesh.primitive_uv_sphere_add(radius=.03, location=(1.02, -.06, 1.02)); k = bpy.context.object; k.parent = e; k.data.materials.append(plain('brass', (.35, .22, .08), .35, 1))
# a second door on the left, shut
for y0, y1, z0, z1 in ((2.35, 2.48, 0, 2.2), (3.52, 3.65, 0, 2.2), (2.31, 3.69, 2.2, 2.36)): box(-X, -X + .06, y0, y1, z0, z1, wood, .008)
box(-X, -X + .045, 2.48, 3.52, 0, 2.2, wood); [box(-X + .045, -X + .062, 2.6 + i * .44, 2.98 + i * .44, z0, z1, wood, .012) for i in (0, 1) for z0, z1 in ((.18, .82), (.98, 2.05))]
bpy.ops.mesh.primitive_uv_sphere_add(radius=.03, location=(-X + .1, 3.42, 1.0)); bpy.context.object.data.materials.append(D.materials['brass'])
# the window: casing, sill, muntins, dirty glass left out (the beam is live), torn curtains
wm = wood; box(X - .03, X + .02, WY0 - .11, WY0, WZ0 - .05, WZ1 + .11, wm, .008); box(X - .03, X + .02, WY1, WY1 + .11, WZ0 - .05, WZ1 + .11, wm, .008); box(X - .03, X + .02, WY0 - .11, WY1 + .11, WZ1, WZ1 + .13, wm, .008); box(X - .09, X + .1, WY0 - .15, WY1 + .15, WZ0 - .05, WZ0, wm, .008)
for i in range(1, 3): y = WY0 + (WY1 - WY0) * i / 3; box(X + .12, X + .15, y - .014, y + .014, WZ0, WZ1, wm, .003)
for i in range(1, 4): z = WZ0 + (WZ1 - WZ0) * i / 4; box(X + .12, X + .15, WY0, WY1, z - (.03 if i == 2 else .013), z + (.03 if i == 2 else .013), wm, .003)
cloth = plain('cloth', (.09, .085, .075), .95); 
def curtain(y0, y1, sway):
    v = []; f = []; NU, NV = 60, 40
    for j in range(NV + 1):
        t = j / NV; low = 0.0
        for i in range(NU + 1): u = i / NU; pinch = 1 - .25 * math.sin(t * math.pi); y = (y0 + y1) / 2 + (y0 - (y0 + y1) / 2 + (y1 - y0) * u) * pinch + sway * t; x = X - .10 - .045 * math.sin(u * 38 + math.sin(t * 5) * .8) * (0.5 + t); z = WZ1 + .16 - t * (2.35 - .16 * abs(math.sin(u * 17)) * (t > .9)); v.append((x, y, z))
    for j in range(NV):
        for i in range(NU):
            if (j > NV * .62 and math.sin(i * 1.9) * math.sin(j * .9 + i * .3) > .55): continue
            a = j * (NU + 1) + i; f.append((a, a + 1, a + NU + 2, a + NU + 1))
    me = D.meshes.new('cur'); me.from_pydata(v, [], f); me.materials.append(cloth); [setattr(p, 'use_smooth', True) for p in me.polygons]; o = D.objects.new('cur', me); bpy.context.collection.objects.link(o)
curtain(WY0 - .28, WY0 + .22, -.05); curtain(WY1 - .2, WY1 + .3, .06); box(X - .12, X - .09, WY0 - .4, WY1 + .4, WZ1 + .15, WZ1 + .18, D.materials['brass'], .01)
# the runner, not quite straight
v = []; f = []; N = 90
for j in range(N + 1):
    for i in range(13): x = -.55 + i / 12 * 1.1; y = -1.5 + j / N * 9.6; v.append((x + .05 * math.sin(y * 1.1) + .02, y, .008 + max(0, .03 * math.exp(-((y - 3.1 - x * .3) / .07) ** 2)) + .012 * math.exp(-((y - 6.2 + x * .5) / .1) ** 2)))
for j in range(N):
    for i in range(12): a = j * 13 + i; f.append((a, a + 1, a + 14, a + 13))
me = D.meshes.new('rug'); me.from_pydata(v, [], f); me.materials.append(rug); bd = plain('edge', (.10, .075, .035), .95); me.materials.append(bd); [setattr(p, 'use_smooth', True) for p in me.polygons]
for q, p in enumerate(me.polygons): p.material_index = 1 if q % 12 in (1, 10) else 0
o = D.objects.new('rug', me); bpy.context.collection.objects.link(o)
# furniture, on both sides
model('vintage_grandfather_clock_01', (-X + .24, 6.9, 0), 90, 2.15, dark=.6); model('ClassicConsole_01', (-X + .25, 4.75, 0), 90, .82, dark=.6)
model('brass_candleholders', (-X + .24, 4.55, .82), 60, .34, dark=.7); model('antique_ceramic_vase_01', (-X + .25, 5.12, .82), 20, .3, dark=.6); model('ornate_mirror_01', (-X + .05, 4.75, 1.2), 90, 1.0, dark=.6)
model('wheelchair_01', (1.12, 7.3, 0), 205, .98, dark=.6); model('ArmChair_01', (1.2, 2.55, 0), -118, 1.02, dark=.5); model('Chandelier_01', (0.05, 3.9, 2.12), 15, .9, dark=.6); box(.045, .055, 3.895, 3.905, 2.9, Z, D.materials['brass'])
for n, y, z, h, t in (('fancy_picture_frame_01', 1.55, 1.42, .72, 3), ('hanging_picture_frame_01', .55, 1.5, .46, -2), ('hanging_picture_frame_03', 5.95, 1.5, .5, 2), ('hanging_picture_frame_02', 8.1, 1.5, .5, -5)): model(n, (-X + .03, y, z), 90, h, (0, t) if 0 else (0, 0), dark=.55)
model('hanging_picture_frame_01', (X - .03, 3.4, 1.5), -90, .55, dark=.5); model('vintage_suitcase', (-1.35, 8.35, 0), 70, .42, dark=.5); model('wooden_crate_01', (1.35, 8.55, 0), 12, .4, dark=.5)
web = plain('web', (.5, .52, .56), 1); [cobweb((s * X, y, Z - .14), (s * (X - .5), y, Z - .14), (s * X, y, Z - .75), web) for s, y in ((-1, 6.4), (1, 6.3), (-1, 2.2))]; cobweb((X, 8.98, Z - .14), (X - .6, 8.98, Z - .14), (X, 8.98, Z - .8), web)
# light: the moon through the window, its bounce, a candle dying on the console, something cold in the room at the end
moon = (.50, .68, 1.0); d = Vector((-1, -.16, -.43)); light('SUN', (6, 6, 4), 34, moon, .009, to=tuple(Vector((6, 6, 4)) + d)); light('AREA', (X + .35, (WY0 + WY1) / 2, 1.85), 130, moon, 1.4, to=(-1, 4.9, .9))
light('POINT', (-X + .27, 4.46, 1.24), 14, (1, .47, .16), .02); light('POINT', (-X + .2, 4.63, 1.24), 9, (1, .47, .16), .02); light('AREA', (1.9, 11.5, 2.6), 130, (.42, .62, 1.0), .8, to=(-.4, 12, 0)); light('AREA', (.2, -1.45, 2.9), 26, (.40, .54, .86), 2.2, to=(0, 4, .8)); light('AREA', (.3, 7.6, 2.95), 14, (.42, .58, .95), 1.2, to=(.3, 7.6, 0))
cam = camera((-.62, -1.05, 1.42), (-.02, 5, 1.28), 37, ASP); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 6.0; cam.data.dof.aperture_fstop = 2.2
render(OUT, H, ASP, SPP, exposure=1.15); print('OK')
