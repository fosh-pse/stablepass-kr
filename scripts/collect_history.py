#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""StableCheck KR — hourly market snapshot collector (Python standard library only).

Calls the same public endpoints the web app uses:
  - open.er-api.com  (USD/KRW market rate)
  - api.kraken.com   (USDC · USDT · ETH · SOL USD prices)
  - api.upbit.com    (KRW-USDC · KRW-USDT — kimchi premium)
  - PublicNode RPC   (eth_gasPrice on Base / Arbitrum / Ethereum, Solana priority fees)

and computes the default-scenario snapshot exactly like app.js computeAll():
  $100 payment · Upbit KRW on-ramp · gas ×1 · assumptions from data/benchmarks.json

Outputs (append-only, one row per UTC hour):
  data/history.csv   cumulative log — duplicate UTC-hour slots are skipped
  data/history.json  rolling window of the last 720 points for the web UI

No fake backfill: the series starts with the first real measurement.

Usage:
  python3 scripts/collect_history.py [--data-dir data] [--timeout 20] [--print]
"""
import argparse
import csv
import datetime as dt
import json
import statistics
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_POINTS = 720
UA = 'StableCheckKR-collector/1.0 (non-custodial public-data snapshot; https://github.com/fosh-pse/stablepass-kr)'

FX_URL = 'https://open.er-api.com/v6/latest/USD'
KRAKEN_URL = 'https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD'
UPBIT_URL = 'https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC'
RPC = {
    'base': 'https://base-rpc.publicnode.com',
    'arb': 'https://arbitrum-one-rpc.publicnode.com',
    'eth': 'https://ethereum-rpc.publicnode.com',
    'sol': 'https://solana-rpc.publicnode.com',
}
SOL_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'

# rail id -> (token, chain)
STABLE_RAILS = [('usdc-base', 'usdc', 'base'), ('usdc-sol', 'usdc', 'sol'),
                ('usdc-arb', 'usdc', 'arb'), ('usdt-eth', 'usdt', 'eth')]
RAIL_IDS = ['card', 'travel', 'usdc-base', 'usdc-sol', 'usdc-arb', 'usdt-eth']

COLUMNS = [
    'ts_utc', 'ts_kst', 'usd_krw', 'usdc_usd', 'usdt_usd',
    'upbit_usdc_krw', 'upbit_usdt_krw', 'kimchi_usdc_pct', 'kimchi_usdt_pct',
    'eth_usd', 'sol_usd', 'gas_base_gwei', 'gas_arb_gwei', 'gas_eth_gwei',
    'sol_prio_median', 'best_rail', 'best_cost_krw', 'best_pct',
    'card_cost_krw', 'travel_cost_krw', 'status',
]
NUMERIC_COLS = [c for c in COLUMNS if c not in ('ts_utc', 'ts_kst', 'best_rail', 'status')]


def http_json(url, payload=None, timeout=20):
    data = None
    headers = {'User-Agent': UA, 'Accept': 'application/json'}
    if payload is not None:
        data = json.dumps(payload).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=headers, method='POST' if data else 'GET')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8'))


def fetch_fx(timeout):
    j = http_json(FX_URL, timeout=timeout)
    if not j or j.get('result') != 'success' or 'KRW' not in (j.get('rates') or {}):
        raise ValueError('bad FX payload')
    return {'usd_krw': float(j['rates']['KRW'])}


def fetch_prices(timeout):
    j = http_json(KRAKEN_URL, timeout=timeout)
    r = (j or {}).get('result') or {}
    keys = list(r.keys())

    def pick(cands):
        up = {k.upper(): k for k in keys}
        for c in cands:
            if c in up:
                v = float(r[up[c]]['c'][0])
                if v > 0:
                    return v
        for c in cands:                      # fall back to suffix match (e.g. USDTZUSD)
            for k in keys:
                if k.upper().endswith(c):
                    v = float(r[k]['c'][0])
                    if v > 0:
                        return v
        raise ValueError('kraken pair missing: %s' % cands[0])

    return {
        'usdc_usd': pick(['USDCUSD']),
        'usdt_usd': pick(['USDTZUSD', 'USDTUSD']),
        'eth_usd': pick(['ETHUSD', 'XETHZUSD']),
        'sol_usd': pick(['SOLUSD']),
    }


def fetch_upbit(timeout):
    j = http_json(UPBIT_URL, timeout=timeout)
    if not isinstance(j, list):
        raise ValueError('bad upbit payload')
    by = {x.get('market'): x for x in j}
    if 'KRW-USDC' not in by or 'KRW-USDT' not in by:
        raise ValueError('upbit market missing')
    return {'upbit_usdc_krw': float(by['KRW-USDC']['trade_price']),
            'upbit_usdt_krw': float(by['KRW-USDT']['trade_price'])}


def fetch_gas(timeout):
    out, ok = {}, 0
    for chain in ('base', 'arb', 'eth'):
        try:
            j = http_json(RPC[chain], {'jsonrpc': '2.0', 'id': 1, 'method': 'eth_gasPrice', 'params': []}, timeout)
            gwei = int(j['result'], 16) / 1e9
            if gwei > 0:
                out['gas_%s_gwei' % chain] = gwei
                ok += 1
        except Exception as e:                                   # noqa: BLE001 — degrade per chain
            print('  ! gas %s failed: %s' % (chain, e), file=sys.stderr)
    try:
        j = http_json(RPC['sol'], {'jsonrpc': '2.0', 'id': 1, 'method': 'getRecentPrioritizationFees',
                                    'params': [[SOL_USDC_MINT]]}, timeout)
        fees = [float(x.get('prioritizationFee', 0)) for x in (j.get('result') or [])]
        fees = [f for f in fees if f >= 0]
        if fees:
            out['sol_prio_median'] = statistics.median(fees)
            ok += 1
    except Exception as e:                                       # noqa: BLE001
        print('  ! gas sol failed: %s' % e, file=sys.stderr)
    if ok == 0:
        raise ValueError('all gas RPC calls failed')
    return out


def compute_rails(snap, bench):
    """Mirror of app.js computeAll() for the default scenario (USD 100, upbit on-ramp, gas ×1)."""
    need = ('usd_krw', 'usdc_usd', 'usdt_usd', 'upbit_usdc_krw', 'upbit_usdt_krw',
            'eth_usd', 'sol_usd', 'gas_base_gwei', 'gas_arb_gwei', 'gas_eth_gwei', 'sol_prio_median')
    if any(snap.get(k) is None for k in need):
        return None
    a = bench['assumptions']
    fx, brand, svc = a['card']['fxSpreadPct'] / 100, a['card']['brandPct'] / 100, a['card']['servicePct'] / 100
    reward = a['card']['rewardPct'] / 100
    sp, ex = a['travel']['spreadPct'] / 100, a['travel']['extraPct'] / 100
    off = a['stable']['offrampPct'] / 100
    tf = a['stable']['tradeFeePct'] / 100
    evm_gas = bench['gas']['evmGasUnits']
    sol_base = bench['gas']['sol']['baseLamports']
    sol_cu = bench['gas']['sol']['cu']

    R0 = snap['usd_krw']
    V = 100.0 * R0
    D = 100.0
    totals = {}
    mult = (1 + fx) * (1 + brand + svc)
    totals['card'] = V * (mult - 1) - V * mult * reward
    totals['travel'] = V * ((1 + sp) * (1 + ex) - 1)
    for rail_id, tok, chain in STABLE_RAILS:
        p = snap['usdc_usd'] if tok == 'usdc' else snap['usdt_usd']
        u = snap['upbit_usdc_krw'] if tok == 'usdc' else snap['upbit_usdt_krw']
        N = D / p
        prem = N * u - V
        fee = N * u * tf
        if chain == 'sol':
            lamports = sol_base + snap['sol_prio_median'] * sol_cu / 1e6
            gas_usd = lamports / 1e9 * snap['sol_usd']
        else:
            gas_usd = snap['gas_%s_gwei' % chain] * 1e-9 * evm_gas * snap['eth_usd']
        totals[rail_id] = prem + fee + gas_usd * R0 + V * off
    best_rail = min(RAIL_IDS, key=lambda r: totals[r])
    return totals, best_rail, totals[best_rail], (totals[best_rail] / V * 100 if V else 0.0)


def read_csv(path):
    if not path.exists():
        return []
    with path.open('r', encoding='utf-8', newline='') as f:
        return [row for row in csv.DictReader(f) if row.get('ts_utc')]


def write_csv(path, rows):
    with path.open('w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=COLUMNS, extrasaction='ignore', lineterminator='\n')
        w.writeheader()
        for r in rows:
            w.writerow({k: ('' if r.get(k) is None else r.get(k)) for k in COLUMNS})


def row_to_point(row):
    p = {'ts': row.get('ts_utc') or ''}
    for k in NUMERIC_COLS:
        v = row.get(k)
        if v in (None, ''):
            p[k] = None
        else:
            try:
                p[k] = float(v)
            except ValueError:
                p[k] = None
    p['best_rail'] = row.get('best_rail') or None
    p['status'] = row.get('status') or ''
    return p


def main():
    ap = argparse.ArgumentParser(description='Collect one StableCheck KR market snapshot')
    ap.add_argument('--data-dir', default=str(ROOT / 'data'))
    ap.add_argument('--timeout', type=int, default=20)
    ap.add_argument('--print', action='store_true', help='print the snapshot JSON to stdout')
    args = ap.parse_args()

    data_dir = Path(args.data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    csv_path = data_dir / 'history.csv'
    json_path = data_dir / 'history.json'
    bench_path = data_dir / 'benchmarks.json'
    bench = json.loads(bench_path.read_text(encoding='utf-8'))

    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    ts_utc = now.strftime('%Y-%m-%dT%H:%M:%SZ')
    kst = now + dt.timedelta(hours=9)
    ts_kst = kst.strftime('%Y-%m-%dT%H:%M:%S+09:00')
    slot = ts_utc[:13]                                   # YYYY-MM-DDTHH (UTC hour)

    snap = {'ts_utc': ts_utc, 'ts_kst': ts_kst}
    sources_ok = []
    try:
        snap.update(fetch_fx(args.timeout)); sources_ok.append('fx')
    except Exception as e:                               # noqa: BLE001 — cannot proceed without USD/KRW
        print('FAIL fx: %s' % e, file=sys.stderr)
        return 1
    for name, fn in (('prices', fetch_prices), ('upbit', fetch_upbit), ('gas', fetch_gas)):
        try:
            snap.update(fn(args.timeout)); sources_ok.append(name)
        except Exception as e:                           # noqa: BLE001 — degrade per source
            print('  ! %s failed: %s' % (name, e), file=sys.stderr)
    status = 'ok' if len(sources_ok) == 4 else 'partial:' + ','.join(sources_ok)

    if all(snap.get(k) is not None for k in ('usdc_usd', 'usdt_usd', 'upbit_usdc_krw', 'upbit_usdt_krw')):
        kc = snap['upbit_usdc_krw'] / (snap['usdc_usd'] * snap['usd_krw']) - 1
        ku = snap['upbit_usdt_krw'] / (snap['usdt_usd'] * snap['usd_krw']) - 1
        snap['kimchi_usdc_pct'] = kc * 100
        snap['kimchi_usdt_pct'] = ku * 100

    rails = compute_rails(snap, bench)
    if rails:
        totals, best_rail, best_cost, best_pct = rails
        snap['best_rail'] = best_rail
        snap['best_cost_krw'] = round(best_cost, 2)
        snap['best_pct'] = round(best_pct, 4)
        snap['card_cost_krw'] = round(totals['card'], 2)
        snap['travel_cost_krw'] = round(totals['travel'], 2)

    row = {'ts_utc': ts_utc, 'ts_kst': ts_kst, 'status': status}
    for k in NUMERIC_COLS:
        v = snap.get(k)
        if v is None:
            row[k] = None
        elif k in ('usd_krw', 'usdc_usd', 'usdt_usd', 'eth_usd', 'sol_usd', 'upbit_usdc_krw', 'upbit_usdt_krw'):
            row[k] = round(float(v), 6)
        elif k.endswith('_gwei'):
            row[k] = round(float(v), 8)
        elif k in ('kimchi_usdc_pct', 'kimchi_usdt_pct'):
            row[k] = round(float(v), 4)
        elif k == 'sol_prio_median':
            row[k] = float(v)
        else:
            row[k] = round(float(v), 4)
    row['best_rail'] = snap.get('best_rail')

    rows = read_csv(csv_path)
    existing_slots = {r.get('ts_utc', '')[:13] for r in rows}
    appended = False
    if slot in existing_slots:
        print('slot %s already collected — skip append' % slot)
    else:
        rows.append(row)
        write_csv(csv_path, rows)
        appended = True
        print('appended %s (status=%s)' % (ts_utc, status))

    # rolling JSON window (last MAX_POINTS rows), rebuilt from the CSV log
    window = rows[-MAX_POINTS:]
    points = [row_to_point(r) for r in window]
    history = {
        'meta': {
            'name': 'StableCheck KR market history',
            'schema': 1,
            'unit': 'usd_krw = KRW per USD · kimchi_*_pct = Upbit KRW ÷ (token USD × USD/KRW) − 1 · '
                    'best_cost_krw/best_pct = effective cost in KRW and % for the default $100 / Upbit on-ramp / gas ×1 scenario',
            'scenario': {'amountUsd': 100, 'onramp': 'upbit', 'gasMult': 1},
            'cadence': 'hourly (GitHub Actions cron 15 * * * *)',
            'maxPoints': MAX_POINTS,
            'count': len(points),
            'updatedAt': ts_utc,
            'firstTs': points[0]['ts'] if points else None,
            'lastTs': points[-1]['ts'] if points else None,
            'seeded': len(points) <= 2,
        },
        'points': points,
    }
    json_path.write_text(json.dumps(history, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('history.json written: %d point(s) · latest %s' % (len(points), ts_utc))
    if args.print:
        print(json.dumps(row, ensure_ascii=False, indent=1))
    return 0


if __name__ == '__main__':
    sys.exit(main())
