"""
Generate 1990s Taiwanese hero props for Grandma's House (阿嬤的老家) in Blender,
save editable .blend source, and export compressed PBR .glb files for Three.js.

Coordinate convention (Blender Z-up -> glTF/Three.js Y-up with export_yup=True):
  Blender +X -> Three.js +X
  Blender +Z -> Three.js +Y (up)
  Blender -Y -> Three.js +Z (front)
  Blender +Y -> Three.js -Z (back)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "assets", "models")
BLEND_OUT = os.path.join(ROOT, "blender", "props.blend")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_collection(name):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col


def link_to(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def set_smooth(obj, angle_deg=35.0):
    if obj.type != "MESH":
        return
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def make_pbr_mat(
    name,
    color=(0.8, 0.8, 0.8, 1.0),
    roughness=0.5,
    metallic=0.0,
    coat=0.0,
    emission=(0.0, 0.0, 0.0, 1.0),
    emission_strength=0.0,
    alpha=1.0,
    bump_scale=0.0,
    bump_strength=0.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    elif "Clearcoat" in bsdf.inputs:
        bsdf.inputs["Clearcoat"].default_value = coat
    if emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = emission
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
    return mat


def add_mesh_obj(name, bm, col, mat=None, smooth=True, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    link_to(obj, col)
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        set_smooth(obj)
    return obj


def make_beveled_box(name, size, bevel=0.01, segments=2, col=None, mat=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    return add_mesh_obj(name, bm, col, mat, smooth=True, location=loc, rotation=rot)


def make_lathe(name, profile, steps=32, col=None, mat=None, loc=(0, 0, 0), rot=(0, 0, 0), close_top=False, close_bottom=False):
    """profile: list of (radius, z) pairs in Blender coords."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(steps):
            a = (2.0 * math.pi * i) / steps
            v = bm.verts.new((r * math.cos(a), r * math.sin(a), z))
            ring.append(v)
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(steps):
            ni = (i + 1) % steps
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if close_bottom and len(rings) > 0:
        c = bm.verts.new((0, 0, profile[0][1]))
        for i in range(steps):
            ni = (i + 1) % steps
            bm.faces.new((rings[0][ni], rings[0][i], c))
    if close_top and len(rings) > 0:
        c = bm.verts.new((0, 0, profile[-1][1]))
        for i in range(steps):
            ni = (i + 1) % steps
            bm.faces.new((rings[-1][i], rings[-1][ni], c))
    return add_mesh_obj(name, bm, col, mat, smooth=True, location=loc, rotation=rot)


def make_tube(name, points, radii, steps=14, col=None, mat=None, loc=(0, 0, 0), cap_ends=True):
    """Sweep a circular cross-section along 3D points with given radii."""
    bm = bmesh.new()
    rings = []
    n = len(points)
    prev_up = Vector((0, 0, 1))
    for idx, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        if idx == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif idx == n - 1:
            tangent = (p - Vector(points[idx - 1])).normalized()
        else:
            tangent = (Vector(points[idx + 1]) - Vector(points[idx - 1])).normalized()
        if abs(tangent.dot(prev_up)) > 0.96:
            prev_up = Vector((1, 0, 0))
        side = tangent.cross(prev_up).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up
        ring = []
        for i in range(steps):
            a = (2.0 * math.pi * i) / steps
            offset = (side * math.cos(a) + up * math.sin(a)) * rad
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for i in range(steps):
            ni = (i + 1) % steps
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
    if cap_ends:
        c0 = bm.verts.new(Vector(points[0]))
        c1 = bm.verts.new(Vector(points[-1]))
        for i in range(steps):
            ni = (i + 1) % steps
            bm.faces.new((rings[0][ni], rings[0][i], c0))
            bm.faces.new((rings[-1][i], rings[-1][ni], c1))
    return add_mesh_obj(name, bm, col, mat, smooth=True, location=loc)


def make_cyl(name, r1, r2, h, segs=24, col=None, mat=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=r1,
        radius2=r2,
        depth=h,
    )
    return add_mesh_obj(name, bm, col, mat, smooth=True, location=loc, rotation=rot)


def export_collection_glb(col_name, filename):
    col = bpy.data.collections[col_name]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in col.all_objects:
        obj.select_set(True)
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=False,
    )
    size_kb = os.path.getsize(path) / 1024.0
    print(f"Exported {filename} ({size_kb:.1f} KB)")


