#!/usr/bin/env python3
"""Probe the pending dated primaries in one command (stdlib only).

Checks, against primary sources:
  - DOS CPI latest period (target: 2026-11, due 23 Dec 2026)
  - LTA COE latest exercise date (target: 23/12/2026)
  - CAAS Air Traffic Movements dataset coverage (target: Nov 2026 row)
  - NEA fortnightly advisory (target: second-fortnight Dec 2026)

Prints JSON with per-source evidence snippets and exit 0 always (report
tool), and writes the machine-readable fixture consumed by
tests/live-data.test.js:

    tests/fixtures/live/probe.json

The fixture is written atomically (tmp file in the same directory +
os.replace). Pass --no-fixture to print the report without touching it.

Run again on/after each due date instead of repeating manual searches.
"""
import json
import os
import re
import sys
import tempfile
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path

UA = {'User-Agent': 'Mozilla/5.0'}
MONTHS = {m: i for i, m in enumerate(
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], start=1)}
REPO_ROOT = Path(__file__).resolve().parents[2]
FIXTURE_PATH = REPO_ROOT / 'tests' / 'fixtures' / 'live' / 'probe.json'
GENERATED_AT = datetime.now().astimezone().isoformat(timespec='seconds')


def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'ignore')


def strip(html):
    html = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', html, flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))


def iso_month(period):
    """'Oct-26' -> '2026-10' (None when unparseable); locale independent."""
    try:
        mon, year = period.split('-')
        return f'20{year}-{MONTHS[mon]:02d}'
    except (AttributeError, KeyError, ValueError):
        return None


def iso_month_name(text):
    """'Sep 2026' -> '2026-09' (None when unparseable); locale independent."""
    try:
        mon, year = text.split()
        return f'{year}-{MONTHS[mon]:02d}'
    except (AttributeError, KeyError, ValueError):
        return None


def iso_date(text):
    """'09/12/2026' -> '2026-12-09' (None when unparseable)."""
    try:
        return datetime.strptime(text, '%d/%m/%Y').strftime('%Y-%m-%d')
    except (TypeError, ValueError):
        return None


def probe_dos_cpi():
    text = strip(fetch('https://www.singstat.gov.sg/find-data/explore-data-themes/'
                       'economy-prices/consumer-price-index/latest-news-data'))
    m = re.search(r'Consumer Price Index\s+2024 as Base Year\s+([A-Z][a-z]{2}-\d{2})\s+'
                  r'([\d.]+)\s+([\d.]+)', text)
    latest = m.group(1) if m else None
    return {'latest_period': latest, 'latest_period_iso': iso_month(latest),
            'yoy': float(m.group(3)) if m else None,
            'pending': latest != 'Nov-26',
            'evidence': m.group(0)[:120] if m else 'pattern not found'}


COE_DATASET = 'd_69b3380ad7e51aff3a7dcc84eba52b8a'  # data.gov.sg: COE Bidding Results / Prices


def probe_coe():
    # Official open-data API instead of scraping OneMotoring: the COE page is
    # client-rendered for non-Singapore IPs, so the GitHub nightly saw the
    # site shell and no evidence (2026-12-18 failed run).
    params = urllib.parse.urlencode({
        'resource_id': COE_DATASET,
        'limit': '1',
        'sort': '_id desc',
        'filters': '{"vehicle_class":"Category A"}',
    })
    data = json.loads(fetch('https://data.gov.sg/api/action/datastore_search?' + params))
    records = data.get('result', {}).get('records') or []
    if not records:
        return {'status': 'unparsed', 'evidence': 'no Category A record'}
    rec = records[0]
    month = rec.get('month') or ''
    return {'latest_month': month, 'bidding_no': rec.get('bidding_no'),
            'cat_a_quota': int(rec.get('quota') or 0),
            'cat_a_qp': int(rec.get('premium') or 0),
            # Informational only: the strict gate compares the fixture value
            # against src/data/reference.js.
            'pending': month < '2027-01',
            'evidence': 'data.gov.sg COE %s exercise %s: Cat A quota %s QP %s' % (
                month, rec.get('bidding_no'), rec.get('quota'), rec.get('premium'))}


def probe_caas():
    text = strip(fetch('https://data.gov.sg/datasets/'
                       'd_744e62bfb1c524508bce0a64a2488243/view'))
    m = re.search(r'Data from Jan 2015 to\s+([A-Z][a-z]{2} \d{4})', text)
    n = re.search(r'Next update expected\s+([A-Z][a-z]+ \d{4})', text)
    latest = m.group(1) if m else None
    return {'data_through': latest,
            'data_through_iso': iso_month_name(latest),
            'nextexpected_period': n.group(1) if n else None,
            'pending': latest != 'Nov 2026',
            'evidence': (m.group(0) + ' | ' + n.group(0)) if m and n else 'pattern not found'}


