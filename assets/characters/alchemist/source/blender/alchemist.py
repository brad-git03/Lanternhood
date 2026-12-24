"""Blender 5.3: blender -b --factory-startup -P alchemist.py -- python"""
import bpy, sys, json, subprocess, tempfile
from pathlib import Path
from dataclasses import dataclass
from math import sin, cos, pi, radians, sqrt
from mathutils import Vector as V, Matrix as M
from bpy_extras.object_utils import world_to_camera_view

WHO = 'alchemist'
W, H, X, Y = 64, 64, 32, 51
DIRECTIONS = ('se', 'sw', 'nw', 'ne')
BODY_COL = 'Character_Body'

CLIPS = {
    'idle': {
        'framesPerDirection': 6,
        'durationMs': [180, 160, 175, 160, 175, 160],
        'playback': 'loop',
    },
    'walk': {
        'framesPerDirection': 8,
        'durationMs': [72, 72, 72, 72, 72, 72, 72, 72],
        'playback': 'loop',
    },
    'attack': {
        'framesPerDirection': 7,
        'durationMs': [95, 90, 80, 55, 65, 90, 100],
        'playback': 'once',
        'releaseIndex': 3,
        'rearmIndex': 6,
    },
    'cast': {
        'framesPerDirection': 8,
        'durationMs': [100, 85, 100, 105, 55, 65, 100, 105],
        'playback': 'once',
        'releaseIndex': 4,
        'rearmIndex': 7,
    },
    'miasma-pool': {
        'framesPerDirection': 8,
        'durationMs': [100, 85, 100, 105, 55, 65, 100, 105],
        'playback': 'once',
        'releaseIndex': 4,
        'rearmIndex': 7,
    },
    'tonic-toss': {
        'framesPerDirection': 7,
        'durationMs': [100, 85, 100, 105, 55, 65, 105],
        'playback': 'once',
        'releaseIndex': 4,
        'rearmIndex': 6,
    },
    'volatile-flask': {
        'framesPerDirection': 8,
        'durationMs': [100, 85, 100, 150, 55, 65, 100, 105],
        'playback': 'once',
        'releaseIndex': 4,
        'rearmIndex': 7,
    },
    'death': {
        'framesPerDirection': 6,
        'durationMs': [75, 85, 110, 95, 120, 0],
        'playback': 'hold-last',
    },
}

FLASK_KIND = {
    'idle': 'basic',
    'walk': 'basic',
    'attack': 'basic',
    'cast': 'basic',
    'miasma-pool': 'miasma',
    'tonic-toss': 'tonic',
    'volatile-flask': 'volatile',
    'death': 'basic',
}

WEAPONS = [
    'default',
    'cork-and-twine-sling',
    'brass-sling-cradle',
    'alembic-bandolier',
    'copper-coil-launcher',
    'philosophers-crucible',
    'elixir-of-the-last-lantern',
]

T = M.Translation
def rot(axis, angle):
    return M.Rotation(radians(angle), 4, axis)

def obj(name, data, group):
    o = bpy.data.objects.new(name, data)
    bpy.data.collections[group].objects.link(o)
    return o

