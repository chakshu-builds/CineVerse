import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--samples", type=int, default=16)
parser.add_argument("--width", type=int, default=720)
parser.add_argument("--baseline", action="store_true")
parser.add_argument("--frame", type=Path, help="Optional local still used for the projection simulation")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
output = args.output.resolve()
output.mkdir(parents=True, exist_ok=True)
here = Path(__file__).resolve().parent
fixtures = json.loads((here / "../../src/components/theatre/goldenLoungeLights.json").read_text())
palette = json.loads((here / "materials.json").read_text())
scene = bpy.context.scene
source_camera = scene.camera
source = bpy.data.filepath
scene.render.use_file_extension = True
bpy.context.view_layer.update()
protected = [o for o in scene.objects if o.name.startswith(("SEAT_", "VIEW_", "CAM_"))]
seats = [o for o in protected if o.type == "MESH" and o.name.startswith("SEAT_")]
royal = {f"SEAT_ROYAL_R2_{i:03}" for i in range(2, 14)}
signature = lambda o: [list(row) for row in o.matrix_world]
before = {o.name: signature(o) for o in protected}
assert len(seats) == 250 and royal <= {o.name for o in seats}


def rgb(hex_color):
    gamma = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in gamma)


def leather(spec):
    material = bpy.data.materials.new(spec["name"])
    material.use_nodes = True
    color = (*rgb(spec["color"]), 1)
    material.diffuse_color = color
    tree = material.node_tree
    shader = tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = spec["roughness"]
    shader.inputs["Metallic"].default_value = 0
    shader.inputs["Specular IOR Level"].default_value = 0.27
    if spec["grain"]:
        coords = tree.nodes.new("ShaderNodeTexCoord")
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 230
        noise.inputs["Detail"].default_value = 2.3
        grain = tree.nodes.new("ShaderNodeBump")
        grain.inputs["Strength"].default_value = spec["grain"]
        grain.inputs["Distance"].default_value = 0.0012
        tree.links.new(coords.outputs["Object"], noise.inputs["Vector"])
        tree.links.new(noise.outputs["Fac"], grain.inputs["Height"])
        tree.links.new(grain.outputs["Normal"], shader.inputs["Normal"])
    return material


