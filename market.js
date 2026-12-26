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

// Keep TARGET closing dates aligned with scripts/collect_history.py.
// https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html
const movingClosures = new Set(['2026-04-03','2026-04-06','2027-03-26','2027-03-29','2028-04-14','2028-04-17'])
function targetOpen(ms) {
  const d=new Date(ms), iso=d.toISOString().slice(0,10)
  return d.getUTCDay()!==0 && d.getUTCDay()!==6 && !movingClosures.has(iso)
    && !['01-01','05-01','12-25','12-26'].includes(iso.slice(5))
}
function ecbWindow(asOf,now) {
  const day=24*HOUR
  if(!Number.isSafeInteger(asOf)||asOf<=0||asOf%day!==0||asOf>now||now-asOf>6*day||!targetOpen(asOf))return false
  let next=asOf+day
  while(!targetOpen(next))next+=day
  return now<next+17*HOUR
}
export function referenceOnly(quote,now=Date.now()) {
  return (quote?.source===ECB_SOURCE || quote?.provider==='ECB via Frankfurter') && now-quote.asOf>72*HOUR
}

export function usable(key, quote, now = Date.now()) {
  if (!KEYS.includes(key) || !quote || !validValue(key, quote.value)) return false;
  const { status, source, asOf, kind } = quote;
  if (status === 'history') {
    if (!(key in FIELDS) || source !== HISTORY) return false;
  } else if (!['fresh', 'cache'].includes(status) || !sources(key).includes(source)) {
    return false;
  }
  if(key==='fx' && (source===ECB_SOURCE || status==='history' && quote.provider==='ECB via Frankfurter')){
    return ecbWindow(asOf,now)
  }
  if (kind === 'bid') {
    // A sell estimate uses only the best bid. Reject crossed or empty books,
    // including malformed entries read from a previous browser session.
    return key in DOMESTIC && source === 'Upbit' && validValue(key, quote.ask)
      && quote.ask > quote.value && Number.isFinite(quote.bidSize) && quote.bidSize > 0
      && Number.isSafeInteger(asOf) && asOf > 0 && asOf <= now + 5000 && now - asOf <= 2 * MIN;
  }
  if (kind != null && (kind !== 'trade' || !(key in DOMESTIC))) return false;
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

// Ticker and order book share one Origin quota. Only spend the next slot
// on the book if a pair had no usable trade. No second request in this load.
const UPBIT_ATTEMPT = 'stablepass:upbitAttempt';
const UPBIT_BOOK = 'stablepass:upbitBookUntil';
const clockFallback = new WeakMap();
function clock(key, next) {
  let storage;
  try { storage = globalThis.localStorage; } catch { /* blocked by site settings */ }
  const scope = storage || globalThis;
  if (!clockFallback.has(scope)) clockFallback.set(scope, new Map());
  const ephemeral = clockFallback.get(scope);
  try {
    if (next === undefined) return ephemeral.get(key) ?? (Number(storage.getItem(key)) || 0);
    storage.setItem(key, String(next));
    ephemeral.delete(key);
  } catch {
    if (next === undefined) return ephemeral.get(key) || 0;
    ephemeral.set(key, next);
  }
}
export function upbitDelay(now = Date.now()) {
  const elapsed = now - clock(UPBIT_ATTEMPT);
  return elapsed >= 0 && elapsed < 11000 ? 11000 - elapsed : 0;
}
async function loadUpbit(quotes) {
  if (upbitDelay() > 0 || globalThis.navigator?.onLine === false) return;
  const now = Date.now();
  const until = clock(UPBIT_BOOK);
  const book = until > now && until <= now + MIN;
  clock(UPBIT_ATTEMPT, now);
  clock(UPBIT_BOOK, 0);
  const path = book ? 'orderbook?markets=KRW-USDT,KRW-USDC&count=1' : 'ticker?markets=KRW-USDT,KRW-USDC';
  const rows = await request('https://api.upbit.com/v1/' + path);
  for (const [key, market] of Object.entries(DOMESTIC)) {
    const row = Array.isArray(rows) && rows.find(r => r?.market === market);
    if (!row) continue;
    if (!book) {
      quotes[key] = { ...fresh(row.trade_price, 'Upbit', row.trade_timestamp), kind: 'trade' };
      continue;
    }
    const top = Array.isArray(row.orderbook_units) && row.orderbook_units[0];
    if (top && Number.isFinite(top.ask_size) && top.ask_size > 0) {
      quotes[key] = {
        ...fresh(top.bid_price, 'Upbit', row.timestamp),
        kind: 'bid', ask: top.ask_price, bidSize: top.bid_size
      };
    }
  }
  if (!book && Object.keys(DOMESTIC).some(key => !usable(key, quotes[key]))) {
    clock(UPBIT_BOOK, now + MIN);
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
    if (key==='fx' && point.fx_provider==='ECB via Frankfurter' && point.fx_asof) quote.provider=point.fx_provider;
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
        ? { value: prior.value, source: prior.source, asOf: prior.asOf, status: 'cache',
            ...(prior.kind === 'bid' ? { kind: 'bid', ask: prior.ask, bidSize: prior.bidSize }
              : key in DOMESTIC ? { kind: 'trade' } : {}) }
        : key in FIELDS ? fromHistory(rows, key, now) : null;
    }
    if (quote && quote.status !== 'history') next[key] = { ...quote, status: 'cache' };
    quotes[key] = quote || { value: null, source: sources(key)[0], asOf: null, status: 'unavailable' };
  }
  // Keep one bounded record. A failed request must not persist a simulated price.
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)); } catch { /* Storage can be disabled. */ }
  return quotes;
}