# =============================================================================
# 1. 1990s Taiwanese Woodgrain CRT Television (crt_tv.glb)
# Origin: bottom-center of TV resting on cabinet top (y = 0.725 in Three.js)
# Front faces -Y in Blender (+Z in Three.js)
# =============================================================================
def build_crt_tv():
    col = ensure_collection("crt_tv")
    m_wood = make_pbr_mat("TV_Wood", (0.16, 0.095, 0.062, 1), roughness=0.42, coat=0.25)
    m_bezel = make_pbr_mat("TV_Bezel", (0.045, 0.043, 0.042, 1), roughness=0.55)
    m_trim = make_pbr_mat("TV_Chrome", (0.68, 0.66, 0.62, 1), roughness=0.26, metallic=0.85)
    m_screen = make_pbr_mat("TV_Screen", (0.09, 0.11, 0.11, 1), roughness=0.12, coat=0.85)
    m_red = make_pbr_mat("TV_PowerRed", (0.55, 0.07, 0.05, 1), roughness=0.35)
    m_grille = make_pbr_mat("TV_Grille", (0.025, 0.023, 0.022, 1), roughness=0.75)

    # Rubber feet
    for sx in (-0.38, 0.38):
        for sy in (-0.21, 0.21):
            make_cyl(f"TV_Foot_{sx}_{sy}", 0.032, 0.028, 0.022, 16, col, m_bezel, loc=(sx, sy, 0.011))

    # Main woodgrain cabinet (w=0.98, d=0.56, h=0.71)
    make_beveled_box("TV_Cabinet", (0.98, 0.54, 0.71), bevel=0.028, segments=3, col=col, mat=m_wood, loc=(0, 0.02, 0.375))
    # Rear CRT neck housing bulge (+Y is back)
    make_beveled_box("TV_BackHousing", (0.56, 0.18, 0.46), bevel=0.04, segments=3, col=col, mat=m_bezel, loc=(-0.05, 0.32, 0.38))

    # Front black recessed bezel frame (-Y is front)
    make_beveled_box("TV_BezelOuter", (0.92, 0.06, 0.65), bevel=0.016, segments=2, col=col, mat=m_bezel, loc=(0, -0.255, 0.375))
    # Chrome accent border around front
    make_beveled_box("TV_Trim", (0.94, 0.02, 0.67), bevel=0.008, segments=2, col=col, mat=m_trim, loc=(0, -0.245, 0.375))

    # Curved bulging CRT glass tube (separate named mesh 'TVScreen' for static shader!)
    bm = bmesh.new()
    gx, gz = 14, 12
    w_s, h_s = 0.67, 0.52
    verts_grid = []
    for iz in range(gz + 1):
        v_row = []
        vz = (iz / gz - 0.5) * 2.0
        for ix in range(gx + 1):
            vx = (ix / gx - 0.5) * 2.0
            # Rounded CRT curvature bulge towards -Y (front)
            r2 = vx * vx * 0.65 + vz * vz * 0.65
            bulge = 0.052 * max(0.0, 1.0 - r2 * 0.72)
            # Slight pillowed corners
            px = vx * (w_s * 0.5) * (1.0 - 0.03 * vz * vz)
            pz = vz * (h_s * 0.5) * (1.0 - 0.03 * vx * vx)
            v = bm.verts.new((px - 0.085, -0.275 - bulge, 0.378 + pz))
            v_row.append(v)
        verts_grid.append(v_row)
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for iz in range(gz):
        for ix in range(gx):
            f = bm.faces.new((
                verts_grid[iz][ix],
                verts_grid[iz][ix + 1],
                verts_grid[iz + 1][ix + 1],
                verts_grid[iz + 1][ix],
            ))
            for loop in f.loops:
                # map UV cleanly 0..1
                u = (loop.vert.co.x + 0.085) / w_s + 0.5
                v = (loop.vert.co.z - 0.378) / h_s + 0.5
                loop[uv_layer].uv = (u, v)
    add_mesh_obj("TVScreen", bm, col, m_screen, smooth=True)

    # Right control panel backing
    make_beveled_box("TV_ControlPanel", (0.145, 0.025, 0.54), bevel=0.005, segments=2, col=col, mat=m_grille, loc=(0.355, -0.285, 0.378))
    # VHF / UHF Rotary Dials
    for idx, pz in enumerate((0.555, 0.425)):
        make_cyl(f"TV_DialBase_{idx}", 0.046, 0.042, 0.026, 24, col, m_trim, loc=(0.355, -0.302, pz), rot=(math.pi / 2, 0, 0))
        make_cyl(f"TV_DialCap_{idx}", 0.031, 0.028, 0.032, 20, col, m_bezel, loc=(0.355, -0.312, pz), rot=(math.pi / 2, 0, 0))
        make_beveled_box(f"TV_DialGrip_{idx}", (0.012, 0.026, 0.056), bevel=0.003, segments=1, col=col, mat=m_trim, loc=(0.355, -0.322, pz))
    # Volume & Power knobs
    make_cyl("TV_VolKnob", 0.020, 0.018, 0.024, 16, col, m_trim, loc=(0.328, -0.302, 0.335), rot=(math.pi / 2, 0, 0))
    make_beveled_box("TV_PowerBtn", (0.028, 0.022, 0.022), bevel=0.003, segments=1, col=col, mat=m_red, loc=(0.382, -0.302, 0.335))
    # Speaker grille slats
    for i in range(9):
        make_beveled_box(f"TV_Slat_{i}", (0.12, 0.012, 0.008), bevel=0.002, segments=1, col=col, mat=m_bezel, loc=(0.355, -0.295, 0.135 + i * 0.019))
    # Rabbit-ear antenna base (broken/shortened as mentioned in memory!)
    make_cyl("TV_AntBase", 0.035, 0.025, 0.028, 16, col, m_bezel, loc=(0.15, 0.12, 0.738))
    make_cyl("TV_AntStub", 0.005, 0.004, 0.08, 10, col, m_trim, loc=(0.15, 0.13, 0.78), rot=(0.25, 0.18, 0))

    export_collection_glb("crt_tv", "crt_tv.glb")


