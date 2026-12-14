"""Create the V7 authoring master and a focused glTF export from the V6 master."""
import argparse
import json
import re
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
parser.add_argument("--size", type=int, default=720)
parser.add_argument("--samples", type=int, default=12)
parser.add_argument("--baseline", action="store_true")
parser.add_argument("--render-existing", action="store_true", help="Render the saved V7 master without modifying it")
parser.add_argument("--views", nargs="*")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene
bpy.context.view_layer.update()
protected = [o for o in scene.objects if o.name.startswith(("SEAT_", "VIEW_", "CAM_", "V6 | "))]
record = lambda: {obj.name: [list(row) for row in obj.matrix_world] for obj in protected}
anchors = record()
seats = [o for o in protected if re.fullmatch(r"SEAT_.*_\d{3}", o.name)]
upper = sorted((o for o in seats if o.name.startswith("SEAT_BALCONY_B2_")), key=lambda o: o.name)
lower = [o for o in seats if re.fullmatch(r"SEAT_ROYAL_R2_(00[2-9]|01[0-3])", o.name)]
assert (len(seats), len(upper), len(lower)) == (250, 20, 12)

collection = bpy.data.collections.new("V7 | Balcony Lounge & Acoustic Architecture")
scene.collection.children.link(collection)
exported = []
bindings = {}


