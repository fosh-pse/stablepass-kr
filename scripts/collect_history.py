#!/usr/bin/env python3
"""Collect public market observations, at most once per UTC hour.

history.csv preserves the original columns for old rows. history.json exposes
only observed prices, chain fees and derived price gaps, never a winner.
Missing observations are null. No estimates, backfill or wallet data.
"""
import argparse
import csv
import datetime as dt
import http.client
import io
import json
import math
import statistics
import sys
import tempfile
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_POINTS = 720
UTC = dt.timezone.utc
KST = dt.timezone(dt.timedelta(hours=9))
FX_URL = 'https://api.frankfurter.dev/v2/providers/ecb/rate/usd/krw'
KRAKEN_URL = 'https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD'
UPBIT_URL = 'https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC'
RPC = {
    'base': 'https://base-rpc.publicnode.com',
    'arb': 'https://arbitrum-one-rpc.publicnode.com',
    'eth': 'https://ethereum-rpc.publicnode.com',
    'sol': 'https://solana-rpc.publicnode.com',
}
SOL_USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
PAIRS = {
    'usdc_usd': ('USDCUSD', 'USDCZUSD'),
    'usdt_usd': ('USDTZUSD', 'USDTUSD'),
    'eth_usd': ('XETHZUSD', 'ETHUSD'),
    'sol_usd': ('SOLUSD',),
}
PRICES = ['usd_krw', 'usdc_usd', 'usdt_usd', 'upbit_usdc_krw', 'upbit_usdt_krw']
GAPS = ['kimchi_usdc_pct', 'kimchi_usdt_pct']
FEES = ['gas_base_gwei', 'gas_arb_gwei', 'gas_eth_gwei', 'sol_prio_median']
LEGACY = ['best_rail', 'best_cost_krw', 'best_pct', 'card_cost_krw', 'travel_cost_krw']
TIMES = ['fx_asof', 'kraken_fetched_at', 'upbit_usdc_asof', 'upbit_usdt_asof']
OBSERVATIONS = PRICES + GAPS + ['eth_usd', 'sol_usd'] + FEES
OLD_COLUMNS = ['ts_utc', 'ts_kst'] + OBSERVATIONS + LEGACY + ['status']
COLUMNS = OLD_COLUMNS + TIMES + ['fx_provider']


def now():
    return dt.datetime.now(UTC).replace(microsecond=0)


def utc_text(t):
    return t.astimezone(UTC).strftime('%Y-%m-%dT%H:%M:%SZ')


def checked_time(t, reference, hours):
    if not -300 <= (reference - t).total_seconds() <= hours * 3600:
        raise ValueError('stale or future timestamp')
    return utc_text(t)


def number(value, zero_ok=False):
    if isinstance(value, bool):
        raise ValueError('boolean is not a quote')
    result = float(value)
    if not math.isfinite(result) or result < 0 or (not zero_ok and result == 0):
        raise ValueError('invalid quote')
    return result


def http_json(url, timeout, payload=None):
    headers = {'User-Agent': 'StablePass market observations', 'Accept': 'application/json'}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return json.load(response)


# TARGET closures from https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html
# Review the moving holidays together with market.js when the calendar is extended.
EASTER_CLOSURES = {'2026-04-03', '2026-04-06', '2027-03-26', '2027-03-29',
                   '2028-04-14', '2028-04-17'}


def target_open(day):
    return (day.weekday() < 5 and day.strftime('%m-%d') not in ('01-01', '05-01', '12-25', '12-26')
            and day.isoformat() not in EASTER_CLOSURES)


def ecb_reference(day, reference):
    # Date-only ECB observation. Stop at the next publication window even
    # when the request succeeded. Never renew the old reference date.
    stamp = dt.datetime.combine(day, dt.time.min, UTC)
    if not target_open(day) or stamp > reference:
        raise ValueError('invalid ECB observation date')
    following = day + dt.timedelta(days=1)
    while not target_open(following):
        following += dt.timedelta(days=1)
    if reference >= dt.datetime.combine(following, dt.time(17), UTC):
        raise ValueError('missed ECB publication')
    return checked_time(stamp, reference, 144)