# =============================================================================
# 2. Classic Green Tatung Rice Cooker (rice_cooker.glb)
# Origin: bottom resting on kitchen counter (y = 0.907 in Three.js)
# =============================================================================
def build_rice_cooker():
    col = ensure_collection("rice_cooker")
    m_green = make_pbr_mat("RC_TatungGreen", (0.29, 0.41, 0.17, 1), roughness=0.26, metallic=0.15, coat=0.5)
    m_steel = make_pbr_mat("RC_Steel", (0.76, 0.77, 0.76, 1), roughness=0.22, metallic=0.92)
    m_bakelite = make_pbr_mat("RC_Bakelite", (0.04, 0.038, 0.036, 1), roughness=0.32, coat=0.2)
    m_ivory = make_pbr_mat("RC_LeverIvory", (0.86, 0.80, 0.66, 1), roughness=0.35)
    m_amber = make_pbr_mat("RC_Lamp", (0.85, 0.32, 0.05, 1), roughness=0.2, emission=(0.9, 0.28, 0.04, 1), emission_strength=0.4)

    # 3 rubber feet
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 6
        make_cyl(f"RC_Foot_{i}", 0.024, 0.020, 0.022, 12, col, m_bakelite, loc=(0.145 * math.cos(a), 0.145 * math.sin(a), 0.011))

    # Black bottom skirt
    make_lathe(
        "RC_BaseSkirt",
        [(0.178, 0.018), (0.194, 0.026), (0.198, 0.052), (0.196, 0.058)],
        steps=36, col=col, mat=m_bakelite, close_bottom=True,
    )
    # Iconic Tatung enameled green ribbed outer pot
    body_prof = [
        (0.196, 0.055),
        (0.204, 0.070),
        (0.212, 0.130),
        (0.215, 0.155),
        (0.212, 0.162),  # subtle rib
        (0.216, 0.170),
        (0.220, 0.255),
        (0.224, 0.285),
        (0.229, 0.305),  # flared rim
        (0.221, 0.312),
        (0.206, 0.308),
    ]
    make_lathe("RC_Body", body_prof, steps=36, col=col, mat=m_green)

    # Stainless inner rim ring
    make_lathe(
        "RC_Rim",
        [(0.205, 0.305), (0.227, 0.312), (0.232, 0.320), (0.222, 0.325), (0.204, 0.316)],
        steps=36, col=col, mat=m_steel,
    )

    # Domed brushed stainless steel lid
    lid_prof = [
        (0.230, 0.320),
        (0.234, 0.328),
        (0.222, 0.342),
        (0.195, 0.366),
        (0.150, 0.394),
        (0.092, 0.415),
        (0.042, 0.425),
        (0.008, 0.428),
    ]
    make_lathe("RC_Lid", lid_prof, steps=36, col=col, mat=m_steel, close_top=True)

    # Bakelite lid handle knob
    knob_prof = [
        (0.026, 0.425),
        (0.022, 0.440),
        (0.044, 0.452),
        (0.052, 0.465),
        (0.046, 0.476),
        (0.020, 0.480),
    ]
    make_lathe("RC_LidKnob", knob_prof, steps=24, col=col, mat=m_bakelite, close_top=True)

    # Two sculpted bakelite side ear handles (±X)
    for sx in (-1, 1):
        pts = [
            (sx * 0.215, 0.0, 0.278),
            (sx * 0.258, 0.0, 0.282),
            (sx * 0.278, 0.0, 0.268),
            (sx * 0.268, 0.0, 0.242),
            (sx * 0.214, 0.0, 0.238),
        ]
        make_tube(f"RC_Ear_{sx}", pts, [0.015, 0.017, 0.018, 0.016, 0.014], steps=12, col=col, mat=m_bakelite)

    # Front switch housing & classic cook lever (-Y is front)
    make_beveled_box("RC_SwitchPlate", (0.094, 0.032, 0.125), bevel=0.008, segments=2, col=col, mat=m_bakelite, loc=(0, -0.215, 0.145))
    make_beveled_box("RC_SwitchTrim", (0.072, 0.012, 0.095), bevel=0.004, segments=1, col=col, mat=m_steel, loc=(0, -0.230, 0.145))
    make_beveled_box("RC_Lever", (0.052, 0.045, 0.022), bevel=0.005, segments=2, col=col, mat=m_ivory, loc=(0, -0.252, 0.132), rot=(0.15, 0, 0))
    make_cyl("RC_Indicator", 0.010, 0.009, 0.014, 14, col, m_amber, loc=(0, -0.238, 0.175), rot=(math.pi / 2, 0, 0))

    export_collection_glb("rice_cooker", "rice_cooker.glb")


