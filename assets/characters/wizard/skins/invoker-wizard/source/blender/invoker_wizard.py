"""Build and render Invoker Wizard skin from wizard-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 48, 48
clips = {
    'idle': [200, 150, 190, 150, 190, 150],
    'walk': [78] * 8,
    'cast': [100, 110, 90, 100, 100],
    'death': [85, 100, 110, 120, 0],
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

scene = bpy.context.scene
rig = bpy.data.objects['wizard']

# Match invoker-wizard-preview.png:
# Royal-purple pointed wizard hood/hat, pale-gold/ivory robes, warm gold chest clasp,
# glowing pale-cyan eyes!
set_toon('blue',  '381652 6b2d91 a655d6')   # royal-purple hat/hood & mantle
set_toon('IvoryRobe', '9e937d e3d6b8 fff6e0')  # ivory-cream & pale-gold split robes
set_toon('gold',  'a36924 e8a63c ffdb78')   # bright gold trim & clasp
set_toon('dark',  '221b2b 3d314d 63517a')   # dark purple-slate belt & boots
set_emissive('CyanEye', 'b8f7ff')

for o in bpy.data.collections[body].objects:
    if o.name in ('Robe', 'Doublet', 'Breeches'):
        o.data.materials[0] = bpy.data.materials['IvoryRobe']
    elif o.name.startswith('Iris') or o.name.startswith('Eye'):
        o.data.materials[0] = bpy.data.materials['CyanEye']

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'invoker-wizard-rig.blend'))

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
                    'invoker-wizard', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'cast'])], check=True)
