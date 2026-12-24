"""Build and render Chaos Fencer skin from fencer-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 96, 96
clips = {
    'idle': [180, 150, 170, 150, 170, 150],
    'walk': [72] * 8,
    'attack': [65, 65, 60, 75, 80, 85],
    'cast': [80, 90, 95, 95, 85, 85],
    'piercing-lunge': [75, 80, 65, 65, 75, 80, 85, 90, 95],
    'riposte': [65, 75, 60, 60, 80, 85, 90],
    'en-garde': [80, 90, 100, 100, 90, 90],
    'thousandfold-thrust': [60, 55, 48, 48, 48, 48, 48, 48, 52, 55, 75, 90],
    'death': [75, 90, 100, 105, 110, 115, 0],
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

scene = bpy.context.scene
rig = bpy.data.objects['fencer']

# Match chaos-fencer-preview.png:
# Platinum/silver-white swept hair, dark slate-charcoal doublet, deep violet waist sash,
# burnt-crimson/rust duelist cape, gold clasps & dark rust boots!
set_toon('brown',  '8f949e ced4de f5f8ff')  # platinum silver-white hair!
set_toon('navy',   '1c212e 333b4f 53607a')  # dark charcoal-slate doublet & breeches
set_toon('dark',   '3e1d5c 6b3599 a65ee0')  # deep violet chaos waist belt/sash
set_toon('red',    '6e2219 b83e28 eb6744')  # burnt-crimson chaos cape & accents
set_toon('gold',   'a36c24 e8a63c ffdb78')  # noble gold trim & buttons
set_toon('CapeRed','6e2219 b83e28 eb6744')

for o in bpy.data.collections[body].objects:
    if o.name.startswith('Mantle') or o.name.startswith('Cape') or o.name.startswith('Panel'):
        o.data.materials[0] = bpy.data.materials['CapeRed']

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'chaos-fencer-rig.blend'))

cols = bpy.data.collections
for c in cols:
    if c.name != body and c.name not in ('Rig', 'Iso_Cameras'):
        c.hide_viewport = c.hide_render = True
originals = [o for o in cols[body].objects if o.type == 'MESH']
for o in originals: o.hide_render = True
stage = bpy.data.objects.new('Atlas', bpy.data.cameras.new('Atlas'))
cols['Iso_Cameras'].objects.link(stage); stage.data.type = 'ORTHO'; stage.location = (0, 0, 150)
pool = [[bpy.data.objects.new(f'I{c}_{o.name}', o.data) for o in originals] for c in range(48)]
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
                    'chaos-fencer', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'piercing-lunge', 'thousandfold-thrust'])], check=True)
