"""Sakura / Spring Spirit Druid skin built directly from druid-rig.blend (64x64)."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import pi, cos, sin, radians
from mathutils import Vector as V, Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
rig_path = repo / 'assets/characters/druid/source/blender/druid-rig.blend'
pack_script = repo / 'tools/blender_skin_pack.py'

W, H = 64, 64
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
CLIPS = {
    'idle': [195, 160, 190, 160, 190, 160],
    'walk': [78] * 8,
    'attack': [75, 80, 70, 80, 85, 90],
    'nature-bolt': [75, 80, 70, 80, 85, 90],
    'entangling-roots': [80, 90, 85, 80, 85, 90, 95],
    'rejuvenation': [85, 90, 100, 100, 90, 90, 90],
    'bloom': [85, 90, 100, 100, 90, 90, 90],
    'natures-blessing': [85, 90, 100, 100, 90, 90, 90],
    'barkskin': [80, 90, 95, 95, 90, 90, 90],
    'cast': [80, 90, 95, 95, 90, 90, 90],
    'garden-of-eden': [90, 100, 110, 95, 95, 95, 100],
    'petal-drift': [65, 65, 65, 65, 65, 65, 70, 75],
    'death': [80, 95, 100, 105, 110, 115, 0],
}
GIF_SEQ = ['idle', 'walk', 'attack', 'garden-of-eden']

T = M.Translation
def rot(axis, angle):
    return M.Rotation(radians(angle), 4, axis)

def lin(hexcode):
    def f(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(i / 255) for i in bytes.fromhex(hexcode)) + (1,)

def set_ramp(mat_name, steps):
    mat = bpy.data.materials.get(mat_name)
    if not mat or not mat.use_nodes:
        return
    for n in mat.node_tree.nodes:
        if n.type == 'VALTORGB':
            for el, hx in zip(n.color_ramp.elements, steps.split()):
                el.color = lin(hx)
            mat.diffuse_color = n.color_ramp.elements[1].color

def make_toon(name, steps):
    mat = bpy.data.materials.new(name)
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
    for el, hx in zip(ramp.elements, steps.split()):
        el.color = lin(hx)
    mat.diffuse_color = ramp.elements[1].color
    return mat

def add_oval(rig, name, bone, mat, p, r, tilt=0):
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
    data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    bpy.data.collections['Character_Body'].objects.link(o)
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ T(p) @ rot('Y', tilt)
    for poly in o.data.polygons:
        poly.use_smooth = True

bpy.ops.wm.open_mainfile(filepath=str(rig_path))
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
rig = bpy.data.objects['druid']

for col in bpy.data.collections:
    if col.name.startswith('Weapon_'):
        col.hide_render = col.hide_viewport = True

# Spring cherry-blossom palette: blossom-pink hood & robes, white-bark birch antlers, sakura petals, rose-gold & pale jade
set_ramp('green', '802a50 d66996 ffb5d4')
set_ramp('brown', '8c8086 d6cbd1 ffffff')
set_ramp('lime', 'c73873 ff75b0 ffd6ea')
set_ramp('gold', 'a85b4c f09c84 ffdfc7')
set_ramp('dark', '214a42 428576 75c4ae')

mat_cream = make_toon('SakuraCream', 'a88b92 e8d4da fff5f8')
mat_blossom = make_toon('SakuraPetal', 'd43d7a ff82b8 ffe0f0')

for o in bpy.data.collections['Character_Body'].objects:
    if o.name.startswith(('Mantle', 'Woodland hood', 'Doublet')):
        if o.name.startswith('Mantle'):
            o.data.materials[0] = mat_cream

# Extra blooming cherry-blossom clusters along the white-bark antlers
for s in (-1, 1):
    add_oval(rig, f'SakuraCluster1_{s}', 'Head', mat_blossom, (s * 10.2, 0.5, 13.8), (2.2, 2.0, 2.2))
    add_oval(rig, f'SakuraCluster2_{s}', 'Head', mat_cream, (s * 14.5, 2.0, 11.2), (1.9, 1.8, 1.9))

# Single-pass atlas render
import numpy as np
parts = [o for o in bpy.data.collections['Character_Body'].objects if o.type == 'MESH']
max_n = max(len(d) for d in CLIPS.values())
count = 4 * max_n

verts, indices, starts, mats, smooth, materials = [], [], [], [], [], []
offset = 0
for o in parts:
    o.hide_render = True
    m = o.data
    v = np.ones((len(m.vertices), 4))
    v[:, :3] = [tuple(p.co) for p in m.vertices]
    verts.append(v)
    materials.extend(list(m.materials))
    for p in m.polygons:
        starts.append(len(indices))
        indices.extend(offset + k for k in p.vertices)
        mats.append(len(materials) - len(m.materials) + p.material_index)
        smooth.append(p.use_smooth)
    offset += len(v)

bdata = bpy.data.meshes.new('Batch_Sakura')
bobj = bpy.data.objects.new('Atlas_Sakura', bdata)
bpy.data.collections['Character_Body'].objects.link(bobj)
for mat in materials:
    bdata.materials.append(mat)
bdata.vertices.add(offset * count)
bdata.loops.add(len(indices) * count)
bdata.polygons.add(len(starts) * count)
def repeat(values, stride):
    return (np.asarray(values)[None, :] + stride * np.arange(count)[:, None]).astype('int32').ravel()
bdata.loops.foreach_set('vertex_index', repeat(indices, offset))
bdata.polygons.foreach_set('loop_start', repeat(starts, len(indices)))
bdata.polygons.foreach_set('material_index', repeat(mats, 0))
bdata.polygons.foreach_set('use_smooth', np.tile(smooth, count))
points = np.empty((count, offset, 3), dtype='float32')

stage = bpy.data.objects.new('AtlasCam', bpy.data.cameras.new('AtlasCam'))
bpy.data.collections['Iso_Cameras'].objects.link(stage)
stage.data.type = 'ORTHO'
stage.location = (0, 0, 150)
bpy.data.objects['Key'].parent = stage
scene.camera = stage

with tempfile.TemporaryDirectory(dir=folder) as tmp:
    tmp_path = Path(tmp)
    for name, durs in CLIPS.items():
        rig.animation_data.action = bpy.data.actions[name]
        n = len(durs)
        points.fill(10000)
        cell = 0
        for i in range(n):
            scene.frame_set(i + 1)
            pose = {o: np.array(o.matrix_world) for o in parts}
            for row, d in enumerate(DIRECTIONS):
                cam = bpy.data.objects[d]
                view = np.array(T(((i - (n - 1) / 2) * W, (1.5 - row) * H, 150)) @ cam.matrix_world.inverted())
                start = 0
                for o, v in zip(parts, verts):
                    points[cell, start:start + len(v)] = v @ (view @ pose[o])[:3, :].T
                    start += len(v)
                cell += 1
        bdata.vertices.foreach_set('co', points.ravel())
        bdata.update(calc_edges=True)
        scene.render.resolution_x, scene.render.resolution_y = n * W, 4 * H
        stage.data.ortho_scale = n * W
        scene.render.filepath = str(tmp_path / f'{name}.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered sakura-druid', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([
        py, str(pack_script), str(tmp_path), str(folder / 'out'),
        'sakura-druid', str(W), str(H), json.dumps(CLIPS), json.dumps(GIF_SEQ),
    ], check=True)
