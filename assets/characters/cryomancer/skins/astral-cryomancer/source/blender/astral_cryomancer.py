"""Astral / Starweaver Cryomancer skin built directly from cryomancer-rig.blend (64x64)."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import pi, cos, sin, radians
from mathutils import Vector as V, Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
rig_path = repo / 'assets/characters/cryomancer/source/blender/cryomancer-rig.blend'
pack_script = repo / 'tools/blender_skin_pack.py'

W, H = 64, 64
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
CLIPS = {
    'idle': [190, 155, 185, 155, 185, 155],
    'walk': [76] * 8,
    'attack': [75, 80, 70, 80, 85, 90],
    'ice-shard': [75, 80, 70, 80, 85, 90],
    'frost-lance': [80, 90, 80, 70, 85, 90, 95],
    'frozen-ground': [80, 90, 85, 80, 85, 90, 95],
    'glacial-burst': [80, 90, 85, 80, 85, 90, 95],
    'ice-prison': [80, 85, 90, 90, 85, 90, 90],
    'cast': [80, 85, 90, 90, 85, 90, 90],
    'frozen-heart': [85, 90, 100, 100, 90, 90, 90],
    'absolute-zero': [90, 100, 110, 90, 95, 95, 100],
    'frost-slide': [65, 65, 65, 65, 65, 65, 70, 75],
    'death': [80, 95, 100, 105, 110, 115, 0],
}
GIF_SEQ = ['idle', 'walk', 'attack', 'absolute-zero']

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

def add_rod(rig, name, bone, mat, a, b, r):
    h = (V(b) - V(a)).length
    verts, faces = [], []
    for y in (-0.1, h + 0.1):
        for k in range(10):
            ang = 2 * pi * k / 10
            verts.append((r * cos(ang), y, r * sin(ang)))
            i = len(verts) - 1
            j = i + 1 if k < 9 else i - 9
            if i >= 10:
                faces.append((i - 10, i, j, j - 10))
    faces.extend([tuple(range(10)), tuple(reversed(range(len(verts) - 10, len(verts))))])
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    o = bpy.data.objects.new(name, data)
    bpy.data.collections['Character_Body'].objects.link(o)
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ bone_frame(a, b)
    return o

def add_star(rig, name, bone, mat, center, r_long, r_short):
    cx, cy, cz = center
    for dx, dz in [(r_long, 0), (-r_long, 0), (0, r_long), (0, -r_long)]:
        add_rod(rig, f'{name}_{dx}_{dz}', bone, mat, (cx, cy, cz), (cx + dx, cy, cz + dz), r_short)

bpy.ops.wm.open_mainfile(filepath=str(rig_path))
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
rig = bpy.data.objects['cryomancer']

for col in bpy.data.collections:
    if col.name.startswith('Weapon_'):
        col.hide_render = col.hide_viewport = True

# Deep midnight-indigo stargazer robes, starlight gold trim, cosmic violet cape, starry white capelet
set_ramp('blue', '13103a 272270 4a44b3')
set_ramp('navy', '1c103d 3c217a 6f44c7')
set_ramp('ice', 'a36b1c f0b83c fff28f')
set_ramp('cyan', 'c98a1c ffd452 fffff0')

mat_gold = make_toon('AstralGold', 'a36818 f0b838 fff499')
mat_star = make_toon('AstralStar', 'd9a426 ffe366 ffffff')
mat_capelet = make_toon('AstralWhite', '787fa6 ced5f2 ffffff')

# Replace ice-crystal crown spikes with a celestial golden crescent-moon & star halo!
for o in list(bpy.data.collections['Character_Body'].objects):
    if o.name.startswith(('Faceted frost crown', 'Sapphire')):
        bpy.data.objects.remove(o, do_unlink=True)
    elif o.name.startswith(('Mantle',)):
        o.data.materials[0] = mat_capelet

# Golden crescent halo behind the head (kept inside 64x64 bounds)
pts = []
for k in range(9):
    ang = radians(-130 + 260 * k / 8)
    pts.append((10.8 * sin(ang), 4.8, 5.2 + 9.2 * cos(ang)))
for a, b in zip(pts, pts[1:]):
    add_rod(rig, 'AstralHalo', 'Head', mat_gold, a, b, 1.05)
# Glowing 4-point celestial star at the top center of the halo + brow star
add_star(rig, 'CrownStar', 'Head', mat_star, (0, 4.5, 14.5), 3.0, 0.85)
add_star(rig, 'BrowStar', 'Head', mat_star, (0, -8.2, 3.6), 1.9, 0.65)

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

bdata = bpy.data.meshes.new('Batch_Astral')
bobj = bpy.data.objects.new('Atlas_Astral', bdata)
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
        print('Rendered astral-cryomancer', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([
        py, str(pack_script), str(tmp_path), str(folder / 'out'),
        'astral-cryomancer', str(W), str(H), json.dumps(CLIPS), json.dumps(GIF_SEQ),
    ], check=True)
