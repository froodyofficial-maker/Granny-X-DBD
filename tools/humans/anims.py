# 1.9.0: Rocketbox motion capture (MIT) -> public/models/human_anims.bin : [u32 header length][JSON header][int16 data]
#   python3 anims.py <Rocketbox root>      local bone quaternions (parent space), pelvis in model space (+Z forward, metres), 30 fps, in place
import bpy, sys, os, json, struct, glob
import numpy as np
from mathutils import Matrix
root = sys.argv[1]; out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/models/human_anims.bin')
B = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [f'{s} {b}' for s in 'LR' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Finger0', 'Finger1', 'Finger2', 'Finger3', 'Finger4', 'Finger01', 'Finger11', 'Finger21', 'Finger31', 'Finger41', 'Thigh', 'Calf', 'Foot', 'Toe0')]
CL = dict(idle='idle_breathe_01', nervous='idle_nervous_01', walk='walk_neutral_01', run='run_fast_01', jog='run_neutral_01', limp='walk_bruised', hurtrun='run_injured')
YUP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
clips = []; data = []; off = 0
for sex in 'fm':
    for key, f in CL.items():
        p = glob.glob(f'{root}/Assets/Animations/*/{sex}_{f}.max.fbx')
        if not p: print('missing', sex, f); continue
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=p[0])
        a = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]; sc = bpy.context.scene
        act = [x for x in bpy.data.actions if x.name.startswith('Bip01|')][0]; f0, f1 = map(int, act.frame_range); f1 = min(f1, f0 + 240)
        loco = key in ('walk', 'run', 'jog', 'limp', 'hurtrun'); step = 1 if loco else 2
        Q = []; P = []
        for fr in range(f0, f1 + 1, step):
            sc.frame_set(fr); row = []
            for b in B:
                pb = a.pose.bones['Bip01 ' + b]
                M = YUP @ a.matrix_world @ pb.matrix if b == 'Pelvis' else pb.parent.matrix.inverted() @ pb.matrix
                l, q, s = M.decompose(); row.append((q.x, q.y, q.z, q.w))
                if b == 'Pelvis': P.append(tuple(l))
            Q.append(row)
        Q = np.array(Q); P = np.array(P); n = len(P)
        if loco: n -= 1                                   # the last frame repeats the first
        dist = float(np.linalg.norm((P[-1] - P[0])[[0, 2]])); dur = (len(P) - 1) * step / 30
        for ax in (0, 2): P[:, ax] -= np.linspace(P[0, ax], P[-1, ax], len(P)) if loco else P[:, ax].mean()
        Q = Q[:n]; P = P[:n]
        q16 = np.round(Q * 32767).astype('<i2').tobytes(); p16 = np.round(P * 10000).astype('<i2').tobytes()
        clips.append(dict(id=f'{sex}_{key}', n=n, fps=30 / step, loop=loco, speed=round(dist / dur, 3) if loco else 0, off=off)); data += [q16, p16]; off += len(q16) + len(p16)
        print(sex, key, n, 'frames', round(dist / dur, 2), 'm/s', 'hips', P[0].round(3))
h = json.dumps(dict(bones=B, clips=clips)).encode(); h += b' ' * (-(len(h) + 4) % 4)
open(out, 'wb').write(struct.pack('<I', len(h)) + h + b''.join(data)); print(os.path.getsize(out) // 1024, 'KB')
