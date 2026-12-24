"""Build and render Ashfang Brawler skin from brawler-rig.blend."""
import bpy, json, sys, subprocess, tempfile
from pathlib import Path
from mathutils import Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
directions = ('se', 'sw', 'nw', 'ne')
body = 'Character_Body'
W, H = 48, 48
clips = {
    'idle': [135, 110, 100, 130, 115, 120],
    'walk': [70] * 8,
    'attack': [55, 50, 55, 50, 75, 80],
    'flurry': [55, 45, 55, 45, 58, 52, 72, 80],
    'spinning-kick': [70, 75, 85, 65, 80, 85, 90],
    'counter': [45, 55, 72, 85],
    'death': [75, 95, 100, 110, 115, 125, 0],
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
rig = bpy.data.objects['Brawler']

# Match ashfang-brawler-preview.png:
# Dark charcoal-violet spiky hair + TWO PALE IVORY FANG HORNS rising from crown,
# bright crimson headband & crimson waist sash, ash-gray shoulder pelt wrap, dark slate gi.
set_toon('hair',  '171421 2a243b 483e63')
set_toon('red',   '75141f c92433 ff4d57')  # bright crimson headband & waist sash
set_toon('linen', '75141f c92433 ff4d57')  # crimson sash (replaces cream obi!)
set_toon('gi',    '1b1b26 303042 52526e')  # ash-slate sleeveless gi
set_toon('FangHorn', '8f857b d9cfc3 fcf7f0')
set_toon('AshPelt',  '5e5b66 9994a3 d4cfe0')

# Add two pale ivory Ashfang horns rising cleanly above the spiky hair
for side, s in [('L', 1), ('R', -1)]:
    hv = [
        (3.2 * s, -0.4, 7.2), (4.8 * s, 0.2, 7.2), (4.0 * s, 1.8, 7.6), (2.8 * s, 0.9, 7.6),
        (5.4 * s, 0.3, 13.2),
    ]
    hf = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
    add_mesh('AshfangHorn_' + side, hv, hf, 'FangHorn', 'Head')

# Add pale ash-gray wolf/fang shoulder pelt collar on Chest
pv = [(-6.2, -2.5, 3.0), (6.2, -2.5, 3.0), (6.5, 3.8, 3.2), (-6.5, 3.8, 3.2),
      (-5.6, -2.2, 4.8), (5.6, -2.2, 4.8), (5.8, 3.4, 5.0), (-5.8, 3.4, 5.0)]
pf = [(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)]
add_mesh('AshfangPelt', pv, pf, 'AshPelt', 'Chest')

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(folder / 'ashfang-brawler-rig.blend'))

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
                    'ashfang-brawler', str(W), str(H), json.dumps(clips),
                    json.dumps(['idle', 'walk', 'flurry', 'spinning-kick'])], check=True)
