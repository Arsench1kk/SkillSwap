"""Generate editable SkillCoin, local GLB and transparent colorway plates from SVG."""

from __future__ import annotations

import argparse
import json
import math
import random
import struct
import sys
import zlib
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ART_SOURCE = Path(__file__).resolve().parent
ART = ART_SOURCE / "coins"
KOI = ART_SOURCE / "identity" / "koi-a.svg"
RUNTIME = ART_SOURCE.parent / "site"
OUTPUT = RUNTIME / "models" / "skillcoin.glb"
SOURCE = ART_SOURCE / "skillcoin.blend"

# The face normals and art follow the exported axes: X right, Y up, +Z obverse.
FINISHES = {
    "a": {
        "name": "Satin Pearl",
        "shell": ("#B6C6D1", .83, .32),
        "lip": ("#E0E8EB", .78, .23),
        "channel": ("#8194A5", .76, .41),
        "field": ("#DBE2E5", .55, .37),
        "relief": ("#EDF0EC", .86, .25),
        "blue": ("#2357A3", .26, .29),
        "warm": ("#BD803E", .30, .31),
        "reverse": ("#234977", .53, .28),
    },
    "b": {
        "name": "Glazed Ink",
        "shell": ("#566576", .83, .32),
        "lip": ("#98A9BB", .82, .26),
        "channel": ("#475C71", .72, .38),
        "field": ("#263B51", .40, .36),
        "relief": ("#C0D3E0", .80, .24),
        "blue": ("#4D90D0", .23, .27),
        "warm": ("#E1D8BF", .25, .32),
        "reverse": ("#DAE8EF", .60, .26),
    },
    "c": {
        "name": "Brushed Honey",
        "shell": ("#AA8C60", .86, .34),
        "lip": ("#DFC496", .82, .27),
        "channel": ("#886B45", .70, .41),
        "field": ("#D4BC98", .58, .39),
        "relief": ("#E5CC9B", .84, .28),
        "blue": ("#344F72", .25, .32),
        "warm": ("#8A5537", .22, .34),
        "reverse": ("#624930", .58, .30),
    },
}

# Broad chamfer, a shallow continuous shoulder, and a single recessed fillet.
# The numbering applies the finish to the segment that begins on that ring.
PROFILE = (
    (0, -.166, 3), (1.347, -.166, 3), (1.378, -.166, 2),
    (1.387, -.176, 2), (1.400, -.190, 1), (1.444, -.200, 1),
    (1.519, -.200, 1), (1.565, -.190, 1), (1.605, -.168, 0),
    (1.633, -.139, 0), (1.648, -.105, 0), (1.651, -.076, 0),
    (1.651, .076, 0), (1.648, .105, 0), (1.633, .139, 0),
    (1.605, .168, 1), (1.565, .190, 1), (1.519, .200, 1),
    (1.444, .200, 1), (1.400, .190, 2), (1.387, .176, 2),
    (1.378, .166, 3), (1.347, .166, 3), (0, .166, 3),
)
SEGMENTS = 144


def linear_rgba(hexcode):
    srgb = [int(hexcode[pos:pos + 2], 16) / 255 for pos in (1, 3, 5)]
    return (*[x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
              for x in srgb], 1)


def write_grain():
    """Save a small seamless neutral tile for the matching render material."""
    size = 256
    rng = random.Random(1235)
    fibers = [rng.gauss(0, 5.0) for _ in range(size)]
    high_frequencies = [(rng.randrange(5, 28), rng.randrange(2, 38),
                         rng.uniform(0, math.tau), rng.random() * 2)
                        for _ in range(14)]
    pixels = bytearray()
    for y, fiber in enumerate(fibers):
        pixels.append(0)  # PNG row filter: none.
        for x in range(size):
            grain = sum(amplitude * math.sin(math.tau * (sx * x + sy * y) / size + phase)
                        for sx, sy, phase, amplitude in high_frequencies)
            pixels.append(round(128 + fiber + grain))
    def chunk(label, payload):
        return (struct.pack(">I", len(payload)) + label + payload
                + struct.pack(">I", zlib.crc32(label + payload)))
    path = ART / "satin-grain.png"
    path.write_bytes(b"\x89PNG\r\n\x1a\n"
                     + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 0, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(pixels))
                     + chunk(b"IEND", b""))
    image = bpy.data.images.load(str(path))
    image.colorspace_settings.name = "Non-Color"
    image.pack()
    image.filepath = "//../assets/coins/satin-grain.png"
    return image


