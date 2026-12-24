"""Valkyrie Alchemist skin built directly from alchemist-rig.blend (Skin 16 of 16)."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import pi, cos, sin, radians
from mathutils import Vector as V, Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
rig_path = repo / 'assets/characters/alchemist/source/blender/alchemist-rig.blend'
pack_script = repo / 'tools/blender_skin_pack.py'

W, H = 64, 64
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
CLIPS = {
    'idle': [180, 160, 175, 160, 175, 160],
    'walk': [72] * 8,
    'attack': [95, 90, 80, 55, 65, 90, 100],
    'cast': [100, 85, 100, 105, 55, 65, 100, 105],
    'miasma-pool': [100, 85, 100, 105, 55, 65, 100, 105],
    'tonic-toss': [100, 85, 100, 105, 55, 65, 105],
    'volatile-flask': [100, 85, 100, 150, 55, 65, 100, 105],
    'death': [75, 85, 110, 95, 120, 0],
}
GIF_SEQ = ['idle', 'walk', 'attack', 'volatile-flask', 'tonic-toss']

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

def bone_frame(a, b):
    return T(a) @ (V(b) - V(a)).to_track_quat('Y', 'Z').to_matrix().to_4x4()

def add_cone(rig, name, bone, mat, a, b, r0, r1=0.12):
    h = (V(b) - V(a)).length
    verts, faces = [], []
    for y, r in [(0, r0), (h * 0.55, r0 * 0.62), (h, r1)]:
        for k in range(12):
            ang = 2 * pi * k / 12
            verts.append((r * cos(ang), y, r * sin(ang)))
            i = len(verts) - 1
            j = i + 1 if k < 11 else i - 11
            if i >= 12:
                faces.append((i - 12, i, j, j - 12))
    faces.extend([tuple(range(12)), tuple(reversed(range(len(verts) - 12, len(verts))))])
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    bpy.data.collections['Character_Body'].objects.link(o)
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ bone_frame(a, b)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o

bpy.ops.wm.open_mainfile(filepath=str(rig_path))
scene = bpy.context.scene
rig = bpy.data.objects['alchemist']

# Hide all weapon collections so skin exports clean body-only sheets
for col in bpy.data.collections:
    if col.name.startswith('Weapon_'):
        col.hide_render = col.hide_viewport = True

# Recolor Alchemist palette to Valkyrie Alchemist (lavender-purple, ivory-white capelet, silver & gold)
set_ramp('olive', '3c2561 7850b8 b78eff')
set_ramp('olive_dark', '23153d 4d327d 7e58bd')
set_ramp('apron', '624e87 a994cf e2d6ff')
set_ramp('brass', '9c681c eab844 fff099')
set_ramp('dark', '24263b 444969 6d759c')
set_ramp('iron', '2a2e45 505878 828eb5')

valk_white = make_toon('ValkWhite', '788099 d0d9eb ffffff')
valk_silver = make_toon('ValkSilver', '68728c bcc8de ffffff')
valk_satchel = make_toon('ValkSatchel', '351e59 6840a6 9e70de')
valk_hair = make_toon('ValkHair', '3d211b 734232 a8694e')

# Remove goggles (Valkyrie wears silver twin wing-horns on the lavender hood instead)
for o in list(bpy.data.collections['Character_Body'].objects):
    if o.name.startswith('Goggle'):
        bpy.data.objects.remove(o, do_unlink=True)
    elif o.name.startswith('Mantle') and 'Clasp' not in o.name:
        o.data.materials[0] = valk_white
    elif o.name.startswith('SatchelBag'):
        o.data.materials[0] = valk_satchel
    elif o.name.startswith(('HairLock', 'Bangs', 'Brow')):
        o.data.materials[0] = valk_hair

# Add twin silver-white Valkyrie wing-horns rising from the top sides of the hood + small brow crest
for s in (-1, 1):
    add_cone(rig, f'ValkHorn_{s}', 'Head', valk_silver, (s * 4.5, -0.4, 6.0), (s * 9.2, 0.3, 11.8), 2.05, 0.2)
    add_cone(rig, f'ValkHornBand_{s}', 'Head', bpy.data.materials['brass'], (s * 4.3, -0.4, 5.7), (s * 5.8, -0.2, 7.5), 2.2, 1.8)
add_cone(rig, 'ValkBrowCrest', 'Head', valk_white, (0, -6.2, 4.2), (0, -7.6, 7.2), 1.3, 0.15)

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

bdata = bpy.data.meshes.new('Batch_Valk')
bobj = bpy.data.objects.new('Atlas_Valk', bdata)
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
        print('Rendered valkyrie-alchemist', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([
        py, str(pack_script), str(tmp_path), str(folder / 'out'),
        'valkyrie-alchemist', str(W), str(H), json.dumps(CLIPS), json.dumps(GIF_SEQ),
    ], check=True)
