// Headless structural smoke: parse geometry only, tolerate texture load failures.
// Usage: node tools/glb-smoke.mjs <in.glb>
import { readFileSync } from 'node:fs';
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => { throw new Error('no-image'); };
const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
const THREE = await import('three');
const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
const path = process.argv[2];
const buf = readFileSync(path);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
// KTX2 (KHR_texture_basisu) needs a registered loader; fake renderer ->
// all compressed formats unsupported -> transcoder falls back to RGBA8888.
const ktx2 = new KTX2Loader();
ktx2.setTranscoderPath('node_modules/three/examples/jsm/libs/basis/');
ktx2.detectSupport({ extensions: { has: () => false, get: () => ({ getSupportedProfiles: () => [] }) } });
loader.setKTX2Loader(ktx2);
try {
  const gltf = await new Promise((res, rej) => loader.parse(ab, '', res, rej));
  let tris = 0, meshes = 0, mats = 0;
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (o.material) mats++;
    }
  });
  const box = new THREE.Box3().setFromObject(gltf.scene, true);
  console.log(`OK meshes=${meshes} tris=${Math.round(tris)} mats=${mats} boxMin=${box.min.toArray().map(v=>v.toFixed(2))} boxMax=${box.max.toArray().map(v=>v.toFixed(2))}`);
} catch (e) {
  console.log(`PARSE-FAIL ${e.message}`);
  process.exit(2);
}
