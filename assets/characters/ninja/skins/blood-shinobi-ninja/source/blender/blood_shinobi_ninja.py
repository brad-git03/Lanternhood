"""Build and render Blood Shinobi Ninja skin from ninja-rig.blend."""
import bpy, sys, subprocess, tempfile
from pathlib import Path
from math import radians, cos, sin, pi
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'

clips = {
    'idle': [180, 135, 175, 135, 175, 135],
    'walk': [65] * 8,
    'attack': [65, 70, 55, 50, 65, 70, 75, 80],
    'smoke-veil': [65, 75, 85, 85, 75, 70, 75],
    'death': [70, 85, 95, 105, 110, 115, 0],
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

def apply_blood_shinobi_skin():
    # Match blood-shinobi-ninja-preview.png:
    # Vivid crimson-red hair & sweeping high ponytail tied with pale cream-gold band,
    # charcoal-black shinobi mask & trousers, bright blood-crimson chestplate & leg wraps.
    palette = {
        'navy':  '5c121b 9e1f2d d93644',  # crimson hair cap & crimson shinobi vest accents
        'dark':  '12111a 211f2e 38344a',  # obsidian-charcoal shinobi mask, sleeves & pants
        'red':   '6b141f b82332 f04452',  # bright blood-crimson chest, scarf & sash
        'wine':  '4a0f18 821a28 bf2e3c',  # deep scarlet armor trim & hip guards
        'cream': '8c7858 d4bc8c ffe8b8',  # pale gold-cream ponytail tie & belt clasp
    }
    for name, steps in palette.items():
        set_toon(name, steps)
    set_toon('CrimsonHair', '63131d a8202e e33b4a')

    # Reassign head hair/cowl & chest meshes to vivid CrimsonHair / blood-red chestplate
    hair_objs = {'Crown', 'Hood', 'Peak', 'Side lock', 'Side lock.001', 'Ponytail', 'Ponytail.001'}
    for o in bpy.data.collections[body].objects:
        if o.name in hair_objs:
            o.data.materials[0] = bpy.data.materials['CrimsonHair']
        elif o.name == 'Doublet':
            o.data.materials[0] = bpy.data.materials['red']
        elif o.name == 'Head wrap':
            o.data.materials[0] = bpy.data.materials['cream']

    # Build iconic high sweeping crimson ponytail + pale gold hairband on Head (staying inside 48x48!)
    add_oval('PonytailTie', 'Head', 'cream', (0, 5.4, 6.6), (2.6, 2.4, 2.1))
    add_oval('PonytailUpper', 'Head', 'CrimsonHair', (0, 8.2, 5.4), (3.8, 5.0, 3.9))
    add_oval('PonytailLower', 'Head', 'CrimsonHair', (0, 9.8, 1.2), (3.0, 3.6, 4.4))
    add_oval('CrimsonBangs', 'Head', 'CrimsonHair', (0, -6.0, 3.4), (6.8, 2.8, 2.6))

def export_skin(tmp):
    cols = bpy.data.collections
    for c in cols:
        if c.name != body and c.name not in ('Rig', 'Iso_Cameras'):
            c.hide_viewport = c.hide_render = True

    originals = [o for o in cols[body].objects if o.type == 'MESH']
    for o in originals:
        o.hide_render = True

    stage_cam_data = bpy.data.cameras.new('BloodShinobiAtlas')
    stage = bpy.data.objects.new('BloodShinobiAtlas', stage_cam_data)
    cols['Iso_Cameras'].objects.link(stage)
    stage.data.type = 'ORTHO'
    stage.location = (0, 0, 150)

    pool = []
    for cell in range(36):
        copies = []
        for o in originals:
            c = bpy.data.objects.new(f'BSInst{cell}_{o.name}', o.data)
            cols[body].objects.link(c)
            copies.append(c)
        pool.append(copies)

    sun = bpy.data.objects['Key']
    sun.parent = stage

    W, H = 48, 48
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
        print('Rendered Blood Shinobi Ninja', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([py, str(folder / 'pack.py'), str(tmp)], check=True)

scene = bpy.context.scene
rig = bpy.data.objects['ninja']
apply_blood_shinobi_skin()

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'blood-shinobi-ninja-rig.blend'))

with tempfile.TemporaryDirectory(dir=folder) as tmp:
    export_skin(Path(tmp))
