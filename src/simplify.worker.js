// "Planes" simplification off the main thread (meshoptimizer, WASM).
// level 0.05..0.95 maps geometrically from half the triangles down to MIN_TRIS.
import { BufferGeometry, BufferAttribute } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';

const MIN_TRIS = 120;

function targetTris(full, level) {
  const start = full * 0.5;
  const t = Math.min(1, Math.max(0, (level - 0.05) / 0.9));
  return Math.max(MIN_TRIS, Math.round(start * Math.pow(MIN_TRIS / start, t)));
}

self.onmessage = async (e) => {
  const { key, position, index, level } = e.data;
  try {
    await MeshoptSimplifier.ready;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    if (index) g.setIndex(new BufferAttribute(index, 1));
    const merged = mergeVertices(g, 1e-4); // weld UV seams, positions only
    const pos = new Float32Array(merged.attributes.position.array);
    const idx = new Uint32Array(merged.index.array);
    const target = targetTris(idx.length / 3, level) * 3;
    // no 'Regularize': it evens out triangle sizes and blurs the anatomical planes
    const [out] = MeshoptSimplifier.simplify(idx, pos, 3, target, 1);
    const [remap, unique] = MeshoptSimplifier.compactMesh(out); // out rewritten in place
    const outPos = new Float32Array(unique * 3);
    for (let v = 0; v < remap.length; v++) {
      const n = remap[v];
      if (n === 0xffffffff) continue;
      outPos[n * 3] = pos[v * 3];
      outPos[n * 3 + 1] = pos[v * 3 + 1];
      outPos[n * 3 + 2] = pos[v * 3 + 2];
    }
    const outIdx = new Uint32Array(out);
    self.postMessage({ key, position: outPos, index: outIdx }, [outPos.buffer, outIdx.buffer]);
  } catch (err) {
    self.postMessage({ key, error: String(err) });
  }
};
