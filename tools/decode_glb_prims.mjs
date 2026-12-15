// Decode every primitive of a meshopt-compressed GLB into plain JSON arrays
// using three's bundled MeshoptDecoder (same decoder the game ships).
// Usage: node tools/decode_glb_prims.mjs <in.glb> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const [src, dst] = process.argv.slice(2);
const buf = readFileSync(src);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
const binOff = 20 + jsonLen;
const binLen = buf.readUInt32LE(binOff);
const bin = buf.subarray(binOff + 8, binOff + 8 + binLen);

await MeshoptDecoder.ready;

async function readView(i) {
  const bv = gltf.bufferViews[i];
  const ext = bv.extensions?.EXT_meshopt_compression;
  if (!ext) {
    const raw = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    return { data: new Uint8Array(raw), stride: bv.byteStride };
  }
  // Compressed payload lives at ext.byteOffset/byteLength; decoded = count*byteStride.
  const raw = bin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength);
  const out = await MeshoptDecoder.decodeGltfBufferAsync(ext.count, ext.byteStride, raw, ext.mode, ext.filter);
  return { data: out, stride: ext.byteStride };
}

async function toTyped(view, accIdx) {
  const acc = gltf.accessors[accIdx];
  const { data, stride } = await readView(acc.bufferView);
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
  const tFns = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const T = tFns[acc.componentType];
  const elem = T.BYTES_PER_ELEMENT;
  if (!stride || stride === elem * n) {
    const off = (acc.byteOffset || 0);
    const view2 = new T(data.buffer, data.byteOffset + off, acc.count * n);
    return { arr: Array.from(view2), n, ct: acc.componentType, normalized: !!acc.normalized };
  }
  const flat = new T(acc.count * n);
  const dv = new DataView(data.buffer, data.byteOffset);
  const base = acc.byteOffset || 0;
  for (let i = 0; i < acc.count; i++) {
    for (let k = 0; k < n; k++) {
      const o = base + i * stride + k * elem;
      flat[i * n + k] = acc.componentType === 5126 ? dv.getFloat32(o, true)
        : acc.componentType === 5125 ? dv.getUint32(o, true)
        : acc.componentType === 5123 ? dv.getUint16(o, true)
        : acc.componentType === 5122 ? dv.getInt16(o, true)
        : acc.componentType === 5121 ? dv.getUint8(o)
        : dv.getInt8(o);
    }
  }
  return { arr: Array.from(flat), n, ct: acc.componentType, normalized: !!acc.normalized };
}

const prims = [];
for (const mesh of gltf.meshes || []) {
  for (const p of mesh.primitives) {
    const a = {};
    for (const [name, idx] of Object.entries(p.attributes)) a[name] = await toTyped(p, idx);
    let indices = null;
    if (p.indices !== undefined) {
      const t = await toTyped(p, p.indices);
      indices = t.arr;
    }
    prims.push({ attributes: a, indices, mode: p.mode ?? 4, material: p.material ?? null });
  }
}
writeFileSync(dst, JSON.stringify({ prims }));
console.log('prims', prims.length);
