#!/usr/bin/env python3
"""Sync data/cards.json into the EMBEDDED_CARDS block of app.js.

Usage: python3 scripts/sync_cards.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
cards = json.loads((ROOT / 'data' / 'cards.json').read_text(encoding='utf-8'))
app = ROOT / 'app.js'
src = app.read_text(encoding='utf-8')
pattern = re.compile(r'/\*__CARDS_START__\*/.*?/\*__CARDS_END__\*/', re.S)
block = '/*__CARDS_START__*/' + json.dumps(cards, ensure_ascii=False, indent=2) + '/*__CARDS_END__*/'
if not pattern.search(src):
    raise SystemExit('CARDS markers not found in app.js')
app.write_text(pattern.sub(lambda _: block, src, count=1), encoding='utf-8')
print('embedded cards synced:', len(block), 'chars')
