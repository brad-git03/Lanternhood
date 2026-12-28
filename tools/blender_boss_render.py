"""Reusable Blender Python script for rendering rigged 3D bosses into crisp pixel-art 4-dir sheets.

Designed to be run inside Blender (via Blender MCP execute_blender_code) after
generate_3d + rig_model have created `<name>_Rig` (Armature) and `<name>_Rigged` (Mesh).

Outputs raw transparent PNG frames into `assets/monsters/<boss_id>/source/blender_frames/<action>/<dir>/fXX.png`
and automatically stitches crisp 2-row or 4-dir sheets ready for `monster_pipeline.py`!
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Iterable

import bpy
from mathutils import Euler, Vector


DIRECTIONS = (
    ("se", -45.0),
    ("sw", 45.0),
    ("nw", 135.0),
    ("ne", -135.0),
)


def apply_cel_pixel_materials(mesh_objs: Iterable[bpy.types.Object]) -> None:
    """Convert PBR materials on the boss mesh into crisp 3-band matte cel shading."""
    for obj in mesh_objs:
        if obj.type != "MESH" or not obj.data.materials:
            continue
        for mat in obj.data.materials:
            if not mat or not mat.use_nodes:
                continue
            nt = mat.node_tree
            nodes = nt.nodes
            links = nt.links

            # Find existing base color texture or Principled BSDF input
            bsdf = next((n for n in nodes if n.type == "BSDF_PRINCIPLED"), None)
            out = next((n for n in nodes if n.type == "OUTPUT_MATERIAL"), None)
            if not bsdf or not out:
                continue

            base_socket = bsdf.inputs["Base Color"]
            tex_source = base_socket.links[0].from_socket if base_socket.is_linked else None
            base_rgba = tuple(base_socket.default_value)

            # Build: Diffuse BSDF (white) -> ShaderToRGB -> 3-step Constant ColorRamp -> Multiply with BaseColor -> Emission
            diff = nodes.new("ShaderNodeBsdfDiffuse")
            diff.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)

            s2rgb = nodes.new("ShaderNodeShaderToRGB")
            links.new(diff.outputs["BSDF"], s2rgb.inputs["Shader"])

            ramp = nodes.new("ShaderNodeValToRGB")
            ramp.color_ramp.interpolation = "CONSTANT"
            els = ramp.color_ramp.elements
            els[0].position = 0.0
            els[0].color = (0.48, 0.44, 0.48, 1.0)  # deep warm-cool shadow band
            els[1].position = 0.34
            els[1].color = (0.80, 0.78, 0.76, 1.0)  # midtone band
            hi = els.new(0.70)
            hi.color = (1.04, 1.02, 0.98, 1.0)      # crisp highlight band
            links.new(s2rgb.outputs["Color"], ramp.inputs["Fac"])

            mix = nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            if tex_source is not None:
                links.new(tex_source, mix.inputs["A"])
            else:
                mix.inputs["A"].default_value = base_rgba
            links.new(ramp.outputs["Color"], mix.inputs["B"])

            emit = nodes.new("ShaderNodeEmission")
            emit.inputs["Strength"].default_value = 1.0
            links.new(mix.outputs["Result"], emit.inputs["Color"])
            links.new(emit.outputs["Emission"], out.inputs["Surface"])


def setup_pixel_iso_scene(cell_size: int, target_height: float = 2.0, ortho_margin: float = 1.32) -> tuple[bpy.types.Object, bpy.types.Object]:
    """Configure EEVEE Next with zero anti-aliasing, transparent film, sun key light, and ortho iso camera."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = cell_size
    scene.render.resolution_y = cell_size
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.filter_size = 0.01  # crisp nearest-neighbor look, zero AA blur
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"

    # Remove old helper cameras/lights if re-running
    for name in ("BossIsoCam", "BossIsoPivot", "BossKeySun"):
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)

    pivot = bpy.data.objects.new("BossIsoPivot", None)
    bpy.context.collection.objects.link(pivot)
    pivot.location = (0.0, 0.0, target_height * 0.48)

    cam_data = bpy.data.cameras.new("BossIsoCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = target_height * ortho_margin
    cam_obj = bpy.data.objects.new("BossIsoCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.parent = pivot
    # 30-degree elevation matching classic 2:1 isometric RPG view
    cam_obj.location = (0.0, -8.0, 4.6)
    cam_obj.rotation_euler = Euler((math.radians(60.0), 0.0, 0.0), "XYZ")
    scene.camera = cam_obj

    sun_data = bpy.data.lights.new("BossKeySun", type="SUN")
    sun_data.energy = 2.8
    sun_obj = bpy.data.objects.new("BossKeySun", sun_data)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.parent = pivot
    sun_obj.rotation_euler = Euler((math.radians(42.0), math.radians(-20.0), math.radians(-25.0)), "XYZ")

    return pivot, cam_obj


def render_clip_4dir(
    pivot: bpy.types.Object,
    out_dir: Path,
    action_name: str,
    frame_numbers: list[int],
) -> None:
    """Render each keyframed frame across all 4 isometric directions (SE, SW, NW, NE)."""
    scene = bpy.context.scene
    for dir_name, yaw_deg in DIRECTIONS:
        pivot.rotation_euler = Euler((0.0, 0.0, math.radians(yaw_deg)), "XYZ")
        dir_path = out_dir / action_name / dir_name
        dir_path.mkdir(parents=True, exist_ok=True)
        for idx, fnum in enumerate(frame_numbers):
            scene.frame_set(fnum)
            scene.render.filepath = str(dir_path / f"f{idx:02d}.png")
            bpy.ops.render.render(write_still=True)
