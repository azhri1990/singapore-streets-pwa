#!/usr/bin/env python3
"""Fast vertex-clustering GLB decimation (v4.358 ART slice).

Input primitives must come pre-decoded from tools/decode_glb_prims.mjs
(meshopt + quantization handled there). Grid-clusters vertices, binary
searches cell size to hit a per-file triangle target, drops degenerate
faces, smooth-recomputes normals, rewrites buffers uncompressed.
Usage: cluster_glb.py <src.glb> <prims.json> <dst.glb> <target_tris_total>
"""
import json, struct, sys
import numpy as np

COMP_SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def unquant(raw, acc):
    arr = np.array(raw['arr'], dtype=np.float64).reshape(-1, raw['n'])
    if raw.get('normalized'):
        mx = {5120: 127.0, 5122: 32767.0, 5121: 255.0, 5123: 65535.0}[raw['ct']]
        arr = arr / mx
        if raw['ct'] in (5120, 5122):
            arr = np.clip(arr, -1.0, 1.0)
    elif 'min' in acc and 'max' in acc and acc['componentType'] != 5126:
        mn = np.array(acc['min'], dtype=np.float64)
        mxv = np.array(acc['max'], dtype=np.float64)
        mx = {5121: 255.0, 5123: 65535.0, 5125: 4294967295.0,
              5120: 127.0, 5122: 32767.0}.get(raw['ct'], 1.0)
        arr = mn + (arr / mx) * (mxv - mn)
    return arr


def cluster_once(pos, nor, uv, tris, cell):
    keys = np.floor(pos / cell).astype(np.int64)
    # pack triple into one int64 via hashing on unique rows
    _, inv = np.unique(keys, axis=0, return_inverse=True)
    k = int(inv.max()) + 1
    cnt = np.bincount(inv).astype(np.float64)
    cpos = np.zeros((k, 3)); cpos2 = np.zeros((k, 3))
    np.add.at(cpos, inv, pos); cpos /= cnt[:, None]
    cnor = np.zeros((k, 3)); np.add.at(cnor, inv, nor)
    ln = np.linalg.norm(cnor, axis=1, keepdims=True); ln[ln == 0] = 1
    cnor /= ln
    cuv = np.zeros((k, 2)); np.add.at(cuv, inv, uv); cuv /= cnt[:, None]
    nt = inv[tris]
    keep = (nt[:, 0] != nt[:, 1]) & (nt[:, 1] != nt[:, 2]) & (nt[:, 2] != nt[:, 0])
    nt = nt[keep]
    # drop zero-area
    if len(nt):
        cr = np.cross(cpos[nt[:, 1]] - cpos[nt[:, 0]], cpos[nt[:, 2]] - cpos[nt[:, 0]])
        area = np.linalg.norm(cr, axis=1)
        nt = nt[area > 1e-12]
    return cpos, cnor, cuv, nt


def decimate_prim(pos, nor, uv, tris, target):
    if len(tris) <= target:
        return pos, nor, uv, tris
    diag = float(np.linalg.norm(pos.max(axis=0) - pos.min(axis=0))) or 1.0
    lo, hi = diag / 4000.0, diag / 8.0
    best = None
    for _ in range(18):
        mid = (lo + hi) / 2
        out = cluster_once(pos, nor, uv, tris, mid)
        n = len(out[3])
        if n > target:
            lo = mid
        else:
            hi = mid
            best = out
            if n >= target * 0.85:
                break
    if best is None:
        best = cluster_once(pos, nor, uv, tris, hi)
    return best