def rgb(hex_value):
    values = [int(hex_value[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in values]


def pbr(name, color, roughness, metal=0, glow=None, grain=0):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    material.diffuse_color = (*rgb(color), 1)
    tree = material.node_tree
    shader = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
    for key in ("Base Color", "Roughness", "Metallic"):
        for link in list(shader.inputs[key].links):
            tree.links.remove(link)
    shader.inputs["Base Color"].default_value = material.diffuse_color
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Specular IOR Level"].default_value = .27
    if glow:
        shader.inputs["Emission Color"].default_value = (*rgb(glow[0]), 1)
        shader.inputs["Emission Strength"].default_value = glow[1]
    if grain:
        coordinates = tree.nodes.new("ShaderNodeTexCoord")
        noise = tree.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 165
        noise.inputs["Detail"].default_value = 2
        bump = tree.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = .0016
        tree.links.new(coordinates.outputs["Object"], noise.inputs["Vector"])
        tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        tree.links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    return material


class Assembly:
    def __init__(self, name, materials):
        self.name = name
        self.materials = materials
        self.mesh = bmesh.new()

    def box(self, x, y, z, width, depth, height, slot, bevel=0, segments=2, tilt=0):
        local = bmesh.new()
        bmesh.ops.create_cube(local, size=1)
        for vertex in local.verts:
            vertex.co.x *= width
            vertex.co.y *= depth
            vertex.co.z *= height
        if bevel:
            bmesh.ops.bevel(local, geom=list(local.edges), offset=bevel, segments=segments,
                            profile=.58, affect="EDGES")
        local.normal_update()
        rotation = Matrix.Rotation(tilt, 3, "X")
        verts = {vertex: self.mesh.verts.new(rotation @ vertex.co + Vector((x, y, z)))
                 for vertex in local.verts}
        for polygon in local.faces:
            face = self.mesh.faces.new([verts[vertex] for vertex in polygon.verts])
            face.material_index = slot
            face.smooth = bool(bevel)
        local.free()

    def finished(self):
        bmesh.ops.recalc_face_normals(self.mesh, faces=list(self.mesh.faces))
        # Local planar coordinates let the web asset reuse the calibrated PBR grain map.
        uv = self.mesh.loops.layers.uv.new("Leather and fabric grain")
        for face in self.mesh.faces:
            axis = max(range(3), key=lambda i: abs(face.normal[i]))
            axes = [i for i in range(3) if i != axis]
            for loop in face.loops:
                loop[uv].uv = [loop.vert.co[i] * 4 for i in axes]
        mesh = bpy.data.meshes.new(self.name)
        for mat in self.materials:
            mesh.materials.append(mat)
        self.mesh.to_mesh(mesh)
        self.mesh.free()
        return mesh

    def obj(self):
        obj = bpy.data.objects.new(self.name, self.finished())
        collection.objects.link(obj)
        exported.append(obj)
        return obj


def fixture(name, position, target, energy, width, depth):
    data = bpy.data.lights.new(name, "AREA")
    data.shape = "RECTANGLE"
    data.size = width
    data.size_y = depth
    data.energy = energy
    data.color = rgb("#f6d7b3")
    light = bpy.data.objects.new(name, data)
    collection.objects.link(light)
    light.location = position
    light.rotation_euler = (Vector(target) - light.location).to_track_quat("-Z", "Y").to_euler()


if not args.baseline and not args.render_existing:
    gold = pbr("Golden lounge | Balcony champagne hide", "#B99A62", .58, grain=.32)
    saddle = pbr("Golden lounge | Balcony saddle hide", "#957647", .62, grain=.24)
    dark = pbr("Golden lounge | Balcony espresso hide", "#211917", .67, grain=.21)
    stitch = pbr("Golden lounge | Balcony contrast seam", "#D4BC91", .77)
    foundation = pbr("Golden lounge | Upholstery shadow welt", "#493122", .75)
    for side, outside in (("Left", -1), ("Right", 1)):
        build = Assembly("V7 " + side + " loveseat occupant", [gold, saddle, dark, stitch, foundation])
        build.box(0,-.20,.16,1.077,1.49,.25,2,.047)
        build.box(0,-.19,.315,1.075,1.47,.14,1,.055)
        build.box(outside*.027,-.17,.48,.987,1.43,.30,0,.105,3)
        build.box(outside*-.014,.315,.995,1.065,.36,1.22,1,.10,3,-.15)
        build.box(outside*-.014,.205,1.01,.990,.28,1.06,0,.105,3,-.15)
        build.box(outside*-.015,.11,1.46,.990,.365,.36,0,.104,3,-.15)
        build.box(outside*.432,-.19,.57,.205,1.37,.64,2,.068,3)
        build.box(outside*.43,-.19,.89,.213,1.22,.15,1,.053,3)
        build.box(outside*-.445,-.19,.66,.13,.91,.15,2,.045)
        build.box(0,-.817,.405,.91,.033,.025,4,.006,1)
        for i in range(27):
            y = -.72 + i * .034
            build.box(outside*-.333,y,.628,.004,.014,.003,3)
        rendered = build.obj()
        # The transforms, identifiers and metadata of the bookable seats stay on their existing nodes.
        for index, seat in enumerate(upper):
            if index % 2 == (0 if side == "Left" else 1):
                seat.data = rendered.data
                bindings[seat.name] = rendered.name

    # Give the lower lounge a softer, darker saddle finish and a deliberate cushion seam.
    finish_specs = {
        "Golden lounge | Champagne leather": ("#AA8959", .62, 0),
        "Golden lounge | Saddle panels": ("#866642", .66, 0),
        "Brushed champagne brass": ("#8F7960", .47, .72),
        "Oxblood patterned carpet": ("#2D1520", .94, 0),
        "Amber architectural LED": ("#956342", .68, 0),
        "Bronze smoked glass": ("#685654", .23, .04),
    }
    pbr("Golden lounge | Champagne leather", *finish_specs["Golden lounge | Champagne leather"], grain=.24)
    pbr("Golden lounge | Saddle panels", *finish_specs["Golden lounge | Saddle panels"], grain=.19)
    # Existing meshes continue to carry their woven texture. Retune the physical base and specular.
    for name in ("Velvet | Classic","Velvet | Prime","Velvet | Royal","Velvet | Balcony"):
        finish_specs[name] = ("#541A2A", .81, 0)
        mat = bpy.data.materials[name]
        shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        socket = shader.inputs["Base Color"]
        if socket.is_linked:
            ramp = socket.links[0].from_node
            if ramp.type == "VALTORGB":
                ramp.color_ramp.elements[0].color = (*rgb("#381019"),1)
                ramp.color_ramp.elements[-1].color = (*rgb("#641D2D"),1)
        else:
            socket.default_value = (*rgb("#641D2D"),1)
        shader.inputs["Roughness"].default_value = .81
        shader.inputs["Specular IOR Level"].default_value = .22
    pbr("Brushed champagne brass", *finish_specs["Brushed champagne brass"])
    pbr("Oxblood patterned carpet", *finish_specs["Oxblood patterned carpet"], grain=.3)
    pbr("Amber architectural LED", *finish_specs["Amber architectural LED"], glow=("#E9AD76", 1.25))
    glass = bpy.data.materials["Bronze smoked glass"]
    glass_shader = next(n for n in glass.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    glass_shader.inputs["Base Color"].default_value = (*rgb("#685654"),1)
    glass_shader.inputs["Roughness"].default_value = .23
    glass_shader.inputs["Transmission Weight"].default_value = .78

    wool = pbr("V7 | Charcoal acoustic wool", "#29232B", .90, grain=.32)
    felt = pbr("V7 | Ribbed plum acoustic felt", "#3A2B32", .92, grain=.24)
    shadow = pbr("V7 | Recessed shadow joint", "#1B161E", .92)
    walnut = pbr("V7 | Smoked walnut fascia", "#473023", .71, grain=.25)
    slot = pbr("V7 | Recessed warm diffuser", "#B08A6B", .64, glow=("#F1BD8D", 1.6))
    architecture = Assembly("V7 rear acoustic wall and fascia", [wool, felt, shadow, walnut, slot])
    for side in (-1,1):
        for bay in range(7):
            x = side*(1.71+1.63*bay)
            # Two panel thicknesses and a soft vertical relief keep the wall readable at seat distance.
            architecture.box(x,28.62,9.33,1.55,.24,4.94,0,.037,1)
            architecture.box(x,28.467,9.33,1.26,.095,4.55,1,.018,1)
            for rib in (-.43,-.215,0,.215,.43):
                architecture.box(x+rib,28.404,9.25,.022,.06,4.30,2,.006,1)
            architecture.box(x,24.401,5.80,1.54,.09,.37,3,.025,1)
            if bay in (1,4):
                architecture.box(x,28.35,9.85,.035,.04,1.42,4,.006,1)
    architecture.obj()
    canopy = Assembly("V7 floating acoustic ceiling rafts", [wool, felt, shadow, walnut, slot])
    # Dark, shallow rafts sit below the existing service ceiling. The slot diffusers sit inside black channels.
    for y in (3.4,8.2,13,17.8,22.6,26.2):
        length=3.25 if y>24 else 4.12
        for x in (-9.7,-3.35,3.35,9.7):
            canopy.box(x,y,11.83,5.76,length,.15,2,.062,1)
            canopy.box(x,y,11.74,5.43,length-.22,.13,0,.055,1)
            for line in (-1.82,-.91,0,.91,1.82):
                canopy.box(x+line,y,11.655,.018,length-.49,.021,1)
        for x in (-6.50,0,6.50):
            canopy.box(x,y,11.69,.20,length-.17,.12,2,.03)
            canopy.box(x,y,11.625,.044,length-.48,.023,4,.009)
    canopy.obj()

    # Retire the oversized decorative cove rings and star field from this design revision.
    hidden = sorted({o.name for o in bpy.data.collections["Ceiling"].objects if o.type == "MESH"
                     and o.name != "Star ceiling"} | {
                         o.name for o in scene.objects if o.name.startswith(
                             ("Floating elliptical brass baffle", "Continuous oval LED"))
                     })
    for name in hidden:
        bpy.data.objects[name].hide_render = True
        bpy.data.objects[name].hide_viewport = True
    for side in (-1,1):
        fixture(f"V7 balcony key {side}", (side*5.5,24.75,10.5), (side*5.5,27.25,7.35), 650, 5, 1.5)
        fixture(f"V7 wall graze {side}", (side*6.2,27.1,11.4), (side*6.2,28.6,9.2), 280, 4.5, .7)
        fixture(f"V7 stage reflected light {side}", (side*8,3.1,6.2), (side*10,0.1,4.8), 370, 4, 1.7)

    # Meshes for replacement seat nodes must leave the blend at identity and keep the original seat axes.
    for obj in exported:
        obj.hide_render = obj.name.startswith("V7 ") and "occupant" in obj.name
        obj.hide_set(obj.hide_render)
    bpy.context.view_layer.update()
    assert anchors == record()
    scene.camera = bpy.data.objects["V6 | front-wide"]
    scene.render.image_settings.file_format = "WEBP"
    bpy.context.preferences.filepaths.save_version = 0
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 80
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"CineVerse_V7_AuditoriumLuxury.blend"), compress=True)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj.hide_set(False)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = exported[0]
    bpy.ops.export_scene.gltf(filepath=str(out/"luxury-delta.glb"), use_selection=True,
                             export_normals=True, export_cameras=False, export_lights=False,
                             export_yup=True, export_texcoords=True)
    for obj in exported:
        if "occupant" in obj.name:
            obj.hide_set(True)
    def dimensions(seat):
        return [round(seat.dimensions[i], 3) for i in range(3)]
    def aisle_extent(seat):
        return min(abs((seat.matrix_world @ Vector(v)).x) for v in seat.bound_box)
    (out/"model-verification.json").write_text(json.dumps({
        "totalBefore": len(seats), "totalAfter": len(seats), "upperSeats": list(bindings),
        "lowerSeats": sorted(o.name for o in lower), "preservedMatrices": len(anchors),
        "upperB2_010DimensionsWidthDepthHeight": dimensions(upper[9]),
        "standardB1_010DimensionsWidthDepthHeight": dimensions(bpy.data.objects["SEAT_BALCONY_B1_010"]),
        "lowerR2_006DimensionsWidthDepthHeight": dimensions(bpy.data.objects["SEAT_ROYAL_R2_006"]),
        "upperCentralAisleVisualClearance": round(aisle_extent(upper[9]) + aisle_extent(upper[10]), 3),
        "seatMeshes": bindings, "retiredCeilingObjects": hidden,
        "finishes": {
            name: {"color": rgb(color), "roughness": rough, "metal": metal,
                   **({"emission": {"color": rgb("#E9AD76"), "strength": 1.25}}
                      if name == "Amber architectural LED" else {})}
            for name, (color, rough, metal) in finish_specs.items()
        },
    }, indent=2))

screen = Vector((0,.2,5.25))
views = {
    "front-wide": ((0,1.9,9.25),(0,18.8,4.4),19),
    "auditorium-center": ((0,13.8,5.5),(0,24.1,7),23),
    "upper-loveseats": ((0,23.6,8.4), (0,27.25,7.5),25),
    "lower-lounge": ((0,19.05,5.85),(0,24,4.08),24),
    "standard-seats": ((7.1,11.2,3.85),(4.9,15.5,2.34),29),
    "stair-and-aisle": ((0,15.1,3.9),(0,22,3.05),24),
    "balcony": ((-9.9,25.9,8.54),(0,12.5,4.41),20),
    "rear-wall-and-ceiling": ((0,17.25,7.1),(0,27,10.2),20),
    "lower-sofa-pov": (bpy.data.objects["VIEW_SEAT_ROYAL_R2_006"].location,screen,26),
    "upper-sofa-pov": (bpy.data.objects["VIEW_SEAT_BALCONY_B2_009"].location,screen,25),
}
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = args.samples
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_percentage = 100
scene.render.resolution_x = args.size
scene.render.resolution_y = round(args.size*9/16)
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 88
for name in args.views if args.views is not None else views:
    origin, aim, lens = views[name]
    camera = bpy.data.objects.new("V7 preview | " + name, bpy.data.cameras.new(name))
    collection.objects.link(camera)
    camera.location = origin
    camera.rotation_euler = (Vector(aim)-camera.location).to_track_quat("-Z","Y").to_euler()
    camera.data.lens = lens
    scene.camera = camera
    prefix = "before" if args.baseline else "after"
    scene.render.filepath = str(out/f"{prefix}-{name}.webp")
    print(f"Rendering {prefix} {name}",flush=True)
    bpy.ops.render.render(write_still=True)
