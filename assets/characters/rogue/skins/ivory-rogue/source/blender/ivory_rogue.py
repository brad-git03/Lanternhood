"""Build and render the Ivory Rogue skin from rogue-rig.blend.
Run with:
  blender -b assets/characters/rogue/source/blender/rogue-rig.blend -P ivory_rogue.py -- python
"""
import bpy, sys, subprocess, tempfile
from pathlib import Path
from math import radians, cos, sin, pi
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'

clips = {
    'idle': [150, 120, 140, 120, 130, 130],
    'walk': [75] * 8,
    'attack': [50, 50, 55, 55, 50, 55],
    'attack-off': [50, 50, 55, 55, 50, 55],
    'twin-strike': [45, 45, 55, 45, 45, 55, 50, 55],
    'backstab': [55, 55, 55, 65, 60, 50, 50, 55],
    'fan-of-knives': [55, 55, 50, 50, 50, 65, 55, 55],
    'shadow-evade': [50, 55, 65, 55, 50, 50],
    'sonic-slash': [55, 50, 50, 55, 50, 55, 80, 65],
    'death': [85, 95, 100, 105, 110, 0],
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

def add_oval(name, bone, mat_name, p, r, tilt=0):
    v, f = [], []
    for j in range(13):
        a = pi * (j / 12 - 0.5)
        h = cos(a) ** 0.82
        for i in range(24):
            t = i * pi / 12
            v.append((r[0] * cos(t) * h, r[1] * sin(t) * h, r[2] * sin(a)))
            k = j * 24 + i
            l = j * 24 + (i + 1) % 24
            if j:
                f.append((k - 24, l - 24, l, k))
    data = bpy.data.meshes.new(name)
    data.from_pydata(v, [], f)
    data.materials.append(bpy.data.materials[mat_name])
    o = bpy.data.objects.new(name, data)
    bpy.data.collections[body].objects.link(o)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return attach(o, bone, T(p) @ rot('Y', tilt))

def apply_ivory_rogue_skin():
    # Ivory linen hood & mantle, burgundy-crimson scarf & waist sash,
    # dark slate-charcoal tunic/trousers, gilded bronze/gold pauldrons & crimson-accent boots.
    palette = {
        'Wine':   '7d746b c5bcb0 eee7dc',  # bone-ivory linen hood & hem
        'Scarf':  '591423 992238 d13f52',  # rich burgundy-crimson collar, scarf & mask seam
        'Trim':   '9e9488 d8cfc3 f7f2eb',  # crisp pale-ivory piping & scarf hemline
        'Hide':   '232430 3a3c4d 595d75',  # dark slate-charcoal leather doublet & trousers
        'Boot':   '3d131d 6d2132 9c3548',  # deep wine-crimson leather boots & belt
        'Copper': '704224 b87442 e8a96e',  # warm gilded bronze pauldrons & bracers
        'Gold':   '9e6326 e3a246 ffd878',  # bright gold clasp & shoulder rim
    }
    for name, steps in palette.items():
        set_toon(name, steps)
    set_toon('IvoryMask', '6f6861 aba296 d9d0c5')
    set_toon('CrimsonHem', '591423 992238 d13f52')

    # Assign pale ivory-silver mask & crimson waist-hem accent to match ivory-rogue-preview.png
    for o in bpy.data.collections[body].objects:
        if o.name.startswith('Veil'):
            o.data.materials[0] = bpy.data.materials['IvoryMask']
        elif o.name.startswith('Hem'):
            o.data.materials[0] = bpy.data.materials['CrimsonHem']

    # Add signature Ivory Rogue details: compact ivory shoulder mantle & gilded bronze hood pin
    add_oval('IvoryMantle', 'Chest', 'Wine', (0, 0.8, 3.2), (8.4, 6.2, 2.35))
    add_oval('GoldHoodPin', 'Head', 'Gold', (0, -8.3, 6.3), (1.35, 0.8, 1.35))

def export_skin(tmp):
    cols = bpy.data.collections
    for c in cols:
        if c.name != body and c.name not in ('Rig', 'Iso_Cameras'):
            c.hide_viewport = c.hide_render = True

    originals = [o for o in cols[body].objects if o.type == 'MESH']
    for o in originals:
        o.hide_render = True

    stage_cam_data = bpy.data.cameras.new('IvoryAtlas')
    stage = bpy.data.objects.new('IvoryAtlas', stage_cam_data)
    cols['Iso_Cameras'].objects.link(stage)
    stage.data.type = 'ORTHO'
    stage.location = (0, 0, 150)

    pool = []
    for cell in range(40):
        copies = []
        for o in originals:
            c = bpy.data.objects.new(f'IInst{cell}_{o.name}', o.data)
            cols[body].objects.link(c)
            copies.append(c)
        pool.append(copies)

    sun = bpy.data.objects['Key']
    sun.parent = stage

    for name, durs in clips.items():
        n = len(durs)
        rig.animation_data.action = bpy.data.actions[name]
        for i in range(n):
            scene.frame_set(i + 1)
            for row, d in enumerate(directions):
                cam = bpy.data.objects[d]
                view = T(((i - (n - 1) / 2) * 96, (1.5 - row) * 96, 150)) @ cam.matrix_world.inverted()
                for o, copy in zip(originals, pool[row * n + i]):
                    copy.matrix_world = view @ o.matrix_world
        for cell, items in enumerate(pool):
            hide = cell >= 4 * n
            for copy in items:
                copy.hide_render = hide
        scene.camera = stage
        scene.render.resolution_x = n * 96
        scene.render.resolution_y = 384
        stage.data.ortho_scale = n * 96
        scene.render.filepath = str(tmp / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered Ivory Rogue', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([py, str(folder / 'pack.py'), str(tmp)], check=True)

scene = bpy.context.scene
rig = bpy.data.objects['Rogue']
apply_ivory_rogue_skin()

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'ivory-rogue-rig.blend'))

with tempfile.TemporaryDirectory(dir=folder) as tmp:
    export_skin(Path(tmp))
