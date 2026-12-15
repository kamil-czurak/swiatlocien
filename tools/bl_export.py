# Export selected heads from the Human Base Meshes bundle (CC0) as geometry-only GLB.
# Usage: blender -b --disable-autoexec human_base_meshes_bundle.blend --python tools/bl_export.py -- <out_dir>
# then: gltfpack -si 0.25 (planar_head) / 0.5 (planar_skull) / 0.3 (busts) -noq, geometry only.
import bpy, bmesh, json, struct, sys, math
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]
JOBS = [
    # name, main object, children prefixes to include, multires level, crop (m below top) or None, planar decimate angle
    ('planar_head', 'Head - Planar', [], 4, None, 1.0),
    ('planar_skull', 'Skull - Planar', [], 2, None, None),
    ('head_realistic', 'GEO-head_sculpting_realistic', ['GEO-head_sculpting_realistic.'], 1, None, None),
    ('head_stylized', 'GEO-head_stylized', ['GEO-head_stylized.'], 0, None, None),
    ('bust_female', 'GEO-body_female_realistic', ['GEO-body_female_realistic.'], 2, 0.36, None),
    ('bust_male', 'GEO-body_male_realistic', ['GEO-body_male_realistic.'], 2, 0.37, None),
]
dg = bpy.context.evaluated_depsgraph_get()

def world_bm(obj, level):
    for m in obj.modifiers:
        if m.type == 'MULTIRES':
            m.levels = level
        if m.type == 'SUBSURF':
            m.levels = m.render_levels
    bpy.context.view_layer.update()
    ev = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = ev.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.transform(obj.matrix_world)
    ev.to_mesh_clear()
    return bm

def glb(path, pos, idx, note):
    pb = struct.pack('<%df' % len(pos), *pos)
    ib = struct.pack('<%dI' % len(idx), *idx)
    xs, ys, zs = pos[0::3], pos[1::3], pos[2::3]
    j = {'asset': {'version': '2.0', 'copyright': note}, 'scene': 0, 'scenes': [{'nodes': [0]}],
         'nodes': [{'mesh': 0}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0}, 'indices': 1}]}],
         'buffers': [{'byteLength': len(pb) + len(ib)}],
         'bufferViews': [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(pb), 'target': 34962},
                         {'buffer': 0, 'byteOffset': len(pb), 'byteLength': len(ib), 'target': 34963}],
         'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(pos) // 3, 'type': 'VEC3',
                        'min': [min(xs), min(ys), min(zs)], 'max': [max(xs), max(ys), max(zs)]},
                       {'bufferView': 1, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'}]}
    js = json.dumps(j).encode(); js += b' ' * ((-len(js)) % 4)
    binb = pb + ib
    out = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(binb)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binb), 0x004E4942) + binb
    open(path, 'wb').write(out)

for name, main, kids, level, crop, planar in JOBS:
    o = bpy.data.objects[main]
    bm = world_bm(o, level)
    if planar:
        bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(planar), verts=bm.verts[:], edges=bm.edges[:])
    for k in bpy.data.objects:
        if k.type == 'MESH' and any(k.name.startswith(p) for p in kids):
            kb = world_bm(k, 0)
            tmp = bpy.data.meshes.new('tmp'); kb.to_mesh(tmp); kb.free()
            bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)
    if crop is not None:
        top = max(v.co.z for v in bm.verts)
        zc = top - crop
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector((0, 0, zc)), plane_no=Vector((0, 0, 1)), clear_inner=True)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.verts.index_update()
    # Blender Z-up -> glTF Y-up
    pos = []
    for v in bm.verts:
        pos += [v.co.x, v.co.z, -v.co.y]
    idx = [v.index for f in bm.faces for v in f.verts]
    glb(f'{OUT}/{name}.glb', pos, idx, 'Blender Studio - Human Base Meshes v1.4.1, CC0 1.0')
    print('OUT', name, 'verts', len(bm.verts), 'tris', len(bm.faces))
    bm.free()