def fetch_fx(timeout):
    doc = http_json(FX_URL, timeout)
    if doc['base'] != 'USD' or doc['quote'] != 'KRW':
        raise ValueError('wrong FX pair')
    day = dt.date.fromisoformat(doc['date'])
    rate = number(doc['rate'])
    if not 100 <= rate <= 10000:
        raise ValueError('invalid USD/KRW rate')
    return {'usd_krw': rate, 'fx_asof': ecb_reference(day, now()),
            'fx_provider': 'ECB via Frankfurter'}


def fetch_prices(timeout):
    doc = http_json(KRAKEN_URL, timeout)
    if not isinstance(doc, dict) or doc.get('error'):
        raise ValueError('Kraken reported an error')
    data = doc['result']
    out = {}
    for key, names in PAIRS.items():
        for name in names:
            try:
                last = data[name]['c']
                if not isinstance(last, list):
                    continue
                out[key] = number(last[0])
                break
            except (KeyError, IndexError, TypeError, ValueError, OverflowError):
                continue
    if out:
        # Ticker has no trade timestamp. Do not imply that the trade just occurred.
        out['kraken_fetched_at'] = utc_text(now())
    return out


def fetch_upbit(timeout):
    doc = http_json(UPBIT_URL, timeout)
    if not isinstance(doc, list):
        raise ValueError('expected ticker array')
    out = {}
    reference = now()
    for item in doc:
        try:
            market = item['market']
            if market not in ('KRW-USDC', 'KRW-USDT'):
                continue
            token = market[4:].lower()
            stamp = dt.datetime.fromtimestamp(number(item['trade_timestamp']) / 1000, UTC)
            stamp = checked_time(stamp, reference, 0.5)
            out[f'upbit_{token}_krw'] = number(item['trade_price'])
            out[f'upbit_{token}_asof'] = stamp
        except (KeyError, TypeError, ValueError, OverflowError, OSError):
            continue
    return out