def material(finish, role, settings, grain, textured):
    color, metalness, roughness = settings
    name = f"{finish} / {role.title()}"
    item = bpy.data.materials.new(name)
    item.diffuse_color = linear_rgba(color)
    item.metallic = metalness
    item.roughness = roughness
    item.use_nodes = True
    item.use_fake_user = True
    item.asset_mark()
    nodes = item.node_tree.nodes
    links = item.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = item.diffuse_color
    shader.inputs["Metallic"].default_value = metalness
    shader.inputs["Roughness"].default_value = roughness

    if role in {"blue", "warm"}:
        shader.inputs["Coat Weight"].default_value = .21
        shader.inputs["Coat Roughness"].default_value = .25
    elif textured:
        anisotropy = shader.inputs.get("Anisotropic")
        if anisotropy is not None:
            anisotropy.default_value = .24
        uv = nodes.new("ShaderNodeTexCoord")
        uv.location = (-740, -100)
        mapping = nodes.new("ShaderNodeVectorMath")
        mapping.operation = "MULTIPLY"
        mapping.inputs[1].default_value = (3, 3, 3)
        mapping.location = (-550, -100)
        image = nodes.new("ShaderNodeTexImage")
        image.image = grain
        image.location = (-370, -100)
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = .13
        bump.inputs["Distance"].default_value = .012
        bump.location = (-100, -130)
        links.new(uv.outputs["UV"], mapping.inputs[0])
        links.new(mapping.outputs[0], image.inputs["Vector"])
        links.new(image.outputs["Color"], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], shader.inputs["Normal"])

    return item


def lathe():
    vertices = []
    rings = []
    for radius, z, _ in PROFILE:
        rings.append(list(range(len(vertices), len(vertices) + (SEGMENTS if radius else 1))))
        if not radius:
            vertices.append((0, 0, z))
            continue
        for step in range(SEGMENTS):
            a = math.tau * step / SEGMENTS
            vertices.append((math.cos(a) * radius, math.sin(a) * radius, z))
    faces = []
    roles = []
    for profile_index, (inner, outer) in enumerate(zip(rings, rings[1:])):
        for i in range(SEGMENTS):
            j = (i + 1) % SEGMENTS
            if len(inner) == 1:
                face = (inner[0], outer[j], outer[i])
            elif len(outer) == 1:
                face = (inner[i], inner[j], outer[0])
            else:
                face = (inner[i], inner[j], outer[j], outer[i])
            faces.append(face)
            roles.append(PROFILE[profile_index][2])
    mesh = bpy.data.meshes.new("Contour and channels")
    mesh.from_pydata(vertices, [], faces)
    body = bpy.data.objects.new("Coin body", mesh)
    bpy.context.collection.objects.link(body)
    uv = mesh.uv_layers.new(name="Micrograin")
    for polygon, role in zip(mesh.polygons, roles):
        polygon.use_smooth = True
        for loop_index in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            uv.data[loop_index].uv = (.5 + co.x / 3.302, .5 + co.y / 3.302)
    return body, roles


def shape_from_svg(path, design_width, center_y_shift=0, mirror=False):
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=str(path))
    paths = [obj for obj in bpy.data.objects if obj not in before and obj.type == "CURVE"]
    if not paths:
        raise ValueError(f"No curves found in {path.name}")
    paths.sort(key=lambda obj: obj.name)
    points = [(obj.matrix_world @ Vector(corner)) for obj in paths for corner in obj.bound_box]
    min_x, max_x = min(point.x for point in points), max(point.x for point in points)
    min_y, max_y = min(point.y for point in points), max(point.y for point in points)
    center = Vector(((min_x + max_x) / 2, (min_y + max_y) / 2, 0))
    scale = design_width / (max_x - min_x)
    transform = Matrix.Diagonal(Vector((-scale if mirror else scale, scale, scale, 1)))
    transform = Matrix.Translation((0, center_y_shift, 0)) @ transform @ Matrix.Translation(-center)
    for obj in paths:
        obj.data.transform(transform @ obj.matrix_world)
        for spline in obj.data.splines:
            for point in spline.bezier_points if spline.type == "BEZIER" else spline.points:
                point.radius = 1
        obj.matrix_world = Matrix.Identity(4)
    return paths


