"""Blender preview from solved photograph cameras: blender -b -P source/preview.py -- <fleet.glb> <out dir> ch47,ch03 [samples] [width]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, scene as S, premises
a = sys.argv[sys.argv.index('--') + 1:]; s = S.start(); objects = premises.build(S.MATERIALS)
for n, o in objects.items(): print('ZONE', n, len(o.data.polygons), 'faces', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
S.bicycles(a[0]); S.light(s); s.cycles.samples = int(a[3]) if len(a) > 3 else 48
inside = {'ch03', 'ch05', 'ch07', 'ch09', 'ch10', 'ch11', 'ch12', 'ch19', 'ch27', 'ch39', 'ch41', 'ch22'}
for n in a[2].split(','):
    S.photo_camera(s, n, int(a[4]) if len(a) > 4 else 900); s.view_settings.exposure = 1.6 if n in inside else -.6; s.render.filepath = os.path.join(a[1], n + '.png'); bpy.ops.render.render(write_still=True)