# =============================================================================
# 3. Traditional Ceramic Teapot (teapot.glb) & Teacup (teacup.glb)
# =============================================================================
def build_teapot():
    col = ensure_collection("teapot")
    m_ceramic = make_pbr_mat("TP_Ceramic", (0.86, 0.78, 0.63, 1), roughness=0.22, coat=0.65)
    m_red = make_pbr_mat("TP_RedBand", (0.58, 0.14, 0.09, 1), roughness=0.25, coat=0.5)
    m_brass = make_pbr_mat("TP_Brass", (0.72, 0.53, 0.24, 1), roughness=0.32, metallic=0.88)

    # Smooth lathe-spun porcelain belly (height ~0.185)
    body_prof = [
        (0.052, 0.000),
        (0.058, 0.008),
        (0.082, 0.028),
        (0.098, 0.062),
        (0.100, 0.092),
        (0.090, 0.124),
        (0.066, 0.148),
        (0.050, 0.158),
        (0.054, 0.164),
        (0.046, 0.164),
    ]
    make_lathe("TP_Body", body_prof, steps=32, col=col, mat=m_ceramic, close_bottom=True)
    # Decorative red shoulder ring
    make_lathe("TP_Band", [(0.088, 0.128), (0.090, 0.134), (0.082, 0.140)], steps=32, col=col, mat=m_red)
    # Domed lid
    lid_prof = [
        (0.048, 0.160),
        (0.046, 0.170),
        (0.032, 0.182),
        (0.012, 0.188),
        (0.008, 0.194),
        (0.017, 0.203),
        (0.012, 0.212),
    ]
    make_lathe("TP_Lid", lid_prof, steps=24, col=col, mat=m_ceramic, close_top=True)
    make_cyl("TP_FinialRing", 0.018, 0.016, 0.006, 20, col, m_brass, loc=(0, 0, 0.188))

    # Curved S-spout (+X)
    spout_pts = [
        (0.082, 0.0, 0.065),
        (0.118, 0.0, 0.082),
        (0.142, 0.0, 0.115),
        (0.156, 0.0, 0.148),
        (0.172, 0.0, 0.162),
    ]
    make_tube("TP_Spout", spout_pts, [0.024, 0.020, 0.016, 0.013, 0.011], steps=14, col=col, mat=m_ceramic)

    # Graceful C-handle (-X)
    handle_pts = [
        (-0.068, 0.0, 0.138),
        (-0.118, 0.0, 0.148),
        (-0.144, 0.0, 0.124),
        (-0.146, 0.0, 0.088),
        (-0.126, 0.0, 0.056),
        (-0.088, 0.0, 0.048),
    ]
    make_tube("TP_Handle", handle_pts, [0.011, 0.011, 0.012, 0.012, 0.011, 0.011], steps=12, col=col, mat=m_ceramic)

    export_collection_glb("teapot", "teapot.glb")


