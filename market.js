// Each quote keeps its own clock. Fetching a cached quote must never renew it.
const MIN = 60_000;
const HOUR = 60 * MIN;
const CACHE_KEY = 'stablepass:market';
const FX_SOURCE = 'ExchangeRate-API';
const ECB_SOURCE = 'Frankfurter · ECB';
const HISTORY = '수집 기록';
const COINS = {
  usdc: ['USDCUSD', 'USDCZUSD'], usdt: ['USDTZUSD', 'USDTUSD'],
  eth: ['XETHZUSD', 'ETHUSD'], sol: ['SOLUSD']
};
const DOMESTIC = { upbitUsdc: 'KRW-USDC', upbitUsdt: 'KRW-USDT' };
const NETWORKS = {
  baseGas: 'base', arbGas: 'arbitrum-one', ethGas: 'ethereum', solPriority: 'solana'
};
const FIELDS = {
  fx: ['usd_krw', 'fx_asof'],
  usdc: ['usdc_usd', 'kraken_fetched_at'], usdt: ['usdt_usd', 'kraken_fetched_at'],
  eth: ['eth_usd', 'kraken_fetched_at'], sol: ['sol_usd', 'kraken_fetched_at'],
  upbitUsdc: ['upbit_usdc_krw', 'upbit_usdc_asof'],
  upbitUsdt: ['upbit_usdt_krw', 'upbit_usdt_asof']
};
const KEYS = [...Object.keys(FIELDS), ...Object.keys(NETWORKS)];

function sources(key) {
  if (key === 'fx') return [FX_SOURCE, ECB_SOURCE];
  if (key in COINS) return ['Kraken'];
  if (key in DOMESTIC) return ['Upbit'];
  return ['PublicNode'];
}

// Broad unit checks catch decimal shifts and malformed endpoints. Keep depegs visible.
function validValue(key, n) {
  if (!Number.isFinite(n)) return false;
  if (key === 'solPriority') return n >= 0 && n <= Number.MAX_SAFE_INTEGER;
  if (key === 'fx') return n >= 100 && n <= 10_000;
  if (key === 'usdc' || key === 'usdt') return n >= 0.000001 && n <= 10;
  if (key in DOMESTIC) return n > 0 && n <= 100_000;
  return n > 0 && n <= 1_000_000;
}

export function usable(key, quote, now = Date.now()) {
  if (!KEYS.includes(key) || !quote || !validValue(key, quote.value)) return false;
  const { status, source, asOf } = quote;
  if (status === 'history') {
    if (!(key in FIELDS) || source !== HISTORY) return false;
  } else if (!['fresh', 'cache'].includes(status) || !sources(key).includes(source)) {
    return false;
  }
  const ttl = key === 'fx' ? 72 * HOUR
    : key in NETWORKS ? 10 * MIN
    : status === 'history' ? 2 * HOUR : 30 * MIN;
  return Number.isSafeInteger(asOf) && asOf > 0 && asOf <= now + 5 * MIN && now - asOf <= ttl;
}

