import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMarket, usable, upbitDelay } from '../market.js';

const start = Date.parse('2026-12-26T08:00:00Z');
const trade = (symbol, age) => ({
  market: 'KRW-' + symbol, trade_price: 1354, trade_timestamp: start - age * 60000
});
const book = (symbol, changes = {}, timestamp = start + 10500) => ({
  market: 'KRW-' + symbol, timestamp,
  orderbook_units: [{ bid_price: 1351, ask_price: 1352, bid_size: 200, ask_size: 310, ...changes }]
});

function setup(t, books, denied = false) {
  let now = start;
  const calls = [], storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => storage.get(k) ?? null,
    setItem(k, v) {
      if (denied) throw Error('storage disabled');
      storage.set(k, v);
    }
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  t.mock.method(Date, 'now', () => now);
  t.mock.method(globalThis, 'fetch', async url => {
    if (!url.startsWith('https://api.upbit.com/')) return { ok: false };
    const { pathname, searchParams } = new URL(url);
    calls.push({ pathname, searchParams });
    const rows = pathname === '/v1/orderbook' ? books : [trade('USDT', 1), trade('USDC', 32)];
    return { ok: true, json: async () => rows };
  });
  return { calls, setTime: offset => { now = start + offset; } };
}

test('one stale market triggers a later book request within the shared Origin limit', async t => {
  const env = setup(t, [book('USDC'), book('USDT')]);
  const first = await loadMarket();
  assert.equal(first.upbitUsdc.status, 'unavailable');
  assert.equal(first.upbitUsdt.kind, 'trade');
  env.setTime(10000);
  assert.equal(upbitDelay(), 1000);
  await loadMarket();
  assert.equal(env.calls.length, 1);
  env.setTime(11000);
  const { upbitUsdc: q } = await loadMarket();
  assert.deepEqual(env.calls.map(x => x.pathname), ['/v1/ticker', '/v1/orderbook']);
  assert.equal(env.calls[1].searchParams.get('count'), '1');
  assert.equal(env.calls[1].searchParams.get('markets'), 'KRW-USDT,KRW-USDC');
  assert.deepEqual(q, {
    status: 'fresh', source: 'Upbit', asOf: start + 10500,
    value: 1351, ask: 1352, bidSize: 200, kind: 'bid'
  });
  env.setTime(14000);
  const { upbitUsdc: cached } = await loadMarket();
  assert.deepEqual(cached, { ...q, status: 'cache' });
  assert.equal(usable('upbitUsdc', cached, q.asOf + 120001), false);
  env.setTime(140000);
  const expired = await loadMarket();
  assert.equal(env.calls.at(-1).pathname, '/v1/ticker');
  assert.equal(expired.upbitUsdc.status, 'unavailable');
});

test('invalid order books never displace a valid cached trade or become a live quote', async t => {
  const env = setup(t, [book('USDC', { bid_size: 0 }), book('USDT', { ask_price: 1349 })]);
  const first = await loadMarket();
  env.setTime(11000);
  const q = await loadMarket();
  assert.equal(q.upbitUsdc.status, 'unavailable');
  assert.deepEqual(q.upbitUsdt, { ...first.upbitUsdt, status: 'cache' });
  const bid = { source: 'Upbit', status: 'fresh', kind: 'bid', asOf: start, value: 1349, bidSize: 10, ask: 1350 };
  for (const patch of [
    { ask: 1349 }, { ask: null }, { bidSize: Infinity }, { asOf: start + 18000 }, { kind: 'ask' },
    { source: '수집 기록', status: 'history' }, { asOf: start - 120000 }, { value: '1349' }
  ]) assert.equal(usable('upbitUsdc', { ...bid, ...patch }), false);
});

test('quotation cooldown and retry still work in a tab with storage writes disabled', async t => {
  const env = setup(t, [book('USDC')], true);
  await loadMarket();
  env.setTime(1000);
  await loadMarket();
  assert.equal(env.calls.length, 1);
  assert.equal(upbitDelay(), 10000);
  env.setTime(11000);
  const q = await loadMarket();
  assert.equal(q.upbitUsdc.kind, 'bid');
  assert.equal(q.upbitUsdt.status, 'unavailable');
});
