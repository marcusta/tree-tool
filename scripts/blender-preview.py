"""Renders a tree .glb from scripts/engine.ts as the reference pictures show a tree: front, three-quarter, side and from
below the crown, on a lawn under a soft sky. For judging shape, density and light, not an engine's look.

    blender -b --factory-startup --python scripts/blender-preview.py -- <tree.glb> <out folder> [--lod LOD0] [--views front,q45,side,low]

Writes <out>/<view>.png. Vertex colours (the wind data) are left out of the materials.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
glb, out = Path(argv[0]), Path(argv[1])
opt = {argv[i][2:]: argv[i + 1] for i in range(2, len(argv) - 1) if argv[i].startswith('--')}
lod = opt.get('lod', 'LOD0')
views = opt.get('views', 'front,q45,side,low').split(',')
out.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb))
tree = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in tree:
    o.hide_render = o.name.split('.')[0] != lod
for mat in bpy.data.materials:
    if not mat.use_nodes:
        continue
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type in ('VERTEX_COLOR', 'ATTRIBUTE') or n.bl_idname == 'ShaderNodeVertexColor':
            nt.nodes.remove(n)
    # thin leaves let light through: a little translucency on the leaf material
    if 'Leaves' in mat.name:
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf and 'Subsurface Weight' in bsdf.inputs:
            pass
        if bsdf and 'Transmission Weight' in bsdf.inputs:
            bsdf.inputs['Transmission Weight'].default_value = 0.15

scene = bpy.context.scene
for engine in ('BLENDER_EEVEE_NEXT', 'BLENDER_EEVEE'):
    try:
        scene.render.engine = engine
        break
    except TypeError:
        pass
scene.render.resolution_x, scene.render.resolution_y = 660, 880
try:
    scene.eevee.taa_render_samples = 48
    scene.eevee.use_shadows = True
except AttributeError:
    pass
scene.view_settings.view_transform = 'AgX'
try:
    scene.view_settings.look = 'AgX - Punchy'
except TypeError:
    pass

world = bpy.data.worlds.new('sky')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.6, 0.68, 0.8, 1)
bg.inputs['Strength'].default_value = 0.8

sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
sun.data.energy = 4.5
sun.data.color = (1.0, 0.96, 0.9)
sun.data.angle = math.radians(3)
sun.rotation_euler = (math.radians(42), 0, math.radians(-35))
scene.collection.objects.link(sun)

bpy.ops.mesh.primitive_plane_add(size=400)
ground = bpy.context.object
gm = bpy.data.materials.new('lawn')
gm.use_nodes = True
gb = gm.node_tree.nodes['Principled BSDF']
gb.inputs['Base Color'].default_value = (0.11, 0.18, 0.05, 1)
gb.inputs['Roughness'].default_value = 0.95
ground.data.materials.append(gm)

# the tree's size from its bounds
pts = [o.matrix_world @ Vector(c) for o in tree if not o.hide_render for c in o.bound_box]
top = max(p.z for p in pts)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
scene.collection.objects.link(cam)
scene.camera = cam


def look(loc, target, lens):
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens


for v in views:
    d = top * 1.6
    if v == 'low':
        look((4.6, -5.2, 0.45), (0.0, 0.0, top * 0.36), 15)
    else:
        az = {'front': 0, 'q45': 45, 'side': 90, 'back': 180}[v]
        a = math.radians(az)
        look((d * math.sin(a), -d * math.cos(a), 1.7), (0, 0, top * 0.5), 32)
    scene.render.filepath = str(out / f'{v}.png')
    bpy.ops.render.render(write_still=True)
print('rendered', [str(out / f'{v}.png') for v in views])
