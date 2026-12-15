"""Flowingo landing hero: Flow f + creator cards + orbs.
Run: blender -b --python hero.py -- [out_dir]   (default: this script's folder)
Outputs hero.glb (objects only, Draco) and hero-poster.png (1600x1600, transparent, Cycles OptiX).
"""
import bpy, bmesh, sys, os, time
from math import radians
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)

# ---------- reset ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------- materials (Pop Candy) ----------
def lin(h):
    c = int(h[1:3], 16) / 255, int(h[3:5], 16) / 255, int(h[5:7], 16) / 255
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (*map(f, c), 1.0)

def mat(name, hexc, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = lin(hexc)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = 0.0
    m.diffuse_color = lin(hexc)
    return m

M = {k: mat(k, h, r) for k, h, r in [
    ("violet", "#6B4EFF", 0.48), ("white", "#FFFFFF", 0.55), ("ink", "#14121F", 0.55),
    ("sun", "#FFD23F", 0.5), ("mint", "#3DDC97", 0.5), ("coral", "#FF6B6B", 0.5)]}

def link(obj):
    scene.collection.objects.link(obj)
    return obj

def smooth(me, angle=None):
    for p in me.polygons:
        p.use_smooth = True
    if angle is not None:
        try:
            me.set_sharp_from_angle(angle=radians(angle))
        except AttributeError:
            pass

# ---------- Flow f (SVG 256 units, y down, group translate(5,-8)) ----------
S = 0.008            # m per SVG unit -> f is ~200 units (incl. round caps) = 1.6 m tall
R = 18 * S           # stroke 36 -> radius 18
K = 0.5523 * 50      # quarter-circle bezier handle length for A50

def P(x, y):         # SVG -> Blender XZ plane (front faces -Y), centred on the glyph
    x, y = x + 5, y - 8
    return Vector(((x - 125) * S, 0.0, (124 - y) * S))

def spline(cu, pts):
    """pts: list of (co, left_handle, right_handle) in SVG units."""
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, (co, l, r) in zip(sp.bezier_points, pts):
        bp.handle_left_type = bp.handle_right_type = "FREE"
        bp.co, bp.handle_left, bp.handle_right = P(*co), P(*l), P(*r)

cu = bpy.data.curves.new("flow_f", "CURVE")
cu.dimensions = "3D"
cu.bevel_mode = "ROUND"
cu.bevel_depth = R
cu.bevel_resolution = 8
cu.resolution_u = 20
cu.use_fill_caps = True
# stem: M120,214 V100 A50 50 0 0 1 170,50 H180
spline(cu, [((120, 214), (120, 252), (120, 176)),
            ((120, 100), (120, 138), (120, 100 - K)),
            ((170, 50), (170 - K, 50), (170 + 10 / 3, 50)),
            ((180, 50), (180 - 10 / 3, 50), (184, 50))])
# crossbar: M66,130 C86,104 104,104 120,122 C136,140 154,140 174,112
spline(cu, [((66, 130), (46, 156), (86, 104)),
            ((120, 122), (104, 104), (136, 140)),
            ((174, 112), (154, 140), (194, 84))])
f_curve = link(bpy.data.objects.new("flow_f_curve", cu))
f_curve.data.materials.append(M["violet"])
bpy.context.view_layer.objects.active = f_curve
f_curve.select_set(True)
bpy.ops.object.convert(target="MESH")
f = bpy.context.active_object
f.name = "flow_f"
# round caps: spheres of the stroke radius at the 4 open ends, joined in
bm = bmesh.new()
bm.from_mesh(f.data)
for x, y in [(120, 214), (180, 50), (66, 130), (174, 112)]:
    m = bmesh.ops.create_uvsphere(bm, u_segments=32, v_segments=16, radius=R)
    bmesh.ops.translate(bm, verts=m["verts"], vec=P(x, y))
bm.to_mesh(f.data)
bm.free()
smooth(f.data)

# ---------- creator cards ----------
def rounded_box(w, h, d, r, edge=0.012):
    """Slab w x h (XY), thickness d (Z, base at 0), corner radius r, soft edges."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, d / 2), verts=bm.verts)
    vert_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-6]
    bmesh.ops.bevel(bm, geom=vert_edges, offset=r, segments=8, affect="EDGES", profile=0.5)
    if edge:
        rims = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rims, offset=edge, segments=3, affect="EDGES", profile=0.5)
    return bm

def add_part(bm_dst, bm_src, offset, mat_index):
    me = bpy.data.meshes.new("tmp")
    bm_src.to_mesh(me)
    bm_src.free()
    for p in me.polygons:
        p.material_index = mat_index
    me.transform(Matrix.Translation(offset))
    bm_dst.from_mesh(me)
    bpy.data.meshes.remove(me)

def card(name, accent, loc, rot):
    W, H, D = 1.6, 1.0, 0.06
    bm = rounded_box(W, H, D, 0.12)
    me = bpy.data.meshes.new(name)
    for p in bm.faces:
        p.material_index = 0
    bm.to_mesh(me)
    bm.free()
    bm = bmesh.new()
    bm.from_mesh(me)
    # avatar square (accent), two ink text bars
    add_part(bm, rounded_box(0.36, 0.36, 0.03, 0.07, 0.008), Vector((-0.5, 0.12, D)), 1)
    add_part(bm, rounded_box(0.66, 0.09, 0.022, 0.045, 0.006), Vector((0.2, 0.2, D)), 2)
    add_part(bm, rounded_box(0.42, 0.09, 0.022, 0.045, 0.006), Vector((0.08, 0.02, D)), 2)
    add_part(bm, rounded_box(1.2, 0.08, 0.018, 0.04, 0.005), Vector((0.0, -0.3, D)), 1)
    bm.to_mesh(me)
    bm.free()
    for m in (M["white"], M[accent], M["ink"]):
        me.materials.append(m)
    smooth(me, 35)
    o = link(bpy.data.objects.new(name, me))
    o.location = loc
    # stand the card up facing -Y, then tilt (roll) and yaw for the fan
    o.rotation_euler = (radians(90) + radians(rot[0]), radians(rot[1]), radians(rot[2]))
    return o

cards = [
    card("card_1", "sun",   (-0.70, 0.30, 0.35), (4, -12, 10)),
    card("card_2", "mint",  (0.60, 0.55, 0.55), (-3, 9, -14)),
    card("card_3", "coral", (-0.15, 0.90, 0.95), (6, 8, 6)),
]

# ---------- orbs ----------
def orb(name, accent, loc, r):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=r)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(M[accent])
    smooth(me)
    o = link(bpy.data.objects.new(name, me))
    o.location = loc
    return o

orbs = [orb("orb_sun", "sun", (1.30, -0.45, 1.15), 0.13),
        orb("orb_mint", "mint", (-0.90, -0.20, -0.55), 0.10)]

objs = [f] + cards + orbs
# apply transforms so the glb carries world-space geometry
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
bpy.context.view_layer.objects.active = f
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ---------- export glb (objects only) ----------
glb = os.path.join(OUT, "hero.glb")
bpy.ops.export_scene.gltf(
    filepath=glb, export_format="GLB", use_selection=True, export_apply=True,
    export_yup=True, export_cameras=False, export_lights=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_materials="EXPORT")
print("GLB", glb, os.path.getsize(glb))

# ---------- render setup ----------
pts = [v.co.copy() for o in objs for v in o.data.vertices]  # world space (transforms applied)
zmin = min(p.z for p in pts)

floor_me = bpy.data.meshes.new("floor")
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
bm.to_mesh(floor_me)
bm.free()
floor = link(bpy.data.objects.new("shadow_catcher", floor_me))
floor.location.z = zmin - 0.12
floor.is_shadow_catcher = True
floor.hide_render = True  # the catcher printed a grey box on lilac; the poster sits on a coloured page, so no floor

def area(name, loc, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "AREA")
    l.shape, l.size, l.energy, l.color = "DISK", size, energy, color
    o = link(bpy.data.objects.new(name, l))
    o.location = loc
    o.rotation_euler = (Vector((0, 0, 0.6)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o

area("key", (-3.0, -3.5, 4.0), 4.5, 550)
area("fill", (4.0, -2.5, 1.5), 5.0, 160, (0.96, 0.94, 1.0))
area("rim", (1.0, 4.0, 3.5), 3.0, 220)

world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = lin("#F3EEFF")
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.15
scene.world = world

cam_data = bpy.data.cameras.new("cam")
cam_data.lens = 70
cam = link(bpy.data.objects.new("cam", cam_data))
scene.camera = cam
direction = Vector((0.55, -1.0, 0.38)).normalized()     # 3/4 view from front-right, slightly above
centre = sum(pts, Vector()) / len(pts)
cam.location = centre + direction * 10
cam.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()

r = scene.render
r.engine = "CYCLES"
r.resolution_x = r.resolution_y = 1600
r.resolution_percentage = 100
r.film_transparent = True
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
r.image_settings.color_depth = "8"
scene.view_settings.view_transform = "Standard"   # brand hexes stay true (AgX desaturates)
scene.view_settings.look = "None"

bpy.context.view_layer.update()
loc, _ = cam.camera_fit_coords(bpy.context.evaluated_depsgraph_get(), [c for p in pts for c in p])
cam.location = loc
# ~8% padding each side: widen the field of view by 1/(1 - 2*0.08)
cam_data.sensor_width *= 1 / (1 - 2 * 0.08)

# ---------- GPU / OptiX, no CPU fallback ----------
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
assert any(d.use and d.type == "OPTIX" for d in prefs.devices), "No OptiX device enabled"
c = scene.cycles
c.device = "GPU"
c.samples = 128
c.use_denoising = True
c.denoiser = "OPTIX"
c.max_bounces = 6

r.filepath = os.path.join(OUT, "hero-poster.png")
t = time.time()
bpy.ops.render.render(write_still=True)
print("RENDER_SECONDS %.1f" % (time.time() - t))