# =============================================================================
# 4. 1990s Vintage Rotary Dial Telephone (rotary_phone.glb)
# Origin: bottom-center on table (y = 0.858 in Three.js)
# Dial faces +Y in Blender (-Z in Three.js, facing living room center!)
# =============================================================================
def build_rotary_phone():
    col = ensure_collection("rotary_phone")
    m_beige = make_pbr_mat("PH_Beige", (0.50, 0.42, 0.30, 1), roughness=0.34, coat=0.25)
    m_dark = make_pbr_mat("PH_Bakelite", (0.045, 0.04, 0.038, 1), roughness=0.26, coat=0.35)
    m_brass = make_pbr_mat("PH_Brass", (0.76, 0.60, 0.30, 1), roughness=0.25, metallic=0.88)
    m_dial_bg = make_pbr_mat("PH_DialFace", (0.90, 0.84, 0.70, 1), roughness=0.3)
    m_clear = make_pbr_mat("PH_Wheel", (0.85, 0.82, 0.74, 1), roughness=0.14, coat=0.8)

    # Sloped vintage phone chassis (faces +Y in Blender -> -Z in Three.js)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= 0.34
        v.co.y *= 0.28
        if v.co.z > 0:
            # Slope downward towards +Y (front dial face)
            v.co.z = 0.088 if v.co.y > 0 else 0.148
            v.co.x *= 0.86
            v.co.y *= 0.88
        else:
            v.co.z = 0.008
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.022, segments=3, affect="EDGES", clamp_overlap=True)
    add_mesh_obj("PH_Body", bm, col, m_beige, smooth=True)

    # Cradle prongs at rear (-Y in Blender)
    for sx in (-0.095, 0.095):
        make_beveled_box(f"PH_Cradle_{sx}", (0.042, 0.068, 0.058), bevel=0.008, segments=2, col=col, mat=m_beige, loc=(sx, -0.075, 0.155))
        make_cyl(f"PH_Pin_{sx}", 0.009, 0.008, 0.030, 12, col, m_dark, loc=(sx, -0.075, 0.184))

    # Tilted rotary dial assembly facing +Y (tilted around X)
    tilt = math.radians(-16.0)
    dial_center = Vector((0, 0.052, 0.120))
    make_cyl("PH_DialRim", 0.098, 0.094, 0.018, 32, col, m_brass, loc=dial_center, rot=(tilt, 0, 0))
    make_cyl("PH_DialFace", 0.086, 0.086, 0.019, 32, col, m_dial_bg, loc=dial_center + Vector((0, 0.001, 0.002)), rot=(tilt, 0, 0))
    make_cyl("PH_DialCenter", 0.036, 0.034, 0.024, 24, col, m_brass, loc=dial_center + Vector((0, 0.002, 0.004)), rot=(tilt, 0, 0))
    # 10 finger holes rim beads
    rot_m = Euler((tilt, 0, 0)).to_matrix()
    for i in range(10):
        a = math.radians(-45 + i * 27.5)
        local_p = Vector((0.064 * math.cos(a), 0.064 * math.sin(a), 0.011))
        wp = dial_center + rot_m @ local_p
        make_cyl(f"PH_Hole_{i}", 0.013, 0.013, 0.008, 12, col, m_dark, loc=wp, rot=(tilt, 0, 0))
    # Chrome finger stop
    stop_p = dial_center + rot_m @ Vector((0.080, -0.040, 0.018))
    make_beveled_box("PH_Stop", (0.042, 0.012, 0.014), bevel=0.003, segments=1, col=col, mat=m_brass, loc=stop_p, rot=(tilt, 0, -0.4))

    # Sculpted curved bakelite handset resting on rear cradle (-Y)
    hs_pts = [
        (-0.165, -0.078, 0.176),
        (-0.115, -0.078, 0.212),
        (-0.045, -0.078, 0.226),
        (0.045, -0.078, 0.226),
        (0.115, -0.078, 0.212),
        (0.165, -0.078, 0.176),
    ]
    make_tube("PH_HandsetBar", hs_pts, [0.022, 0.024, 0.023, 0.023, 0.024, 0.022], steps=14, col=col, mat=m_dark)
    for sx in (-1, 1):
        make_lathe(
            f"PH_Bell_{sx}",
            [(0.020, 0.000), (0.036, 0.014), (0.048, 0.032), (0.046, 0.042), (0.026, 0.044)],
            steps=20, col=col, mat=m_dark, loc=(sx * 0.172, -0.078, 0.145), rot=(0, sx * 0.18, 0), close_top=True, close_bottom=True,
        )

    # Helical coiled cord on +X side
    cord_pts = []
    for i in range(42):
        t = i / 41.0
        a = i * 1.45
        cx = 0.185 + 0.016 * math.cos(a)
        cy = -0.065 + 0.06 * math.sin(t * math.pi) + 0.014 * math.sin(a)
        cz = 0.155 * (1.0 - t) + 0.025 * t
        cord_pts.append((cx, cy, cz))
    make_tube("PH_Cord", cord_pts, [0.0045] * len(cord_pts), steps=8, col=col, mat=m_dark)

    export_collection_glb("rotary_phone", "rotary_phone.glb")


# =============================================================================
# 5. Taiwanese Brass Incense Burner (incense_burner.glb)
# Origin: bottom resting on altar table (y = 1.03 in Three.js)
# =============================================================================
def build_incense_burner():
    col = ensure_collection("incense_burner")
    m_brass = make_pbr_mat("IB_AgedBrass", (0.68, 0.48, 0.20, 1), roughness=0.34, metallic=0.88)
    m_ash = make_pbr_mat("IB_Ash", (0.62, 0.59, 0.54, 1), roughness=0.95)
    m_stick = make_pbr_mat("IB_IncenseStick", (0.58, 0.16, 0.10, 1), roughness=0.75)
    m_ember = make_pbr_mat("IB_Ember", (1.0, 0.25, 0.05, 1), roughness=0.4, emission=(1.0, 0.25, 0.04, 1), emission_strength=2.5)

    # 3 cabriole tripod legs
    for i in range(3):
        a = i * 2 * math.pi / 3 + math.pi / 6
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (0.115 * ca, 0.115 * sa, 0.006),
            (0.125 * ca, 0.125 * sa, 0.032),
            (0.112 * ca, 0.112 * sa, 0.065),
            (0.095 * ca, 0.095 * sa, 0.095),
        ]
        make_tube(f"IB_Leg_{i}", pts, [0.015, 0.019, 0.022, 0.024], steps=12, col=col, mat=m_brass)

    # Lathe-spun classic Taiwanese temple incense urn belly
    urn_prof = [
        (0.045, 0.055),
        (0.115, 0.068),
        (0.168, 0.098),
        (0.194, 0.138),
        (0.190, 0.172),
        (0.165, 0.202),
        (0.156, 0.220),
        (0.178, 0.244),
        (0.184, 0.256),
        (0.166, 0.258),
        (0.150, 0.228),
    ]
    make_lathe("IB_Urn", urn_prof, steps=36, col=col, mat=m_brass, close_bottom=True)

    # Two ornate cloud-scroll ear handles (±X)
    for sx in (-1, 1):
        pts = [
            (sx * 0.165, 0.0, 0.215),
            (sx * 0.225, 0.0, 0.238),
            (sx * 0.248, 0.0, 0.205),
            (sx * 0.236, 0.0, 0.155),
            (sx * 0.188, 0.0, 0.135),
        ]
        make_tube(f"IB_Ear_{sx}", pts, [0.016, 0.018, 0.019, 0.017, 0.016], steps=12, col=col, mat=m_brass)

    # Incense ash mound inside urn
    make_lathe("IB_Ash", [(0.152, 0.215), (0.120, 0.232), (0.060, 0.242), (0.005, 0.245)], steps=24, col=col, mat=m_ash, close_top=True)

    # 5 incense sticks with subtle glowing tips
    for i in range(-2, 3):
        tilt_y = -i * 0.055
        tilt_x = (i % 2 - 0.5) * 0.03
        x0 = i * 0.024
        make_cyl(f"IB_Stick_{i}", 0.0038, 0.0032, 0.36, 8, col, m_stick, loc=(x0, 0.0, 0.40), rot=(tilt_x, tilt_y, 0))
        tip_x = x0 + 0.182 * math.sin(tilt_y)
        tip_y = -0.182 * math.sin(tilt_x)
        make_cyl(f"IB_Tip_{i}", 0.0035, 0.0025, 0.012, 8, col, m_ember, loc=(tip_x, tip_y, 0.582), rot=(tilt_x, tilt_y, 0))

    export_collection_glb("incense_burner", "incense_burner.glb")


