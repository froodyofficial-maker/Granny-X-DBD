# Game Jolt thumbnail: she has come out of the house after you. PH= GH= POSE=<dir> python3 thumb.py out.png [width] [samples]
import sys, os; from stage import *
out, w, spp = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 480, int(sys.argv[3]) if len(sys.argv) > 3 else 40; S = reset(w, w * 9 // 16, spp); P = os.environ['POSE']
WALK = [(6, 40), (6, 27.7), (4.5, 22), (3.4, 15), (3.0, 10.5), (2.2, 7.2)]
house(7); ground(-9, 15, 6, 24, WALK, .025 if w < 900 else .015); grass(-9, 15, 7, 23.5, WALK, 90000 if w < 900 else 420000); trees([(11.5, 9.5, .62, 2.2), (-15, 2, .8, .6), (22, -6, .9, 4)])
GX, GZ = 3.72, 14.7
cast.add(f'{P}/f0003.jpg', V(GX, .02, GZ), .12, film, 2, 'granny')
fog(-45, 45, -40, 40, 22, .010); fog(-30, 30, -5, 30, 1.5, .09, noise=1, name='mist')
b = bpy.context.scene.world.node_tree.nodes['Background'].inputs; b[0].default_value = (.07, .15, .36, 1); b[1].default_value = .16
light('SUN', (18, 15, -6), (3, 0, 14), 1.5, (.46, .66, 1), .012)                         # the moon, over the east wing
light('AREA', (1.0, 2.2, 1.6), (3.4, 1.3, 14), 1500, (1, .43, .12), .9, h=1.8)            # the hall lamp, through the front door
light('AREA', (GX - 1.5, 3.1, GZ - 1.5), (GX, 1.55, GZ), 150, (.42, .64, 1), .25, spread=1.2)  # cold edge, left
light('AREA', (GX + 1.5, 2.5, GZ - 1.3), (GX, 1.45, GZ), 110, (.42, .64, 1), .25, spread=1.2)  # cold edge, right
light('AREA', (GX + 1.5, 1.05, GZ + 1.5), (GX, 1.66, GZ), 26, (1, .60, .30), .22, spread=1.0)   # a lantern low on one side: half a face
light('AREA', (GX - 2.2, 2.3, GZ + 2.4), (GX, 1.6, GZ), 7, (.45, .64, 1), 1.2)
camera((4.02, .95, 16.75), (3.22, 1.62, 14.7), 27, (GX, 1.68, GZ + .12), 2.0, .045)
render(out)
