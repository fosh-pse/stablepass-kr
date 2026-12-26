import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMarket, usable, upbitDelay } from '../market.js';

const NOW = Date.parse('2026-12-26T07:20:00Z');
const MIN = 60_000;
const iso = minutes => new Date(NOW - minutes * MIN).toISOString();
const rpc = result => ({ jsonrpc: '2.0', id: 1, result });
const fx = {
  base_code: 'USD', result: 'success', rates: { KRW: 1335.5 },
  time_last_update_unix: (NOW - 420 * MIN) / 1000
};
const kraken = {
  error: [], result: {
    USDCUSD: { c: ['0.9998'] }, USDTZUSD: { c: ['0.9991'] },
    XETHZUSD: { c: ['1650.6'] }, SOLUSD: { c: ['65.8'] }
  }
};
const usdc = { market: 'KRW-USDC', trade_timestamp: NOW - 12 * MIN, trade_price: 1352 };
const usdt = { market: 'KRW-USDT', trade_timestamp: NOW - MIN, trade_price: 1350 };
const healthy = {
  'open.er-api.com': fx, 'api.kraken.com': kraken, 'api.upbit.com': [usdt, usdc],
  'base-rpc.publicnode.com': rpc('0x5b8d80'),
  'ethereum-rpc.publicnode.com': rpc('0x3b9aca00'),
  'arbitrum-one-rpc.publicnode.com': rpc('0x1312d00'),
  'solana-rpc.publicnode.com': rpc([0, 0, 0, 150].map(prioritizationFee => ({ prioritizationFee })))
};

function setup(t, responses = {}) {
  let now = NOW; const stored = new Map();
  const calls = [];
  t.mock.method(Date, 'now', () => now);
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const memory = {
    getItem: key => stored.get(key)??null, setItem: (key, value) => { stored.set(key,value); }
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: memory });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const host = url.startsWith('./') ? url : new URL(url).hostname;
    calls.push({ host, options });
    const payload = responses[host];
    if (typeof payload === 'function') return payload(options);
    if (!payload) throw new Error('network down');
    return { ok: true, json: async () => payload };
  });
  return {
    calls, memory, advance: minutes => { now += minutes * MIN; },
    respond: next => { responses = next; }
  };
}

test('reads independent trade clocks, Kraken aliases and gas units, with no redundant history request', async t => {
  const { calls } = setup(t, healthy);
  const q = await loadMarket();
  assert.equal(calls.length, 7);
  assert.equal(Object.keys(q).length, 11);
  for (const [key, quote] of Object.entries(q)) {
    assert.equal(quote.status, 'fresh', key);
    assert.equal(usable(key, quote), true);
  }
  assert.equal(q.fx.asOf, fx.time_last_update_unix * 1000);
  assert.equal(q.usdt.value, 0.9991);
  assert.equal(q.eth.value, 1650.6);
  assert.equal(q.upbitUsdc.asOf, usdc.trade_timestamp);
  assert.equal(q.upbitUsdt.asOf, usdt.trade_timestamp);
  assert.equal(q.ethGas.value, 1);
  assert.equal(q.baseGas.value, 0.006);
  assert.equal(q.solPriority.value, 0);
  assert.equal(calls.filter(c => c.options.method === 'POST').length, 4);
  assert.ok(calls.every(c => c.options.credentials === 'omit' && c.options.referrerPolicy === 'no-referrer'));
});

test('missing and malformed prices do not replace working pairs or chains', async t => {
  setup(t, {
    ...healthy,
    'api.kraken.com': { error: [], result: {
      USDCUSD: { c: ['0.880'] }, USDTUSD: { c: ['Infinity'] }, SOLUSD: { c: ['1.2usd'] }
    } },
    'api.upbit.com': [usdt, { ...usdc, trade_timestamp: NOW + 6 * MIN }],
    'base-rpc.publicnode.com': rpc('0x10zz'),
    'solana-rpc.publicnode.com': rpc([{ prioritizationFee: 7 }, { prioritizationFee: 10 }])
  });
  const q = await loadMarket();
  for (const key of ['upbitUsdc', 'eth', 'sol', 'usdt', 'baseGas']) {
    assert.equal(q[key].status, 'unavailable', key);
    assert.equal(q[key].value, null);
    assert.equal(q[key].asOf, null);
  }
  assert.equal(q.usdc.value, 0.88);
  assert.equal(q.upbitUsdt.value, 1350);
  assert.equal(q.solPriority.value, 8.5);
  assert.equal(q.ethGas.value, 1);
});

test('expired FX switches to ECB, never labels a missing response as a fresh rate', async t => {
  const fallback = { base: 'USD', quote: 'KRW', date: '2026-12-24', rate: 1322 };
  setup(t, {
    'open.er-api.com': { ...fx, time_last_update_unix: (NOW - 73 * 60 * MIN) / 1000 },
    'api.frankfurter.dev': fallback
  });
  const { fx: rate } = await loadMarket();
  assert.match(rate.source, /ECB/);
  assert.equal(rate.value, fallback.rate);
  assert.equal(rate.asOf, Date.parse(fallback.date + 'T00:00:00Z'));
});

