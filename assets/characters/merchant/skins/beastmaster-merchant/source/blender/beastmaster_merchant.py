"""Build and render Beastmaster Merchant skin from merchant-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from math import radians, cos, sin, pi
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 64, 64
clips = {
    'idle': [180, 150, 170, 150, 170, 150],
    'walk': [75] * 8,
    'attack': [90, 95, 100, 95, 95, 100, 100],
    'coin-burst': [95, 100, 105, 95, 95, 100, 100],
    'appraise-weakness': [90, 95, 110, 110, 100, 95, 95],
    'death': [95, 100, 100, 105, 105, 110, 0],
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
rig = bpy.data.objects['Merchant']

# Match beastmaster-merchant-preview.png:
# Forest-teal/pine frontier coat & boots, warm amber-orange beast-pelt fur mantle draped
# across the collar & shoulders, rugged leather satchel!
set_toon('gi',      '163830 296356 499985')  # forest-teal beastmaster coat & boots
set_toon('edge',    '122622 22453e 3a7065')  # deep pine trousers
set_toon('BeastFur','8a3f18 d97228 ffb654')  # warm amber-orange beast-pelt fur collar & shoulder mantle
set_toon('FurTip',  'a87838 e8b968 ffe6a3')  # golden-tan fur tuft highlights

# Sculpt rugged beast-pelt fur mantle over the Merchant's shoulders & collar
add_oval('BeastCollar', 'Chest', 'BeastFur', (0, 0.2, 3.8), (8.2, 6.2, 2.5))
add_oval('BeastPeltL',  'Chest', 'FurTip',   (5.6, 0.8, 2.2), (3.4, 3.6, 2.0), -18)
add_oval('BeastPeltR',  'Chest', 'FurTip',   (-5.6, 0.8, 2.2), (3.4, 3.6, 2.0), 18)

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'beastmaster-merchant-rig.blend'))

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
                    'beastmaster-merchant', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'attack', 'coin-burst'])], check=True)