def topstitch(mesh, material, collection):
    # Each linked seat uses the same dress seams for its left, right or single cushion profile.
    prefix = mesh.name
    left, right = (-.43, .43) if "Aisle" in prefix else (-.441, .456)
    if "RightHalf" in prefix:
        left, right = -.456, .441
    curve = bpy.data.curves.new(prefix + " | Hand-stitched seams", "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 1
    curve.bevel_depth = 0.0015
    curve.bevel_resolution = 1
    curve.materials.append(material)
    # Along the edges of the existing seat cushion, away from the cushion bevel.
    for x in (left + .043, right - .043):
        for y_start, y_end, z in [(-.46, .13, .4805), (-.715, -.54, .4305)]:
            for step in range(int((y_end - y_start) / .014)):
                y = y_start + step * .014
                stitch = curve.splines.new("POLY")
                stitch.points.add(1)
                stitch.points[0].co = (x, y, z, 1)
                stitch.points[1].co = (x, y + .0075, z + .0007, 1)
    obj = bpy.data.objects.new(prefix + " | Master seam", curve)
    collection.objects.link(obj)
    return obj


def world(three):
    x, y, z = three
    return Vector((x, -z, y))


def add_light(collection, name, kind, origin, target, color, radius, angle=None):
    light = bpy.data.lights.new(name, kind)
    light.color = rgb(color)
    light.shadow_soft_size = radius
    if kind == "SPOT":
        light.spot_size = angle * 2
        light.spot_blend = .78
    obj = bpy.data.objects.new(name, light)
    collection.objects.link(obj)
    obj.location = world(origin)
    if target:
        obj.rotation_euler = (world(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return light


def add_camera(collection, name, origin, target, focal):
    camera = bpy.data.cameras.new(name)
    camera.lens = focal
    obj = bpy.data.objects.new(name, camera)
    collection.objects.link(obj)
    obj.location = Vector(origin)
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()
    return obj


collection = bpy.data.collections.new("V6 | Golden Lounge and Cinematic Lighting")
scene.collection.children.link(collection)
lights = []
if not args.baseline:
    materials = {key: leather(spec) for key, spec in palette.items()}
    modified = {}
    for name in sorted(royal):
        seat = bpy.data.objects[name]
        original = seat.data
        if original not in modified:
            mesh = original.copy()
            mesh.name = "Golden lounge | " + original.name
            for i, material in enumerate(mesh.materials):
                if material.name in materials:
                    mesh.materials[i] = materials[material.name]
            seams = topstitch(original, materials["stitch"], collection)
            modified[original] = (mesh, seams)
        mesh, seams = modified[original]
        seat.data = mesh
        stitch = bpy.data.objects.new(name + " | Linen topstitch", seams.data)
        collection.objects.link(stitch)
        stitch.parent = seat
    for _, seams in modified.values():
        bpy.data.objects.remove(seams, do_unlink=True)

    # Preserve the original rig in the file and use the separate V6 lighting collection.
    for obj in [o for o in scene.objects if o.type == "LIGHT"]:
        obj.hide_render = True
        obj.hide_viewport = True
    for fixture in fixtures:
        light = add_light(collection, fixture["name"], "SPOT", fixture["position"],
                          fixture["target"], fixture["color"], .36, fixture["angle"])
        lights.append((light, fixture["booking"] * 4.4, fixture["preview"] * 4.4))
    spill = add_light(collection, "Screen diffuse throw", "POINT",
                      [0, 5.2, -3.5], None, "#f7e9db", 1.18)
    lights.append((spill, 135, 490))
    # Broad reflected fill under the overhang complements the narrow ceiling pools.
    fill = bpy.data.lights.new("Balcony reflected fill", "AREA")
    fill.color = rgb("#efd0b4")
    fill.shape = "RECTANGLE"
    fill.size = 11
    fill.size_y = 2.5
    obj = bpy.data.objects.new(fill.name, fill)
    collection.objects.link(obj)
    obj.location = (0, 22, 6.0)
    lights.insert(-1, (fill, 820, 105))


projection_shader = None


def lighting(preview):
    for light, entry, movie in lights:
        light.energy = movie if preview else entry
    if lights:
        lights[-1][0].color = rgb("#c4d5ed" if preview else "#f7e9db")
    if projection_shader:
        projection_shader.inputs["Emission Strength"].default_value = 0.85 if preview else 0


def coords(name):
    return bpy.data.objects[name].matrix_world.translation.copy()


screen = bpy.data.objects["CINEMA_SCREEN"]
corners = [screen.matrix_world @ Vector(v) for v in screen.bound_box]
screen_center = sum(corners, Vector()) / 8
if args.frame and not args.baseline:
    left, right = min(v.x for v in corners), max(v.x for v in corners)
    bottom, top = min(v.z for v in corners), max(v.z for v in corners)
    depth = max(v.y for v in corners) + .008
    mesh = bpy.data.meshes.new("V6 | Projection surface")
    mesh.from_pydata([(left, depth, bottom), (right, depth, bottom),
                      (right, depth, top), (left, depth, top)], [], [(0, 1, 2, 3)])
    uv = mesh.uv_layers.new()
    for loop, coordinate in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        loop.uv = coordinate
    screen_card = bpy.data.objects.new("V6 | Projected still for lighting study", mesh)
    collection.objects.link(screen_card)
    material = bpy.data.materials.new("V6 | Projection simulation")
    material.use_nodes = True
    mesh.materials.append(material)
    tree = material.node_tree
    projection_shader = tree.nodes.get("Principled BSDF")
    projection_shader.inputs["Roughness"].default_value = 1
    projection_shader.inputs["Base Color"].default_value = (.014, .017, .021, 1)
    image_node = tree.nodes.new("ShaderNodeTexImage")
    image_node.image = bpy.data.images.load(str(args.frame.resolve()))
    image_node.image.pack()
    tree.links.new(image_node.outputs["Color"], projection_shader.inputs["Emission Color"])
seat = coords("SEAT_ROYAL_R2_005")
classic = min((o for o in seats if o.name.startswith("SEAT_CLASSIC")),
              key=lambda o: (o.matrix_world.translation - Vector((0, 13, 1))).length)
balcony = min((o for o in seats if o.name.startswith("SEAT_BALCONY")),
               key=lambda o: (o.matrix_world.translation - Vector((0, 27, 6))).length)
views = [
    ("entrance", (10.6, 24.1, 5.7), (1.0, 14, 3.3), 22),
    ("front-wide", (0, 2.0, 8.8), (0, 17.2, 3.8), 19),
    ("rear", (0, 22.5, 5.28), screen_center, 22),
    ("golden-lounge", (0, 17.8, 6.2), (0, 23.8, 4.15), 23),
    ("golden-close-up", seat + Vector((.76, -1.06, 1.48)), seat + Vector((.24, -.04, .76)), 30),
    ("balcony", coords("VIEW_" + balcony.name) + Vector((.1, .25, .32)), screen_center, 24),
    ("stair-and-aisle", (0, 15.1, 3.9), (0, 22.0, 3.05), 24),
    ("standard-seat-pov", coords("VIEW_" + classic.name), screen_center, 28),
    ("golden-sofa-pov", coords("VIEW_SEAT_ROYAL_R2_006"), screen_center, 28),
    ("movie-playback", (-6.2, 19.3, 4.3), screen_center, 24),
]
cameras = {name: add_camera(collection, "V6 | " + name, origin, target, focal)
           for name, origin, target, focal in views}
bpy.context.view_layer.update()
assert before == {o.name: signature(o) for o in protected}
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 5
scene.cycles.diffuse_bounces = 3
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 88
scene.render.resolution_percentage = 100

if not args.baseline:
    lighting(False)
    scene.camera = cameras["front-wide"]
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.cycles.samples = 96
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "CineVerse_V6_GoldenLounge_Lighting.blend"), compress=True)
    (output / "blender-seat-verification.json").write_text(json.dumps({
        "source": Path(source).name, "seatCount": len(seats), "goldenSeats": sorted(royal),
        "protectedObjects": len(protected), "unchangedWorldMatrices": True,
    }, indent=2))

scene.render.resolution_x = args.width
scene.render.resolution_y = round(args.width * 9 / 16)
scene.cycles.samples = args.samples
for name, camera in cameras.items():
    scene.camera = camera
    for mode in (["before"] if args.baseline else ["booking", "movie"]):
        lighting(mode == "movie")
        scene.render.filepath = str(output / f"{mode}-{name}.webp")
        print(f"Rendering {mode} {name}", flush=True)
        bpy.ops.render.render(write_still=True)
scene.camera = source_camera
