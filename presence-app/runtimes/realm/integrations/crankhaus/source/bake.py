"""Bake the light and write the runtime files.

  blender -b -P source/bake.py -- <fleet.glb> <public/presence/crankhaus> <work folder> [samples]

Lightmaps hold sky, lamp and bounced light only. The renderer adds the direct sun, so normal maps, reflections and
the shadow of the inspection bicycle stay live. Small parts and leaves store the same light per vertex.
"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, math
import scene as S, premises
a = sys.argv[sys.argv.index('--') + 1:]; fleet, OUT, WORK = a[:3]; samples = int(a[3]) if len(a) > 3 else 384
ATLAS = {'interior': 4096, 'exterior': 4096, 'context': 1024}; VERTEX = ['small', 'foliage', 'stand']; PEAK = {'interior': 3.0, 'exterior': 4.0, 'context': 4.0, 'small': 4.0, 'foliage': 4.0, 'stand': 4.0}
os.makedirs(WORK, exist_ok=True); s = S.start(); objects = premises.build(S.MATERIALS); bikes = S.bicycles(fleet); sun = S.light(s); view = bpy.context.view_layer
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'crankhaus.blend'), compress=True)

def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); view.objects.active = o

# reflections for the renderer, taken where a visitor stands
cam = bpy.data.cameras.new('probe'); cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cam.clip_start = .05; probe = bpy.data.objects.new('probe', cam); s.collection.objects.link(probe); s.camera = probe
s.render.resolution_x, s.render.resolution_y = 1024, 512; s.render.image_settings.file_format = 'HDR'; s.view_settings.view_transform = 'Standard'; s.cycles.samples = 256
for name, (x, y, z) in {'inside': (.2, 1.5, -2.2), 'outside': (1.2, 1.5, 3.3)}.items():
    sun.hide_render = name == 'outside'  # the sun itself is a runtime light
    probe.location = (x, -z, y); probe.rotation_euler = (math.pi / 2, 0, 0); s.render.filepath = os.path.join(WORK, f'env-{name}.hdr'); bpy.ops.render.render(write_still=True)
sun.hide_render = False

# geometric normals only: the detail normal maps are applied live
for m in bpy.data.materials:
    if m.use_nodes:
        for l in list(m.node_tree.links):
            if l.to_socket.name == 'Normal' and l.to_node.type == 'BSDF_PRINCIPLED': m.node_tree.links.remove(l)
s.cycles.use_denoising = False; s.render.use_persistent_data = False; b = s.render.bake; b.use_pass_color = False; b.margin = 6; b.margin_type = 'EXTEND'; b.use_clear = True

def passes(o, target):
    """Bounce with the sun on, then sky and lamps with the sun off."""
    out = []
    for direct in (False, True):
        for attempt in (1, 2):  # the first bake after a render can come back empty
            light_pass(o, target, direct, out)
            if out[-1].max() > 0: break
            print('EMPTY', o.name, 'direct' if direct else 'bounce', 'attempt', attempt, flush=True); out.pop()
        else: raise SystemExit(f'{o.name} received no light')
    sun.hide_render = False; return out[0] + out[1]

def light_pass(o, target, direct, out):
    sun.hide_render = direct; b.use_pass_direct = direct; b.use_pass_indirect = not direct; only(o); t = time.time(); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'} if direct else {'INDIRECT'}, target=target); print('BAKED', o.name, 'direct' if direct else 'bounce', round(time.time() - t), 's', flush=True); out.append(read(o, target)); print('MEAN', o.name, 'direct' if direct else 'bounce', out[-1].mean(), out[-1].max(), flush=True)

def read(o, target):
    if target == 'VERTEX_COLORS':
        c = o.data.color_attributes['light']; v = np.empty(len(c.data) * 4, np.float32); c.data.foreach_get('color', v); return v.reshape(-1, 4)[:, :3]
    v = np.empty(len(IMAGE.pixels), np.float32); IMAGE.pixels.foreach_get(v); return v.reshape(IMAGE.size[1], IMAGE.size[0], 4)[:, :, :3]

for name, o in objects.items():
    if name in ATLAS:
        only(o); layer = o.data.uv_layers.new(name='Light'); o.data.uv_layers.active = layer; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=2.5 / ATLAS[name], margin_method='FRACTION', area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
        IMAGE = bpy.data.images.new('light-' + name, ATLAS[name], ATLAS[name], float_buffer=True, alpha=False); added = []
        for slot in o.material_slots:
            t = slot.material.node_tree; n = t.nodes.new('ShaderNodeTexImage'); n.image = IMAGE; t.nodes.active = n; added.append((t, n))
        s.cycles.samples = samples; np.save(os.path.join(WORK, f'light-{name}.npy'), passes(o, 'IMAGE_TEXTURES').astype(np.float16))
        for t, n in added: t.nodes.remove(n)
        o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
    elif name in VERTEX:
        c = o.data.color_attributes.new('light', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c; s.cycles.samples = 256; v = passes(o, 'VERTEX_COLORS'); v = np.clip(v / PEAK[name], 0, 1)
        o.data.color_attributes['light'].data.foreach_set('color', np.concatenate([v, np.ones((len(v), 1), np.float32)], 1).ravel())

# The renderer builds materials from materials.json by name, so export plain stand-ins.
for m in list(bpy.data.materials):
    if m.name in S.MATERIALS: m.node_tree.nodes.clear(); t = m.node_tree; p = t.nodes.new('ShaderNodeBsdfPrincipled'); q = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(p.outputs[0], q.inputs[0])
bpy.ops.object.select_all(action='DESELECT')
for o in objects.values(): o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'premises.glb'), export_format='GLB', use_selection=True, export_animations=False, export_cameras=False, export_lights=False, export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_draco_position_quantization=15, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14, export_draco_color_quantization=12)
json.dump({'peak': PEAK, 'sun': list(S.SUN), 'samples': samples}, open(os.path.join(OUT, 'light.json'), 'w')); print('EXPORTED', os.path.getsize(os.path.join(OUT, 'premises.glb')) / 1e6, 'MB')
