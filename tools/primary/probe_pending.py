#!/usr/bin/env python3
"""Probe the pending dated primaries in one command (stdlib only).

Checks, against primary sources:
  - DOS CPI latest period (target: 2026-11, due 23 Dec 2026)
  - LTA COE latest exercise date (target: 23/12/2026)
  - CAAS Air Traffic Movements dataset coverage (target: Nov 2026 row)
  - NEA fortnightly advisory (target: second-fortnight Dec 2026)

Prints JSON with per-source evidence snippets. Exit 0 always (report
tool); use the JSON fields to decide whether a wiring slice is due.
Run again on/after each due date instead of repeating manual searches.
"""
import json
import re
import urllib.request

UA = {'User-Agent': 'Mozilla/5.0'}


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'ignore')


def strip(html):
    html = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', html, flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))


def probe_dos_cpi():
    text = strip(fetch('https://www.singstat.gov.sg/find-data/explore-data-themes/'
                       'economy-prices/consumer-price-index/latest-news-data'))
    m = re.search(r'Consumer Price Index\s+2024 as Base Year\s+([A-Z][a-z]{2}-\d{2})\s+'
                  r'([\d.]+)\s+([\d.]+)', text)
    latest = m.group(1) if m else None
    return {'latest_period': latest, 'pending': latest != 'Nov-26',
            'evidence': m.group(0)[:120] if m else 'pattern not found'}


def probe_coe():
    text = strip(fetch('https://onemotoring.lta.gov.sg/content/onemotoring/home/'
                       'buying/coe-open-bidding.html'))
    m = re.search(r'Open Bidding Exercise has ended on\s+(\d{2}/\d{2}/\d{4})', text)
    latest = m.group(1) if m else None
    qp = re.search(r'Category Quota QP\(\$\)\s+A\s+[A-Z\- ]+?(\d+)\s+(\d+)\s+B', text)
    return {'latest_exercise': latest, 'pending': latest != '23/12/2026',
            'evidence': (m.group(0) + (f' | Cat A quota/QP: {qp.group(1)}/{qp.group(2)}' if qp else ''))
                          if m else 'pattern not found'}


def probe_caas():
    text = strip(fetch('https://data.gov.sg/datasets/'
                       'd_744e62bfb1c524508bce0a64a2488243/view'))
    m = re.search(r'Data from Jan 2015 to\s+([A-Z][a-z]{2} \d{4})', text)
    n = re.search(r'Next update expected\s+([A-Z][a-z]+ \d{4})', text)
    latest = m.group(1) if m else None
    return {'data_through': latest, 'nextexpected_period': n.group(1) if n else None,
            'pending': latest != 'Nov 2026',
            'evidence': (m.group(0) + ' | ' + n.group(0)) if m and n else 'pattern not found'}


def probe_nea():
    text = strip(fetch('https://www.nea.gov.sg/media/news-and-advisory'))
    titles = re.findall(r'([A-Z][A-Za-z ]{10,90}Fortnight of December 2026)', text)
    seen = []
    for t in titles:
        if t not in seen:
            seen.append(t)
    second = any('second' in t.lower() or 'Second' in t for t in seen)
    return {'dec_fortnight_advisories': seen, 'pending': not second,
            'evidence': '; '.join(seen)[:200]}


def main():
    out = {}
    for name, fn in [('dos_cpi', probe_dos_cpi), ('lta_coe', probe_coe),
                     ('caas_changi', probe_caas), ('nea_fortnight', probe_nea)]:
        try:
            out[name] = fn()
        except Exception as e:
            out[name] = {'status': 'error', 'error': str(e)[:200]}
    out['all_pending'] = all(v.get('pending', True) for v in out.values())
    print(json.dumps(out, indent=2))


if __name__ == '__main__':
    main()
