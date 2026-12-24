"""Build and render Agent W Gunner skin from gunner-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 64, 56
clips = {
    'idle': [170, 140, 175, 140, 170, 140],
    'walk': [72] * 8,
    'attack': [70, 90, 120, 48, 88, 96, 100],
    'buckshot': [85, 105, 110, 52, 105, 105, 100],
    'armor-piercing': [90, 125, 170, 50, 115, 107, 108],
    'quick-reload': [75, 80, 85, 68, 90, 100],
    'death': [78, 98, 105, 110, 115, 126, 0],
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
rig = bpy.data.objects['Gunner']

# Match agent-w-gunner-preview.png:
# Sleek steel-slate tricorn & spec-ops coat with bright gold hat trim & charm,
# ash-blonde hair, and vivid crimson-red rear coat-tails!
set_toon('gi',   '222a38 3b475e 617394')   # sleek steel-slate tricorn & trenchcoat
set_toon('gold', 'a66f21 edaa3e ffde7a')   # bright gold tricorn trim & hanging charm
set_toon('red',  '6b1420 ba2336 f24657')   # vivid crimson coat-tails & neckerchief

for o in bpy.data.collections[body].objects:
    if (o.parent_bone and ('Coat' in o.parent_bone or 'Tail' in o.parent_bone)) or 'coat' in o.name.lower() or 'tail' in o.name.lower() or 'flap' in o.name.lower() or 'hem' in o.name.lower():
        o.data.materials[0] = bpy.data.materials['red']

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'agent-w-gunner-rig.blend'))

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
                    'agent-w-gunner', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'attack', 'armor-piercing'])], check=True)