test('bounded cache survives offline without extending any original timestamp', async t => {
  const env = setup(t, healthy);
  const live = await loadMarket();
  env.respond({});
  env.advance(11);
  const q = await loadMarket();
  assert.equal(q.usdc.status, 'cache');
  assert.equal(q.usdc.asOf, live.usdc.asOf);
  assert.equal(q.baseGas.status, 'unavailable');
  assert.equal(q.upbitUsdc.status, 'cache');
  env.advance(8);
  assert.equal(usable('upbitUsdc', q.upbitUsdc), false);
  const later = await loadMarket();
  assert.equal(later.upbitUsdc.status, 'unavailable');
  assert.equal(later.upbitUsdt.status, 'cache');
  env.advance(72 * 60);
  assert.ok(Object.values(await loadMarket()).every(quote => quote.status === 'unavailable'));
});

test('chart and market fallback share one history snapshot', async t => {
  const { calls } = setup(t);
  const snapshot = Promise.resolve({ points: [{
    ts: iso(14), upbit_usdt_krw: 1340, upbit_usdt_asof: iso(20), usdt_usd: 1
  }] });
  const q = await loadMarket(snapshot);
  assert.ok(!calls.some(call => call.host.endsWith('history.json')));
  assert.equal(q.upbitUsdt.status, 'history');
  assert.equal(q.upbitUsdt.asOf, NOW - 20 * MIN);
  assert.equal(q.usdt.status, 'history');
});

test('partial history uses each last good source clock and refuses null, stale or future times', async t => {
  const env = setup(t, {
    './data/history.json': { points: [
      { ts: iso(60), usd_krw: 1310, fx_asof: iso(75 * 60), upbit_usdc_krw: 1330, upbit_usdc_asof: iso(61) },
      { ts: iso(20), upbit_usdc_krw: 1350, upbit_usdc_asof: null, usdc_usd: 1, kraken_fetched_at: iso(25) },
      { ts: iso(121), usdt_usd: 0.9999 },
      { ts: iso(-10), usdc_usd: 1.2 },
      { ts: iso(65), usdc_usd: 0.98 }
    ] }
  });
  const q = await loadMarket();
  assert.equal(q.upbitUsdc.status, 'history');
  assert.equal(q.upbitUsdc.value, 1330);
  assert.equal(q.upbitUsdc.asOf, NOW - 61 * MIN);
  assert.equal(q.usdc.value, 1);
  assert.equal(q.fx.status, 'unavailable');
  assert.equal(q.usdt.status, 'unavailable');
  env.respond({});
  assert.equal((await loadMarket()).usdc.status, 'unavailable');
});

test('invalid cache, HTTP errors, malformed JSON and denied storage do not invent data', async t => {
  const env = setup(t, {
    'api.upbit.com': () => ({ ok: false, json: async () => [usdc] }),
    'api.kraken.com': () => ({ ok: true, json: async () => { throw new Error('invalid JSON'); } }),
    'solana-rpc.publicnode.com': rpc([{ prioritizationFee: null }])
  });
  env.memory.getItem = () => JSON.stringify({
    usdc: { source: 'untrusted', status: 'cache', asOf: NOW, value: 1 },
    usdt: { source: 'Kraken', status: 'cache', asOf: NOW, value: -1 }
  });
  env.memory.setItem = () => { throw new Error('quota exceeded'); };
  assert.ok(Object.values(await loadMarket()).every(q => q.status === 'unavailable'));
  env.memory.getItem = () => { throw new Error('not allowed'); };
  env.respond(healthy);
  assert.equal((await loadMarket()).usdc.status, 'fresh');
});

test('a hung endpoint is aborted without failing other sources', async t => {
  const original = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', fn => original(fn, 1));
  let aborted = false;
  setup(t, {
    ...healthy, 'api.upbit.com': ({ signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(new Error('timeout')); });
    })
  });
  const q = await loadMarket();
  assert.equal(aborted, true);
  assert.equal(q.upbitUsdt.status, 'unavailable');
  assert.equal(q.eth.status, 'fresh');
});

test('quick reloads do not spend the next browser quotation slot',async t=>{
  const env=setup(t,healthy)
  const first=await loadMarket()
  env.advance(0.1)
  assert.equal(upbitDelay(),5000)
  const repeat=await loadMarket()
  assert.equal(repeat.upbitUsdt.status,'cache')
  assert.equal(first.upbitUsdt.asOf,repeat.upbitUsdt.asOf)
  assert.equal(env.calls.filter(c=>c.host==='api.upbit.com').length,1)
  env.advance(0.1)
  assert.equal(upbitDelay(),0)
  assert.equal((await loadMarket()).upbitUsdt.status,'fresh')
  assert.equal(env.calls.filter(c=>c.host==='api.upbit.com').length,2)
})
