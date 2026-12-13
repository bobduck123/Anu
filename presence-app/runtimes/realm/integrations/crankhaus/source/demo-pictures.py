"""Renders the labelled sample listing pictures from the generic bicycle library.
  blender -b -P demo-pictures.py -- <folder with sample-*.glb> <out folder>"""
import bpy, glob, math, os, sys
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(OUT, exist_ok=True)
for path in glob.glob(os.path.join(SRC, 'sample-*.glb')):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=path)
    pts = [o.matrix_world @ v.co for o in s.objects if o.type == 'MESH' for v in o.data.vertices]
    low, high = [[f(p[i] for p in pts) for i in range(3)] for f in (min, max)]; mid = [(a + b) / 2 for a, b in zip(low, high)]
    # A cream sweep behind the bicycle: the colour of the workshop walls.
    side = 1 if high[0] - low[0] > high[1] - low[1] else 0
    verts, faces, n = [], [], 24
    profile = [(-6, 0), (1.2, 0)] + [(1.2 + 1.2 * math.sin(a), 1.2 - 1.2 * math.cos(a)) for a in [i / n * math.pi / 2 for i in range(1, n + 1)]] + [(2.4, 7)]
    for d, z in profile:
        for w in (-9, 9): verts.append((mid[0] + w, mid[1] + d, low[2] + z) if side else (mid[0] + d, mid[1] + w, low[2] + z))
    for i in range(len(profile) - 1): faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    mesh = bpy.data.meshes.new('sweep'); mesh.from_pydata(verts, [], faces); mesh.shade_smooth(); sweep = bpy.data.objects.new('sweep', mesh); s.collection.objects.link(sweep)
    m = bpy.data.materials.new('sweep'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.66, .57, .41, 1); b.inputs['Roughness'].default_value = .9; mesh.materials.append(m)
    away = -6.2
    def at(d, w, z): return (mid[0] + w, mid[1] + d, low[2] + z) if side else (mid[0] + d, mid[1] + w, low[2] + z)
    from mathutils import Vector
    def aim(o, target): o.rotation_euler = (Vector(target) - o.location).to_track_quat('-Z', 'Y').to_euler()
    for pos, size, power, colour in [(at(-3, -2.6, 3.4), 2.0, 330, (1, .86, .70)), (at(-3.5, 3.4, 2.2), 3.0, 110, (.82, .90, 1)), (at(.6, 0, 4.2), 2.5, 120, (1, .95, .88))]:
        l = bpy.data.lights.new('area', 'AREA'); l.size = size; l.energy = power; l.color = colour; o = bpy.data.objects.new('area', l); o.location = pos; s.collection.objects.link(o); aim(o, at(0, 0, .5))
    c = bpy.data.cameras.new('cam'); c.lens = 98; cam = bpy.data.objects.new('cam', c); cam.location = at(away, 1.1, .95); s.collection.objects.link(cam); aim(cam, at(0, 0, (high[2] - low[2]) / 2)); s.camera = cam
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .5, .5, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
    s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = True
    s.cycles.device = 'GPU'; s.cycles.samples = 160; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - High Contrast'; s.view_settings.exposure = -.75
    s.render.resolution_x, s.render.resolution_y = 960, 640; s.render.image_settings.file_format = 'WEBP'; s.render.image_settings.quality = 84
    s.render.filepath = os.path.join(OUT, os.path.basename(path)[7:-4] + '.webp'); bpy.ops.render.render(write_still=True); print('PICTURE', s.render.filepath)