async function request(url, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const options = { signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' };
    if (body) Object.assign(options, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const response = await fetch(url, options);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fresh(value, source, asOf) {
  return { value, source, asOf, status: 'fresh' };
}

async function loadFx(quotes) {
  const data = await request('https://open.er-api.com/v6/latest/USD');
  if (data?.result === 'success' && data.base_code === 'USD' && Number.isSafeInteger(data.time_last_update_unix)) {
    const fx = fresh(data.rates?.KRW, FX_SOURCE, data.time_last_update_unix * 1000);
    if (usable('fx', fx)) {
      quotes.fx = fx;
      return;
    }
  }
  const ecb = await request('https://api.frankfurter.dev/v2/providers/ecb/rate/usd/krw');
  if (ecb?.base !== 'USD' || ecb.quote !== 'KRW' || !/^\d{4}-\d{2}-\d{2}$/.test(ecb.date)) return;
  // This source supplies a reference date, not a publication time.
  const asOf = Date.parse(ecb.date + 'T00:00:00Z');
  if (Number.isFinite(asOf) && new Date(asOf).toISOString().startsWith(ecb.date)) {
    quotes.fx = fresh(ecb.rate, ECB_SOURCE, asOf);
  }
}

async function loadKraken(quotes) {
  const data = await request('https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD');
  if (!data?.result || !Array.isArray(data.error) || data.error.length) return;
  // Ticker and the RPC calls report no trade time. Use query time.
  const asOf = Date.now();
  for (const [key, aliases] of Object.entries(COINS)) {
    const pair = aliases.find(name => data.result[name]);
    const close = data.result[pair]?.c;
    if (!pair || !Array.isArray(close) || typeof close[0] !== 'string' || !/^\d+(\.\d+)?$/.test(close[0])) continue;
    quotes[key] = fresh(Number(close[0]), 'Kraken', asOf);
  }
}

// Origin-bearing quotation requests have a separate 10-second limit.
// Retain the last attempt across reloads without altering the trade clock.
const UPBIT_ATTEMPT = 'stablepass:upbitAttempt'
export function upbitDelay(now=Date.now()) {
  let previous
  try { previous=Number(localStorage.getItem(UPBIT_ATTEMPT)) } catch {}
  const elapsed=now-previous
  return elapsed>=0 && elapsed<11000 ? 11000-elapsed : 0
}
async function loadUpbit(quotes) {
  if (upbitDelay()>0 || globalThis.navigator?.onLine===false) return
  try { localStorage.setItem(UPBIT_ATTEMPT,String(Date.now())) } catch {}
  const rows = await request('https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC');
  if (!Array.isArray(rows)) return;
  for (const [key, market] of Object.entries(DOMESTIC)) {
    const row = rows.find(r => r?.market === market);
    if (row) quotes[key] = fresh(row.trade_price, 'Upbit', row.trade_timestamp);
  }
}

async function loadNetwork(quotes, key) {
  const solana = key === 'solPriority';
  const response = await request('https://' + NETWORKS[key] + '-rpc.publicnode.com', {
    jsonrpc: '2.0', id: 1,
    method: solana ? 'getRecentPrioritizationFees' : 'eth_gasPrice',
    params: solana ? [['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v']] : []
  });
  if (response?.jsonrpc !== '2.0' || response.id !== 1 || response.error) return;
  const result = response.result;
  if (solana) {
    // Median priority fee, micro-lamports per CU. Zero is a legitimate sample.
    if (!Array.isArray(result) || !result.length) return;
    const fees = result.map(row => row?.prioritizationFee);
    if (!fees.every(n => Number.isSafeInteger(n) && n >= 0)) return;
    fees.sort((a, b) => a - b);
    const mid = Math.floor(fees.length / 2);
    const median = fees.length % 2 ? fees[mid] : (fees[mid - 1] + fees[mid]) / 2;
    quotes[key] = fresh(median, 'PublicNode', Date.now());
  } else if (typeof result === 'string' && /^0x[0-9a-f]+$/i.test(result)) {
    quotes[key] = fresh(Number(result) / 1e9, 'PublicNode', Date.now()); // Gwei
  }
}

function cached() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
}

function fromHistory(rows, key, now) {
  const [field, timeField] = FIELDS[key];
  let newest;
  for (const point of rows) {
    if (!point || typeof point !== 'object') continue;
    // Legacy snapshots only record collection time. Never replace an explicit null clock.
    const stamp = timeField in point ? point[timeField] : point.ts;
    if (typeof stamp !== 'string' || !stamp.endsWith('Z')) continue;
    const asOf = Date.parse(stamp);
    const captured = Date.parse(point.ts);
    if (!Number.isFinite(captured) || captured > now + 5 * MIN || asOf > captured + 5 * MIN) continue;
    const quote = { value: point[field], source: HISTORY, asOf, status: 'history' };
    if (usable(key, quote, now) && (!newest || asOf > newest.asOf)) newest = quote;
  }
  return newest;
}

export async function loadMarket(historyRequest) {
  const direct = {};
  await Promise.allSettled([
    loadFx(direct), loadKraken(direct), loadUpbit(direct),
    ...Object.keys(NETWORKS).map(key => loadNetwork(direct, key))
  ]);
  const stored = cached();
  const needHistory = Object.keys(FIELDS).some(key => !usable(key, direct[key]) &&
    !(stored[key]?.status === 'cache' && usable(key, stored[key])));
  // Reuse the chart's in-flight request when available.
  const history = needHistory ? await (historyRequest || request('./data/history.json')) : null;
  const rows = Array.isArray(history?.points) ? history.points.slice(-720) : [];
  const quotes = {}, next = {}, now = Date.now();
  for (const key of KEYS) {
    const prior = stored[key];
    let quote = direct[key];
    if (!usable(key, quote, now)) {
      quote = prior?.status === 'cache' && usable(key, prior, now)
        ? { value: prior.value, source: prior.source, asOf: prior.asOf, status: 'cache' }
        : key in FIELDS ? fromHistory(rows, key, now) : null;
    }
    if (quote && quote.status !== 'history') next[key] = { ...quote, status: 'cache' };
    quotes[key] = quote || { value: null, source: sources(key)[0], asOf: null, status: 'unavailable' };
  }
  // Keep one bounded record. A failed request must not persist a simulated price.
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)); } catch { /* Storage can be disabled. */ }
  return quotes;
}