def probe_nea():
    text = strip(fetch('https://www.nea.gov.sg/media/news-and-advisory'))
    titles = re.findall(r'([A-Z][A-Za-z ]{10,90}Fortnight of December 2026)', text)
    seen = []
    for t in titles:
        if t not in seen:
            seen.append(t)
    second = any('second' in t.lower() for t in seen)
    return {'dec_fortnight_advisories': seen, 'pending': not second,
            'evidence': '; '.join(seen)[:200]}


def build_fixture(report):
    """Shape the fixture consumed by tests/live-data.test.js.

    Contract: generatedAt, source, pending[], errors[] (keys whose probe
    could not reach the primary) and evidence[] entries with key,
    liveValue, unit, asOf (ISO data period) and ref.
    """
    evidence = []
    pending = []

    cpi = report.get('dos_cpi', {})
    if cpi.get('latest_period_iso') and cpi.get('yoy') is not None:
        evidence.append({'key': 'dos.cpi', 'liveValue': cpi['yoy'], 'unit': '% y/y',
                         'asOf': cpi['latest_period_iso'],
                         'ref': 'DOS CPI latest news & data (singstat.gov.sg)'})
    if cpi.get('pending', True):
        pending.append('dos.cpi')

    coe = report.get('lta_coe', {})
    if coe.get('latest_month') and coe.get('cat_a_qp') is not None:
        evidence.append({'key': 'lta.coe', 'liveValue': coe['cat_a_qp'], 'unit': 'SGD',
                         'asOf': coe['latest_month'],
                         'ref': 'LTA COE via data.gov.sg COE Bidding Results / Prices'})
    if coe.get('pending', True):
        pending.append('lta.coe')

    caas = report.get('caas_changi', {})
    if caas.get('data_through_iso'):
        evidence.append({'key': 'caas.changi', 'liveValue': caas['data_through_iso'],
                         'unit': 'dataset coverage', 'asOf': caas['data_through_iso'],
                         'ref': 'CAAS Air Traffic Movements (data.gov.sg)'})
    if caas.get('pending', True):
        pending.append('caas.changi')

    nea = report.get('nea_fortnight', {})
    seen = nea.get('dec_fortnight_advisories') or []
    if seen:
        evidence.append({'key': 'nea.fortnight', 'liveValue': len(seen),
                         'unit': 'December fortnight advisories', 'asOf': '2026-12',
                         'ref': 'NEA media news & advisory'})
    if nea.get('pending', True):
        pending.append('nea.fortnight')

    return {'generatedAt': GENERATED_AT, 'source': 'tools/primary/probe_pending.py',
            'pending': pending,
            'errors': [key for key, name in [('dos.cpi', 'dos_cpi'), ('lta.coe', 'lta_coe'),
                     ('caas.changi', 'caas_changi'), ('nea.fortnight', 'nea_fortnight')]
                     if report.get(name, {}).get('status') == 'error'],
            'evidence': evidence}


def write_fixture(fixture):
    FIXTURE_PATH.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=FIXTURE_PATH.parent, prefix='.probe-', suffix='.json')
    try:
        fh = os.fdopen(fd, 'w', encoding='utf-8')
        fd = -1  # ownership moved to fh
        with fh:
            json.dump(fixture, fh, indent=2)
            fh.write('\n')
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, 0o644)  # mkstemp is 0600; the fixture is a normal repo file
        os.replace(tmp, FIXTURE_PATH)
        dir_fd = os.open(FIXTURE_PATH.parent, os.O_RDONLY)  # make the rename durable
        try:
            os.fsync(dir_fd)
        finally:
            os.close(dir_fd)
    finally:
        if fd != -1:
            os.close(fd)
        if os.path.exists(tmp):
            os.unlink(tmp)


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

    if '--no-fixture' in sys.argv[1:]:
        print('\n(fixture not written: --no-fixture)', file=sys.stderr)
        return
    fixture = build_fixture(out)
    write_fixture(fixture)
    print(f'\nfixture written: {FIXTURE_PATH.relative_to(REPO_ROOT)} '
          f'({len(fixture["evidence"])} evidence, {len(fixture["pending"])} pending)', file=sys.stderr)


if __name__ == '__main__':
    main()
