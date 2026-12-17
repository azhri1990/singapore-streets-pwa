#!/usr/bin/env python3
"""CDN pack manifest generator — Singapore Streets Phase 6, Gate 1.

Design contract (STORE-CDN-PLAN.md):
- Split A (core, ships in APK): *-lod0.glb + *-lod1.glb + textures/skies.
- Split B (CDN on-demand): every *-lod2.glb (vehicles, props, buildings,
  signs — the whole low-LOD payload, 254 files at v4.361), sharded
  greedily in sorted-name order into packs of <= PACK_MAX bytes.
- Determinism: sorted names, content-derived pack ids (SHA-256 of the
  sorted "name:sha256\n" lines of the pack's members), byte-stable JSON
  (indent=2, sorted keys, trailing newline). Re-running on an unchanged
  tree must produce byte-identical output.
- The manifest itself is not signed here; the app bundle pins the
  manifest's SHA-256 (printed to stdout with the manifest write).

Usage:
  python3 tools/cdn_pack_manifest.py [--models public/models]
                                     [--out public/models-cdn]
                                     [--version 4.361] [--pack-max-bytes N]

Writes <out>/manifest.json. Test mode: `--check-models <dir>` classifies
a synthetic tree and prints only; used by the unit suite via temp dirs
plus the real tree determinism assertions.
"""

import argparse
import hashlib
import json
import os
import sys

PACK_MAX_DEFAULT = 10 * 1024 * 1024  # ~10 MiB per fleet pack (plan target)


def tier_of(name):
    if '-lod0' in name:
        return 'lod0'
    if '-lod1' in name:
        return 'lod1'
    if '-lod2' in name:
        return 'lod2'
    return 'core'


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def pack_id(members):
    """Stable id: SHA-256 over sorted 'name:sha256\\n' member lines."""
    lines = ''.join(f"{m['name']}:{m['sha256']}\n"
                    for m in sorted(members, key=lambda m: m['name']))
    return 'fleet-' + hashlib.sha256(lines.encode()).hexdigest()[:16]


def build_manifest(models_dir, version, pack_max):
    entries = []
    for name in sorted(os.listdir(models_dir)):
        path = os.path.join(models_dir, name)
        if not os.path.isfile(path):
            continue
        if name == 'manifest.json':
            # Never index our own output when generating in-place into the
            # models dir (the deployment manifest lives next to the packs so
            # a single static host can serve both).
            continue
        entries.append({
            'name': name,
            'tier': tier_of(name),
            'bytes': os.path.getsize(path),
            'sha256': sha256_file(path),
        })

    core = [e for e in entries if e['tier'] != 'lod2']
    fleet_src = [e for e in entries if e['tier'] == 'lod2']  # sorted-name order

    packs = []
    current = []
    current_bytes = 0
    for e in fleet_src:
        # A single oversized file gets its own pack (never dropped).
        if current and current_bytes + e['bytes'] > pack_max:
            packs.append(current)
            current, current_bytes = [], 0
        current.append(e)
        current_bytes += e['bytes']
    if current:
        packs.append(current)

    pack_objs = []
    for i, members in enumerate(packs, 1):
        pack_objs.append({
            'id': pack_id(members),
            'index': i,
            'bytes': sum(m['bytes'] for m in members),
            'sha256': [
                {'name': m['name'], 'sha256': m['sha256'], 'bytes': m['bytes']}
                for m in members
            ],
        })
    # pack_seq orders the *current* enumeration; it is derived from pack ids
    # so a re-shard that keeps membership yields the same order.
    order = [p['id'] for p in sorted(pack_objs, key=lambda p: p['id'])]
    for p in pack_objs:
        p['seq'] = order.index(p['id'])

    manifest = {
        'format': 1,
        'version': version,
        'pack_max_bytes': pack_max,
        'core': {
            'bytes': sum(e['bytes'] for e in core),
            'files': [
                {'name': e['name'], 'tier': e['tier'],
                 'sha256': e['sha256'], 'bytes': e['bytes']}
                for e in core
            ],
        },
        'fleet_packs': pack_objs,
        'totals': {
            'files': len(entries),
            'core_files': len(core),
            'fleet_files': len(fleet_src),
            'fleet_packs': len(pack_objs),
            'core_bytes': sum(e['bytes'] for e in core),
            'fleet_bytes': sum(e['bytes'] for e in fleet_src),
            'total_bytes': sum(e['bytes'] for e in entries),
        },
    }
    return manifest


def manifest_bytes(manifest):
    return (json.dumps(manifest, indent=2, sort_keys=True) + '\n').encode()


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--models', default='public/models')
    ap.add_argument('--out', default='public/models-cdn')
    ap.add_argument('--version', default=None,
                    help='app version label (default: from public/version.json)')
    ap.add_argument('--pack-max-bytes', type=int, default=PACK_MAX_DEFAULT)
    ap.add_argument('--check-models', default=None,
                    help='classify an arbitrary dir and print summary only')
    args = ap.parse_args(argv)

    models_dir = args.check_models or args.models
    version = args.version
    if version is None:
        try:
            with open('public/version.json') as f:
                version = json.load(f).get('version', 'unknown')
        except Exception:
            version = 'unknown'

    manifest = build_manifest(models_dir, version, args.pack_max_bytes)
    data = manifest_bytes(manifest)

    if args.check_models:
        t = manifest['totals']
        print(f"files={t['files']} core={t['core_files']} "
              f"fleet={t['fleet_files']} packs={t['fleet_packs']} "
              f"core_bytes={t['core_bytes']} fleet_bytes={t['fleet_bytes']}")
        return 0

    os.makedirs(args.out, exist_ok=True)
    out_path = os.path.join(args.out, 'manifest.json')
    with open(out_path, 'wb') as f:
        f.write(data)
    digest = hashlib.sha256(data).hexdigest()
    t = manifest['totals']
    print(f"manifest={out_path}")
    print(f"manifest_sha256={digest}")
    print(f"files={t['files']} core_files={t['core_files']} "
          f"fleet_files={t['fleet_files']} fleet_packs={t['fleet_packs']}")
    print(f"core_bytes={t['core_bytes']} fleet_bytes={t['fleet_bytes']} "
          f"total_bytes={t['total_bytes']}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
