"""Build and render the Raijin Samurai skin from samurai-rig.blend.
Run with:
  blender -b assets/characters/samurai/source/blender/samurai-rig.blend -P raijin_samurai.py -- python
"""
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
    'attack-main': [90, 100, 60, 55, 72, 74, 100],
    'attack-off': [90, 100, 60, 55, 72, 74, 100],
    'triple-slash': [80, 85, 55, 45, 55, 45, 55, 82, 110],
    'death-mark': [95, 115, 70, 70, 90, 90, 90],
    'cast': [115, 135, 350, 350, 350, 350, 350],
    'crimson-iaido': [40, 60, 90, 90, 64, 105, 115],
    'death': [70, 85, 110, 110, 115, 0],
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

def set_emissive(name, hexcode):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes
    n.clear()
    em = n.new('ShaderNodeEmission')
    out = n.new('ShaderNodeOutputMaterial')
    em.inputs[0].default_value = color(hexcode)
    em.inputs[1].default_value = 1.0
    mat.node_tree.links.new(em.outputs[0], out.inputs[0])
    mat.diffuse_color = color(hexcode)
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

def apply_raijin_skin():
    # Exact midnight-indigo, storm-cobalt, copper-lacing & electric-cyan palette
    # matching raijin-samurai-preview.png and README.md.
    palette = {
        'Kasa':   '141c2d 23314c 384d73',  # deep midnight storm-slate kasa
        'Reed':   '1e2d48 334d75 567cb0',  # slate-blue woven kasa ribs
        'Ink':    '0b0f19 131a2b 202b44',  # near-black indigo wraps/gloves/tabi
        'Hair':   '0d111d 1a2134 303c59',  # midnight dark hair
        'Do':     '173063 2957b2 4c9cff',  # storm-cobalt lamellar armor, sode & kusazuri
        'Silk':   '2368cc 47b0ff 8cf2ff',  # bright electric-blue crown ribbon & flowing obi tails
        'Hakama': '101626 1d2740 314266',  # midnight-indigo hakama trousers
        'Bronze': '6c351b b55e2e eb984e',  # warm copper-bronze shoulder/waraji accents
        'Gold':   '9e5a26 e29442 ffd478',  # bright copper-gold clasps & knot
    }
    for name, steps in palette.items():
        set_toon(name, steps)
    set_emissive('Lightning', '6cf0ff')
    set_emissive('LightningCore', 'ccfaff')

    # Build bold, high-contrast zigzag lightning bolts slightly lifted off the kasa brim
    # with a bright electric-cyan body and crisp white-cyan inner core so they pop at 128x96.
    def add_bolt(tag, z_rot):
        v = [
            (-5.4, -10.8, 5.10), (-4.0, -11.3, 4.75),
            (-1.0, -9.9,  6.20), (-0.1, -10.4, 5.75),
            (-2.0, -9.2,  6.65), (-0.9, -9.7,  6.25),
            (2.8,  -10.8, 5.35), (3.8,  -11.0, 4.85),
        ]
        f = [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6)]
        add_mesh('LightningBolt_' + tag, v, f, 'LightningCore', 'Head', rot('Z', z_rot))

    for tag, ang in [('SE', -40), ('SW', 40), ('NW', 140), ('NE', -140)]:
        add_bolt(tag, ang)

    # Floating Raijin Taiko Thunder-Drum Halo hovering cleanly behind the shoulders & kasa
    # (pushed back to arc_y = 15.5 and wider arc_r = 16.5 so it NEVER clips the wide kasa hat!).
    from math import cos, sin, pi
    arc_r = 16.5
    arc_y = 15.5
    arc_z0 = 10.5
    drum_angles = [-64, -32, 0, 32, 64]
    drum_centers = []
    for idx, deg in enumerate(drum_angles):
        rad = radians(deg)
        cx = arc_r * sin(rad)
        cz = arc_z0 + arc_r * cos(rad) * 0.72
        drum_centers.append((cx, arc_y, cz))
        # Cylindrical mini taiko drum facing forward/back along Y
        dv, df = [], []
        dr = 2.65
        dh = 1.15
        for j, dy in enumerate((-dh, dh)):
            for k in range(12):
                a = k * pi / 6
                dv.append((cx + dr * cos(a), arc_y + dy, cz + dr * sin(a)))
                if j:
                    c = 12 + k
                    nxt = 12 + (k + 1) % 12
                    df.append((c - 12, nxt - 12, nxt, c))
        # Front and back drumhead caps
        df.append(tuple(reversed(range(12))))
        df.append(tuple(range(12, 24)))
        drum = add_mesh(f'RaijinDrum_{idx}', dv, df, 'Gold', 'Chest')
        drum.data.materials.append(bpy.data.materials['Lightning'])
        drum.data.materials.append(bpy.data.materials['LightningCore'])
        for poly in drum.data.polygons:
            if poly.index >= 12:
                poly.material_index = 2 if idx == 2 else 1

    # Thin glowing electric-cyan arc connectors linking adjacent drums
    for idx in range(len(drum_centers) - 1):
        x0, y0, z0 = drum_centers[idx]
        x1, y1, z1 = drum_centers[idx + 1]
        t = 0.55
        av = [
            (x0, y0 - t, z0 - t), (x0, y0 + t, z0 + t),
            (x1, y1 + t, z1 + t), (x1, y1 - t, z1 - t),
            (x0, y0 - t, z0 + t), (x1, y1 - t, z1 + t),
        ]
        af = [(0, 1, 2, 3), (0, 4, 5, 3)]
        add_mesh(f'RaijinArc_{idx}', av, af, 'Lightning', 'Chest')

    # Add bright electric-cyan wrist-cuff rings & copper shoulder-lacing bars matching concept art
    for side, s in [('L', 1), ('R', -1)]:
        # Cyan wrist spark trim on forearm near hand
        ring_v, ring_f = [], []
        for j, y in enumerate((4.6, 5.45)):
            for k in range(12):
                a = k * 3.14159265 / 6
                from math import cos, sin
                ring_v.append((2.42 * cos(a), y, 2.42 * sin(a)))
                if j:
                    c = 12 + k
                    nxt = 12 + (k + 1) % 12
                    ring_f.append((c - 12, nxt - 12, nxt, c))
        add_mesh('RaijinCuff_' + side, ring_v, ring_f, 'Lightning', 'Forearm_' + side)

        # Warm copper lacing bar across the top sode shoulder plate
        bar_v, bar_f = [], []
        for j, y in enumerate((-0.4, 0.35)):
            for k in range(12):
                a = k * 3.14159265 / 6
                from math import cos, sin
                bar_v.append((3.45 * cos(a), y, 3.25 * sin(a)))
                if j:
                    c = 12 + k
                    nxt = 12 + (k + 1) % 12
                    bar_f.append((c - 12, nxt - 12, nxt, c))
        add_mesh('CopperSodeBand_' + side, bar_v, bar_f, 'Bronze', 'UpperArm_' + side)

