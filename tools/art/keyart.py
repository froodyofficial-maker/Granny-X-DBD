# key art: MODE=thumb (16:9), banner (4:1, the subject inside the middle 62%), icon (square, her face). PH= GH= POSE= SKIN= MODE= python3 keyart.py out.png [width] [samples]
import sys, os; from stage import *
M = os.environ.get('MODE', 'thumb'); out, w, spp = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 640, int(sys.argv[3]) if len(sys.argv) > 3 else 24
S = reset(w, {'thumb': w * 9 // 16, 'banner': w // 4, 'icon': w}[M], spp); P = os.environ['POSE']; big = w > 1200
WALK = [(6, 40), (6, 27.7), (4.5, 22), (3.4, 15), (3.0, 10.5), (2.2, 7.2)]; b = bpy.context.scene.world.node_tree.nodes['Background'].inputs
if M == 'icon':
    b[0].default_value = (.004, .007, .016, 1); b[1].default_value = .5
    cast.add(f'{P}/f0000.jpg', V(0, 0, 0), .0, film, 2, 'granny'); H = float(os.environ.get('HY', 1.60)); F = (0, H, .1)
    light('AREA', (.95, H - .10, .45), F, 7.5, (1, .52, .20), .07, spread=1.0); light('AREA', (-.75, H + .55, -.55), F, 17, (.36, .58, 1), .12); light('AREA', (.8, H + .7, -.6), F, 5, (1, .42, .14), .12); light('AREA', (-1.3, H + .1, 1.2), F, .12, (.4, .6, 1), .6)
    camera((.05, H - .05, 1.10), (.012, H - .005, 0), 118, (0, H, .15), 5.6, .09)
else:
    house(9); ground(-9, 15, 6, 26, WALK, .015 if big else .03); cam = (2.95, .78, 17.95) if M == 'thumb' else (3.0, .95, 27.2)
    grass(-9, 15, 7, 25, WALK, 420000 if big else 90000); trees([(11.5, 9.5, .62, 2.2), (-15, 2, .8, .6), (22, -6, .9, 4)] + ([(8.4, 15.6, .5, 1.0)] if M == 'banner' else []))
    GX, GZ = (3.05, 15.0) if M == 'thumb' else (3.35, 14.3); cast.add(f'{P}/f0000.jpg', V(GX, -.03, GZ), .05, film, 2, 'granny')
    fog(-45, 45, -40, GZ - 2.2, 22, .006); fog(-30, 30, -5, 30, .9, .05, noise=1, name='mist'); fog(-9, 15, 6.6, GZ - 1.6, 9, .013, name='glow')
    b[0].default_value = (.05, .13, .36, 1); b[1].default_value = .085; face = (GX + .03, 1.66, GZ + .1)
    light('SUN', (18, 13, -6), (3, 0, 14), 1.5, (.36, .57, 1), .01)
    light('AREA', (2.2, 2.0, 4.6), (GX, 1.2, GZ), 330 if M == 'banner' else 42, (1, .38, .10), 1.0, h=1.9, spread=1.5); light('AREA', (GX - .4, 2.7, GZ - 4.2), (GX, 1.3, GZ), 34 if M == 'banner' else 0, (1, .42, .13), .5, spread=1.4)   # the hall behind her
    light('AREA', (GX - 1.25, 2.3, GZ - 1.5), (GX - .1, 1.5, GZ), 60, (.38, .58, 1), .2, spread=1.1)
    if M == 'thumb':   # close on her face, the house out of focus behind
        F = (GX, 1.57, GZ + .1); light('AREA', (GX + .95, 1.47, GZ + .45), F, 8.5, (1, .52, .20), .07, spread=1.0); light('AREA', (GX - .75, 2.12, GZ - .55), F, 20, (.36, .58, 1), .12); light('AREA', (GX + .8, 2.27, GZ - .6), F, 7, (1, .42, .14), .12)
        camera((GX - .42, 1.26, GZ + 1.42), (GX - .235, 1.565, GZ), 66, (GX, 1.58, GZ + .17), 2.8, .10)
    else:
        k = light('SPOT', (GX + 1.1, .75, GZ + 1.7), face, 120, (1, .55, .24), .05); k.data.spot_size = .24; k.data.spot_blend = .9          # a flashlight finds half her face
        cast.add(f'{P}/f0016.jpg', V(4.55, -.05, 21.0), 2.95, film, 2, 'mara'); light('AREA', (3.9, 1.5, 18.6), (4.55, .8, 21.0), 22, (1, .5, .2), .5); camera(cam, (GX - .55, 1.10, GZ), 47, (GX, 1.6, GZ), 2.8, .0)
render(out)
