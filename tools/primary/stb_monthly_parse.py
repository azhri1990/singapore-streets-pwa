#!/usr/bin/env python3
"""Parse STB's monthly Visitor Arrivals xlsx primary file (stdlib only).

Usage:
  python3 stb_monthly_parse.py --file MONTHLY_VA_YYYYMMDD.xlsx
  python3 stb_monthly_parse.py --url https://.../MONTHLY_VA_YYYYMMDD.xlsx

Prints JSON: latest month present, 2026 monthly totals, year-to-latest
sum, latest-month arrivals by mode of arrival, and latest-month top
residence markets. Sheet lookup is by sheet NAME via workbook rels,
so column/sheet-order changes in future STB files do not break it.
"""
import argparse
import io
import json
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict
from datetime import date, timedelta

M = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
EXCEL_EPOCH = date(1899, 12, 30)


def serial_to_ym(serial):
    d = EXCEL_EPOCH + timedelta(days=int(float(serial)))
    return f"{d.year:04d}-{d.month:02d}"


def load_sheets(z):
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    mp = {r.get('Id'): r.get('Target') for r in rels}
    wb = ET.fromstring(z.read('xl/workbook.xml'))
    sheets = {}
    for s in wb.iter(f'{M}sheet'):
        tgt = mp[s.get(f'{R}id')]
        sheets[s.get('name')] = 'xl/' + tgt if not tgt.startswith('/') else tgt[1:]
    return sheets


def shared_strings(z):
    if 'xl/sharedStrings.xml' not in z.namelist():
        return []
    root = ET.fromstring(z.read('xl/sharedStrings.xml'))
    return [''.join(t.text or '' for t in si.iter(f'{M}t'))
            for si in root.findall(f'{M}si')]


def parse_sheet(z, path, ss):
    import re
    root = ET.fromstring(z.read(path))
    rows = []
    for r in root.iter(f'{M}row'):
        cells = {}
        for c in r.findall(f'{M}c'):
            m = re.match(r'([A-Z]+)', c.get('r') or '')
            t = c.get('t')
            v = c.find(f'{M}v')
            isn = c.find(f'{M}is')
            if t == 's' and v is not None:
                val = ss[int(v.text)]
            elif isn is not None:
                val = ''.join(x.text or '' for x in isn.iter(f'{M}t'))
            elif v is not None:
                val = v.text
            else:
                val = ''
            if m:
                cells[m.group(1)] = val
        if cells:
            rows.append(cells)
    return rows


def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file')
    ap.add_argument('--url')
    a = ap.parse_args()
    if a.url:
        raw = urllib.request.urlopen(a.url, timeout=120).read()
        z = zipfile.ZipFile(io.BytesIO(raw))
    elif a.file:
        z = zipfile.ZipFile(a.file)
    else:
        ap.error('--file or --url required')

    sheets = load_sheets(z)
    ss = shared_strings(z)

    by_month = parse_sheet(z, sheets['by Month'], ss)
    months = []
    for r in by_month:
        if r.get('B', '').isdigit() and r.get('C', '').startswith('20'):
            months.append({
                'ym': serial_to_ym(r['B']),
                'arrivals': int(num(r.get('D'))),
                'overnight': int(num(r.get('E'))),
                'avg_length_of_stay': round(num(r.get('F')), 2),
            })
    months.sort(key=lambda x: x['ym'])
    latest = months[-1]['ym']

    mode_rows = parse_sheet(z, sheets['by Mode of Arrival'], ss)
    by_mode = defaultdict(float)
    for r in mode_rows:
        if r.get('B', '').isdigit() and serial_to_ym(r['B']) == latest:
            by_mode[r.get('H', '?')] += num(r.get('I'))

    res_rows = parse_sheet(z, sheets['by Place of Residence & Month'], ss)
    latest_res = [r for r in res_rows
                  if r.get('C') == latest[:4] and r.get('F') and num(r.get('F')) > 0
                  and r.get('B', '').isdigit() and serial_to_ym(r['B']) == latest]
    top = sorted(latest_res, key=lambda r: -num(r.get('F')))[:10]

    out = {
        'latest_month': latest,
        'months_2026': [m for m in months if m['ym'].startswith('2026')],
        'ytd_2026_arrivals': sum(m['arrivals'] for m in months if m['ym'].startswith('2026')),
        'latest_by_mode': {k: int(v) for k, v in sorted(by_mode.items())},
        'latest_top_markets': [
            {'market': r.get('D'), 'arrivals': int(num(r.get('F'))),
             'overnight': int(num(r.get('G'))),
             'avg_length_of_stay': round(num(r.get('H')), 2)}
            for r in top
        ],
    }
    print(json.dumps(out, indent=2))


if __name__ == '__main__':
    main()
