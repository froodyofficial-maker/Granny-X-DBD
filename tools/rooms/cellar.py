# the cellar: PH=<scans> python3 cellar.py <out.png> [height] [samples]
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
OUT, H, SPP = sys.argv[1], int((sys.argv + ['', '360'])[2] or 360), int((sys.argv + ['', '', '32'])[3] or 32); random.seed(9); S = reset(); ASP = 2.34
stone = mat('stone', 'old_stone_wall', 2.6, (0.72, 0.70, 0.68), 0.55, 0.6, damp=0.8, grime=0.9, bump=2.2); brick = mat('brick', 'broken_brick_wall', 2.4, (0.5, 0.5, 0.5), 0.42, 0.5, damp=0.8, grime=0.8, bump=2)
floor = mat('floor', 'worn_cracked_plaster', 2.6, (0.42, 0.38, 0.33), 0.5, 0.5, rough=-0.15, bump=1.6, grime=0.9, damp=0.7); beam = mat('beam', 'wood_planks_dirt', 1.5, (0.5, 0.45, 0.42), 0.6, 0.5, bump=2, grime=0.8, rot=(0, 0, math.pi / 2)); post = mat('post', 'wood_planks_dirt', 1.5, (0.5, 0.45, 0.42), 0.6, 0.5, bump=2, grime=0.8)
iron = plain('iron', (.05, .045, .04), .55, .9); X, Y0, Y1, Z = 2.9, -1.6, 6.2, 2.62
box(-X, X, Y0, Y1, -.1, 0, floor); box(-X - .3, -X, Y0, Y1, 0, Z, stone); box(X, X + .3, Y0, Y1, 0, Z, stone)
WX0, WX1, WZ0, WZ1 = -1.75, -.75, 1.75, 2.3 # a slit of a window under the ceiling, in the far wall
SX0, SX1 = 1.35, 2.55 # the stairs go up through the far wall on the right
for a in ((-X, WX0, 0, Z), (WX1, SX0, 0, Z), (WX0, WX1, 0, WZ0), (WX0, WX1, WZ1, Z), (SX1, X, 0, Z), (SX0, SX1, 2.35, Z)): box(a[0], a[1], Y1, Y1 + .35, a[2], a[3], brick)
for i in range(4): x = WX0 + (WX1 - WX0) * (i + .5) / 4; bpy.ops.mesh.primitive_cylinder_add(radius=.011, depth=.6, location=(x, Y1 + .12, 2.02)); bpy.context.object.data.materials.append(iron)
for i in range(11): box(SX0 + .04, SX1 - .04, Y1 - .55 + i * .25, Y1 - .27 + i * .25, i * .2 + .16, i * .2 + .2, beam, .006); box(SX0 + .04, SX1 - .04, Y1 - .32 + i * .25, Y1 - .30 + i * .25, i * .2, i * .2 + .17, beam)
for x in (SX0, SX1 - .05): o = box(x, x + .05, 0, 3.6, -.14, .14, post, .005); o.location = (0, Y1 - .55, .1); o.rotation_euler = (math.radians(38.7), 0, 0)
box(SX0 - .3, SX0, Y1 + .35, Y1 + 3, 0, 5, stone); box(SX1, SX1 + .3, Y1 + .35, Y1 + 3, 0, 5, stone); box(SX0 - .3, SX1 + .3, Y1 + 3, Y1 + 3.3, 0, 5, stone)
for i in range(9): y = Y0 + .4 + i * .92; box(-X, X, y - .07, y + .07, Z - .21, Z, beam, .012)
box(-X, X, Y0, Y1, Z, Z + .06, post); box(-.42, -.24, 3.55, 3.73, 0, Z - .2, post, .015); box(-X, X, 3.52, 3.76, Z - .42, Z - .2, beam, .015)
# pipes along the ceiling, a drain in the floor
for z, y, r in ((2.28, 5.9, .035), (2.18, 5.95, .022)): bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=2 * X, location=(0, y, z), rotation=(0, math.pi / 2, 0)); bpy.context.object.data.materials.append(iron)
P = lambda *a, **k: model(*a, **{'dark': .6, **k})
P('worn_metal_rack', (-X + .38, 3.1, 0), 90, 1.95); P('wine_bottles_01', (-X + .38, 2.9, 1.02), 80, .32); P('metal_toolbox', (-X + .4, 3.45, .56), 95, .24); P('barrel_stove', (-1.75, 5.3, 0), 160, 1.0); P('wine_barrel_01', (.55, 5.5, 0), 10, .95); P('painted_wooden_table', (-2.3, 1.75, 0), 88, .78)
P('vintage_oil_lamp', (-2.25, 1.95, .78), 30, .36); P('Lantern_01', (.55, 5.45, .95), 40, .32); P('wooden_crate_01', (2.35, 4.3, 0), 24, .5); P('vintage_suitcase', (2.35, 4.32, .5), 60, .38); P('Rockingchair_01', (-.95, 4.75, 0), 205, 1.05); P('sledgehammer_01', (-.12, 3.42, 0), 10, .9, tilt=(10, 4)); P('wooden_ladder', (X - .3, 2.6, 0), 88, 2.3, tilt=(0, -9)); P('Barrel_01', (2.45, 5.25, 0), 30, .9)
web = plain('web', (.5, .52, .56), 1); cobweb((-X, Y1 - .02, 2.4), (-X + .8, Y1 - .02, 2.4), (-X, Y1 - .02, 1.6), web); cobweb((-.42, 3.5, 2.2), (-1.1, 3.5, 2.2), (-.42, 3.5, 1.5), web); cobweb((X, 3.5, 2.2), (X - .7, 3.5, 2.2), (X, 3.5, 1.5), web)
moon, fire = (.45, .64, 1.0), (1, .44, .14); d = Vector((.33, -1, -.50)); light('SUN', (-3, 10, 5), 40, moon, .01, to=tuple(Vector((-3, 10, 5)) + d)); light('AREA', ((WX0 + WX1) / 2, Y1 + .5, 2.15), 260, moon, .9, to=(-.6, 2, .4)); light('AREA', (1.95, Y1 + 2.6, 4.7), 620, (.5, .66, 1), .9, to=(1.95, Y1 - .4, 0))
light('POINT', (-2.25, 1.95, 1.02), 70, fire, .03); light('POINT', (.42, 5.2, 1.12), 46, fire, .03); light('AREA', (.6, -1.4, 2.4), 85, (.40, .52, .82), 2.6, to=(.4, 3.5, .7)); light('POINT', (-1.62, 5.05, 0.45), 22, (1, .3, .06), .08)
light('AREA', (-.4, 4.6, 2.3), 40, (.40, .55, .95), 2.4, to=(-.4, 5.4, 0)); light('AREA', (2.2, 3.4, 2.3), 26, (.42, .56, .95), 1.6, to=(2.6, 3.6, 0))
cam = camera((-.35, -1.35, 1.38), (.22, 4, 1.22), 38, ASP); cam.data.dof.use_dof = True; cam.data.dof.focus_distance = 5.2; cam.data.dof.aperture_fstop = 2.4
render(OUT, H, ASP, SPP, exposure=0.8); print('OK')