def color(hexcode):
    def linear(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(linear(i / 255) for i in bytes.fromhex(hexcode)) + (1,)

def toon(name, steps):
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
    for element, hexcode in zip(ramp.elements, steps.split()):
        element.color = color(hexcode)
    mat.diffuse_color = ramp.elements[1].color
    return mat

def attach(o, bone, local):
    o.parent = rig
    o.parent_type = 'BONE'
    o.parent_bone = bone
    o.matrix_basis = T((0, -rig.data.bones[bone].length, 0)) @ local
    return o

def mesh(name, vertices, faces, mat, bone, local=M.Identity(4), group=BODY_COL):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.materials.append(bpy.data.materials[mat])
    return attach(obj(name, data, group), bone, local)

def oval(name, bone, mat, p, r, tilt=0, group=BODY_COL):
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
    o = mesh(name, v, f, mat, bone, T(p) @ rot('Y', tilt), group)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return o

def bone_frame(a, b):
    return T(a) @ (V(b) - V(a)).to_track_quat('Y', 'Z').to_matrix().to_4x4()

def joint(a, b, pole, length):
    d = b - a
    n = d.normalized()
    bend = (V(pole) - n * n.dot(V(pole))).normalized()
    return (a + b) * 0.5 + bend * sqrt(max(0, length ** 2 - d.length_squared / 4))

def loft(name, bone, sections, mat, group=BODY_COL):
    verts, faces = [], []
    for y, w, h, z in sections:
        for k in range(16):
            a = k * pi / 8
            verts.append((w * cos(a), y, z + h * sin(a)))
            i = len(verts) - 1
            j = i + 1 if k < 15 else i - 15
            if i >= 16:
                faces.append((i - 16, i, j, j - 16))
    faces.extend([tuple(range(16)), tuple(reversed(range(len(verts) - 16, len(verts))))])
    return mesh(name, verts, faces, mat, bone, group=group)

def point(name, bone, mat, a, b, r, group=BODY_COL):
    o = loft(name, bone, [(0, r, r, 0), ((V(b) - V(a)).length, 0.06, 0.06, 0)], mat, group)
    attach(o, bone, bone_frame(a, b))
    return o

def rod(label, bone, mat, a, b, r, group=BODY_COL):
    h = (V(b) - V(a)).length
    o = loft(label, bone, [(-0.15, r, r, 0), (h + 0.15, r, r, 0)], mat, group)
    attach(o, bone, bone_frame(a, b))
    return o

def form(name, bone, mat, *rings, tilt=0, sides=10, group=BODY_COL):
    verts, faces = [], []
    for x, y, z, w, d in rings:
        start = len(verts)
        for i in range(sides):
            a = 2 * pi * i / sides
            verts.append((x + w * cos(a), y + d * sin(a), z))
            if start:
                k = start + i
                j = start + (i + 1) % sides
                faces.append((k - sides, j - sides, j, k))
    faces.extend([tuple(reversed(range(sides))), tuple(range(start, start + sides))])
    return mesh(name, verts, faces, mat, bone, rot('Y', tilt), group=group)

def skeleton():
    bones = {}
    def add(name, parent, pos, length):
        bones[name] = (parent, V(pos), length)
    add('Root', None, (0, 0, 0), 3)
    add('Pelvis', 'Root', (0, 0, 11), 3)
    add('Spine', 'Pelvis', (0, 0, 14), 3)
    add('Chest', 'Spine', (0, 0, 17), 4)
    add('Head', 'Chest', (0, 0, 28), 7)
    add('HoodTip.01', 'Head', (0, 6, 33), 5)
    add('HoodTip.02', 'HoodTip.01', (0, 11, 33), 5)
    add('Satchel', 'Pelvis', (6, 1, 10), 4)
    for side, s in [('L', 1), ('R', -1)]:
        for names, parent, start, lengths in [
            (['Shoulder', 'UpperArm', 'Forearm', 'Hand'], 'Chest', (4 * s, 0, 19), [2, 6, 6, 2]),
            (['Thigh', 'Shin', 'Foot'], 'Pelvis', (3 * s, 0, 11), [6, 6, 3]),
        ]:
            p = V(start)
            for part, length in zip(names, lengths):
                name = part + '_' + side
                add(name, parent, p, length)
                parent = name
                p = p + V((0, length, 0))
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (parent, p, length) in bones.items():
        b = rig.data.edit_bones.new(name)
        b.head = p
        b.tail = p + V((0, length, 0))
        if parent:
            b.parent = rig.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')

def costume():
    for name, ramp in {
        'ink': '100e1a 211a2b 3b3047',
        'iron': '222133 424055 635f76',
        'steel': '56596f 999fb6 ccd8ec',
        'silver': '8a91a4 d3ddeb ffffff',
        'cream': 'ab886e e6d6ad fff4dc',
        'skin': 'ac6141 e79b6e ffd3ab',
        'brown': '42222a 794632 b47648',
        'dark': '291820 493032 704a39',
        'gold': '975325 e7aa42 ffe58b',
        'brass': '6e461b b87c30 f0be64',
        'copper': '7a321e c45d36 f59b68',
        'apron': '845730 c68c52 f2c88c',
        'olive': '24361d 496c34 7ba556',
        'olive_dark': '172614 314c25 54783b',
        'ruby': '671627 be2539 ff6052',
        'ice': '3478ba 66c5f8 e3ffff',
        'cyan': '39b9dd 8cffff ffffff',
        'jade': '128664 39ecaf c3ffea',
        'lime': '5c8b2b 9fe246 eaff92',
        'amber': 'e85c1c ffaa29 fff096',
        'purple': '321843 5b3478 9962ac',
        'violet': '7c39c2 d078ff f6deff',
    }.items():
        toon(name, ramp)

    h = 'Head'
    # Expressive face + bangs peeking under the apothecary hood
    oval('Face', h, 'skin', (0, -0.88, -0.7), (6.5, 6.2, 6.0))
    for s in (-1, 1):
        oval('Eye', h, 'cream', (s * 2.55, -6.55, -1.2), (1.65, 0.8, 1.42), -s * 14)
        oval('Iris', h, 'ink', (s * 2.22, -7.08, -1.18), (0.82, 0.54, 1.22))
        oval('Brow', h, 'brown', (s * 2.65, -6.68, 0.15), (2.0, 0.55, 0.5), -s * 16)
        # Warm chestnut hair locks framing cheeks under the hood
        oval('HairLock', h, 'brown', (s * 5.2, -3.5, -2.0), (1.85, 2.35, 4.4))
    oval('Bangs', h, 'brown', (0, -4.6, 2.2), (6.2, 3.2, 2.2))

    # Floppy curved olive-green apothecary hood
    form(
        'ApothecaryHood', h, 'olive',
        (0, 2.8, -5.8, 7.6, 4.6),
        (0, 1.8, 0.6, 8.8, 6.8),
        (0, -0.5, 4.4, 8.6, 8.4),
        (0, 2.0, 8.2, 6.5, 6.4),
        (0, 6.2, 8.6, 4.2, 4.2),
        sides=10,
    )
    # Floppy hood tail on HoodTip.01/.02
    loft('HoodTail01', 'HoodTip.01', [(-0.8, 3.8, 3.6, 0), (2.8, 3.1, 2.9, 0.3), (5.2, 2.2, 2.0, -0.2)], 'olive')
    loft('HoodTail02', 'HoodTip.02', [(-0.5, 2.2, 2.0, 0), (2.6, 1.3, 1.2, -0.5), (4.8, 0.35, 0.35, -1.4)], 'olive')
    # Hood trim hem around the face opening
    oval('HoodHem', h, 'olive_dark', (0, -3.4, 4.1), (8.4, 4.2, 1.6))

    # Oversized brass alchemy goggles on the brow with glowing cyan lenses
    oval('GoggleStrap', h, 'dark', (0, 0.5, 3.8), (8.95, 7.95, 1.15))
    for s in (-1, 1):
        oval('GoggleRim', h, 'brass', (s * 3.15, -7.2, 3.7), (2.55, 1.65, 2.45), -s * 12)
        oval('GoggleLens', h, 'cyan', (s * 3.15, -8.1, 3.7), (1.75, 0.95, 1.72), -s * 12)
        oval('GoggleGlint', h, 'silver', (s * 3.55, -8.75, 4.35), (0.55, 0.38, 0.55))
    rod('GoggleBridge', h, 'brass', (-1.2, -7.6, 3.8), (1.2, -7.6, 3.8), 0.72)

    # Torso: olive apothecary coat, shoulder mantle, tan apron, potion bandolier
    oval('Doublet', 'Chest', 'olive', (0, 0, 0), (6.05, 4.35, 5.8))
    oval('Mantle', 'Chest', 'olive_dark', (0, 0, 3.65), (7.55, 5.8, 2.65))
    oval('MantleClasp', 'Chest', 'brass', (0, -5.2, 3.4), (1.55, 0.85, 1.55))
    oval('Belt', 'Spine', 'dark', (0, 0, -1.0), (6.05, 4.65, 1.7))
    oval('Clasp', 'Spine', 'brass', (0, -4.55, -1.0), (1.55, 0.72, 1.3))
    oval('Breeches', 'Pelvis', 'olive_dark', (0, 0, 0), (5.8, 4.05, 3.45))
    oval('CoatSkirt', 'Pelvis', 'olive', (0, 0.25, -2.5), (6.35, 4.85, 5.65))
    # Tan leather apothecary apron on the front
    oval('ApronFront', 'Pelvis', 'apron', (0, -4.2, -2.5), (3.55, 1.05, 5.15))
    oval('ApronTrim', 'Pelvis', 'brass', (0, -4.7, -6.5), (3.45, 0.75, 0.75))

    # Diagonal chest bandolier + 3 miniature glowing vials
    rod('Bandolier', 'Chest', 'dark', (-4.2, -4.3, 3.2), (4.2, -4.3, -2.8), 0.85)
    for vx, vz, vmat in [(-2.1, 1.7, 'cyan'), (0.0, 0.2, 'amber'), (2.1, -1.3, 'ruby')]:
        oval('ChestVial', 'Chest', vmat, (vx, -4.95, vz), (0.95, 0.82, 1.45), 25)
        oval('ChestCork', 'Chest', 'brown', (vx - 0.35, -5.05, vz + 1.15), (0.55, 0.55, 0.55))

    # Bulging brown leather hip satchel on Satchel bone
    oval('SatchelBag', 'Satchel', 'brown', (0.6, 0.5, -1.2), (2.75, 3.35, 3.15))
    oval('SatchelFlap', 'Satchel', 'dark', (1.1, 0.5, 0.65), (2.65, 3.15, 1.45))
    oval('SatchelBuckle', 'Satchel', 'brass', (2.95, 0.5, -0.55), (0.85, 1.15, 1.15))
    oval('SatchelVial', 'Satchel', 'jade', (0.4, -1.8, 2.2), (0.95, 0.95, 1.55))

    # Limbs
    for side, s in [('L', 1), ('R', -1)]:
        arm = 'UpperArm_' + side
        oval('Sleeve', arm, 'olive', (0, 3, 0), (2.95, 4.75, 2.95))
        oval('MantlePad', arm, 'olive_dark', (0, 0.9, 0), (3.1, 2.15, 3.15))
        oval('Bracer', 'Forearm_' + side, 'dark', (0, 2.5, 0), (2.68, 3.92, 2.68))
        oval('Cuff', 'Forearm_' + side, 'brown', (0, 4.4, 0), (2.88, 1.05, 2.88))
        oval('Glove', 'Hand_' + side, 'dark', (0, 0, 0), (2.22, 2.32, 2.25))
        oval('Thigh', 'Thigh_' + side, 'iron', (0, 3, 0), (3.1, 4.6, 3.1))
        oval('Boot', 'Shin_' + side, 'dark', (0, 3, 0), (2.62, 4.0, 2.6))
        oval('BootTop', 'Shin_' + side, 'brown', (0, 1.54, 0), (2.9, 1.28, 2.9))
        oval('Toe', 'Foot_' + side, 'dark', (0, -0.85, 0), (2.75, 3.65, 2.15))

    attach(obj('Socket_SpellOrigin', None, 'Rig'), 'Hand_R', T((0, 4.5, 0)))

def equipment():
    for wid in WEAPONS:
        group = 'Weapon_' + wid
        bone = 'Hand_R'
        if wid == 'default':
            # Classic glowing emerald round-bottom alchemical flask
            oval('FlaskBulb', bone, 'jade', (0, 3.2, 0), (3.15, 3.25, 3.15), group=group)
            oval('FlaskGlint', bone, 'silver', (-1.0, 2.5, 1.2), (1.05, 1.05, 1.05), group=group)
            rod('FlaskNeck', bone, 'ice', (0, 5.4, 0), (0, 8.2, 0), 1.32, group=group)
            oval('FlaskLip', bone, 'ice', (0, 8.1, 0), (1.75, 0.72, 1.75), group=group)
            oval('FlaskCork', bone, 'brown', (0, 9.2, 0), (1.22, 1.18, 1.22), group=group)
        elif wid == 'cork-and-twine-sling':
            # Woven twine pouch + glowing emerald corked flask
            oval('SlingBulb', bone, 'jade', (0, 3.6, 0), (3.35, 3.4, 3.35), group=group)
            rod('TwineBand1', bone, 'brown', (-3.2, 3.6, 0), (3.2, 3.6, 0), 0.72, group=group)
            rod('TwineBand2', bone, 'cream', (0, 0.2, 0), (0, 6.8, 0), 0.75, group=group)
            rod('SlingCordL', bone, 'cream', (-1.5, -1.2, 0), (-3.1, 3.6, 0), 0.62, group=group)
            rod('SlingCordR', bone, 'cream', (1.5, -1.2, 0), (3.1, 3.6, 0), 0.62, group=group)
            rod('SlingNeck', bone, 'ice', (0, 6.2, 0), (0, 8.6, 0), 1.35, group=group)
            oval('SlingCork', bone, 'brown', (0, 9.6, 0), (1.28, 1.2, 1.28), group=group)
        elif wid == 'brass-sling-cradle':
            # Brass Y-cradle launcher holding an amber-gold flask
            rod('CradleGrip', bone, 'dark', (0, -3.5, 0), (0, 1.5, 0), 1.15, group=group)
            rod('CradleArmL', bone, 'brass', (0, 1.0, 0), (-3.5, 6.2, 0), 0.95, group=group)
            rod('CradleArmR', bone, 'brass', (0, 1.0, 0), (3.5, 6.2, 0), 0.95, group=group)
            oval('CradleFlask', bone, 'amber', (0, 5.2, 0), (3.1, 3.25, 3.1), group=group)
            rod('CradleNeck', bone, 'ice', (0, 7.6, 0), (0, 9.8, 0), 1.25, group=group)
            oval('CradleCork', bone, 'brown', (0, 10.6, 0), (1.18, 1.1, 1.18), group=group)
        elif wid == 'alembic-bandolier':
            # Ornate brass alembic with curved copper spout & glowing cyan distillate
            oval('AlembicBase', bone, 'cyan', (0, 3.4, 0), (3.35, 3.45, 3.35), group=group)
            oval('AlembicRing', bone, 'brass', (0, 3.4, 0), (3.65, 1.05, 3.65), group=group)
            rod('AlembicDome', bone, 'brass', (0, 5.8, 0), (0, 8.8, 0), 1.65, group=group)
            rod('AlembicSpout', bone, 'copper', (0, 8.2, 0), (3.8, 6.5, 0), 0.85, group=group)
            oval('AlembicDrop', bone, 'cyan', (4.3, 6.0, 0), (1.15, 1.15, 1.15), group=group)
        elif wid == 'copper-coil-launcher':
            # Compact copper coil-barrel launcher with glowing cyan core
            rod('CoilGrip', bone, 'dark', (0, -3.2, 0), (0, 1.8, 0), 1.15, group=group)
            rod('CoilBarrel', bone, 'copper', (0, 1.2, 0), (0, 10.5, 0), 2.15, group=group)
            for cy in (3.2, 5.8, 8.4):
                oval('CoilRing', bone, 'brass', (0, cy, 0), (2.85, 0.82, 2.85), group=group)
            oval('CoilCore', bone, 'cyan', (0, 10.8, 0), (2.35, 1.75, 2.35), group=group)
        elif wid == 'philosophers-crucible':
            # Golden crucible cradling a radiant crimson Philosopher's Stone
            rod('CrucibleStem', bone, 'gold', (0, -2.5, 0), (0, 2.0, 0), 1.15, group=group)
            oval('CrucibleBowl', bone, 'gold', (0, 3.2, 0), (3.65, 2.25, 3.65), group=group)
            oval('CrucibleStone', bone, 'ruby', (0, 5.8, 0), (3.05, 3.25, 3.05), group=group)
            oval('CrucibleHalo', bone, 'amber', (0, 6.0, 0), (4.2, 0.85, 4.2), 20, group=group)
            oval('CrucibleCrown', bone, 'gold', (0, 9.2, 0), (1.55, 1.15, 1.55), group=group)
        elif wid == 'elixir-of-the-last-lantern':
            # Ornate lantern-cage flask with incandescent cyan/amber core
            rod('LanternBase', bone, 'gold', (0, -2.2, 0), (0, 1.2, 0), 1.45, group=group)
            oval('LanternCore', bone, 'amber', (0, 5.2, 0), (2.95, 3.45, 2.95), group=group)
            oval('LanternFlame', bone, 'cyan', (0, 5.6, 0), (1.75, 2.15, 1.75), group=group)
            for s in (-1, 1):
                rod('CageBarX', bone, 'steel', (s * 3.1, 1.4, 0), (s * 3.1, 8.8, 0), 0.62, group=group)
                rod('CageBarZ', bone, 'steel', (0, 1.4, s * 3.1), (0, 8.8, s * 3.1), 0.62, group=group)
            oval('LanternCap', bone, 'gold', (0, 9.2, 0), (3.35, 1.35, 3.35), group=group)
            oval('LanternRing', bone, 'gold', (0, 11.2, 0), (1.35, 1.15, 1.35), group=group)

@dataclass
class Pose:
    r: tuple
    l: tuple
    yaw: float = 0
    elev: float = 75
    hip: float = 12
    pitch: float = 6
    twist: float = 0
    lean: float = 0
    stride: float = 0
    shift: float = 0
    hover: float = 0
    satchel_z: float = 0

def get_pose(action, i):
    n = CLIPS[action]['framesPerDirection']
    p = Pose((-9.2, 6.2, 17.5), (7.6, 3.2, 14.5), yaw=-15, elev=78, hip=12, pitch=6)
    if action == 'idle':
        # Eager breathing + swirling the held flask in the right hand
        t = i * pi / 3
        p.hip = 12 + 0.7 * sin(t)
        p.pitch = 6 + 1.8 * sin(t)
        p.r = (-9.0 + 1.4 * cos(t), 6.5 + 1.3 * sin(t), 18.2 + 1.2 * sin(t))
        p.l = (7.4, 2.5 + 0.8 * cos(t), 14.2 + 0.5 * sin(t))
        p.yaw = -15 + 18 * sin(t)
        p.elev = 78 + 8 * cos(t)
        p.satchel_z = 0.6 * sin(t - 0.8)
        return p
    if action == 'walk':
        # Brisk bouncy apothecary stride, left hand steadying hip satchel
        t = i * pi / 4
        p.hip = 11.2 + 1.35 * abs(sin(t))
        p.pitch = 13 + 2.5 * cos(2 * t)
        p.twist = 14 * sin(t)
        p.r = (-9.2, 6.0 + 3.2 * sin(t), 17.8 + 1.4 * abs(cos(t)))
        p.l = (7.6, 1.8 - 1.6 * sin(t), 13.6 + 0.8 * abs(sin(t)))
        p.yaw = -18 + 12 * sin(t)
        p.elev = 72 + 10 * cos(t)
        p.satchel_z = 1.4 * sin(2 * t - 0.6)
        return p
    if action == 'death':
        # Stagger back then collapse cleanly onto side
        steps = [
            Pose((-9, 5, 19), (8, 5, 18), -10, 65, 11.5, -6, -12, -8, stride=2),
            Pose((-11, 2, 18), (10, 2, 18), -25, 40, 10.0, -14, -22, -22, stride=3),
            Pose((-11, -1, 14), (10, 0, 15), -40, 15, 7.5, -10, -28, -42, shift=-2.5),
            Pose((-10, -2, 10), (9, -1, 11), -50, 0, 5.2, -4, -30, -64, shift=-5.0),
            Pose((-9, -3, 7), (8, -2, 8), -55, -10, 3.8, 0, -32, -78, shift=-6.5),
            Pose((-9, -3, 6), (8, -2, 7), -55, -12, 3.2, 0, -32, -82, shift=-7.0),
        ]
        return steps[i]
    if action == 'attack':
        # 7f crisp overhand flask lob (releaseIndex=3, rearmIndex=6)
        frames = [
            p,
            Pose((-10.5, -1.5, 22.0), (8.2, 6.5, 16.5), -35, 105, 11.6, 2, -26, -5, stride=2),
            Pose((-11.0, -4.5, 25.5), (8.5, 8.2, 18.0), -48, 128, 11.2, -4, -38, -8, stride=3),
            Pose((-2.0, 14.5, 20.5), (9.5, -3.5, 15.0), 15, 20, 10.2, 24, 38, 6, stride=5),
            Pose((1.0, 12.5, 15.0), (9.2, -4.0, 14.5), 28, -12, 10.6, 22, 32, 4, stride=4),
            Pose((2.5, 5.5, 12.5), (7.5, 2.5, 13.5), 10, 35, 11.4, 12, 10, 0, stride=2),
            Pose((-8.8, 6.2, 17.5), (7.6, 3.2, 14.5), -15, 78, 12.0, 6, 0, 0),
        ]
        return frames[i]
    if action == 'cast':
        # 8f bubbling catalyst mix & toss (releaseIndex=4, rearmIndex=7)
        frames = [
            p,
            Pose((-3.5, 9.5, 19.5), (4.0, 9.5, 19.0), 25, 82, 11.6, 10, -8),
            Pose((-5.5, 10.5, 21.8), (3.0, 10.0, 20.5), -20, 95, 11.8, 6, 8),
            Pose((-2.5, 9.8, 22.5), (4.5, 9.5, 21.0), 30, 88, 12.2, 4, -12),
            Pose((-1.5, 14.8, 21.5), (9.0, 1.5, 16.0), 12, 24, 10.6, 22, 34, stride=4),
            Pose((0.5, 12.8, 16.5), (8.8, 0.5, 15.0), 22, 0, 11.0, 18, 26, stride=3),
            Pose((2.0, 5.0, 12.8), (7.5, 2.5, 13.8), 8, 45, 11.5, 10, 8, stride=1),
            p,
        ]
        return frames[i]
    if action == 'miasma-pool':
        # 8f low ground-shatter toss (releaseIndex=4, rearmIndex=7)
        frames = [
            p,
            Pose((-10.5, 2.0, 14.0), (8.0, 6.0, 14.5), -30, 48, 10.5, 16, -24, stride=2),
            Pose((-11.2, -2.5, 12.0), (8.5, 7.5, 14.0), -45, 35, 9.5, 22, -36, stride=3),
            Pose((-10.0, -3.5, 13.5), (8.8, 8.0, 14.5), -40, 42, 9.2, 24, -40, stride=4),
            Pose((-1.5, 14.5, 12.5), (9.5, -2.5, 14.5), 18, -18, 8.8, 30, 38, stride=6),
            Pose((1.0, 13.0, 11.5), (9.0, -3.0, 14.0), 26, -26, 9.4, 26, 30, stride=5),
            Pose((2.0, 5.5, 12.5), (7.6, 2.5, 13.8), 10, 38, 10.8, 14, 10, stride=2),
            p,
        ]
        return frames[i]
    if action == 'tonic-toss':
        # 7f buoyant high-arc ally pitch (releaseIndex=4, rearmIndex=6)
        frames = [
            p,
            Pose((-8.5, 4.5, 13.5), (7.8, 5.5, 15.0), -18, 60, 10.2, 14, -18, stride=2),
            Pose((-9.5, 1.5, 11.8), (8.2, 7.0, 15.5), -28, 52, 9.4, 18, -26, stride=3),
            Pose((-6.5, 7.5, 17.5), (8.5, 4.5, 16.5), -5, 85, 11.4, 4, 8, stride=3),
            Pose((-1.5, 11.5, 27.5), (9.0, -1.5, 17.5), 10, 68, 12.8, -10, 26, hover=1.5, stride=4),
            Pose((1.5, 7.5, 22.0), (8.2, 1.0, 15.5), 15, 55, 12.0, 2, 14, stride=2),
            p,
        ]
        return frames[i]
    if action == 'volatile-flask':
        # 8f two-handed vigorous shake-until-unstable then explosive heave (releaseIndex=4, rearmIndex=7)
        frames = [
            p,
            Pose((-4.5, 8.5, 22.5), (4.5, 8.5, 22.0), 15, 92, 11.2, 8, -12, -5),
            Pose((-2.0, 8.5, 16.5), (2.5, 8.5, 16.2), -25, 62, 10.6, 14, 14, 5),
            Pose((-6.0, 4.5, 25.5), (5.5, 5.5, 24.5), -40, 118, 10.8, -6, -34, -8, stride=3),
            Pose((-1.5, 15.2, 20.5), (9.8, -4.5, 15.5), 18, 16, 9.6, 28, 44, 7, stride=6),
            Pose((1.5, 13.0, 14.5), (9.5, -4.5, 14.5), 28, -15, 10.2, 24, 34, 4, stride=5),
            Pose((2.5, 5.2, 12.5), (7.6, 2.5, 13.8), 10, 40, 11.4, 12, 10, stride=2),
            p,
        ]
        return frames[i]
    return p

def is_flask_released(action, i):
    clip = CLIPS[action]
    if 'releaseIndex' in clip:
        return clip['releaseIndex'] <= i < clip['rearmIndex']
    if action == 'death':
        return i >= 3
    return False

def animate(action='idle', bind=False):
    looping = CLIPS[action]['playback'] == 'loop'
    n = CLIPS[action]['framesPerDirection']
    poses = [get_pose(action, i % n) for i in range(n + int(looping))]
    if bind:
        poses = [get_pose('idle', 0)]
    else:
        rig.animation_data_create().action = None
    last = {}
    for i, p in enumerate(poses):
        frame = i + 1
        world = {}
        def key(name, m):
            world[name] = m
            if bind:
                return
            b = rig.pose.bones[name]
            rest = b.bone.matrix_local
            if b.parent:
                m = b.parent.bone.matrix_local @ world[b.parent.name].inverted() @ m
            local = rest.inverted() @ m
            if name == 'Root':
                local = T((0, 0, p.hover)) @ local
            q = local.to_quaternion()
            if name in last and q.dot(last[name]) < 0:
                q.negate()
            last[name] = q
            b.location = local.translation
            b.rotation_quaternion = q
            for prop in ('location', 'rotation_quaternion'):
                b.keyframe_insert(prop, frame=frame, group=name)

        key('Root', M.Identity(4))
        walk = action == 'walk'
        shift = p.shift
        hip_turn = -p.twist * 0.35 if walk else 0
        hip = T((shift, 0, p.hip)) @ rot('Z', hip_turn)
        key('Pelvis', hip)
        spine = T((shift, 0, p.hip)) @ rot('Y', p.lean) @ rot('X', p.pitch) @ T((0, 0, 3))
        key('Spine', spine)
        chest = spine @ T((0, 0, 3)) @ rot('Z', p.twist)
        key('Chest', chest)
        center = chest @ V((0, 0, 10))
        if shift:
            center.z += 2
        head = T(center) @ rot('Y', max(-46, p.lean)) @ rot('Z', p.twist * 0.3) @ rot('X', p.pitch * 0.55 - 14)
        key('Head', head)

        lag = sin((i - 1) * pi / 2) if walk else sin(i * pi / 3)
        # Floppy hood tail with 1-frame secondary lag
        ht1 = head @ T((0, 6.2, 6.2)) @ rot('Z', 16 + p.twist * 0.25) @ rot('X', -18 + 9 * lag)
        key('HoodTip.01', ht1)
        ht2 = ht1 @ T((0, 4.8, 0)) @ rot('Z', 10) @ rot('X', -26 + 14 * lag)
        key('HoodTip.02', ht2)

        # Bulging hip satchel on left hip with subtle bounce
        sat = hip @ T((5.8, 1.0, -0.5 + p.satchel_z)) @ rot('X', -8 + 8 * lag) @ rot('Y', 10)
        key('Satchel', sat)

        right = V((p.r[0], -p.r[1], p.r[2]))
        left = V((p.l[0], -p.l[1], p.l[2]))
        weapon = rot('Z', 180 + p.yaw) @ rot('X', p.elev)
        for side, s in [('L', 1), ('R', -1)]:
            a = chest @ V((6 * s, 0, 2))
            key('Shoulder_' + side, bone_frame(chest @ V((4 * s, 0, 2)), a))
            target = left if s > 0 else right
            end = a + (target - a).normalized() * min((target - a).length, 12)
            elbow = joint(a, end, (s * 0.88, 1, -0.6 if not shift else 0.1), 6)
            key('UpperArm_' + side, bone_frame(a, elbow))
            key('Forearm_' + side, bone_frame(elbow, end))
            key('Hand_' + side, T(end) @ (weapon if s < 0 else rot('X', 78 if shift else -6)))

            a = hip @ V((s * 3, 0, 0))
            step = (i + (4 if s < 0 else 0)) % 8
            travel = 5 * cos(step * pi / 4) if walk else s * p.stride
            rise = (0, 0, 0, 0.6, 1.5, 3.5, 4, 2)[step] if walk else 0
            roll = (-8, 0, 0, 4, 12, 26, 14, -6)[step] if walk else 0
            foot = V((s * (3.3 if walk else 4.25), -travel, 3.46 + rise))
            if shift:
                foot = V((s * 4 + shift * 1.35, 3 if s > 0 else -4, 6 + shift * 0.52))
            if (foot - a).length > 12:
                foot = a + (foot - a).normalized() * 12
            knee = joint(a, foot, (s * 0.55, -1, 0), 6)
            key('Thigh_' + side, bone_frame(a, knee))
            key('Shin_' + side, bone_frame(knee, foot))
            key('Foot_' + side, T(foot) @ rot('Z', s * 12) @ rot('X', roll))

        if not bind:
            rig['released'] = int(is_flask_released(action, i % n))
            rig.keyframe_insert(data_path='["released"]', frame=frame, group='Throw')

    if bind:
        bpy.ops.object.mode_set(mode='EDIT')
        for name, m in world.items():
            b = rig.data.edit_bones[name]
            saved_length = b.length
            b.matrix = m
            b.length = saved_length
        bpy.ops.object.mode_set(mode='OBJECT')
        return
    clip = rig.animation_data.action
    clip.name = action
    clip.use_fake_user = True
    if looping:
        clip.use_cyclic = True
    curves = (clip.fcurves if hasattr(clip, 'fcurves') else
              clip.layers[0].strips[0].channelbag(rig.animation_data.action_slot).fcurves)
    for curve in curves:
        if looping:
            curve.modifiers.new('CYCLES')
        for k in curve.keyframe_points:
            k.interpolation = 'CONSTANT' if 'released' in curve.data_path else 'BEZIER'
            k.handle_left_type = k.handle_right_type = 'AUTO_CLAMPED'

def setup(folder):
    global scene, rig
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for name in ('Rig', BODY_COL, 'Iso_Cameras', *('Weapon_' + wid for wid in WEAPONS)):
        scene.collection.children.link(bpy.data.collections.new(name))
    rig = obj(WHO, bpy.data.armatures.new(WHO), 'Rig')
    rig.data.display_type = 'STICK'
    skeleton()
    animate(bind=True)
    costume()
    equipment()
    for wid in WEAPONS:
        col = bpy.data.collections['Weapon_' + wid]
        col.hide_render = col.hide_viewport = (wid != 'default')
    for action in CLIPS:
        animate(action)
    for wid in WEAPONS:
        for part in bpy.data.collections['Weapon_' + wid].objects:
            driver = part.driver_add('hide_render').driver
            var = driver.variables.new()
            var.name = 'released'
            var.targets[0].id = rig
            var.targets[0].data_path = '["released"]'
            driver.expression = 'released'
    rig.animation_data.action = bpy.data.actions['idle']
    for d, angle in zip(DIRECTIONS, (-45, 45, 135, -135)):
        cam = obj(d, bpy.data.cameras.new(d), 'Iso_Cameras')
        cam.data.type = 'ORTHO'
        cam.data.ortho_scale = W
        cam.matrix_world = T((0, 0, (Y - H / 2) / cos(pi / 6))) @ rot('Z', angle) @ rot('X', 60) @ T((0, 0, 150))
    sun = obj('Key', bpy.data.lights.new('Key', 'SUN'), 'Iso_Cameras')
    sun.data.energy = 3.4
    sun.data.use_shadow = False
    sun.parent = bpy.data.objects['se']
    sun.rotation_euler = (radians(-42), radians(-35), 0)
    scene.camera = sun.parent
    scene.frame_start, scene.frame_end = 1, 6
    scene.frame_set(1)
    r = scene.render
    r.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
    r.resolution_x, r.resolution_y = W, H
    r.resolution_percentage = 100
    r.fps = 8
    r.film_transparent = True
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
    r.dither_intensity = 0
    r.use_motion_blur = False
    r.filter_size = 0.01
    scene.eevee.taa_render_samples = 1
    scene.view_settings.view_transform = 'Standard'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(folder / f'{WHO}-rig.blend'))

