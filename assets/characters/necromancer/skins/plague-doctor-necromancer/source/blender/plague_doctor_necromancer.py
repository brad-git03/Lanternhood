"""Plague Doctor Necromancer skin built directly from necromancer-rig.blend (64x64)."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import pi, cos, sin, radians
from mathutils import Vector as V, Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
rig_path = repo / 'assets/characters/necromancer/source/blender/necromancer-rig.blend'
pack_script = repo / 'tools/blender_skin_pack.py'

W, H = 64, 64
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
CLIPS = {
    'idle': [190, 160, 185, 160, 185, 160],
    'walk': [75] * 8,
    'attack': [75, 80, 70, 80, 85, 90],
    'soul-bolt': [75, 80, 70, 80, 85, 90],
    'cast': [80, 85, 85, 80, 85, 90, 90],
    'soul-curse': [80, 85, 85, 80, 85, 90, 90],
    'raise-skeleton': [80, 90, 95, 90, 85, 90, 95],
    'army-of-the-dead': [80, 90, 95, 90, 85, 90, 95],
    'corpse-explosion': [75, 85, 70, 85, 90, 90, 95],
    'bone-prison': [80, 85, 85, 85, 85, 90, 90],
    'undead-empowerment': [80, 90, 95, 95, 90, 90, 90],
    'spectral-passage': [65, 65, 65, 65, 65, 65, 70, 75],
    'death': [80, 95, 100, 105, 110, 115, 0],
}
GIF_SEQ = ['idle', 'walk', 'attack', 'raise-skeleton']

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

def attach(rig, o, bone, local):
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ local
    return o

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
    attach(rig, o, bone, T(p) @ rot('Y', tilt))
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o

def bone_frame(a, b):
    return T(a) @ (V(b) - V(a)).to_track_quat('Y', 'Z').to_matrix().to_4x4()

def add_beak(rig, name, bone, mat, a, b, r0):
    h = (V(b) - V(a)).length
    verts, faces = [], []
    for y, rx, rz in [(0, r0, r0 * 1.1), (h * 0.45, r0 * 0.68, r0 * 0.78), (h * 0.82, r0 * 0.34, r0 * 0.42), (h, 0.14, 0.18)]:
        for k in range(12):
            ang = 2 * pi * k / 12
            verts.append((rx * cos(ang), y, rz * sin(ang)))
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
    attach(rig, o, bone, bone_frame(a, b))
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o

bpy.ops.wm.open_mainfile(filepath=str(rig_path))
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
rig = bpy.data.objects['necromancer']

for col in bpy.data.collections:
    if col.name.startswith('Weapon_'):
        col.hide_render = col.hide_viewport = True

# Waxed charcoal leather trench coat, dark emerald mantle/hem, brass trim
set_ramp('ink', '13161b 262b33 414954')
set_ramp('purple', '0d2d24 1a5948 309477')
set_ramp('silver', '8c581c d99b38 ffe082')

mat_leather = make_toon('PlagueLeather', '111317 24272e 3f4550')
mat_mask = make_toon('PlagueBone', '948c7d ded6c5 fffff5')
mat_brass = make_toon('PlagueBrass', '7d4d18 cc8b2c ffda73')
mat_lens = make_toon('PlagueLens', '6eb81a b8ff33 f2ffb8')

# Strip lich cowl & skull so Plague Doctor hat + white beaked mask own the silhouette
remove_prefixes = ('Lich cowl', 'Cowl fold', 'Ragged cheek fold', 'Hood rim', 'Tattered ridge', 'Skull', 'Jaw', 'Socket', 'Eye')
for o in list(bpy.data.collections['Character_Body'].objects):
    if o.name.startswith(remove_prefixes):
        bpy.data.objects.remove(o, do_unlink=True)

# Wide-brimmed Plague Doctor leather hat + brass hatband
add_oval(rig, 'PlagueBrim', 'Head', mat_leather, (0, 0.2, 3.6), (11.6, 10.8, 1.35), -5)
add_oval(rig, 'PlagueBand', 'Head', mat_brass, (0, 0.2, 4.9), (7.6, 7.2, 1.05))
add_oval(rig, 'PlagueCrown', 'Head', mat_leather, (0, 0.4, 7.4), (7.0, 6.7, 3.65))
add_oval(rig, 'PlagueBuckle', 'Head', mat_brass, (0, -7.2, 4.9), (1.7, 0.85, 1.5))

# Ivory-white bone-beaked plague mask + glowing toxic-lime brass goggles
add_oval(rig, 'PlagueMask', 'Head', mat_mask, (0, -2.5, -1.0), (6.5, 5.8, 5.5))
add_beak(rig, 'PlagueBeak', 'Head', mat_mask, (0, -6.2, -1.2), (0, -13.2, -4.4), 2.75)
for s in (-1, 1):
    add_oval(rig, f'PlagueRim_{s}', 'Head', mat_brass, (s * 2.8, -6.8, -0.3), (2.15, 1.3, 2.05), -s * 14)
    add_oval(rig, f'PlagueLens_{s}', 'Head', mat_lens, (s * 2.8, -7.5, -0.3), (1.45, 0.8, 1.4), -s * 14)

# Brass coat buttons down the front
for bz in (1.5, -0.5, -2.5):
    add_oval(rig, f'CoatBtn_{bz}', 'Chest', mat_brass, (0, -4.4, bz), (0.85, 0.55, 0.85))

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

bdata = bpy.data.meshes.new('Batch_Plague')
bobj = bpy.data.objects.new('Atlas_Plague', bdata)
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
        print('Rendered plague-doctor-necromancer', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([
        py, str(pack_script), str(tmp_path), str(folder / 'out'),
        'plague-doctor-necromancer', str(W), str(H), json.dumps(CLIPS), json.dumps(GIF_SEQ),
    ], check=True)
