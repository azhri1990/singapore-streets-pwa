#!/usr/bin/env python3
"""Batch vertex-cluster decimation of heavy vehicle GLBs (v4.358 ART).

Targets: traffic LOD2 -> 4000 tris, hero LOD0 -> 20000 tris (<25k budget).
Pipeline per file: decode_glb_prims.mjs (meshopt) -> cluster_glb.py ->
glb-smoke.mjs (three GLTFLoader parse + world bbox) -> replace only if
smoke passes and world bbox matches original within 2%.
Originals backed up to /data/data/com.termux/files/usr/tmp/opencode/glb-backup-v4358/.
Usage: python3 tools/batch_decimate.py [only-name ...]
"""
import json, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, 'public', 'models')
TMP = '/data/data/com.termux/files/usr/tmp/opencode'
BACKUP = os.path.join(TMP, 'glb-backup-v4358')
os.makedirs(BACKUP, exist_ok=True)

LOD2_4K = ['ice-cream-truck-lod2', 'pickup-truck-lod2', 'tow-truck-lod2',
           'monster-truck-lod2', 'rally-car-lod2', 'vintage-truck-lod2',
           'mint-kei-truck-lod2', 'mint-semi-trailer-lod2', 'mint-minivan-lod2',
           'mint-pedicab-lod2', 'cozy-convertible-lod2', 'tuk-tuk-lod2',
           'family-minivan-lod2']
LOD0_20K = ['city-taxi-lod0', 'hatchback-lod0', 'suv-lod0', 'delivery-van-lod0',
            'city-bus-lod0', 'yellow-taxi-lod0', 'kei-van-lod0', 'estate-car-lod0']
# v4.359 ART slice 2: remaining vehicle LOD2s found at 5.0k-7.4k tris.
LOD2_SLICE2 = ['farm-tractor-lod2', 'cruiser-motorcycle-lod2', 'armoured-scrap-truck-lod2',
               'electric-gt-lod2', 'fuel-truck-lod2', 'sport-motorcycle-lod2',
               'fire-engine-lod2', 'garbage-truck-lod2', 'ambulance-lod2',
               'delivery-scooter-lod2', 'quad-bike-lod2', 'motor-scooter-lod2',
               'dirt-bike-lod2']

# v4.361 ART: mid tier from decimated LOD0s (files do not exist yet;
# cluster output at 10000 tris, smoke+bbox gated, then installed).
LOD1_NEW = ['city-taxi-lod1', 'hatchback-lod1', 'suv-lod1', 'delivery-van-lod1',
            'city-bus-lod1', 'yellow-taxi-lod1', 'kei-van-lod1', 'estate-car-lod1']

TARGETS = {**{n: 4000 for n in LOD2_4K}, **{n: 4000 for n in LOD2_SLICE2},
           **{n: 20000 for n in LOD0_20K}, **{n: 10000 for n in LOD1_NEW}}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, cwd=ROOT)
    return r.returncode, (r.stdout + r.stderr).strip()


def tri_count(path):
    d = open(path, 'rb').read()
    ln = int.from_bytes(d[12:16], 'little')
    j = json.loads(d[20:20 + ln])
    if j.get('skins') or any('targets' in p for m in j.get('meshes', []) for p in m['primitives']):
        return None, j
    t = 0
    for m in j.get('meshes', []):
        for pr in m['primitives']:
            if 'indices' in pr:
                t += j['accessors'][pr['indices']]['count'] // 3
            else:
                t += j['accessors'][pr['attributes']['POSITION']]['count'] // 3
    return t, j


def smoke(path):
    rc, out = run(['node', 'tools/glb-smoke.mjs', path])
    return rc == 0 and out.startswith('OK'), out


def bbox_ok(a, b):
    # a/b are smoke outputs "OK ... boxMin=x,y,z boxMax=x,y,z"
    import re
    def parse(s):
        mn = [float(v) for v in re.search(r'boxMin=([-\d.,]+)', s).group(1).split(',')]
        mx = [float(v) for v in re.search(r'boxMax=([-\d.,]+)', s).group(1).split(',')]
        return mn, mx
    (amn, amx), (bmn, bmx) = parse(a), parse(b)
    return all(abs(x - y) <= 0.05 + 0.02 * abs(x) for x, y in zip(amn + amx, bmn + bmx))


def main():
    only = sys.argv[1:]
    names = only or list(TARGETS)
    results = []
    for name in names:
        target = TARGETS[name]
        src = os.path.join(MODELS, name + '.glb')
        dst = os.path.join(TMP, name + '-dec.glb')
        prims = os.path.join(TMP, name + '-prims.json')
        orig_tris, _ = tri_count(src)
        if orig_tris is None:
            results.append(f'SKIP(skinned) {name}')
            continue
        ok_src, out_src = smoke(src)
        rc, out = run(['node', 'tools/decode_glb_prims.mjs', src, prims])
        if rc != 0:
            results.append(f'FAIL(decode) {name}: {out[-200:]}')
            continue
        rc, out = run(['python3', 'tools/cluster_glb.py', src, prims, dst, str(target)])
        if rc != 0:
            results.append(f'FAIL(cluster) {name}: {out[-200:]}')
            continue
        new_tris, _ = tri_count(dst)
        ok_new, out_new = smoke(dst)
        if not ok_new:
            results.append(f'FAIL(smoke) {name}: {out_new[-200:]}')
            continue
        if not ok_src:
            # Never replace unverified: source must parse so bbox can gate.
            results.append(f'FAIL(smoke-src) {name}: {out_src[-200:]}')
            continue
        if not bbox_ok(out_src, out_new):
            results.append(f'FAIL(bbox) {name}: src={out_src} new={out_new}')
            continue
        shutil.copy2(src, os.path.join(BACKUP, name + '.glb'))
        shutil.copy2(dst, src)
        results.append(f'OK {name}: {orig_tris} -> {new_tris} tris ({os.path.getsize(src)} B)')
        print(results[-1], flush=True)
    print('\n'.join(results))


if __name__ == '__main__':
    main()
