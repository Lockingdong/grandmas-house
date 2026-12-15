"""
Bake 1990s Taiwanese architectural PBR Normal/Roughness maps AND separated Cycles
Ambient Occlusion + Global Illumination Lightmaps for Grandma's House (阿嬤的老家).

Outputs (compressed WebP in assets/baked/):
  - pbr_<mat>_normal.webp, pbr_<mat>_rough.webp  (for wall, stone, wood, tile, cloth, glass)
  - baked_ao.webp          (Cycles ray-traced floor/interior contact AO)
  - baked_lm_power.webp    (Cycles multi-bounce GI for kitchen/corridor/bedroom/shrine lights)
  - baked_lm_living.webp   (Cycles multi-bounce GI for living room ceiling light alone)
  - blender/house_bake.blend (editable Blender scene of the full house lighting setup)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "baked")
BLEND_OUT = os.path.join(ROOT, "blender", "house_bake.blend")
os.makedirs(OUT_DIR, exist_ok=True)


def setup_cycles(samples=64):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 1
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 2
    scene.cycles.bake_type = "DIFFUSE"

    # Try Metal GPU on Apple Silicon, fall back cleanly to CPU
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        has_gpu = False
        for d in prefs.devices:
            if d.type == "METAL":
                d.use = True
                has_gpu = True
            else:
                d.use = False
        if has_gpu:
            scene.cycles.device = "GPU"
            print("Cycles using Apple Metal GPU")
        else:
            scene.cycles.device = "CPU"
            print("Cycles using CPU")
    except Exception as e:
        scene.cycles.device = "CPU"
        print(f"Cycles fallback CPU: {e}")


def save_image_webp(img, filepath, quality=84):
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = quality
    scene.render.image_settings.color_mode = "RGB"
    img.filepath_raw = filepath
    img.file_format = "WEBP"
    img.save_render(filepath, scene=scene)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"Saved {os.path.basename(filepath)} ({size_kb:.1f} KB)")


def make_bake_plane(size=1.0, loc=(0, 0, 0)):
    bm = bmesh.new()
    h = size * 0.5
    v0 = bm.verts.new((-h, -h, 0))
    v1 = bm.verts.new((h, -h, 0))
    v2 = bm.verts.new((h, h, 0))
    v3 = bm.verts.new((-h, h, 0))
    f = bm.faces.new((v0, v1, v2, v3))
    uv_layer = bm.loops.layers.uv.new("UVMap")
    uvs = [(0, 0), (1, 0), (1, 1), (0, 1)]
    for loop, uv in zip(f.loops, uvs):
        loop[uv_layer].uv = uv
    mesh = bpy.data.meshes.new("BakePlane")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new("BakePlane", mesh)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    return obj


# =============================================================================
# Part 1: Bake Tileable PBR Normal & Roughness Maps from Blender Procedural Nodes
# =============================================================================
def bake_pbr_maps():
    print("=== Baking 6 PBR Material Normal & Roughness Maps ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_cycles(samples=16)

    plane = make_bake_plane(size=1.0)
    bpy.context.view_layer.objects.active = plane
    plane.select_set(True)

    specs = [
        ("wall", "stucco"),
        ("stone", "terrazzo"),
        ("wood", "woodgrain"),
        ("tile", "tiles"),
        ("cloth", "fabric"),
        ("glass", "frosted"),
    ]

    for name, style in specs:
        mat = bpy.data.materials.new(name=f"PBR_{name}")
        nt = mat.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        bump = nt.nodes.new("ShaderNodeBump")
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        if style == "stucco":
            n1 = nt.nodes.new("ShaderNodeTexNoise")
            n1.inputs["Scale"].default_value = 18.0
            n1.inputs["Detail"].default_value = 8.0
            n1.inputs["Roughness"].default_value = 0.65
            nt.links.new(tex_coord.outputs["UV"], n1.inputs["Vector"])

            n2 = nt.nodes.new("ShaderNodeTexNoise")
            n2.inputs["Scale"].default_value = 55.0
            n2.inputs["Detail"].default_value = 6.0
            nt.links.new(tex_coord.outputs["UV"], n2.inputs["Vector"])

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "FLOAT"
            mix.inputs["Factor"].default_value = 0.45
            nt.links.new(n1.outputs["Fac"], mix.inputs["A"])
            nt.links.new(n2.outputs["Fac"], mix.inputs["B"])

            bump.inputs["Strength"].default_value = 0.35
            bump.inputs["Distance"].default_value = 0.015
            nt.links.new(mix.outputs["Result"], bump.inputs["Height"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value = 0.25
            mr.inputs["From Max"].default_value = 0.75
            mr.inputs["To Min"].default_value = 0.72
            mr.inputs["To Max"].default_value = 0.96
            nt.links.new(mix.outputs["Result"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        elif style == "terrazzo":
            vor = nt.nodes.new("ShaderNodeTexVoronoi")
            vor.inputs["Scale"].default_value = 42.0
            vor.inputs["Randomness"].default_value = 0.9
            nt.links.new(tex_coord.outputs["UV"], vor.inputs["Vector"])

            noise = nt.nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 16.0
            noise.inputs["Detail"].default_value = 5.0
            nt.links.new(tex_coord.outputs["UV"], noise.inputs["Vector"])

            bump.inputs["Strength"].default_value = 0.22
            bump.inputs["Distance"].default_value = 0.008
            nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value = 0.1
            mr.inputs["From Max"].default_value = 0.8
            mr.inputs["To Min"].default_value = 0.22
            mr.inputs["To Max"].default_value = 0.56
            nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        elif style == "woodgrain":
            mapping = nt.nodes.new("ShaderNodeMapping")
            mapping.inputs["Scale"].default_value = (12.0, 2.2, 1.0)
            nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

            wave = nt.nodes.new("ShaderNodeTexWave")
            wave.wave_type = "BANDS"
            wave.bands_direction = "X"
            wave.inputs["Scale"].default_value = 6.0
            wave.inputs["Distortion"].default_value = 5.5
            wave.inputs["Detail"].default_value = 6.0
            nt.links.new(mapping.outputs["Vector"], wave.inputs["Vector"])

            bump.inputs["Strength"].default_value = 0.28
            bump.inputs["Distance"].default_value = 0.01
            nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value = 0.0
            mr.inputs["From Max"].default_value = 1.0
            mr.inputs["To Min"].default_value = 0.30
            mr.inputs["To Max"].default_value = 0.62
            nt.links.new(wave.outputs["Fac"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        elif style == "tiles":
            brick = nt.nodes.new("ShaderNodeTexBrick")
            brick.offset = 0.0
            brick.inputs["Scale"].default_value = 4.0
            brick.inputs["Mortar Size"].default_value = 0.025
            brick.inputs["Mortar Smooth"].default_value = 0.35
            brick.inputs["Brick Width"].default_value = 0.5
            brick.inputs["Row Height"].default_value = 0.5
            nt.links.new(tex_coord.outputs["UV"], brick.inputs["Vector"])

            bump.inputs["Strength"].default_value = 0.65
            bump.inputs["Distance"].default_value = 0.015
            nt.links.new(brick.outputs["Fac"], bump.inputs["Height"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["From Min"].default_value = 0.0
            mr.inputs["From Max"].default_value = 1.0
            mr.inputs["To Min"].default_value = 0.88  # rough grout
            mr.inputs["To Max"].default_value = 0.24  # glossy glazed tile
            nt.links.new(brick.outputs["Fac"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        elif style == "fabric":
            w1 = nt.nodes.new("ShaderNodeTexWave")
            w1.bands_direction = "X"
            w1.inputs["Scale"].default_value = 48.0
            nt.links.new(tex_coord.outputs["UV"], w1.inputs["Vector"])

            w2 = nt.nodes.new("ShaderNodeTexWave")
            w2.bands_direction = "Y"
            w2.inputs["Scale"].default_value = 48.0
            nt.links.new(tex_coord.outputs["UV"], w2.inputs["Vector"])

            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "FLOAT"
            mix.inputs["Factor"].default_value = 0.5
            nt.links.new(w1.outputs["Fac"], mix.inputs["A"])
            nt.links.new(w2.outputs["Fac"], mix.inputs["B"])

            bump.inputs["Strength"].default_value = 0.32
            bump.inputs["Distance"].default_value = 0.006
            nt.links.new(mix.outputs["Result"], bump.inputs["Height"])
            bsdf.inputs["Roughness"].default_value = 0.90

        elif style == "frosted":
            vor = nt.nodes.new("ShaderNodeTexVoronoi")
            vor.inputs["Scale"].default_value = 24.0
            vor.inputs["Randomness"].default_value = 0.15
            nt.links.new(tex_coord.outputs["UV"], vor.inputs["Vector"])

            bump.inputs["Strength"].default_value = 0.48
            bump.inputs["Distance"].default_value = 0.012
            nt.links.new(vor.outputs["Distance"], bump.inputs["Height"])

            mr = nt.nodes.new("ShaderNodeMapRange")
            mr.inputs["To Min"].default_value = 0.20
            mr.inputs["To Max"].default_value = 0.45
            nt.links.new(vor.outputs["Distance"], mr.inputs["Value"])
            nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

        plane.data.materials.clear()
        plane.data.materials.append(mat)

        # Bake Normal (512x512)
        img_n = bpy.data.images.new(f"{name}_norm", width=512, height=512, alpha=False)
        img_n.colorspace_settings.name = "Non-Color"
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img_n
        nt.nodes.active = tex_node
        bpy.ops.object.bake(type="NORMAL", normal_space="TANGENT")
        save_image_webp(img_n, os.path.join(OUT_DIR, f"pbr_{name}_normal.webp"), quality=86)

        # Bake Roughness (512x512)
        img_r = bpy.data.images.new(f"{name}_rough", width=512, height=512, alpha=False)
        img_r.colorspace_settings.name = "Non-Color"
        tex_node.image = img_r
        bpy.ops.object.bake(type="ROUGHNESS")
        save_image_webp(img_r, os.path.join(OUT_DIR, f"pbr_{name}_rough.webp"), quality=84)


# =============================================================================
# Part 2: Build Exact House Geometry & Bake Cycles AO + Separated Lightmaps
# Three.js (x, y, z) -> Blender (x, -z, y)
# =============================================================================
def add_box_tjs(name, x, y, z, w, h, d, col, mat):
    """Create a box using exact Three.js coordinates (x, y, z) & dimensions (w, h, d)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((w, d, h)), verts=bm.verts)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (x, -z, y)
    col.objects.link(obj)
    obj.data.materials.append(mat)
    return obj


