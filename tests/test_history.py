"""Offline tests. The live history files are never opened by these tests."""
import contextlib
import csv
import datetime as dt
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import collect_history as h

STAMP = dt.datetime(2026, 12, 26, 8, 15, tzinfo=h.UTC)


def fixtures():
    ticker = [{'market': 'KRW-' + token, 'trade_price': value,
               'trade_timestamp': STAMP.timestamp() * 1000}
              for token, value in [('USDC', 1414), ('USDT', 1386)]]
    pairs = {pair: {'c': [price]} for pair, price in (
        ('USDCUSD', '1'), ('USDTZUSD', '1'), ('XETHZUSD', '1200'), ('SOLUSD', '70'))}
    payloads = {
        h.FX_URL: {'base': 'USD', 'quote': 'KRW', 'date': '2026-12-24', 'rate': 1400},
        h.KRAKEN_URL: {'error': [], 'result': pairs},
        h.UPBIT_URL: ticker,
    }
    for name, url in h.RPC.items():
        result = [{'prioritizationFee': 0}] if name == 'sol' else '0x3b9aca00'
        payloads[url] = {'result': result, 'jsonrpc': '2.0', 'id': 1}
    return payloads


class HistoryTests(unittest.TestCase):
    def setUp(self):
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        self.folder = Path(stack.enter_context(tempfile.TemporaryDirectory()))
        self.csv = self.folder / 'history.csv'
        self.json = self.folder / 'history.json'
        self.docs = fixtures()
        self.http = stack.enter_context(patch.object(h, 'http_json',
                                                    side_effect=lambda url, *_: self.docs[url]))
        self.clock = stack.enter_context(patch.object(h, 'now', return_value=STAMP))
        stack.enter_context(patch.object(h.time, 'sleep'))
        stack.enter_context(contextlib.redirect_stdout(io.StringIO()))
        stack.enter_context(contextlib.redirect_stderr(io.StringIO()))

    def read(self):
        return json.loads(self.json.read_text(encoding='utf-8'))

    def test_quotes_timezones_and_percent_units(self):
        h.update(self.folder, 1)
        self.assertEqual(self.http.call_count, 7)
        self.assertEqual(h.read_csv(self.csv)[0]['ts_kst'], '2026-12-26T17:15:00+09:00')
        point = self.read()['points'][0]
        self.assertEqual(point['ts'], '2026-12-26T08:15:00Z')
        self.assertEqual(point['fx_asof'], '2026-12-24T00:00:00Z')
        self.assertEqual(point['fx_provider'], 'ECB via Frankfurter')
        self.assertEqual(point['kraken_fetched_at'], point['ts'])
        self.assertEqual(point['kimchi_usdc_pct'], 1)
        self.assertEqual(point['kimchi_usdt_pct'], -1)
        self.assertEqual(point['sol_prio_median'], 0)
        self.assertEqual(point['gas_base_gwei'], 1)
        self.assertEqual(point['status'], 'ok')
        self.assertFalse(set(h.LEGACY).intersection(point))

    def test_one_stale_trade_does_not_hide_other_token(self):
        self.docs[h.UPBIT_URL][0]['trade_timestamp'] -= 31 * 60 * 1000
        h.update(self.folder, 1)
        point = self.read()['points'][0]
        self.assertEqual(point['status'], 'partial')
        for field in ('upbit_usdc_asof', 'upbit_usdc_krw', 'kimchi_usdc_pct'):
            self.assertIsNone(point[field])
        self.assertEqual(point['kimchi_usdt_pct'], -1)
        self.assertEqual(self.http.call_count, 9)

    def test_ecb_christmas_and_easter_closures_keep_date_not_receipt_time(self):
        for start, end in [('2026-12-24', '2026-12-28'), ('2027-03-25', '2027-03-30'),
                           ('2027-02-05', '2027-02-08'), ('2026-12-31', '2027-01-04')]:
            with self.subTest(day=start):
                cutoff = dt.datetime.fromisoformat(end+'T17:00:00+00:00')
                self.docs[h.FX_URL]['date'] = start
                self.clock.return_value = cutoff - dt.timedelta(seconds=1)
                self.assertEqual(h.fetch_fx(1)['fx_asof'], start+'T00:00:00Z')
                self.clock.return_value = cutoff
                with self.assertRaises(ValueError):
                    h.fetch_fx(1)

    def test_ecb_no_gap_for_39_hours_and_no_propagation_into_tuesday(self):
        first = dt.datetime(2026, 12, 27, 0, 15, tzinfo=h.UTC)
        for i in range(41):
            self.clock.return_value = first + dt.timedelta(hours=i)
            fx = h.fetch_fx(1)
            self.assertEqual(fx['usd_krw'], 1400)
            self.assertEqual(fx['fx_asof'], '2026-12-24T00:00:00Z')
        h.update(self.folder, 1)
        point = self.read()['points'][0]
        self.assertTrue(point['fx_reference_only'])
        self.assertEqual(point['fx_asof'], '2026-12-24T00:00:00Z')
        self.clock.return_value = first + dt.timedelta(hours=48)
        with self.assertRaises(ValueError):
            h.fetch_fx(1)

    def test_invalid_data_is_not_replaced_by_a_benchmark(self):
        self.docs[h.FX_URL]['date'] = '2026-12-23'
        self.docs[h.UPBIT_URL][1]['trade_timestamp'] += 6 * 60 * 1000
        self.docs[h.KRAKEN_URL]['result']['USDCUSD']['c'] = ['NaN']
        self.docs[h.RPC['sol']]['result'] = [{}]
        self.docs[h.RPC['arb']]['error'] = {'message': 'rate limited'}
        h.update(self.folder, 1)
        point = self.read()['points'][0]
        for field in ('usd_krw', 'upbit_usdt_krw', 'usdc_usd', 'sol_prio_median',
                      'gas_arb_gwei', 'kimchi_usdc_pct', 'kimchi_usdt_pct'):
            self.assertIsNone(point[field])
        self.assertEqual(point['gas_eth_gwei'], 1)
        self.assertEqual(point['status'], 'partial')

    def test_non_positive_and_non_finite_inputs(self):
        for value in (False, True, 'inf', 0, -1, float('nan')):
            with self.subTest(value=value), self.assertRaises(ValueError):
                h.number(value)

    def test_malformed_shapes_are_isolated(self):
        self.docs[h.KRAKEN_URL]['result']['USDCUSD']['c'] = '1.004'
        self.docs[h.RPC['base']] = []
        self.docs[h.UPBIT_URL] = {}
        h.update(self.folder, 1)
        point = self.read()['points'][0]
        self.assertEqual(point['status'], 'partial')
        self.assertEqual(point['usdt_usd'], 1)
        for field in ['upbit_usdc_krw', 'usdc_usd', 'gas_base_gwei']:
            self.assertIsNone(point[field])

    def test_retries_transient_failure_per_source(self):
        calls = []

        def flaky(url, *_):
            if url == h.FX_URL:
                calls.append(url)
                if len(calls) < 3:
                    raise TimeoutError('temporary')
            return self.docs[url]

        self.http.side_effect = flaky
        self.assertEqual(h.collect(1)['status'], 'ok')
        self.assertEqual(len(calls), 3)
        self.assertEqual(self.http.call_count, 9)

    def test_total_outage_leaves_files_untouched_even_if_rpc_works(self):
        h.update(self.folder, 1)
        original = self.csv.read_bytes(), self.json.read_bytes()
        self.clock.return_value += dt.timedelta(hours=1)
        for url in [h.FX_URL, h.UPBIT_URL, h.KRAKEN_URL]:
            del self.docs[url]
        with self.assertRaisesRegex(ValueError, 'no usable core prices'):
            h.update(self.folder, 1)
        self.assertEqual(original, (self.csv.read_bytes(), self.json.read_bytes()))

    def test_same_hour_skips_network_and_preserves_updated_at(self):
        h.update(self.folder, 1)
        original = self.csv.read_bytes(), self.json.read_bytes()
        self.http.reset_mock()
        self.clock.return_value += dt.timedelta(minutes=15)
        h.update(self.folder, 1)
        self.http.assert_not_called()
        self.assertEqual(original, (self.csv.read_bytes(), self.json.read_bytes()))

    def test_rolling_window_migrates_old_rows_without_backfill(self):
        with self.csv.open('w', newline='', encoding='utf-8') as stream:
            writer = csv.DictWriter(stream, fieldnames=h.OLD_COLUMNS, lineterminator='\n')
            writer.writeheader()
            for hour in range(721, 1, -1):
                writer.writerow({'ts_utc': h.utc_text(STAMP - dt.timedelta(hours=hour)),
                                 'best_rail': 'travel', 'usd_krw': 1300, 'status': 'ok'})
        h.update(self.folder, 1)
        rows = h.read_csv(self.csv)
        self.assertEqual(len(rows), 721)
        self.assertEqual(rows[0]['best_rail'], 'travel')
        self.assertEqual(rows[-1]['best_rail'], '')
        data = self.read()
        self.assertEqual(data['meta']['count'], 720)
        self.assertIsNone(data['points'][0]['fx_asof'])
        self.assertEqual(data['points'][0]['ts'], rows[1]['ts_utc'])
        self.assertEqual(data['points'][-2]['ts'], h.utc_text(STAMP - dt.timedelta(hours=2)))
        self.assertEqual(data['meta']['lastTs'], h.utc_text(STAMP))

    def test_corrupt_log_is_not_silently_truncated(self):
        self.csv.write_text('ts_utc,unknown\nno,yes\n', encoding='utf-8')
        original = self.csv.read_bytes()
        with self.assertRaises(ValueError):
            h.update(self.folder, 1)
        self.assertEqual(original, self.csv.read_bytes())
        self.assertFalse(self.json.exists())
        self.http.assert_not_called()


if __name__ == '__main__':
    unittest.main()
