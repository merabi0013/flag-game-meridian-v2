#!/usr/bin/env python3
"""Builds src/data/flagFacts.json. Nothing is hand-written.

The only source is the "Flag" field of the CIA World Factbook, from the
public-domain (CC0) archive https://github.com/factbook/factbook.json

Usage: python3 scripts/build-flag-facts.py path/to/factbook.json
"""
import glob, html, json, re, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
# Countries the Factbook files under another name.
CODES = {'bs': 'bf', 'cd': 'cg', 'cg': 'cf', 'gm': 'ga', 'ci': 'iv', 'fm': 'fm', 'mm': 'bm', 'va': 'vt'}


def clean(text):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', text or ''))).strip()


def norm(name):
    return re.sub(r'[^a-z]', '', unicodedata.normalize('NFD', name.lower()))


def main(factbook):
    by_name, by_code = {}, {}
    for path in glob.glob(f'{factbook}/*/*.json'):
        government = json.load(open(path)).get('Government', {})
        if 'Flag' not in government:
            continue
        by_code[Path(path).stem] = government
        for key in ('conventional short form', 'conventional long form'):
            name = clean(government.get('Country name', {}).get(key, {}).get('text'))
            if name and name != 'none':
                by_name.setdefault(norm(name.split(';')[0]), government)

    facts = {}
    for country in json.load(open(ROOT / 'src/data/countries.json')):
        cid = country['id']
        government = by_code.get(CODES[cid]) if cid in CODES else by_name.get(norm(country['name']))
        if not government:
            continue
        parts = re.split(r'\b(description|meaning|history):', clean(government['Flag'].get('text')))
        for label, body in zip(parts[1::2], parts[2::2]):
            facts.setdefault(cid, {})[label] = body.strip(' ;')

    out = ROOT / 'src/data/flagFacts.json'
    out.write_text(json.dumps(facts, ensure_ascii=False, indent=0, sort_keys=True) + '\n')
    print(len(facts), 'entries;', {k: sum(k in v for v in facts.values()) for k in ('description', 'meaning', 'history')})


main(sys.argv[1])