# =============================================================================
# 6. Porcelain Offering Plate with 5 Sculpted Tangerines (offering_plate.glb)
# Origin: bottom resting on lower altar table (y = 0.731 in Three.js)
# =============================================================================
def build_offering_plate():
    col = ensure_collection("offering_plate")
    m_plate = make_pbr_mat("OF_Porcelain", (0.91, 0.86, 0.76, 1), roughness=0.18, coat=0.75)
    m_gold = make_pbr_mat("OF_GoldRim", (0.78, 0.58, 0.22, 1), roughness=0.24, metallic=0.9)
    m_orange = make_pbr_mat("OF_Tangerine", (0.88, 0.34, 0.04, 1), roughness=0.42, coat=0.25)
    m_stem = make_pbr_mat("OF_Stem", (0.16, 0.28, 0.08, 1), roughness=0.65)

    # Flared pedestal fruit plate
    plate_prof = [
        (0.115, 0.000),
        (0.118, 0.014),
        (0.095, 0.026),
        (0.155, 0.036),
        (0.225, 0.056),
        (0.248, 0.072),
        (0.242, 0.076),
        (0.212, 0.056),
        (0.130, 0.038),
        (0.005, 0.034),
    ]
    make_lathe("OF_Plate", plate_prof, steps=36, col=col, mat=m_plate, close_bottom=True, close_top=True)
    make_lathe("OF_GoldRim", [(0.244, 0.071), (0.250, 0.074), (0.243, 0.078)], steps=36, col=col, mat=m_gold)

    # 5 sculpted oblate tangerines (4 around + 1 centered on top or 5 in ring)
    positions = [
        (0.115, 0.000, 0.112, 0.074),
        (-0.112, 0.012, 0.112, 0.072),
        (0.008, 0.112, 0.112, 0.075),
        (-0.006, -0.112, 0.112, 0.073),
        (0.000, 0.000, 0.195, 0.072),
    ]
    for idx, (ox, oy, oz, rad) in enumerate(positions):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=14, radius=rad)
        for v in bm.verts:
            # Flatten into natural tangerine oblate shape with slight dimples at poles
            v.co.z *= 0.78
            r_xy = math.hypot(v.co.x, v.co.y) / rad
            if r_xy < 0.35:
                v.co.z *= 0.88 + 0.12 * (r_xy / 0.35)
            # Subtle organic citrus lobe undulation
            ang = math.atan2(v.co.y, v.co.x)
            lobe = 1.0 + 0.022 * math.sin(ang * 9.0 + idx)
            v.co.x *= lobe
            v.co.y *= lobe
        add_mesh_obj(f"OF_Tangerine_{idx}", bm, col, m_orange, smooth=True, location=(ox, oy, oz), rotation=(0.08 * (idx - 2), 0.06 * idx, idx))
        make_cyl(f"OF_Calyx_{idx}", 0.012, 0.004, 0.008, 6, col, m_stem, loc=(ox, oy, oz + rad * 0.69))

    export_collection_glb("offering_plate", "offering_plate.glb")


