"""Crimson Knight skin built directly from warden-rig.blend (48x48)."""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from math import pi, cos, sin, radians
from mathutils import Vector as V, Matrix as M

folder = Path(__file__).resolve().parent
repo = folder.parents[6]
rig_path = repo / 'assets/characters/lantern-warden/source/blender/warden-rig.blend'
pack_script = repo / 'tools/blender_skin_pack.py'

W, H = 48, 48
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
CLIPS = {
    'idle': [150, 130, 140, 130, 140, 130],
    'walk': [75] * 8,
    'attack': [100] * 5,
    'tempered-strike': [90, 120, 210, 80, 100, 140, 100],
    'sweeping-cut': [80, 120, 90, 85, 95, 130, 95],
    'lantern-guard': [70, 90, 200, 100, 140, 90],
    'death': [100, 100, 100, 100, 0],
}
GIF_SEQ = ['idle', 'walk', 'attack', 'tempered-strike']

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

def bone_frame(a, b):
    return T(a) @ (V(b) - V(a)).to_track_quat('Y', 'Z').to_matrix().to_4x4()

def add_fin(rig, name, bone, mat, a, b, r0):
    h = (V(b) - V(a)).length
    verts, faces = [], []
    for y, rx, rz in [(0, r0 * 0.5, r0), (h * 0.5, r0 * 0.4, r0 * 0.75), (h, 0.1, 0.15)]:
        for k in range(8):
            ang = 2 * pi * k / 8
            verts.append((rx * cos(ang), y, rz * sin(ang)))
            i = len(verts) - 1
            j = i + 1 if k < 7 else i - 7
            if i >= 8:
                faces.append((i - 8, i, j, j - 8))
    faces.extend([tuple(range(8)), tuple(reversed(range(len(verts) - 8, len(verts))))])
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

bpy.ops.wm.open_mainfile(filepath=str(rig_path))
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
rig = bpy.data.objects['Warden']

for col in bpy.data.collections:
    if col.name.startswith('Weapon_') or col.name == 'Shield_LanternGuard':
        col.hide_render = col.hide_viewport = True

# Scarlet lacquered plate, gleaming gold trim, charcoal under-armor, royal wine cape
set_ramp('Plate', '540c1a a81c31 eb3b4c')
set_ramp('Rim', '965518 e8a538 ffe682')
set_ramp('Brass', '965518 e8a538 ffe682')
set_ramp('Iron', '17121c 302638 4e4059')
set_ramp('Copper', '7a1020 d92638 ff6666')
set_ramp('Teal', '360918 6b142c a32645')
set_ramp('Deep', '210610 470d1e 731a32')
set_ramp('Amber', 'eb5b1c ffb033 fff4a3')
set_ramp('Beacon', 'ffc84a fff099 ffffff')

# Gold pauldrons & helm side-wings for distinct commander silhouette
gold_mat = bpy.data.materials['Brass']
for o in bpy.data.collections['Character_Body'].objects:
    if o.name.startswith('UpperArmPlate'):
        o.data.materials[0] = gold_mat

for s in (-1, 1):
    add_fin(rig, f'HelmWing_{s}', 'Head', gold_mat, (s * 7.6, 0.2, 1.5), (s * 10.2, 2.2, 5.8), 1.45)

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

bdata = bpy.data.meshes.new('Batch_Crimson')
bobj = bpy.data.objects.new('Atlas_Crimson', bdata)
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
        print('Rendered crimson-knight', name, flush=True)

    py = sys.argv[sys.argv.index('--') + 1]
    subprocess.run([
        py, str(pack_script), str(tmp_path), str(folder / 'out'),
        'crimson-knight', str(W), str(H), json.dumps(CLIPS), json.dumps(GIF_SEQ),
    ], check=True)