def fetch_gas(chain, timeout):
    method, params = 'eth_gasPrice', []
    if chain == 'sol':
        method, params = 'getRecentPrioritizationFees', [[SOL_USDC_MINT]]
    doc = http_json(RPC[chain], timeout,
                    {'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params})
    if not isinstance(doc, dict) or doc.get('error') or doc.get('id') != 1 or doc.get('jsonrpc') != '2.0':
        raise ValueError('invalid RPC response')
    if chain == 'sol':
        fees = [number(row['prioritizationFee'], zero_ok=True) for row in doc['result']]
        return {'sol_prio_median': statistics.median(fees)}
    price = doc['result']
    if not isinstance(price, str) or not price.startswith('0x'):
        raise ValueError('expected hex gas price')
    return {f'gas_{chain}_gwei': number(int(price, 16)) / 1e9}


def retry(name, fetch, expected):
    """Keep the most complete response from one attempt, never mix retries."""
    best = {}
    for attempt in range(3):
        if attempt:
            time.sleep(2 ** (attempt - 1))
        try:
            result = fetch()
            if len(result) >= len(best):
                best = result
            if all(key in best for key in expected):
                return best
        except (OSError, http.client.HTTPException, ValueError, TypeError, IndexError,
                KeyError, OverflowError) as exc:
            print(f'{name} attempt {attempt + 1}: {type(exc).__name__}', file=sys.stderr)
    return best


def collect(timeout):
    requests = [
        ('fx', lambda: fetch_fx(timeout), ['usd_krw']),
        ('kraken', lambda: fetch_prices(timeout), PAIRS),
        ('upbit', lambda: fetch_upbit(timeout), PRICES[3:]),
    ]
    for chain, fee in zip(RPC, FEES):
        requests.append((chain, lambda c=chain: fetch_gas(c, timeout), [fee]))
    snapshot = {}
    with ThreadPoolExecutor(max_workers=len(requests)) as pool:
        jobs = [pool.submit(retry, *request) for request in requests]
        for job in jobs:
            snapshot.update(job.result())
    if not any(field in snapshot for field in PRICES):
        raise ValueError('no usable core prices, history left unchanged')
    for token in ('usdc', 'usdt'):
        fields = [f'upbit_{token}_krw', f'{token}_usd', 'usd_krw']
        if all(key in snapshot for key in fields):
            local, usd, fx = (snapshot[key] for key in fields)
            gap = (local / usd / fx - 1) * 100
            if math.isfinite(gap):
                snapshot[f'kimchi_{token}_pct'] = round(gap, 4)
    missing = [field for field in OBSERVATIONS if field not in snapshot]
    snapshot['status'] = 'partial' if missing else 'ok'
    if missing:
        print('Missing: ' + ', '.join(missing), file=sys.stderr)
    stamp = now()
    snapshot.update(ts_utc=utc_text(stamp), ts_kst=stamp.astimezone(KST).isoformat())
    return snapshot


def read_csv(path):
    if not path.exists():
        return []
    with path.open(encoding='utf-8', newline='') as stream:
        reader = csv.DictReader(stream, strict=True)
        if reader.fieldnames not in (OLD_COLUMNS, COLUMNS):
            raise ValueError('unrecognized history header, refusing to rewrite')
        rows = list(reader)
    previous = ''
    for row in rows:
        if None in row or None in row.values():
            raise ValueError('malformed history row')
        stamp = dt.datetime.strptime(row['ts_utc'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=UTC)
        if row['ts_utc'][:13] <= previous or stamp > now() + dt.timedelta(minutes=5):
            raise ValueError('duplicate, unordered or future history row')
        previous = row['ts_utc'][:13]
    return rows


def history(rows):
    points = []
    for row in rows[-MAX_POINTS:]:
        point = {'ts': row['ts_utc'], 'status': row['status']}
        for key in OBSERVATIONS:
            value = row.get(key)
            point[key] = None if value in ('', None) else float(value)
        for key in TIMES + ['fx_provider']:
            point[key] = row.get(key) or None
        if point['fx_provider'] == 'ECB via Frankfurter' and point['fx_asof']:
            point['fx_reference_only'] = (
                dt.datetime.fromisoformat(point['ts'].replace('Z', '+00:00')) -
                dt.datetime.fromisoformat(point['fx_asof'].replace('Z', '+00:00'))
            ) > dt.timedelta(hours=72)
        points.append(point)
    return {
        'meta': {
            'name': 'StablePass market history',
            'cadence': 'Scheduled hourly. Missing hours are not backfilled.',
            'unit': 'KRW per USD. Gap (%) = 100 × (Upbit KRW / Kraken USD / USD-KRW − 1).',
            'fx': 'Where marked, ECB reference date via Frankfurter (UTC midnight date label).',
            'maxPoints': MAX_POINTS, 'count': len(points),
            'updatedAt': points[-1]['ts'], 'firstTs': points[0]['ts'], 'lastTs': points[-1]['ts'],
        },
        'points': points,
    }


def replace_file(path, text):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(text.encode('utf-8'))
            tmp.close()
            Path(tmp.name).chmod(0o644)
            Path(tmp.name).replace(path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def update(folder, timeout):
    csv_path, json_path = folder / 'history.csv', folder / 'history.json'
    rows = read_csv(csv_path)
    slot = utc_text(now())[:13]
    if rows and rows[-1]['ts_utc'][:13] == slot:
        print(f'{slot} already sampled. No new observation.')
    else:
        row = collect(timeout)
        if rows and row['ts_utc'][:13] <= rows[-1]['ts_utc'][:13]:
            raise ValueError('clock moved backwards')
        rows.append(row)
        print(f"{row['ts_utc']} {row['status']}")
    # Generate both before replacing either. The CSV remains the source of truth.
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS, lineterminator='\n')
    writer.writeheader()
    writer.writerows(rows)
    data = json.dumps(history(rows), ensure_ascii=False, allow_nan=False, separators=(',', ':')) + '\n'
    folder.mkdir(exist_ok=True, parents=True)
    for path, text in ((csv_path, output.getvalue()), (json_path, data)):
        if not path.exists() or path.read_text(encoding='utf-8') != text:
            replace_file(path, text)
    return rows[-1]


def main():
    parser = argparse.ArgumentParser(description='Collect public market prices')
    parser.add_argument('--data-dir', type=Path, default=ROOT / 'data')
    parser.add_argument('--timeout', type=int, default=10)
    parser.add_argument('--print', action='store_true', help='print the most recent observation')
    args = parser.parse_args()
    try:
        row = update(args.data_dir, args.timeout)
    except (ValueError, OSError, csv.Error) as exc:
        sys.exit(f'Collection failed: {exc}')
    if args.print:
        print(json.dumps(row, ensure_ascii=False, allow_nan=False))


if __name__ == '__main__':
    main()
