"""Build, rig, animate, and cel-pixel render Kharok (96x96) inside Blender 5.x.

Run inside Blender via MCP execute_blender_code:
  exec(open(r"c:/Users/kazen/Downloads/2DGAME/tools/build_kharok_3d.py").read())
"""

from __future__ import annotations

import math
from pathlib import Path

import bpy
import bmesh
from mathutils import Euler, Vector

OUT_DIR = Path(r"c:\Users\kazen\Downloads\2DGAME\assets\monsters\kharok\source\blender_frames")
CELL_SIZE = 96


def clear_scene_objects() -> None:
    """Delete existing scene objects cleanly WITHOUT calling read_factory_settings()."""
    if bpy.context.active_object and bpy.context.active_object.mode != "OBJECT":
        bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block_coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.actions):
        for b in list(block_coll):
            if b.users == 0:
                block_coll.remove(b)


def make_cel_material(name: str, rgba: tuple[float, float, float, float], emissive: bool = False) -> bpy.types.Material:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nodes = nt.nodes
    links = nt.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    emit = nodes.new("ShaderNodeEmission")
    links.new(emit.outputs["Emission"], out.inputs["Surface"])

    if emissive:
        emit.inputs["Color"].default_value = rgba
        emit.inputs["Strength"].default_value = 1.15
        return mat

    diff = nodes.new("ShaderNodeBsdfDiffuse")
    diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)

    s2rgb = nodes.new("ShaderNodeShaderToRGB")
    links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    els = ramp.color_ramp.elements
    els[0].position = 0.0
    els[0].color = (0.46, 0.40, 0.44, 1.0)   # rich warm-dark shadow band
    els[1].position = 0.30
    els[1].color = (0.82, 0.78, 0.76, 1.0)   # crisp midtone
    hi = els.new(0.68)
    hi.color = (1.08, 1.04, 0.96, 1.0)       # warm sunlit highlight
    links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["A"].default_value = rgba
    links.new(ramp.outputs["Color"], mix.inputs["B"])
    links.new(mix.outputs["Result"], emit.inputs["Color"])
    emit.inputs["Strength"].default_value = 1.0
    return mat


def add_box(
    name: str,
    size: tuple[float, float, float],
    loc: tuple[float, float, float],
    rot_deg: tuple[float, float, float] = (0.0, 0.0, 0.0),
    bevel: float = 0.03,
    mat: bpy.types.Material | None = None,
    parent_arm: bpy.types.Object | None = None,
    bone_name: str | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    if mat:
        obj.data.materials.append(mat)
    if parent_arm and bone_name:
        obj.parent = parent_arm
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        # Keep world transform intact under bone parenting
        bone = parent_arm.data.bones[bone_name]
        bone_tail_world = parent_arm.matrix_world @ bone.matrix_local @ Vector((0, bone.length, 0))
        obj.matrix_parent_inverse = (parent_arm.matrix_world @ bone.matrix_local @ Matrix_translate((0, bone.length, 0))).inverted()
    return obj


from mathutils import Matrix


def Matrix_translate(v: tuple[float, float, float]) -> Matrix:
    return Matrix.Translation(Vector(v))


def add_cyl(
    name: str,
    radius: float,
    depth: float,
    loc: tuple[float, float, float],
    rot_deg: tuple[float, float, float] = (0.0, 0.0, 0.0),
    verts: int = 8,
    mat: bpy.types.Material | None = None,
    parent_arm: bpy.types.Object | None = None,
    bone_name: str | None = None,
) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=radius, radius2=radius * 0.92, depth=depth)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    if mat:
        obj.data.materials.append(mat)
    if parent_arm and bone_name:
        obj.parent = parent_arm
        obj.parent_type = "BONE"
        obj.parent_bone = bone_name
        bone = parent_arm.data.bones[bone_name]
        obj.matrix_parent_inverse = (parent_arm.matrix_world @ bone.matrix_local @ Matrix_translate((0, bone.length, 0))).inverted()
    return obj


