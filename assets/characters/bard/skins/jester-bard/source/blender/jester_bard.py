"""Build and render Jester Bard skin from bard-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from math import radians, cos, sin, pi
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 48, 48
clips = {
    'idle': [170, 145, 160, 145, 160, 145],
    'walk': [75] * 8,
    'attack': [100, 110, 65, 100, 75],
    'battle-song': [90, 105, 100, 90, 100, 85],
    'discord': [85, 95, 80, 85, 75],
    'death': [75, 105, 105, 125, 0],
}

T = M.Translation
def rot(axis, angle): return M.Rotation(radians(angle), 4, axis)
def color(hexcode):
    def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(lin(i / 255) for i in bytes.fromhex(hexcode)) + (1.0,)

def set_toon(name, steps):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes; n.clear(); nodes = []
    for i, typ in enumerate(['BsdfDiffuse', 'ShaderToRGB', 'ValToRGB', 'Emission', 'OutputMaterial']):
        node = n.new('ShaderNode' + typ); node.location = (i * 265, 0)
        if nodes: mat.node_tree.links.new(nodes[-1].outputs[0], node.inputs[0])
        nodes.append(node)
    nodes[0].inputs[0].default_value = (1, 1, 1, 1)
    ramp = nodes[2].color_ramp; ramp.interpolation = 'CONSTANT'
    ramp.elements[1].position = 0.76; ramp.elements.new(0.32)
    for el, hx in zip(ramp.elements, steps.split()): el.color = color(hx)
    mat.diffuse_color = ramp.elements[1].color
    return mat

def attach(o, bone, local):
    o.parent = rig; o.parent_type = 'BONE'; o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ local
    return o

def add_oval(name, bone, mat_name, p, r, tilt=0):
    v, f = [], []
    for j in range(11):
        a = pi * (j / 10 - 0.5); h = cos(a) ** 0.82
        for i in range(18):
            t = i * pi / 9
            v.append((r[0] * cos(t) * h, r[1] * sin(t) * h, r[2] * sin(a)))
            k = j * 18 + i; l = j * 18 + (i + 1) % 18
            if j: f.append((k - 18, l - 18, l, k))
    data = bpy.data.meshes.new(name); data.from_pydata(v, [], f)
    data.materials.append(bpy.data.materials[mat_name])
    o = bpy.data.objects.new(name, data); bpy.data.collections[body].objects.link(o)
    for poly in o.data.polygons: poly.use_smooth = True
    return attach(o, bone, T(p) @ rot('Y', tilt))

scene = bpy.context.scene
rig = bpy.data.objects['Bard']

# Match jester-bard-preview.png:
# Iconic two-pronged crimson & charcoal harlequin jester hat with hanging golden bells,
# crimson-charcoal-gold jester coat & ruffled cream collar!
set_toon('gi',    '6e1622 b82636 ed4752')   # vivid harlequin crimson coat
set_toon('edge',  '1e1b29 342f47 524b6e')   # charcoal-violet jester trousers & dark half
set_toon('gold',  'a8701e f0ad38 ffe078')   # bright jester gold bells & trim
set_toon('linen', 'a69b88 e3d8c3 fff7e8')   # ruffled cream jester collar
set_toon('JesterRed',  '781622 cc2938 ff4d57')
set_toon('JesterDark', '1e1b29 38334d 5b5478')

# Remove the original feathered minstrel hat & plume so we can mount the twin-prong Jester Hat!
hat_objs = {'Brim', 'Velvet crown', 'Ribbon', 'Brooch', 'Ruby', 'Quill', 'Fan', 'Vane', 'Vane.001'}
for o in list(bpy.data.collections[body].objects):
    if o.name in hat_objs:
        bpy.data.collections[body].objects.unlink(o)

# Sculpt iconic two-pronged Harlequin Jester Hat (left crimson prong, right charcoal prong) + golden bells!
add_oval('JesterCrownL', 'Head', 'JesterRed',  (-2.6, 0.2, 6.2), (4.6, 5.2, 3.6))
add_oval('JesterCrownR', 'Head', 'JesterDark', ( 2.6, 0.2, 6.2), (4.6, 5.2, 3.6))
add_oval('JesterBand',   'Head', 'gold',       ( 0.0, 0.0, 4.4), (7.0, 6.4, 1.2))
# Left crimson drooping prong + gold bell
add_oval('JesterProngL1', 'Head', 'JesterRed',  (-6.2, 0.0, 9.2), (3.4, 2.8, 3.2), 28)
add_oval('JesterProngL2', 'Head', 'JesterRed',  (-9.2, 0.0, 7.6), (2.4, 2.2, 2.8), 65)
add_oval('JesterBellL',   'Head', 'gold',       (-10.2, 0.0, 5.4), (1.7, 1.7, 1.7))
# Right charcoal drooping prong + gold bell
add_oval('JesterProngR1', 'Head', 'JesterDark', ( 6.2, 0.0, 9.2), (3.4, 2.8, 3.2), -28)
add_oval('JesterProngR2', 'Head', 'JesterDark', ( 9.2, 0.0, 7.6), (2.4, 2.2, 2.8), -65)
add_oval('JesterBellR',   'Head', 'gold',       ( 10.2, 0.0, 5.4), (1.7, 1.7, 1.7))

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'jester-bard-rig.blend'))

cols = bpy.data.collections
for c in cols:
    if c.name != body and c.name not in ('Rig', 'Iso_Cameras'):
        c.hide_viewport = c.hide_render = True
originals = [o for o in cols[body].objects if o.type == 'MESH']
for o in originals: o.hide_render = True
stage = bpy.data.objects.new('Atlas', bpy.data.cameras.new('Atlas'))
cols['Iso_Cameras'].objects.link(stage); stage.data.type = 'ORTHO'; stage.location = (0, 0, 150)
pool = [[bpy.data.objects.new(f'I{c}_{o.name}', o.data) for o in originals] for c in range(36)]
for items in pool:
    for copy in items: cols[body].objects.link(copy)
bpy.data.objects['Key'].parent = stage

with tempfile.TemporaryDirectory(dir=folder) as tmp_s:
    tmp = Path(tmp_s)
    for name, durs in clips.items():
        n = len(durs); rig.animation_data.action = bpy.data.actions[name]
        for i in range(n):
            scene.frame_set(i + 1)
            for row, d in enumerate(directions):
                cam = bpy.data.objects[d]
                view = T(((i - (n - 1) / 2) * W, (1.5 - row) * H, 150)) @ cam.matrix_world.inverted()
                for o, copy in zip(originals, pool[row * n + i]): copy.matrix_world = view @ o.matrix_world
        for cell, items in enumerate(pool):
            for copy in items: copy.hide_render = cell >= 4 * n
        scene.camera = stage; scene.render.resolution_x = n * W; scene.render.resolution_y = 4 * H
        stage.data.ortho_scale = n * W; scene.render.filepath = str(tmp / f'{name}.png')
        bpy.ops.render.render(write_still=True)
    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([py, str(repo / 'tools/blender_skin_pack.py'), str(tmp), str(folder / 'out'),
                    'jester-bard', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'battle-song', 'discord'])], check=True)
