#!/usr/bin/env python3
"""Sync data/benchmarks.json into the EMBEDDED_BENCH block of app.js.

Usage: python3 scripts/sync_bench.py
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
bench = json.loads((ROOT / 'data' / 'benchmarks.json').read_text(encoding='utf-8'))
app = ROOT / 'app.js'
src = app.read_text(encoding='utf-8')
pattern = re.compile(r'/\*__BENCH_START__\*/.*?/\*__BENCH_END__\*/', re.S)
block = '/*__BENCH_START__*/' + json.dumps(bench, ensure_ascii=False, indent=2) + '/*__BENCH_END__*/'
if not pattern.search(src):
    raise SystemExit('BENCH markers not found in app.js')
app.write_text(pattern.sub(lambda _: block, src, count=1), encoding='utf-8')
print('embedded benchmark synced:', len(block), 'chars')