def build_kharok_rig() -> bpy.types.Object:
    arm_data = bpy.data.armatures.new("KharokRig")
    arm_obj = bpy.data.objects.new("KharokRig", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    eb = arm_data.edit_bones

    def mk(name: str, head: tuple[float, float, float], tail: tuple[float, float, float], parent: str | None = None):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]
        return b

    # Character faces -Y (standard Blender front)
    mk("Root", (0, 0, 0.0), (0, 0, 0.2))
    mk("Pelvis", (0, 0, 0.88), (0, 0, 1.08), "Root")
    mk("Torso", (0, 0, 1.08), (0, 0, 1.66), "Pelvis")
    mk("Head", (0, 0, 1.68), (0, 0, 2.08), "Torso")

    for side, s in (("L", 1.0), ("R", -1.0)):
        # Keep arm/leg bones strictly vertical (-Z) with roll=0 so local X is pure forward/back swing!
        b_ua = mk(f"UpperArm_{side}", (s * 0.62, 0, 1.54), (s * 0.62, 0, 1.16), "Torso")
        b_ua.roll = 0.0
        b_fa = mk(f"Forearm_{side}", (s * 0.62, 0, 1.16), (s * 0.62, 0, 0.80), f"UpperArm_{side}")
        b_fa.roll = 0.0
        b_ha = mk(f"Hand_{side}", (s * 0.62, 0, 0.80), (s * 0.62, 0, 0.58), f"Forearm_{side}")
        b_ha.roll = 0.0

        b_th = mk(f"Thigh_{side}", (s * 0.27, 0, 0.86), (s * 0.27, 0, 0.48), "Pelvis")
        b_th.roll = 0.0
        b_sh = mk(f"Shin_{side}", (s * 0.27, 0, 0.48), (s * 0.27, 0, 0.14), f"Thigh_{side}")
        b_sh.roll = 0.0
        b_ft = mk(f"Foot_{side}", (s * 0.27, 0, 0.14), (s * 0.27, -0.18, 0.04), f"Shin_{side}")
        b_ft.roll = 0.0

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def build_kharok_mesh(arm: bpy.types.Object) -> None:
    # Linear RGB approximated from concept-3d.png sRGB palette
    m_gold = make_cel_material("SandstoneGold", (0.64, 0.37, 0.15, 1.0))
    m_terra = make_cel_material("TerracottaPlate", (0.38, 0.12, 0.06, 1.0))
    m_rock = make_cel_material("ObsidianRock", (0.065, 0.042, 0.036, 1.0))
    m_magma = make_cel_material("SolarMagma", (1.0, 0.58, 0.05, 1.0), emissive=True)
    m_eye = make_cel_material("SolarEye", (1.0, 0.78, 0.14, 1.0), emissive=True)

    # --- PELVIS & BELT ---
    add_box("PelvisCore", (0.62, 0.44, 0.32), (0, 0, 0.92), bevel=0.04, mat=m_rock, parent_arm=arm, bone_name="Pelvis")
    add_box("BeltBand", (0.68, 0.48, 0.13), (0, 0, 1.01), bevel=0.025, mat=m_gold, parent_arm=arm, bone_name="Pelvis")
    add_cyl("BeltBuckle", 0.11, 0.08, (0, -0.25, 1.01), rot_deg=(90, 0, 0), verts=10, mat=m_gold, parent_arm=arm, bone_name="Pelvis")
    add_box("LoinPlate", (0.28, 0.14, 0.26), (0, -0.21, 0.85), bevel=0.03, mat=m_gold, parent_arm=arm, bone_name="Pelvis")

    # --- TORSO & MAGMA CHEST ---
    add_box("TorsoCore", (0.82, 0.56, 0.62), (0, 0, 1.38), bevel=0.06, mat=m_rock, parent_arm=arm, bone_name="Torso")
    # Chest armor plates (split for glowing magma Y-crack)
    add_box("ChestPlateL", (0.34, 0.16, 0.38), (0.19, -0.27, 1.44), rot_deg=(0, 0, -8), bevel=0.03, mat=m_terra, parent_arm=arm, bone_name="Torso")
    add_box("ChestPlateR", (0.34, 0.16, 0.38), (-0.19, -0.27, 1.44), rot_deg=(0, 0, 8), bevel=0.03, mat=m_terra, parent_arm=arm, bone_name="Torso")
    add_box("ChestTrimL", (0.36, 0.18, 0.10), (0.21, -0.29, 1.56), rot_deg=(0, 14, -8), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Torso")
    add_box("ChestTrimR", (0.36, 0.18, 0.10), (-0.21, -0.29, 1.56), rot_deg=(0, -14, 8), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Torso")
    add_box("ChestLowerL", (0.30, 0.18, 0.10), (0.16, -0.29, 1.28), rot_deg=(0, -16, -6), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Torso")
    add_box("ChestLowerR", (0.30, 0.18, 0.10), (-0.16, -0.29, 1.28), rot_deg=(0, 16, 6), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Torso")
    # Back armor plate
    add_box("BackPlate", (0.72, 0.18, 0.50), (0, 0.28, 1.42), bevel=0.04, mat=m_terra, parent_arm=arm, bone_name="Torso")
    add_box("BackSpineGold", (0.16, 0.12, 0.48), (0, 0.34, 1.43), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Torso")
    # Glowing magma Y-fissure on chest
    add_box("MagmaCrackCore", (0.11, 0.08, 0.24), (0.01, -0.34, 1.38), rot_deg=(0, -8, 0), bevel=0.01, mat=m_magma, parent_arm=arm, bone_name="Torso")
    add_box("MagmaCrackL", (0.20, 0.08, 0.07), (0.11, -0.34, 1.48), rot_deg=(0, -28, 0), bevel=0.01, mat=m_magma, parent_arm=arm, bone_name="Torso")
    add_box("MagmaCrackR", (0.19, 0.08, 0.07), (-0.10, -0.34, 1.47), rot_deg=(0, 26, 0), bevel=0.01, mat=m_magma, parent_arm=arm, bone_name="Torso")

    # --- HEAD & HORNED SUN-MASK HELM ---
    add_box("HeadCore", (0.38, 0.38, 0.38), (0, -0.02, 1.88), bevel=0.05, mat=m_rock, parent_arm=arm, bone_name="Head")
    add_box("HelmCrown", (0.44, 0.42, 0.22), (0, -0.02, 1.98), bevel=0.04, mat=m_gold, parent_arm=arm, bone_name="Head")
    add_box("HelmCheekL", (0.14, 0.18, 0.28), (0.15, -0.17, 1.84), rot_deg=(0, 0, -10), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Head")
    add_box("HelmCheekR", (0.14, 0.18, 0.28), (-0.15, -0.17, 1.84), rot_deg=(0, 0, 10), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Head")
    add_box("HelmNose", (0.08, 0.12, 0.18), (0, -0.22, 1.87), bevel=0.015, mat=m_gold, parent_arm=arm, bone_name="Head")
    add_cyl("SunCrestDisk", 0.09, 0.07, (0, -0.22, 2.03), rot_deg=(90, 0, 0), verts=8, mat=m_eye, parent_arm=arm, bone_name="Head")
    add_box("SunCrestSpike", (0.09, 0.09, 0.18), (0, -0.17, 2.15), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name="Head")
    # Glowing eyes
    add_box("EyeL", (0.09, 0.06, 0.05), (0.09, -0.21, 1.90), rot_deg=(0, -12, 0), bevel=0.005, mat=m_eye, parent_arm=arm, bone_name="Head")
    add_box("EyeR", (0.09, 0.06, 0.05), (-0.09, -0.21, 1.90), rot_deg=(0, 12, 0), bevel=0.005, mat=m_eye, parent_arm=arm, bone_name="Head")
    # Massive sweeping twin horns
    for side, s in (("L", 1.0), ("R", -1.0)):
        add_box(f"HornBase_{side}", (0.28, 0.18, 0.18), (s * 0.30, -0.02, 2.00), rot_deg=(0, s * -22, 0), bevel=0.03, mat=m_gold, parent_arm=arm, bone_name="Head")
        add_box(f"HornTip_{side}", (0.16, 0.15, 0.30), (s * 0.44, -0.02, 2.16), rot_deg=(0, s * 18, 0), bevel=0.03, mat=m_gold, parent_arm=arm, bone_name="Head")

    # --- ARMS, PAULDRONS & SLAM GAUNTLETS (vertical rest pose, slight heroic A-stance) ---
    for side, s in (("L", 1.0), ("R", -1.0)):
        # Massive curved layered sandstone pauldron
        add_box(f"PauldronMain_{side}", (0.44, 0.48, 0.34), (s * 0.62, 0.0, 1.60), rot_deg=(0, s * 16, 0), bevel=0.05, mat=m_terra, parent_arm=arm, bone_name=f"UpperArm_{side}")
        add_box(f"PauldronRim_{side}", (0.48, 0.52, 0.10), (s * 0.63, 0.0, 1.48), rot_deg=(0, s * 16, 0), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"UpperArm_{side}")
        add_box(f"PauldronBand_{side}", (0.46, 0.12, 0.36), (s * 0.62, 0.0, 1.62), rot_deg=(0, s * 16, 0), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"UpperArm_{side}")

        # Rocky bicep + magma vein
        add_box(f"Bicep_{side}", (0.28, 0.28, 0.38), (s * 0.64, 0.0, 1.32), rot_deg=(0, s * 8, 0), bevel=0.04, mat=m_rock, parent_arm=arm, bone_name=f"UpperArm_{side}")
        add_box(f"BicepMagma_{side}", (0.08, 0.08, 0.28), (s * 0.64, -0.14, 1.32), rot_deg=(0, s * 8, 0), bevel=0.01, mat=m_magma, parent_arm=arm, bone_name=f"UpperArm_{side}")

        # Forearm bracer + magma seam
        add_box(f"ForearmRock_{side}", (0.26, 0.26, 0.36), (s * 0.68, -0.02, 0.98), rot_deg=(0, s * 6, 0), bevel=0.04, mat=m_rock, parent_arm=arm, bone_name=f"Forearm_{side}")
        add_box(f"BracerPlate_{side}", (0.33, 0.33, 0.32), (s * 0.68, -0.02, 0.96), rot_deg=(0, s * 6, 0), bevel=0.035, mat=m_terra, parent_arm=arm, bone_name=f"Forearm_{side}")
        add_box(f"BracerTrim_{side}", (0.36, 0.36, 0.08), (s * 0.67, -0.01, 1.10), rot_deg=(0, s * 6, 0), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"Forearm_{side}")
        add_box(f"ForearmMagma_{side}", (0.07, 0.08, 0.22), (s * 0.69, -0.17, 0.96), rot_deg=(0, s * 6, 0), bevel=0.01, mat=m_magma, parent_arm=arm, bone_name=f"Forearm_{side}")

        # Massive blocky stone slam-gauntlet
        add_box(f"GauntletPalm_{side}", (0.34, 0.30, 0.30), (s * 0.70, -0.04, 0.70), rot_deg=(0, s * 4, 0), bevel=0.04, mat=m_gold, parent_arm=arm, bone_name=f"Hand_{side}")
        add_box(f"GauntletKnuckles_{side}", (0.32, 0.28, 0.16), (s * 0.71, -0.05, 0.54), rot_deg=(0, s * 4, 0), bevel=0.03, mat=m_rock, parent_arm=arm, bone_name=f"Hand_{side}")

    # --- LEGS, GREAVES & STONE BOOTS ---
    for side, s in (("L", 1.0), ("R", -1.0)):
        add_box(f"Thigh_{side}", (0.28, 0.30, 0.42), (s * 0.26, 0, 0.67), bevel=0.04, mat=m_rock, parent_arm=arm, bone_name=f"Thigh_{side}")
        add_box(f"ThighBand_{side}", (0.32, 0.34, 0.10), (s * 0.26, 0, 0.81), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"Thigh_{side}")

        add_box(f"Greave_{side}", (0.34, 0.36, 0.40), (s * 0.28, 0, 0.33), bevel=0.04, mat=m_terra, parent_arm=arm, bone_name=f"Shin_{side}")
        add_box(f"KneeGuard_{side}", (0.38, 0.38, 0.13), (s * 0.28, -0.02, 0.50), bevel=0.025, mat=m_gold, parent_arm=arm, bone_name=f"Shin_{side}")
        add_box(f"AnkleTrim_{side}", (0.38, 0.40, 0.10), (s * 0.28, -0.01, 0.16), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"Shin_{side}")

        add_box(f"Boot_{side}", (0.40, 0.50, 0.18), (s * 0.28, -0.06, 0.09), bevel=0.03, mat=m_rock, parent_arm=arm, bone_name=f"Foot_{side}")
        add_box(f"BootCap_{side}", (0.36, 0.22, 0.10), (s * 0.28, -0.18, 0.13), bevel=0.02, mat=m_gold, parent_arm=arm, bone_name=f"Foot_{side}")


def set_pose(arm: bpy.types.Object, frame: int, poses: dict[str, tuple[tuple[float, float, float] | None, tuple[float, float, float] | None]]) -> None:
    """Apply pose bone rotations (deg) and optional locations, then insert keyframes."""
    bpy.context.scene.frame_set(frame)
    for bname, pb in arm.pose.bones.items():
        pb.rotation_mode = "XYZ"
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)
    for bname, (loc, rot_deg) in poses.items():
        pb = arm.pose.bones[bname]
        if loc is not None:
            pb.location = Vector(loc)
        if rot_deg is not None:
            pb.rotation_euler = Euler(tuple(math.radians(a) for a in rot_deg), "XYZ")
    for pb in arm.pose.bones:
        pb.keyframe_insert(data_path="location", frame=frame)
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)


def build_clip_keyframes(arm: bpy.types.Object, action_name: str) -> list[int]:
    """Build exact frame-by-frame pose keyframes for each boss clip."""
    if arm.animation_data:
        arm.animation_data_clear()
    arm.animation_data_create()
    act = bpy.data.actions.new(name=f"Kharok_{action_name}")
    arm.animation_data.action = act

    if action_name == "idle":
        # 6 frames: heavy menacing breathing loop
        frames = [1, 2, 3, 4, 5, 6]
        for idx, f in enumerate(frames):
            t = math.sin(idx / 6.0 * math.tau)
            set_pose(arm, f, {
                "Pelvis": ((0, 0, t * 0.025), (3 + t * 1.5, 0, 0)),
                "Torso": (None, (4 + t * 2.0, 0, t * 2.0)),
                "Head": (None, (-5 - t * 2.0, 0, 0)),
                "UpperArm_L": (None, (-12, 0, -10 - t * 3)),
                "UpperArm_R": (None, (-12, 0, 10 + t * 3)),
                "Forearm_L": (None, (-24, 0, 0)),
                "Forearm_R": (None, (-24, 0, 0)),
            })
        return frames

    if action_name == "walk":
        # 8 frames: heavy earth-shaking colossus march (footfalls on idx 0 and 4)
        frames = [1, 2, 3, 4, 5, 6, 7, 8]
        for idx, f in enumerate(frames):
            ph = idx / 8.0 * math.tau
            s = math.sin(ph)
            c = math.cos(ph)
            bob = -abs(c) * 0.06 + 0.03
            set_pose(arm, f, {
                "Pelvis": ((0, 0, bob), (5, c * 3, s * 6)),
                "Torso": (None, (6, -c * 3, -s * 10)),
                "Head": (None, (-6, 0, s * 4)),
                "Thigh_L": (None, (-s * 26, 0, 0)),
                "Shin_L": (None, (max(0.0, c) * 26, 0, 0)),
                "Thigh_R": (None, (s * 26, 0, 0)),
                "Shin_R": (None, (max(0.0, -c) * 26, 0, 0)),
                "UpperArm_L": (None, (s * 28 - 10, 0, -10)),
                "Forearm_L": (None, (-22 - max(0.0, -s) * 14, 0, 0)),
                "UpperArm_R": (None, (-s * 28 - 10, 0, 10)),
                "Forearm_R": (None, (-22 - max(0.0, s) * 14, 0, 0)),
            })
        return frames

    if action_name == "attack":
        # 10 frames: heavy overhead right-gauntlet slam, IMPACT on idx 4 (frame 5)
        beats = [
            (0.00,   4,   0,  -12, -12, -24),  # F1 ready
            (0.02,  -6, -14,  -65,  -4, -36),  # F2 windup start
            (0.04, -12, -22, -125,   6, -42),  # F3 high hoist
            (0.05, -15, -26, -148,  12, -46),  # F4 peak coiled windup
            (-0.12, 28,  24,  -42,  26, -12),  # F5 IMPACT SLAM!
            (-0.10, 24,  20,  -36,  22, -16),  # F6 heavy follow-through
            (-0.07, 18,  14,  -28,  14, -20),  # F7 hold impact weight
            (-0.04, 12,   8,  -22,   4, -22),  # F8 pulling back
            (-0.01,  7,   3,  -16,  -6, -24),  # F9 recover
            (0.00,   4,   0,  -12, -12, -24),  # F10 ready
        ]
        frames = list(range(1, 11))
        for f, (pz, tx, tz, rax, lax, rfx) in zip(frames, beats):
            set_pose(arm, f, {
                "Pelvis": ((0, 0, pz), (tx * 0.25, 0, tz * 0.25)),
                "Torso": (None, (tx, 0, tz)),
                "Head": (None, (-tx * 0.4, 0, -tz * 0.4)),
                "UpperArm_R": (None, (rax, 0, 14)),
                "Forearm_R": (None, (rfx, 0, 0)),
                "UpperArm_L": (None, (lax, 0, -14)),
                "Forearm_L": (None, (-24, 0, 0)),
                "Thigh_L": (None, (pz * 80, 0, 0)),
                "Thigh_R": (None, (pz * 100, 0, 0)),
                "Shin_L": (None, (max(0.0, -pz) * 140, 0, 0)),
                "Shin_R": (None, (max(0.0, -pz) * 160, 0, 0)),
            })
        return frames

    if action_name == "cast":
        # 8 frames: Solar Rupture — gather fists at magma chest, roar & burst wide on idx 4 (frame 5)
        beats = [
            (0.00,   4, -12,  10, -24),  # F1 ready
            (-0.03,  8, -42, -18, -56),  # F2 gather inward
            (-0.05, 12, -56, -28, -72),  # F3 charge chest magma
            (-0.06, 14, -62, -32, -78),  # F4 peak charge
            (0.05, -16, -95,  42, -14),  # F5 RELEASE SOLAR RUPTURE!
            (0.03, -12, -82,  36, -18),  # F6 lingering release
            (0.01,  -2, -32,  18, -22),  # F7 settle
            (0.00,   4, -12,  10, -24),  # F8 ready
        ]
        frames = list(range(1, 9))
        for f, (pz, tx, arm_x, arm_z, fore_x) in zip(frames, beats):
            set_pose(arm, f, {
                "Pelvis": ((0, 0, pz), (tx * 0.25, 0, 0)),
                "Torso": (None, (tx, 0, 0)),
                "Head": (None, (tx * 0.5, 0, 0)),
                "UpperArm_L": (None, (arm_x, 0, -arm_z)),
                "UpperArm_R": (None, (arm_x, 0, arm_z)),
                "Forearm_L": (None, (fore_x, 0, 0)),
                "Forearm_R": (None, (fore_x, 0, 0)),
            })
        return frames

    if action_name == "death":
        # 10 frames: recoil -> drop to knees -> crash forward flat onto the sand (arms splayed naturally down)
        beats = [
            (0.00,   0,  0, -12,  0),   # F1 hit
            (0.02, -12,  0, -28,  6),   # F2 recoil back
            (-0.06, -6,  5, -18, 16),   # F3 stagger
            (-0.22, 14,  6, -10, 44),   # F4 knees buckling
            (-0.42, 32,  4, -16, 72),   # F5 drop to knees
            (-0.56, 58,  0, -24, 78),   # F6 tipping forward
            (-0.68, 82,  0, -32, 82),   # F7 heavy ground impact
            (-0.64, 78,  0, -28, 82),   # F8 small stone bounce
            (-0.70, 86,  0, -34, 84),   # F9 settling
            (-0.71, 88,  0, -35, 84),   # F10 resting defeated pose
        ]
        frames = list(range(1, 11))
        for f, (pz, tx, tz, ax, knee) in zip(frames, beats):
            set_pose(arm, f, {
                "Pelvis": ((0, -max(0.0, -pz) * 0.25, pz), (tx, 0, tz)),
                "Torso": (None, (tx * 0.2, 0, 0)),
                "Head": (None, (tx * 0.15, 0, 0)),
                "UpperArm_L": (None, (ax, 0, -28)),
                "UpperArm_R": (None, (ax, 0, 28)),
                "Forearm_L": (None, (-18, 0, 0)),
                "Forearm_R": (None, (-18, 0, 0)),
                "Thigh_L": (None, (-knee * 0.45, 0, 0)),
                "Thigh_R": (None, (-knee * 0.45, 0, 0)),
                "Shin_L": (None, (knee, 0, 0)),
                "Shin_R": (None, (knee, 0, 0)),
            })
        return frames

    raise ValueError(f"Unknown action: {action_name}")


def setup_scene_camera() -> bpy.types.Object:
    scene = bpy.context.scene
    # Pick EEVEE safely across Blender 4.x / 5.x
    for eng in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = eng
            break
        except TypeError:
            continue

    scene.render.resolution_x = CELL_SIZE
    scene.render.resolution_y = CELL_SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.filter_size = 0.01  # crisp pixel edges, zero AA
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = 1

    pivot = bpy.data.objects.new("BossIsoPivot", None)
    bpy.context.collection.objects.link(pivot)
    pivot.location = (0.0, 0.0, 1.15)

    cam_data = bpy.data.cameras.new("BossIsoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.95
    cam_obj = bpy.data.objects.new("BossIsoCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.parent = pivot
    cam_obj.location = (0.0, -8.5, 3.4)
    cam_obj.rotation_euler = Euler((math.radians(68.0), 0.0, 0.0), "XYZ")
    scene.camera = cam_obj

    sun_data = bpy.data.lights.new("BossKeySun", type="SUN")
    sun_data.energy = 3.0
    sun_obj = bpy.data.objects.new("BossKeySun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.parent = pivot
    sun_obj.rotation_euler = Euler((math.radians(40.0), math.radians(-22.0), math.radians(-28.0)), "XYZ")

    return pivot


def run_all() -> dict:
    clear_scene_objects()
    arm = build_kharok_rig()
    build_kharok_mesh(arm)
    pivot = setup_scene_camera()

    # Character faces -Y: camera pivot yaw -45 deg sees character facing SE (down-right)!
    # Pivot yaw -135 deg sees character facing NE (up-right)!
    dirs = (("se", -45.0), ("ne", -135.0))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rendered = 0
    for action_name in ("idle", "walk", "attack", "cast", "death"):
        frames = build_clip_keyframes(arm, action_name)
        for dname, yaw in dirs:
            pivot.rotation_euler = Euler((0.0, 0.0, math.radians(yaw)), "XYZ")
            dp = OUT_DIR / action_name / dname
            dp.mkdir(parents=True, exist_ok=True)
            for idx, fnum in enumerate(frames):
                bpy.context.scene.frame_set(fnum)
                bpy.context.scene.render.filepath = str(dp / f"f{idx:02d}.png")
                bpy.ops.render.render(write_still=True)
                rendered += 1

    # Leave Kharok in idle SE pose in the viewport for easy user inspection!
    build_clip_keyframes(arm, "idle")
    pivot.rotation_euler = Euler((0.0, 0.0, math.radians(-45.0)), "XYZ")
    bpy.context.scene.frame_set(1)
    return {"status": "ok", "frames_rendered": rendered, "out_dir": str(OUT_DIR)}


result = run_all()