def configure_curve(obj, name, material_name, z, extrusion, bevel):
    obj.name = name
    obj.data.name = name
    obj.location.z = z
    obj.data.dimensions = "2D"
    obj.data.resolution_u = 16
    obj.data.fill_mode = "BOTH"
    obj.data.bevel_depth = bevel
    obj.data.bevel_resolution = 2
    obj.data.extrude = extrusion
    obj.data.materials.clear()
    obj["skillcoin_role"] = material_name
    return obj


def make_coin():
    body, face_material = lathe()
    paths = shape_from_svg(KOI, 2.31, .025)
    if len(paths) != 2:
        raise ValueError("koi-a.svg requires exactly two filled vector curves")
    decoration = []
    for index, (curve, role) in enumerate(zip(paths, ("blue", "warm"))):
        border = curve.copy()
        border.data = curve.data.copy()
        bpy.context.collection.objects.link(border)
        decoration.append(configure_curve(border, f"Koi {index + 1} / lip", "relief",
                                         .176, .014, .015))
        decoration.append(configure_curve(curve, f"Koi {index + 1} / enamel", role,
                                         .198, .009, .005))
    monogram = shape_from_svg(ART / "sc-relief.svg", 1.78, mirror=True)
    for index, curve in enumerate(monogram):
        decoration.append(configure_curve(curve, "SC / " + "SC"[index], "reverse",
                                         -.183, .024, .013))
    return body, face_material, decoration


def assign_finish(coin, materials):
    body, face_roles, decoration = coin
    body.data.materials.clear()
    for role in ("shell", "lip", "channel", "field"):
        body.data.materials.append(materials[role])
    for polygon, role in zip(body.data.polygons, face_roles):
        polygon.material_index = role
    for obj in decoration:
        obj.data.materials.clear()
        obj.data.materials.append(materials[obj["skillcoin_role"]])


def point_at(obj, target, upright=False):
    forward = (Vector(target) - obj.location).normalized()
    if upright:
        right = forward.cross(Vector((0, 1, 0))).normalized()
        up = right.cross(forward)
        obj.rotation_euler = Matrix((right, up, -forward)).transposed().to_euler()
    else:
        obj.rotation_euler = forward.to_track_quat("-Z", "Y").to_euler()


def softbox(name, origin, color, energy, size, size_y):
    light_data = bpy.data.lights.new(name, "AREA")
    light_data.shape = "RECTANGLE"
    light_data.size = size
    light_data.size_y = size_y
    light_data.color = color
    light_data.energy = energy
    light = bpy.data.objects.new(name, light_data)
    bpy.context.collection.objects.link(light)
    light.location = origin
    point_at(light, (0, 0, 0))
    return light


def studio():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.use_file_extension = True
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.quality = 92
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.glossy_bounces = 4
    scene.cycles.adaptive_threshold = .06
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Transparent studio ambience")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs["Color"].default_value = (.55, .66, .80, 1)
    scene.world.node_tree.nodes.get("Background").inputs["Strength"].default_value = .28
    data = bpy.data.cameras.new("Orthographic product camera")
    data.type = "ORTHO"
    data.ortho_scale = 3.85
    camera = bpy.data.objects.new("Product camera", data)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    key = softbox("Pearl key", (-3.8, 4.0, 4.6), (.87, .93, 1), 600, 5.4, 3.8)
    bounce = softbox("Brush fill", (4, -1, 3.2), (1, .87, .68), 125, 4.1, 3.0)
    strip = softbox("Silver strip", (2.7, 5.3, 2.5), (.98, .99, 1), 520, 4.2, 1.3)
    dark = softbox("Lower edge bounce", (-.3, -3.7, 2.6), (.74, .84, 1), 85, 2.8, 1.5)
    return scene, camera, (key, bounce, strip, dark)


