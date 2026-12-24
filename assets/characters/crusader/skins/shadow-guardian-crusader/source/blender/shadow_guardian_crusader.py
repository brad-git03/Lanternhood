"""Build and render Shadow Guardian Crusader skin from crusader-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from math import radians
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 64, 56
clips = {
    'idle': [180, 140, 170, 140, 170, 140],
    'walk': [80] * 8,
    'attack': [80, 90, 70, 65, 85, 85, 90, 95],
    'enrage-call': [80, 90, 95, 110, 95, 90, 90],
    'judgement-smite': [90, 110, 120, 70, 80, 95, 95, 100],
    'bastion-of-faith': [80, 95, 160, 120, 95, 90],
    'death': [80, 95, 105, 110, 115, 120, 0],
}

T = M.Translation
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

def add_mesh(name, verts, faces, mat_name, bone, local=M.Identity(4)):
    data = bpy.data.meshes.new(name); data.from_pydata(verts, [], faces)
    data.materials.append(bpy.data.materials[mat_name])
    o = bpy.data.objects.new(name, data); bpy.data.collections[body].objects.link(o)
    return attach(o, bone, local)

scene = bpy.context.scene
rig = bpy.data.objects['crusader']

# Match shadow-guardian-crusader-preview.png:
# Midnight storm-indigo / cobalt plate armor, glowing ice-cyan visor slit & spirit horns!
set_toon('steel', '16223d 2c4478 5885cc')  # midnight storm-blue plate armor
set_toon('iron',  '0d1426 1a2847 30497d')  # dark shadow-indigo visor & joints
set_toon('cream', '1b2d52 33538c 6398e0')  # storm-blue tabard
set_toon('wine',  '101c38 1f3566 3e69b8')  # midnight storm-blue rear cape!
set_toon('dark',  '0a0f1c 141e36 25375e')  # deep midnight belt & greaves
set_emissive('gold', '6ee6ff')             # glowing electric-cyan helmet crest, cross & accents
set_emissive('CyanGlow', '9cf4ff')         # bright ice-cyan visor slit & horn tips

# Add two iconic spirit-cyan horns rising cleanly above the Shadow Guardian helm
for side, s in [('L', 1), ('R', -1)]:
    hv = [
        (3.4 * s, -0.5, 6.2), (5.0 * s, 0.2, 6.2), (4.2 * s, 1.8, 6.8), (3.0 * s, 0.8, 6.8),
        (6.4 * s, 0.5, 13.2),
    ]
    hf = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    add_mesh('ShadowHorn_' + side, hv, hf, 'CyanGlow', 'Head')

# Glowing cyan visor strip across the front of the dark helm
vv = [(-3.6, -7.8, -0.3), (3.6, -7.8, -0.3), (3.6, -7.8, 1.0), (-3.6, -7.8, 1.0)]
add_mesh('ShadowVisorGlow', vv, [(0, 1, 2, 3)], 'CyanGlow', 'Head')

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'shadow-guardian-crusader-rig.blend'))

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
                    'shadow-guardian-crusader', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'attack', 'judgement-smite'])], check=True)