def add_point_light_tjs(name, x, y, z, color, energy, radius=0.14, col=None):
    ldata = bpy.data.lights.new(name=name, type="POINT")
    ldata.color = color
    ldata.energy = energy
    ldata.shadow_soft_size = radius
    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    lobj.location = (x, -z, y)
    col.objects.link(lobj)
    return lobj


def bake_house_lightmaps():
    print("=== Building Full House Scene & Baking Cycles AO + Lightmaps ===")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_cycles(samples=96)

    scene = bpy.context.scene
    # Dark night ambient world
    world = bpy.data.worlds.new("NightWorld")
    scene.world = world
    wnt = world.node_tree
    bg = wnt.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.015, 0.022, 0.036, 1.0)
    bg.inputs["Strength"].default_value = 0.0

    col_arch = bpy.data.collections.new("Architecture")
    col_furn = bpy.data.collections.new("Furniture")
    col_l_power = bpy.data.collections.new("Lights_Power")
    col_l_living = bpy.data.collections.new("Lights_Living")
    for c in (col_arch, col_furn, col_l_power, col_l_living):
        scene.collection.children.link(c)

    def mat_diff(name, rgb, rough=0.8):
        m = bpy.data.materials.new(name)
        bsdf = m.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Roughness"].default_value = rough
        return m

    m_wall = mat_diff("Wall", (0.76, 0.69, 0.58), 0.85)
    m_ceil = mat_diff("Ceiling", (0.72, 0.66, 0.58), 0.90)
    m_wood = mat_diff("Wood", (0.45, 0.30, 0.21), 0.55)
    m_cloth = mat_diff("Cloth", (0.75, 0.58, 0.45), 0.90)
    m_metal = mat_diff("Metal", (0.55, 0.52, 0.46), 0.45)

    # Bake target: 16m x 16m floor plane matching engine.js world UV (.5 + x/16, .5 - z/16)
    # In Blender: X in [-8, 8], Y in [-8, 8] (where Blender +Y = Three.js -Z!)
    # UV.x = (X + 8)/16 = 0.5 + x/16
    # UV.y = (Y + 8)/16 = 0.5 + (-z)/16 = 0.5 - z/16  <-- EXACT match to engine.js!
    floor = make_bake_plane(size=16.0, loc=(0, 0, 0.002))
    floor.name = "BakeFloor"
    m_floor_bake = mat_diff("FloorBake", (1.0, 1.0, 1.0), 0.85)
    floor.data.materials.append(m_floor_bake)

    # Architectural ceiling & walls (exact coordinates from house.js)
    add_box_tjs("Ceiling", 0, 3.24, 0, 12.3, 0.12, 12.3, col_arch, m_ceil)
    add_box_tjs("Wall_W", -6, 1.59, 0, 0.16, 3.18, 12.12, col_arch, m_wall)
    add_box_tjs("Wall_E", 6, 1.59, 0, 0.16, 3.18, 12.12, col_arch, m_wall)
    add_box_tjs("Wall_N", 0, 1.59, -6, 12.0, 3.18, 0.16, col_arch, m_wall)
    add_box_tjs("Wall_SW", -4.85, 1.59, 6, 2.3, 3.18, 0.16, col_arch, m_wall)
    add_box_tjs("Wall_SE", 1.85, 1.59, 6, 8.3, 3.18, 0.16, col_arch, m_wall)
    add_box_tjs("Wall_GateTop", -3, 2.817, 6, 1.42, 0.73, 0.16, col_arch, m_wall)
    add_box_tjs("GateClosed", -3, 1.225, 6, 1.38, 2.45, 0.08, col_arch, m_metal)

    # Interior partition walls & doorways
    for z in (-1, 1):
        add_box_tjs(f"Div_{z}", 0, 1.59, z * 3.5, 0.16, 3.18, 5.0, col_arch, m_wall)
        for x, w in ((-4.325, 3.35), (0, 2.7), (4.325, 3.35)):
            add_box_tjs(f"Corr_{z}_{x}", x, 1.59, z, w, 3.18, 0.16, col_arch, m_wall)
        for x in (-2, 2):
            add_box_tjs(f"DoorTop_{z}_{x}", x, 2.81, z, 1.3, 0.74, 0.16, col_arch, m_wall)
            # Open doors against jamb
            X = x + (0.636 if x > 0 else -0.636)
            Z = z * 1.69
            add_box_tjs(f"OpenDoor_{z}_{x}", X, 1.176, Z, 0.08, 2.35, 1.17, col_arch, m_wood)

    # Major furniture shadow & AO casters (exact house.js positions!)
    furniture = [
        # Living room
        ("SofaLong", -5.32, 0.45, 3.73, 0.76, 0.90, 2.22, m_wood),
        ("SofaShort", -4.49, 0.45, 5.33, 0.70, 0.90, 0.76, m_wood),
        ("CoffeeTable", -4.14, 0.26, 3.73, 0.78, 0.51, 1.57, m_wood),
        ("TVCabinet", -4.15, 0.36, 1.53, 1.96, 0.71, 0.68, m_wood),
        ("CRT_TV", -4.24, 1.09, 1.56, 0.98, 0.73, 0.58, m_wood),
        ("LivingTallCab", -0.78, 0.94, 1.527, 0.94, 1.89, 0.68, m_wood),
        ("EntryConsole", -1.04, 0.42, 4.97, 1.43, 0.84, 0.64, m_wood),
        ("FanBase", -5.51, 0.08, 1.83, 0.48, 0.16, 0.49, m_metal),
        # Kitchen
        ("KitchenCounter", -3.45, 0.43, -5.48, 4.58, 0.86, 0.81, m_wood),
        ("Fridge", -0.628, 1.0, -5.28, 0.99, 1.98, 1.18, m_metal),
        ("DiningTable", -4.256, 0.40, -2.988, 1.36, 0.79, 0.95, m_wood),
        ("DiningChair1", -5.318, 0.45, -2.988, 0.70, 0.90, 0.70, m_wood),
        ("DiningChair2", -4.256, 0.45, -3.907, 0.70, 0.90, 0.70, m_wood),
        ("DishCabinet", -4.03, 0.46, -1.483, 1.76, 0.92, 0.62, m_wood),
        # Bedroom
        ("Bed", 4.228, 0.42, -4.434, 1.85, 0.84, 2.60, m_cloth),
        ("Nightstand", 5.555, 0.39, -5.136, 0.64, 0.78, 0.75, m_wood),
        ("Wardrobe", 0.99, 1.17, -5.344, 1.53, 2.34, 1.02, m_wood),
        ("Vanity", 4.52, 0.42, -1.561, 2.02, 0.85, 0.77, m_wood),
        # Shrine
        ("ShrineTallCab", 0.761, 0.93, 1.559, 1.05, 1.86, 0.71, m_wood),
        ("ShrineChair", 1.08, 0.45, 4.846, 0.70, 0.90, 0.70, m_wood),
        ("ShrineSideTable", 5.477, 0.40, 4.92, 0.69, 0.80, 0.86, m_wood),
        ("AltarTop", 4.09, 0.52, 1.644, 2.99, 1.03, 0.90, m_wood),
        ("AltarLower", 4.09, 0.36, 2.676, 1.70, 0.72, 0.79, m_wood),
        ("KneelBench", 4.09, 0.17, 3.539, 0.61, 0.35, 0.41, m_wood),
    ]
    for name, x, y, z, w, h, d, mat in furniture:
        add_box_tjs(name, x, y, z, w, h, d, col_furn, mat)

    # Lights: Power group (everything EXCEPT living room ceiling lamp)
    warm = (1.0, 0.72, 0.44)
    red_lamp = (1.0, 0.16, 0.08)
    add_point_light_tjs("Light_Kitchen", -3.48, 2.50, -3.53, warm, 145.0, 0.14, col_l_power)
    add_point_light_tjs("Light_BedroomCeil", 3.35, 2.50, -3.50, warm, 26.0, 0.14, col_l_power)
    add_point_light_tjs("Light_Bedside", 5.47, 1.27, -4.99, warm, 78.0, 0.12, col_l_power)
    add_point_light_tjs("Light_ShrineCeil", 3.35, 2.50, 3.50, warm, 22.0, 0.14, col_l_power)
    add_point_light_tjs("Light_ShrineRedL", 3.21, 1.54, 1.80, red_lamp, 36.0, 0.08, col_l_power)
    add_point_light_tjs("Light_ShrineRedR", 4.97, 1.54, 1.80, red_lamp, 36.0, 0.08, col_l_power)
    add_point_light_tjs("Light_CorrW", -1.35, 2.46, 0.0, warm, 95.0, 0.14, col_l_power)
    add_point_light_tjs("Light_CorrE", 3.80, 2.46, 0.0, warm, 52.0, 0.14, col_l_power)

    # Lights: Living room ceiling lamp (controlled independently by U.living!)
    add_point_light_tjs("Light_LivingCeil", -3.32, 2.50, 3.56, warm, 155.0, 0.14, col_l_living)

    # Save editable .blend for the user
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"Saved editable Blender lighting scene: {BLEND_OUT}")

    # Prepare floor bake node
    bpy.ops.object.select_all(action="DESELECT")
    floor.select_set(True)
    bpy.context.view_layer.objects.active = floor
    nt = m_floor_bake.node_tree
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    nt.nodes.active = tex_node

    # 1) Bake Cycles Ambient Occlusion (contact shadows under all furniture & walls)
    scene.world.light_settings.distance = 1.45 if hasattr(scene.world, "light_settings") else 1.45
    img_ao = bpy.data.images.new("BakedAO", width=512, height=512, alpha=False)
    tex_node.image = img_ao
    bpy.ops.object.bake(type="AO")
    save_image_webp(img_ao, os.path.join(OUT_DIR, "baked_ao.webp"), quality=86)

    # 2) Bake Power Lights GI (Living light OFF)
    for o in col_l_living.objects:
        o.hide_render = True
    for o in col_l_power.objects:
        o.hide_render = False
    img_power = bpy.data.images.new("BakedLMPower", width=512, height=512, alpha=False)
    tex_node.image = img_power
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})
    save_image_webp(img_power, os.path.join(OUT_DIR, "baked_lm_power.webp"), quality=88)

    # 3) Bake Living Room Ceiling Light GI (only Living light ON)
    for o in col_l_power.objects:
        o.hide_render = True
    for o in col_l_living.objects:
        o.hide_render = False
    img_living = bpy.data.images.new("BakedLMLiving", width=512, height=512, alpha=False)
    tex_node.image = img_living
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"})
    save_image_webp(img_living, os.path.join(OUT_DIR, "baked_lm_living.webp"), quality=88)


def main():
    bake_pbr_maps()
    bake_house_lightmaps()
    print("=== All Blender Cycles bakes completed! ===")


if __name__ == "__main__":
    main()
