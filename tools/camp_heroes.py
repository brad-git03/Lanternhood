"""Run in background Blender from repo root. Render padded source frames."""
import bpy, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
out=root/'.camp-render'
out.mkdir(exist_ok=True)
for h,act in zip(('warden','wizard','archer','rogue'),('tempered-strike','cast','attack','twin-strike')):
    bpy.ops.wm.open_mainfile(filepath=str(next(root.glob('assets/characters/*/source/blender/'+h+'-rig.blend'))))
    s=bpy.context.scene
    s.camera=bpy.data.objects['se' if h in ('warden','wizard','archer') else 'sw']
    bpy.data.objects['Key'].parent=s.camera
    print(h,[(c.name,c.hide_render) for c in bpy.data.collections],flush=True)
    rig=next(o for o in s.objects if o.type=='ARMATURE')
    if h=='warden':
        for obj in bpy.data.collections['Shield_LanternGuard'].objects:
            for prop in ('hide_render','hide_viewport'):
                obj.driver_remove(prop)
                setattr(obj,prop,False)
    s.render.resolution_x=s.render.resolution_y=512
    s.render.filter_size=1.1
    s.eevee.taa_render_samples=5
    s.camera.data.ortho_scale=74 if h=="rogue" else 70
    for clip,n,a in [('idle',8,'idle'),('select',10,act)]:
        rig.animation_data.action=bpy.data.actions[a]
        end=rig.animation_data.action.frame_range[1]
        for i in range(n):
            t=1+(end-1)*i/(n-1)
            if clip=='select' and i in (0,9): continue
            if h=='warden' and clip=='select':
                t=1+2*math.sin(math.pi*i/9)**1.6
            if h=='archer' and clip=='select':
                t=(0, .6, 1.4, 2.2, 2.9, 3, 3.5, 4, 5, 5)[i]
            s.frame_set(int(t),subframe=t%1)
            if h=='warden':
                from mathutils import Matrix
                hand=rig.pose.bones['Hand_R']
                up=53+4*math.sin(i*math.pi/4) if clip=='idle' else 53+28*math.sin(math.pi*i/9)
                hand.matrix=Matrix.Translation(hand.head) @ Matrix.Rotation(math.radians(-100),4,'Z') @ Matrix.Rotation(math.radians(-up),4,'X')
                hand.keyframe_insert(data_path='rotation_quaternion',frame=t)
            if clip=='select' and h in ('wizard','rogue'):
                from mathutils import Matrix, Vector
                axis=s.camera.matrix_world.to_quaternion() @ Vector((0,0,1))
                for side,direction in [('R',1),('L',-1)]:
                    if side=='L' and h=='wizard': continue
                    hand=rig.pose.bones['Hand_'+side]
                    pivot=Matrix.Translation(hand.head)
                    angle=direction*math.tau*min(1,i/5)
                    hand.matrix=pivot @ Matrix.Rotation(angle,4,axis) @ pivot.inverted() @ hand.matrix
                    hand.keyframe_insert(data_path='rotation_quaternion',frame=t)
            if h=='archer':
                import json
                sockets={}
                from bpy_extras.object_utils import world_to_camera_view
                for name in ('Bow','Nock','DrawTip'):
                    v=world_to_camera_view(s,s.camera,bpy.data.objects['Socket_'+name].matrix_world.translation)
                    sockets[name]=[round(512*(1-v.x)),round(512*(1-v.y))]
                (out/f'{h}-{clip}{i}.json').write_text(json.dumps(sockets))
            s.render.filepath=str(out/f'{h}-{clip}{i}.png')
            bpy.ops.render.render(write_still=True)