# =============================================================================
# 7. Vintage Wooden Wind-up Music Box (music_box.glb)
# Origin: center of music box (matches moving.music at (4.52, 0.617, -1.987))
# =============================================================================
def build_music_box():
    col = ensure_collection("music_box")
    m_walnut = make_pbr_mat("MB_Walnut", (0.22, 0.12, 0.065, 1), roughness=0.35, coat=0.35)
    m_velvet = make_pbr_mat("MB_Velvet", (0.34, 0.045, 0.055, 1), roughness=0.92)
    m_brass = make_pbr_mat("MB_Brass", (0.80, 0.60, 0.24, 1), roughness=0.22, metallic=0.94)
    m_steel = make_pbr_mat("MB_Steel", (0.75, 0.77, 0.80, 1), roughness=0.20, metallic=0.95)

    # Outer beveled walnut box walls (0.32 x 0.22 x 0.12)
    make_beveled_box("MB_Bottom", (0.32, 0.22, 0.025), bevel=0.006, segments=2, col=col, mat=m_walnut, loc=(0, 0, -0.048))
    make_beveled_box("MB_WallF", (0.32, 0.022, 0.105), bevel=0.005, segments=2, col=col, mat=m_walnut, loc=(0, -0.099, 0.005))
    make_beveled_box("MB_WallB", (0.32, 0.022, 0.105), bevel=0.005, segments=2, col=col, mat=m_walnut, loc=(0, 0.099, 0.005))
    make_beveled_box("MB_WallL", (0.022, 0.18, 0.105), bevel=0.005, segments=2, col=col, mat=m_walnut, loc=(-0.149, 0, 0.005))
    make_beveled_box("MB_WallR", (0.022, 0.18, 0.105), bevel=0.005, segments=2, col=col, mat=m_walnut, loc=(0.149, 0, 0.005))

    # Burgundy velvet lining bed
    make_beveled_box("MB_Velvet", (0.275, 0.175, 0.020), bevel=0.003, segments=1, col=col, mat=m_velvet, loc=(0, 0, -0.025))

    # Brass mechanical movement: base plate, pinned cylinder, steel comb
    make_beveled_box("MB_MechPlate", (0.21, 0.12, 0.012), bevel=0.002, segments=1, col=col, mat=m_brass, loc=(-0.01, 0, -0.008))
    make_cyl("MB_Cylinder", 0.028, 0.028, 0.145, 24, col, m_brass, loc=(-0.02, 0.015, 0.028), rot=(0, math.pi / 2, 0))
    make_beveled_box("MB_CombBase", (0.145, 0.028, 0.016), bevel=0.002, segments=1, col=col, mat=m_steel, loc=(-0.02, -0.038, 0.012))
    for i in range(12):
        make_beveled_box(f"MB_Tooth_{i}", (0.006, 0.036, 0.003), bevel=0.001, segments=1, col=col, mat=m_steel, loc=(-0.082 + i * 0.011, -0.012, 0.022))

    # Hinged open lid (hinged along -Y in Blender -> +Z in Three.js, matching house.js line 544!)
    make_beveled_box("MB_Lid", (0.32, 0.024, 0.21), bevel=0.008, segments=2, col=col, mat=m_walnut, loc=(0, -0.105, 0.155), rot=(-0.22, 0, 0))
    for sx in (-0.09, 0.09):
        make_cyl(f"MB_Hinge_{sx}", 0.007, 0.007, 0.032, 10, col, m_brass, loc=(sx, -0.108, 0.058), rot=(0, math.pi / 2, 0))

    # Ornate brass wind-up key on +X side
    make_cyl("MB_KeyShaft", 0.006, 0.006, 0.045, 10, col, m_brass, loc=(0.172, 0, 0.0), rot=(0, math.pi / 2, 0))
    key_pts = [
        (0.195, 0.0, 0.0),
        (0.215, 0.0, 0.026),
        (0.232, 0.0, 0.018),
        (0.232, 0.0, -0.018),
        (0.215, 0.0, -0.026),
        (0.195, 0.0, 0.0),
    ]
    make_tube("MB_KeyBow", key_pts, [0.005] * len(key_pts), steps=8, col=col, mat=m_brass)

    export_collection_glb("music_box", "music_box.glb")


