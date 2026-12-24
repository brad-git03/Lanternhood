"""Build and render Lich Reaper skin from reaper-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from math import radians, cos, sin, pi
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 88, 88
clips = {
    'idle': [200, 150, 190, 150, 190, 150],
    'walk': [75] * 8,
    'attack': [100, 90, 85, 65, 100, 90, 95],
    'blood-harvest': [105, 95, 100, 70, 105, 100, 110],
    'executioners-mark': [110, 105, 120, 65, 105, 110, 100],
    'cast': [90, 100, 110, 110, 95, 95],
    'death': [80, 95, 105, 110, 115, 0],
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

def set_emissive(name, hexcode):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = mat.node_tree.nodes; n.clear()
    em = n.new('ShaderNodeEmission'); out = n.new('ShaderNodeOutputMaterial')
    em.inputs[0].default_value = color(hexcode); em.inputs[1].default_value = 1.0
    mat.node_tree.links.new(em.outputs[0], out.inputs[0])
    return mat

def attach(o, bone, local):
    o.parent = rig; o.parent_type = 'BONE'; o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ local
    return o

def add_oval(name, bone, mat_name, p, r, tilt=0):
    v, f = [], []
    for j in range(13):
        a = pi * (j / 12 - 0.5); h = cos(a) ** 0.82
        for i in range(24):
            t = i * pi / 12
            v.append((r[0] * cos(t) * h, r[1] * sin(t) * h, r[2] * sin(a)))
            k = j * 24 + i; l = j * 24 + (i + 1) % 24
            if j: f.append((k - 24, l - 24, l, k))
    data = bpy.data.meshes.new(name); data.from_pydata(v, [], f)
    data.materials.append(bpy.data.materials[mat_name])
    o = bpy.data.objects.new(name, data); bpy.data.collections[body].objects.link(o)
    for poly in o.data.polygons: poly.use_smooth = True
    return attach(o, bone, T(p) @ rot('Y', tilt))

scene = bpy.context.scene
rig = bpy.data.objects['reaper']

# Lich Reaper: royal-violet/purple lich hood & tattered shroud, pale skeletal bone hands/forearms & skull brow,
# glowing pale-violet-cyan eyes matching lich-reaper-preview.png.
set_toon('ink',  '281542 4f2880 8648cc')  # deep royal-violet lich hood & shroud
set_toon('wine', '3d1b63 7936ba bf6bff')  # bright arcane-purple tattered mantle & cloak fringes
set_toon('dark', '1b132b 31224d 523a7d')  # dark obsidian-violet belt & boots
set_toon('Bone', '8f8578 d6ccb8 faf4e6')  # bleached skeletal bone hands, forearms & rib accents
set_toon('Void', '0e0a16 171124 231a36')  # deep dark shadow face void
set_emissive('red', 'd68cff')             # glowing spectral lavender-violet lich eyes

for o in bpy.data.collections[body].objects:
    if o.name == 'Face':
        o.data.materials[0] = bpy.data.materials['Void']
    elif o.name.startswith('Bracer') or o.name.startswith('Glove') or o.name.startswith('Hand'):
        o.data.materials[0] = bpy.data.materials['Bone']

# Add pale skeletal collar/ribcage plates & bone brow clasp on Lich Reaper
add_oval('SkullClasp', 'Head', 'Bone', (0, -7.8, 5.2), (1.7, 1.0, 1.8))
for z in (-1.5, 1.0):
    add_oval(f'RibPlate_{z}', 'Chest', 'Bone', (0, -4.4, z), (3.8, 0.9, 0.8))

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'lich-reaper-rig.blend'))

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
                    'lich-reaper', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'attack', 'blood-harvest'])], check=True)