def export_skin(tmp):
    cols = bpy.data.collections
    # Hide all weapon collections permanently for body-only skin export
    for c in cols:
        if c.name.startswith('Weapon_') or c.name.endswith('_Main') or c.name.endswith('_Off'):
            c.hide_viewport = c.hide_render = True

    originals = [o for o in cols[body].objects if o.type == 'MESH']
    for o in originals:
        o.hide_render = True

    stage_cam_data = bpy.data.cameras.new('RaijinAtlas')
    stage = bpy.data.objects.new('RaijinAtlas', stage_cam_data)
    cols['Iso_Cameras'].objects.link(stage)
    stage.data.type = 'ORTHO'
    stage.location = (0, 0, 150)

    pool = []
    for cell in range(36):
        copies = []
        for o in originals:
            c = bpy.data.objects.new(f'RInst{cell}_{o.name}', o.data)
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
                view = T(((i - (n - 1) / 2) * 128, (1.5 - row) * 96, 150)) @ cam.matrix_world.inverted()
                for o, copy in zip(originals, pool[row * n + i]):
                    copy.matrix_world = view @ o.matrix_world
        for cell, items in enumerate(pool):
            hide = cell >= 4 * n
            for copy in items:
                copy.hide_render = hide
        scene.camera = stage
        scene.render.resolution_x = n * 128
        scene.render.resolution_y = 384
        stage.data.ortho_scale = n * 128
        scene.render.filepath = str(tmp / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered Raijin Samurai', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([py, str(folder / 'pack.py'), str(tmp)], check=True)

scene = bpy.context.scene
rig = bpy.data.objects['Samurai']
apply_raijin_skin()

# Save clean reusable skin .blend before temporary atlas staging
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'raijin-samurai-rig.blend'))

with tempfile.TemporaryDirectory(dir=folder) as tmp:
    export_skin(Path(tmp))
