"""Shared Blender scene set-up: materials, sun and sky, bicycles and the solved photograph cameras."""
import json, math, os
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TEX = os.path.normpath(os.path.join(ROOT, '../../../../public/presence/crankhaus/tex'))
MATERIALS = json.load(open(os.path.join(ROOT, 'materials.json')))
SUN = Vector((.13, .33, 1)).normalized()  # place space, read from shadows in the reference photographs


def rgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def material(name, d):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = rgb(d.get('color', '#ffffff')); b.inputs['Roughness'].default_value = d.get('roughness', .8); b.inputs['Metallic'].default_value = d.get('metalness', 0)
    def image(key, colour, repeat=None):
        n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{TEX}/{d[key]}.webp', check_existing=True)
        if not colour: n.image.colorspace_settings.name = 'Non-Color'
        uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'; last = uv.outputs[0]
        if repeat:
            s = t.nodes.new('ShaderNodeMapping'); s.inputs['Scale'].default_value = (*repeat, 1); t.links.new(last, s.inputs[0]); last = s.outputs[0]
        t.links.new(last, n.inputs[0]); return n.outputs[0]
    if d.get('map'):
        mix = t.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1; t.links.new(image('map', True), mix.inputs[6]); mix.inputs[7].default_value = rgb(d.get('color', '#ffffff')); t.links.new(mix.outputs[2], b.inputs['Base Color'])
    if d.get('normal'):
        n = t.nodes.new('ShaderNodeNormalMap'); n.uv_map = 'UVMap'; n.inputs[0].default_value = d.get('normalScale', 1); t.links.new(image('normal', False, d.get('normalRepeat')), n.inputs[1]); t.links.new(n.outputs[0], b.inputs['Normal'])
    if d.get('roughnessMap'): t.links.new(image('roughnessMap', False), b.inputs['Roughness'])
    if d.get('emissive'): b.inputs['Emission Color'].default_value = rgb(d.get('emissiveColor', '#ffffff')); b.inputs['Emission Strength'].default_value = d['emissive']
    if d.get('glass'):
        # Thin pane: mostly clear with a sharp reflection. Light passes, so the bake receives the sun.
        t.nodes.remove(b); clear = t.nodes.new('ShaderNodeBsdfTransparent'); clear.inputs[0].default_value = rgb(d['color']); g = t.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = d['roughness']; f = t.nodes.new('ShaderNodeFresnel'); mix = t.nodes.new('ShaderNodeMixShader')
        t.links.new(f.outputs[0], mix.inputs[0]); t.links.new(clear.outputs[0], mix.inputs[1]); t.links.new(g.outputs[0], mix.inputs[2]); t.links.new(mix.outputs[0], t.nodes['Material Output'].inputs[0])
    return m


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n, d in MATERIALS.items(): material(n, d)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = 10; s.cycles.diffuse_bounces = 6; s.cycles.sample_clamp_indirect = 8; s.render.use_persistent_data = True
    s.view_settings.view_transform = 'AgX'; s.view_settings.exposure = 0
    return s


def light(scene):
    w = bpy.data.worlds.new('sky'); scene.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']
    # Late-afternoon gradient: pale warm horizon under clear blue.
    geo = t.nodes.new('ShaderNodeTexCoord'); sep = t.nodes.new('ShaderNodeSeparateXYZ'); ramp = t.nodes.new('ShaderNodeValToRGB'); t.links.new(geo.outputs['Generated'], sep.inputs[0]); t.links.new(sep.outputs['Z'], ramp.inputs[0]); t.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = 0; e[0].color = (.62, .58, .50, 1); e[1].position = 1; e[1].color = (.12, .22, .46, 1); a = e.new(.10); a.color = (.66, .68, .66, 1); a = e.new(.38); a.color = (.25, .39, .62, 1)
    bg.inputs[1].default_value = 2.1
    d = bpy.data.lights.new('sun', 'SUN'); d.energy = 7.5; d.color = (1, .80, .57); d.angle = math.radians(.53); o = bpy.data.objects.new('sun', d); scene.collection.objects.link(o); o.rotation_euler = Vector((SUN.x, -SUN.z, SUN.y)).to_track_quat('Z', 'Y').to_euler()
    for i, (x, y, z, power, spot, color) in enumerate(PRACTICALS):
        l = bpy.data.lights.new(f'practical-{i}', 'SPOT' if spot else 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = .05
        if spot: l.spot_size = math.radians(spot); l.spot_blend = .7
        q = bpy.data.objects.new(l.name, l); q.location = (x, -z, y); scene.collection.objects.link(q)
    return o


WARM = (1, .84, .66); NEUTRAL = (1, .94, .87)
PRACTICALS = [(-.23, 2.40, -6.14, 8, 0, WARM), (2.64, 2.12, -5.95, 4, 0, WARM), (2.84, 1.85, -5.95, 3, 0, WARM), (-4.98, 2.62, -5.50, 5, 0, (1, .62, .28)),
              (3.1, 3.03, -1.2, 16, 110, NEUTRAL), (4.4, 3.03, -1.2, 19, 110, NEUTRAL), (3.1, 3.03, -2.9, 16, 110, NEUTRAL), (4.4, 3.03, -2.9, 19, 110, NEUTRAL), (3.9, 3.03, -5.2, 16, 120, NEUTRAL),
              (-.6, 3.0, -5.2, 12, 100, WARM), (.8, 3.0, -5.2, 10, 100, WARM), (-3.7, 3.0, -3.9, 14, 115, WARM), (-3.7, 3.0, -5.6, 12, 115, WARM)]


def bicycles(path):
    if not path or not os.path.exists(path): return []
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); return [o for o in bpy.data.objects if o not in before]


def photo_camera(scene, name, width=1200):
    c = json.load(open(os.path.join(ROOT, 'docs/photo-cameras.json')))[name]; B = lambda v: Vector((v[0], -v[2], v[1]))
    cam = bpy.data.cameras.new(name); o = bpy.data.objects.new(name, cam); scene.collection.objects.link(o); r, d, f = B(c['right']), B(c['down']), B(c['forward'])
    o.matrix_world = Matrix.Translation(B(c['position'])) @ Matrix(((r.x, -d.x, -f.x), (r.y, -d.y, -f.y), (r.z, -d.z, -f.z))).to_4x4()
    cam.sensor_fit = 'HORIZONTAL'; cam.sensor_width = 36; cam.lens = 36 * c['f'] / c['w']; cam.clip_start = .02; cam.clip_end = 300; scene.render.resolution_x = width; scene.render.resolution_y = round(width * c['h'] / c['w']); scene.camera = o; return o