def project(cam, pt):
    p = world_to_camera_view(scene, cam, pt)
    return round(W * p.x, 2), round(H * (1 - p.y), 2), p.z

def batch(group, count):
    import numpy as np
    parts = [o for o in bpy.data.collections[group].objects if o.type == 'MESH']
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
    data = bpy.data.meshes.new('Batch ' + group)
    obj('Atlas ' + group, data, group)
    for mat in materials:
        data.materials.append(mat)
    data.vertices.add(offset * count)
    data.loops.add(len(indices) * count)
    data.polygons.add(len(starts) * count)
    def repeat(values, stride):
        return (np.asarray(values)[None, :] + stride * np.arange(count)[:, None]).astype('int32').ravel()
    data.loops.foreach_set('vertex_index', repeat(indices, offset))
    data.polygons.foreach_set('loop_start', repeat(starts, len(indices)))
    data.polygons.foreach_set('material_index', repeat(mats, 0))
    data.polygons.foreach_set('use_smooth', np.tile(smooth, count))
    points = np.empty((count, offset, 3), dtype='float32')
    def update(views):
        points.fill(10000)
        for cell, (view, pose) in enumerate(views):
            start = 0
            for o, v in zip(parts, verts):
                points[cell, start:start + len(v)] = v @ (view @ pose[o])[:3, :].T
                start += len(v)
        data.vertices.foreach_set('co', points.ravel())
        data.update(calc_edges=True)
    return parts, update