# =============================================================================
# 8. Classic 1990s Taiwanese Pedestal Fan (vintage_fan.glb)
# Origin: floor center (x=-5.51, y=0, z=1.83 in Three.js)
# Front faces -Y in Blender (+Z in Three.js)
# =============================================================================
def build_vintage_fan():
    col = ensure_collection("vintage_fan")
    m_base = make_pbr_mat("FN_BaseCream", (0.64, 0.59, 0.46, 1), roughness=0.38, coat=0.2)
    m_green = make_pbr_mat("FN_RetroGreen", (0.25, 0.38, 0.27, 1), roughness=0.30, metallic=0.15, coat=0.4)
    m_chrome = make_pbr_mat("FN_Chrome", (0.80, 0.81, 0.80, 1), roughness=0.18, metallic=0.95)
    m_red = make_pbr_mat("FN_BtnRed", (0.64, 0.11, 0.08, 1), roughness=0.32)
    m_ivory = make_pbr_mat("FN_BtnIvory", (0.88, 0.83, 0.70, 1), roughness=0.35)
    m_blade = make_pbr_mat("FN_BladeTeal", (0.28, 0.44, 0.40, 1), roughness=0.22, coat=0.6)

    # Heavy sculpted pedestal base
    make_beveled_box("FN_Base", (0.44, 0.47, 0.11), bevel=0.032, segments=3, col=col, mat=m_base, loc=(0, 0, 0.055))
    make_beveled_box("FN_BaseTop", (0.34, 0.36, 0.036), bevel=0.014, segments=2, col=col, mat=m_base, loc=(0, 0.02, 0.118))
    # 5 tactile speed push buttons (-Y is front)
    for i in range(-2, 3):
        mat_b = m_red if i == -2 else m_ivory
        make_beveled_box(f"FN_Btn_{i}", (0.038, 0.068, 0.032), bevel=0.006, segments=2, col=col, mat=mat_b, loc=(i * 0.058, -0.145, 0.125), rot=(0.12, 0, 0))

    # Telescopic stand pole
    make_cyl("FN_PoleLower", 0.036, 0.050, 0.52, 20, col, m_base, loc=(0, 0.03, 0.39))
    make_cyl("FN_Collar", 0.044, 0.044, 0.042, 20, col, m_chrome, loc=(0, 0.03, 0.65))
    make_cyl("FN_PoleUpper", 0.022, 0.024, 0.50, 20, col, m_chrome, loc=(0, 0.03, 0.90))

    # Rounded retro green motor housing (centered at z=1.173)
    motor_prof = [
        (0.015, -0.175),
        (0.072, -0.165),
        (0.112, -0.125),
        (0.124, -0.055),
        (0.122, 0.055),
        (0.105, 0.115),
        (0.062, 0.138),
        (0.015, 0.142),
    ]
    make_lathe("FN_Motor", motor_prof, steps=28, col=col, mat=m_green, loc=(0, 0.02, 1.173), rot=(math.pi / 2, 0, 0), close_top=True, close_bottom=True)
    # Oscillation pull-knob on top of motor
    make_cyl("FN_OscKnob", 0.014, 0.012, 0.045, 12, col, m_ivory, loc=(0, 0.08, 1.30))

    # Curved wire safety cage (front + rear concentric rings + radial spokes)
    cage_z = 1.173
    cage_y = -0.195
    for r, y_off in ((0.085, -0.052), (0.185, -0.046), (0.285, -0.032), (0.336, 0.0), (0.275, 0.055), (0.165, 0.075)):
        pts = [(r * math.cos(2 * math.pi * k / 28), cage_y + y_off, cage_z + r * math.sin(2 * math.pi * k / 28)) for k in range(29)]
        make_tube(f"FN_Ring_{r:.2f}_{y_off:.2f}", pts, [0.0055] * len(pts), steps=6, col=col, mat=m_chrome, cap_ends=False)
    for i in range(18):
        a = 2 * math.pi * i / 18
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (0.065 * ca, cage_y - 0.052, cage_z + 0.065 * sa),
            (0.220 * ca, cage_y - 0.042, cage_z + 0.220 * sa),
            (0.336 * ca, cage_y + 0.000, cage_z + 0.336 * sa),
            (0.240 * ca, cage_y + 0.062, cage_z + 0.240 * sa),
            (0.115 * ca, cage_y + 0.085, cage_z + 0.115 * sa),
        ]
        make_tube(f"FN_Wire_{i}", pts, [0.0035] * len(pts), steps=5, col=col, mat=m_chrome)
    # Center front logo medallion
    make_cyl("FN_Badge", 0.068, 0.074, 0.022, 24, col, m_ivory, loc=(0, cage_y - 0.054, cage_z), rot=(math.pi / 2, 0, 0))
    make_cyl("FN_BadgeTrim", 0.076, 0.076, 0.016, 24, col, m_chrome, loc=(0, cage_y - 0.048, cage_z), rot=(math.pi / 2, 0, 0))

    # Separate parent Empty 'FanBlades' at (0, -0.18, 1.173) so Three.js can spin it!
    blades_root = bpy.data.objects.new("FanBlades", None)
    blades_root.location = (0, -0.18, cage_z)
    link_to(blades_root, col)
    hub = make_cyl("FN_Hub", 0.048, 0.034, 0.055, 20, col, m_blade, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0))
    hub.parent = blades_root
    for i in range(4):
        a = i * math.pi / 2
        bm = bmesh.new()
        # Sculpted paddle-shaped fan blade with realistic pitch twist
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((0.24, 0.008, 0.14)), verts=bm.verts)
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=True)
        for v in bm.verts:
            # Taper near hub, broaden near tip
            t = (v.co.x + 0.12) / 0.24
            v.co.z *= 0.45 + 0.72 * math.sin(t * math.pi * 0.85)
            # Pitch twist
            twist = 0.38 - 0.12 * t
            ny = v.co.y * math.cos(twist) - v.co.z * math.sin(twist)
            nz = v.co.y * math.sin(twist) + v.co.z * math.cos(twist)
            v.co.y, v.co.z = ny, nz
            v.co.x += 0.145
        b_obj = add_mesh_obj(f"FN_Blade_{i}", bm, col, m_blade, smooth=True, rotation=(0, a, 0))
        b_obj.parent = blades_root

    export_collection_glb("vintage_fan", "vintage_fan.glb")


def main():
    clear_scene()
    build_crt_tv()
    build_rice_cooker()
    build_teapot()
    build_rotary_phone()
    build_incense_burner()
    build_offering_plate()
    build_music_box()
    build_vintage_fan()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"Saved editable Blender file: {BLEND_OUT}")


if __name__ == "__main__":
    main()