def set_angle(camera, lights, front, edge=False):
    sign = 1 if front else -1
    camera.location = (3.8, -4.3, 6.9) if edge else (sign * 1.85, -2.4, sign * 8.9)
    point_at(camera, (0, 0, 0), upright=True)
    for box in lights:
        box.location.x = math.copysign(abs(box.location.x), box["front_x"] * sign)
        box.location.z = abs(box.location.z) * sign
        point_at(box, (0, 0, 0))


def export_glb(coin, materials, destination):
    assign_finish(coin, materials)
    objects = [coin[0], *coin[2]]
    export_objects = []
    for curve in coin[2]:
        curve.data.resolution_u = 9
        curve.data.bevel_resolution = 1
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    for obj in objects:
        if obj.type == "MESH":
            copy = obj.copy()
            copy.data = obj.data.copy()
            bpy.context.collection.objects.link(copy)
        else:
            data = bpy.data.meshes.new_from_object(obj.evaluated_get(graph))
            copy = bpy.data.objects.new(obj.name + " mesh", data)
            copy.matrix_world = obj.matrix_world
            bpy.context.collection.objects.link(copy)
        export_objects.append(copy)
    bpy.ops.object.select_all(action="DESELECT")
    for copy in export_objects:
        copy.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB",
                              use_selection=True, export_yup=False)
    for copy in export_objects:
        bpy.data.objects.remove(copy, do_unlink=True)
    for curve in coin[2]:
        curve.data.resolution_u = 32
        curve.data.bevel_resolution = 3


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--export-only", action="store_true")
    parser.add_argument("--only", choices=FINISHES)
    parser.add_argument("--quick", action="store_true")
    args = parser.parse_args(argv)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    ART.mkdir(parents=True, exist_ok=True)
    (ART_SOURCE / "model-parts").mkdir(exist_ok=True)
    grain = write_grain()
    coin = make_coin()
    materials = {key: {role: material(config["name"], role, setting, grain, True)
                       for role, setting in config.items() if role != "name"}
                 for key, config in FINISHES.items()}
    scene, camera, lights = studio()
    for box in lights:
        box["front_x"] = box.location.x
    for key, config in FINISHES.items():
        export_materials = {role: material(config["name"] + " web", role, setting, grain, False)
                            for role, setting in config.items() if role != "name"}
        destination = OUTPUT if key == "a" else ART_SOURCE / "model-parts" / f"{OUTPUT.stem}-{key}.glb"
        export_glb(coin, export_materials, destination)
    assign_finish(coin, materials["a"])
    set_angle(camera, lights, True)
    scene.render.resolution_x = scene.render.resolution_y = 768
    scene.cycles.samples = 48
    scene.render.filepath = "//coins/a-front.webp"
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE))
    with (ART_SOURCE / "skillcoin-materials.json").open("w") as out:
        palette = {key: {"name": config["name"], "materials": {
            role: {"baseColor": settings[0], "metalness": settings[1], "roughness": settings[2]}
            for role, settings in config.items() if role != "name"}}
            for key, config in FINISHES.items()}
        json.dump({"units": "Blender units",
                   "axes": {"obverse": "+Z", "up": "+Y", "right": "+X"},
                   "diameter": 3.302, "bodyDepth": .400,
                   "colorways": palette, "grainMap": "coins/satin-grain.png"},
                  out, indent=2)
        out.write("\n")
    if args.export_only:
        return
    for key in [args.only] if args.only else FINISHES:
        assign_finish(coin, materials[key])
        scene.render.resolution_x = scene.render.resolution_y = 384 if args.quick else (768 if key == "a" else 576)
        scene.cycles.samples = 14 if args.quick else (40 if key == "a" else 28)
        shots = ((True, "front"), (False, "back"))
        if key == "a" and not args.quick:
            shots += ((True, "edge"),)
        for front, suffix in shots:
            set_angle(camera, lights, front, edge=suffix == "edge")
            output = RUNTIME / "assets" / "coins" if key == "a" and suffix != "edge" else ART
            scene.render.filepath = str(output / f"{key}-{suffix}.webp")
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