def main():
    src_path, prims_path, dst_path, target_s = sys.argv[1:5]
    target = int(target_s)
    decoded = json.load(open(prims_path))['prims']
    data = open(src_path, 'rb').read()
    ln = int.from_bytes(data[12:16], 'little')
    j = json.loads(data[20:20 + ln])
    boff = 20 + ln
    blen = int.from_bytes(data[boff:boff + 4], 'little')
    bin_data = data[boff + 8: boff + 8 + blen]

    new_bin = bytearray()
    nj = dict(j)
    nj['bufferViews'] = []
    nj['accessors'] = []
    nj['buffers'] = [{'byteLength': 0}]

    def append_bytes(raw):
        while len(new_bin) % 4:
            new_bin.append(0)
        o = len(new_bin)
        new_bin.extend(raw)
        while len(new_bin) % 4:
            new_bin.append(0)
        return o

    def add_acc(arr_f32, atype):
        buf = arr_f32.astype('<f4').tobytes()
        o = append_bytes(buf)
        nj['bufferViews'].append({'buffer': 0, 'byteOffset': o, 'byteLength': len(buf)})
        acc = {'bufferView': len(nj['bufferViews']) - 1,
               'componentType': 5126, 'count': int(arr_f32.shape[0]), 'type': atype}
        if atype == 'VEC3':
            # glTF spec requires min/max on POSITION accessors (three warns otherwise)
            acc['min'] = [round(float(v), 6) for v in arr_f32.min(axis=0)]
            acc['max'] = [round(float(v), 6) for v in arr_f32.max(axis=0)]
        nj['accessors'].append(acc)
        return len(nj['accessors']) - 1

    images_map = {}
    for i, im in enumerate(j.get('images', [])):
        if 'bufferView' in im:
            bv = j['bufferViews'][im['bufferView']]
            o = bv.get('byteOffset', 0)
            raw = bin_data[o:o + bv['byteLength']]
            no = append_bytes(raw)
            nj['bufferViews'].append({'buffer': 0, 'byteOffset': no, 'byteLength': len(raw)})
            nim = dict(im); nim['bufferView'] = len(nj['bufferViews']) - 1
            images_map[i] = nim

    total_tris = sum(len(d['indices']) // 3 if d['indices'] else 0 for d in decoded)
    cursor = 0
    for mesh in nj.get('meshes', []):
        for prim in mesh['primitives']:
            dec = decoded[cursor]; cursor += 1
            attrs = prim['attributes']
            pos = unquant(dec['attributes']['POSITION'], j['accessors'][attrs['POSITION']])
            nor = unquant(dec['attributes']['NORMAL'], j['accessors'][attrs['NORMAL']]) \
                if 'NORMAL' in dec['attributes'] else np.zeros_like(pos)
            uv = unquant(dec['attributes']['TEXCOORD_0'], j['accessors'][attrs['TEXCOORD_0']]) \
                if 'TEXCOORD_0' in dec['attributes'] else np.zeros((len(pos), 2))
            idx = np.array(dec['indices'], dtype=np.int64) if dec['indices'] is not None \
                else np.arange(len(pos), dtype=np.int64)
            tris = idx.reshape(-1, 3)
            ptarget = max(60, int(target * len(tris) / max(1, total_tris)))
            p2, n2, u2, t2 = decimate_prim(pos, nor, uv, tris, ptarget)
            ia = add_acc(p2, 'VEC3'); in_ = add_acc(n2, 'VEC3'); iu = add_acc(u2, 'VEC2')
            prim['attributes'] = {'POSITION': ia, 'NORMAL': in_, 'TEXCOORD_0': iu}
            flat = t2.reshape(-1).astype('<u4')
            o = append_bytes(flat.tobytes())
            nj['bufferViews'].append({'buffer': 0, 'byteOffset': o, 'byteLength': len(flat) * 4})
            nj['accessors'].append({'bufferView': len(nj['bufferViews']) - 1,
                                    'componentType': 5125, 'count': int(len(flat)), 'type': 'SCALAR'})
            prim['indices'] = len(nj['accessors']) - 1
            prim.pop('mode', None)
            prim.pop('extensions', None)

    if images_map:
        nj['images'] = [images_map[i] for i in sorted(images_map)]
    nj['buffers'][0]['byteLength'] = len(new_bin)
    drop = {'EXT_meshopt_compression', 'KHR_mesh_quantization'}
    nj['extensionsUsed'] = [e for e in nj.get('extensionsUsed', []) if e not in drop]
    if 'extensionsRequired' in nj:
        nj['extensionsRequired'] = [e for e in nj['extensionsRequired'] if e not in drop]
    js = json.dumps(nj, separators=(',', ':')).encode()
    while len(js) % 4:
        js += b' '
    total = 12 + 8 + len(js) + 8 + len(new_bin)
    out = bytearray()
    out += b'glTF' + struct.pack('<II', 2, total)
    out += struct.pack('<I4s', len(js), b'JSON') + js
    out += struct.pack('<I4s', len(new_bin), b'BIN\x00') + bytes(new_bin)
    open(dst_path, 'wb').write(out)
    print(f'{dst_path}: {len(out)} bytes (was {len(data)}) cursor={cursor}/{len(decoded)}')


if __name__ == '__main__':
    main()
