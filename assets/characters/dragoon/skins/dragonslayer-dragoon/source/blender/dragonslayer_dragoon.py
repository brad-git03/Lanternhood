"""Build and render Dragonslayer Dragoon skin from dragoon-rig.blend."""
import bpy, sys, subprocess, tempfile
from pathlib import Path
from math import radians
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'

clips = {
    'idle': [180, 160, 170, 160, 170, 160],
    'walk': [72] * 8,
    'attack': [95, 110, 60, 55, 75, 75, 100],
    'cast': [100, 95, 90, 70, 90],
    'skyward-leap': [80, 70, 80, 80, 70, 55, 90, 100, 110],
    'piercing-skewer': [100, 115, 90, 55, 75, 75, 80, 100],
    'dragonrend-sweep': [100, 95, 65, 65, 55, 50, 85, 85, 110],
    'death': [70, 90, 100, 95, 95, 0],
}

T = M.Translation
def rot(axis, angle):
    return M.Rotation(radians(angle), 4, axis)

def color(hexcode):
    def linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(linear(i / 255) for i in bytes.fromhex(hexcode)) + (1.0,)

def set_toon(name, steps):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes
    n.clear()
    nodes = []
    for i, typ in enumerate(['BsdfDiffuse', 'ShaderToRGB', 'ValToRGB', 'Emission', 'OutputMaterial']):
        node = n.new('ShaderNode' + typ)
        node.location = (i * 265, 0)
        if nodes:
            mat.node_tree.links.new(nodes[-1].outputs[0], node.inputs[0])
        nodes.append(node)
    nodes[0].inputs[0].default_value = (1, 1, 1, 1)
    ramp = nodes[2].color_ramp
    ramp.interpolation = 'CONSTANT'
    ramp.elements[1].position = 0.76
    ramp.elements.new(0.32)
    for element, hexcode in zip(ramp.elements, steps.split()):
        element.color = color(hexcode)
    mat.diffuse_color = ramp.elements[1].color
    return mat

def attach(o, bone, local):
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ local
    return o

def add_mesh(name, verts, faces, mat_name, bone, local=M.Identity(4)):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(bpy.data.materials[mat_name])
    o = bpy.data.objects.new(name, data)
    bpy.data.collections[body].objects.link(o)
    return attach(o, bone, local)

def apply_dragonslayer_skin():
    # Exact Dragonslayer Dragoon palette: fiery crimson dragon scales, breastplate & cape,
    # dark gunmetal-slate dragon helm & greaves, warm gold trim rivets.
    palette = {
        'blue':   '681822 b82d38 f25757',  # crimson dragon-scale cuirass, tassets & cape
        'red':    '4a1019 8f1d28 d93d44',  # deep blood-crimson collar & horn crest
        'silver': '2c3645 4d5c73 7c90ad',  # gunmetal-steel dragon helm & pauldrons
        'steel':  '222a36 3d4a5e 667894',  # dark forged-steel gauntlets & greaves
        'iron':   '181d26 2b3342 485469',  # obsidian-iron under-armor
        'gold':   '9e6324 e6a13c ffd670',  # warm dragon-gold studs & trim
    }
    for name, steps in palette.items():
        set_toon(name, steps)

    # Add bold swept crimson-black dragon horns rising cleanly off the sides of the helm
    for side, s in [('L', 1), ('R', -1)]:
        hv = [
            (4.6 * s, 0.5, 4.2), (6.4 * s, 1.2, 4.4), (5.5 * s, 3.0, 5.2), (4.4 * s, 2.2, 5.8),
            (8.6 * s, 3.6, 8.2), (9.8 * s, 4.4, 8.8), (8.8 * s, 5.4, 9.6), (7.6 * s, 4.6, 9.2),
            (10.8 * s, 6.2, 12.2),
        ]
        hf = [
            (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
            (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8),
        ]
        add_mesh('DragonHorn_' + side, hv, hf, 'blue', 'Head')

def export_skin(tmp):
    cols = bpy.data.collections
    for c in cols:
        if c.name != body and c.name not in ('Rig', 'Iso_Cameras'):
            c.hide_viewport = c.hide_render = True

    originals = [o for o in cols[body].objects if o.type == 'MESH']
    for o in originals:
        o.hide_render = True

    stage_cam_data = bpy.data.cameras.new('DragonslayerAtlas')
    stage = bpy.data.objects.new('DragonslayerAtlas', stage_cam_data)
    cols['Iso_Cameras'].objects.link(stage)
    stage.data.type = 'ORTHO'
    stage.location = (0, 0, 150)

    pool = []
    for cell in range(40):
        copies = []
        for o in originals:
            c = bpy.data.objects.new(f'DSInst{cell}_{o.name}', o.data)
            cols[body].objects.link(c)
            copies.append(c)
        pool.append(copies)

    sun = bpy.data.objects['Key']
    sun.parent = stage

    W, H = 112, 96
    for name, durs in clips.items():
        n = len(durs)
        rig.animation_data.action = bpy.data.actions[name]
        for i in range(n):
            scene.frame_set(i + 1)
            for row, d in enumerate(directions):
                cam = bpy.data.objects[d]
                view = T(((i - (n - 1) / 2) * W, (1.5 - row) * H, 150)) @ cam.matrix_world.inverted()
                for o, copy in zip(originals, pool[row * n + i]):
                    copy.matrix_world = view @ o.matrix_world
        for cell, items in enumerate(pool):
            hide = cell >= 4 * n
            for copy in items:
                copy.hide_render = hide
        scene.camera = stage
        scene.render.resolution_x = n * W
        scene.render.resolution_y = 4 * H
        stage.data.ortho_scale = n * W
        scene.render.filepath = str(tmp / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered Dragonslayer Dragoon', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([py, str(folder / 'pack.py'), str(tmp)], check=True)

scene = bpy.context.scene
rig = bpy.data.objects['Dragoon']
apply_dragonslayer_skin()

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'dragonslayer-dragoon-rig.blend'))

with tempfile.TemporaryDirectory(dir=folder) as tmp:
    export_skin(Path(tmp))