def export(tmp):
    import numpy as np
    cols = bpy.data.collections
    groups = [BODY_COL] + ['Weapon_' + w for w in WEAPONS]
    for g in groups:
        cols[g].hide_viewport = cols[g].hide_render = False
    for group in groups[1:]:
        for part in cols[group].objects:
            part.driver_remove('hide_render')
            part.hide_render = True
    max_n = max(c['framesPerDirection'] for c in CLIPS.values())
    batches = [batch(g, 4 * max_n) for g in groups]
    stage = obj('Atlas', bpy.data.cameras.new('Atlas'), 'Iso_Cameras')
    stage.data.type = 'ORTHO'
    stage.location = (0, 0, 150)
    bpy.data.objects['Key'].parent = stage
    scene.camera = stage

    for name, clip in CLIPS.items():
        dest = tmp / name
        dest.mkdir(exist_ok=True)
        rig.animation_data.action = bpy.data.actions[name]
        n = clip['framesPerDirection']
        scene.render.resolution_x, scene.render.resolution_y = W, H
        rows = {d: [] for d in DIRECTIONS}
        views = []
        for i in range(n):
            scene.frame_set(i + 1)
            pose = {o: np.array(o.matrix_world) for parts, _ in batches for o in parts}
            released = is_flask_released(name, i)
            if released:
                for parts, _ in batches[1:]:
                    for o in parts:
                        pose[o][:3, 3] = 10000
            for row, d in enumerate(DIRECTIONS):
                cam = bpy.data.objects[d]
                assert project(cam, V((0, 0, 0)))[:2] == (X, Y)
                px, py, _ = project(cam, rig.pose.bones['Hand_R'].head)
                ox, oy, _ = project(cam, bpy.data.objects['Socket_SpellOrigin'].matrix_world.translation)
                rows[d].append({
                    'rightPalm': {'x': round(px), 'y': round(py)},
                    'heldFlask': None if released else FLASK_KIND[name],
                    'spellOrigin': {'x': round(ox), 'y': round(oy)} if clip.get('releaseIndex') == i else None,
                })
                view = T(((i - (n - 1) / 2) * W, (1.5 - row) * H, 150)) @ cam.matrix_world.inverted()
                views.append((np.array(view), pose))
        for _, update in batches:
            update(views)
        scene.render.resolution_x, scene.render.resolution_y = n * W, H * 4
        stage.data.ortho_scale = n * W
        layer = bpy.context.view_layer.layer_collection.children[BODY_COL]
        for key in ['body', 'preview', *groups[1:]]:
            for group in groups[1:]:
                cols[group].hide_render = (group != key and not (key == 'preview' and group == 'Weapon_default'))
            layer.holdout = key not in ('body', 'preview')
            try:
                scene.render.filepath = str(dest / (key + '.png'))
                bpy.ops.render.render(write_still=True)
            finally:
                layer.holdout = False
        data = {
            'frameSize': {'width': W, 'height': H},
            'groundAnchor': {'x': X, 'y': Y},
            'rowOrder': list(DIRECTIONS),
            **clip,
            'sockets': rows,
        }
        (dest / 'poses.json').write_text(json.dumps(data, indent=2))
        print('Rendered', name, flush=True)

if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    setup(folder)
    with tempfile.TemporaryDirectory(dir=folder) as tmp:
        export(Path(tmp))
        py = sys.argv[sys.argv.index('--') + 1]
        subprocess.run([py, str(folder / 'pack.py'), tmp], check=True)
