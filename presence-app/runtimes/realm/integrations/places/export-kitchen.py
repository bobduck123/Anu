"""Run with Blender 5.1 in background against Pantry art/renders/final2/kitchen.blend.
Build a single draw-ready mesh with diffuse Cycles lighting. Never save the source file.
"""
from pathlib import Path
import sys
import bpy

lite = '--lite' in sys.argv
out = Path(__file__).resolve().parent / ('kitchen-lite.glb' if lite else 'kitchen.glb')
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 4 if lite else 24
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = True
scene.render.bake.margin = 5
scene.render.bake.margin_type = 'EXTEND'
scene.render.bake.use_selected_to_active = False
bpy.ops.object.select_all(action='DESELECT')
objects = []
for obj in scene.objects:
    if obj.type == 'LIGHT':
        obj.data.energy *= .53
    if obj.name.startswith('Jar '):
        # Glass transmittance has no view-independent colour in a diffuse bake.
        obj.data.materials[0] = scene.objects['Mug'].data.materials[0]
    if obj.name == 'Back wall head':
        obj.dimensions.x += .15
        obj.location.y -= .004
    if obj.type not in {'MESH', 'CURVE', 'FONT'}:
        continue
    # Include the five interaction cues, omit only the sheet of glass.
    obj.hide_render = obj.name == 'Glass'
    if obj.hide_render:
        continue
    obj.hide_set(False)
    obj.hide_viewport = False
    obj.select_set(True)
    objects.append(obj)
bpy.context.view_layer.objects.active = objects[0]
bpy.ops.object.convert(target='MESH')
size = 1024 if lite else 2048
atlas = bpy.data.images.new('Pantry daylight', width=size, height=size)
for obj in bpy.context.selected_objects:
    mesh = obj.data
    if not mesh.polygons:
        obj.select_set(False)
        continue
    for layer in list(mesh.uv_layers):
        mesh.uv_layers.remove(layer)
    mesh.uv_layers.new(name='Daylight')
for mat in bpy.data.materials:
    if not mat.node_tree:
        continue
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = atlas
    mat.node_tree.nodes.active = node
# Bake once, avoiding per-object shader compilation and atlas copies.
bpy.ops.object.join()
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.35, island_margin=.0045, margin_method='ADD', scale_to_bounds=True)
bpy.ops.object.mode_set(mode='OBJECT')
print('Baking daylight', flush=True)
bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT','INDIRECT','DIFFUSE','EMIT','COLOR'})
room = bpy.context.object
room.name = 'Pantry terrace kitchen'
room.data.materials.clear()
mat = bpy.data.materials.new('Afternoon')
mat.use_nodes = True
tree = mat.node_tree
tex = tree.nodes.new('ShaderNodeTexImage')
tex.image = atlas
tree.links.new(tex.outputs['Color'], tree.nodes.get('Principled BSDF').inputs['Base Color'])
room.data.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', use_selection=True,
                          export_image_format='JPEG',export_jpeg_quality=94,
                          export_apply=True,export_yup=True, export_cameras=False)
