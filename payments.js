// Payment and liquidation use different quantities and never compete in a ranking.
export const defaults = Object.freeze({
  amount: 100, exitCur: 'USD', coinSel: 'usdc', mode: 'pay', exitCb: 'fee',
  move: 0, conversion: 0, fxFee: 1.5, general: 2.2, travel: 0,
  saleFee: 0.05, wire: 1000, reward: 0, cap: 0
})

export const limits = {
  move: 10000, conversion: 100, fxFee: 100, general: 100, travel: 100,
  saleFee: 100, wire: 10000000, reward: 100, cap: 10000000
}

export function validInputs(s) {
  return ['usdc', 'usdt'].includes(s.coinSel) && ['USD', 'KRW'].includes(s.exitCur)
    && ['pay', 'cash'].includes(s.mode) && ['fee', 'inc'].includes(s.exitCb)
    && Number.isFinite(s.amount) && s.amount > 0 && s.amount <= 1e9
    && Object.entries(limits).every(([k, limit]) => Number.isFinite(s[k]) && s[k] >= 0 && s[k] <= limit)
}

export function required(s, route = 'stable') {
  const local = s.coinSel === 'usdt' ? 'upbitUsdt' : 'upbitUsdc'
  if (s.mode === 'cash') return [local]
  if (route !== 'stable') return s.exitCur === 'USD' ? ['fx'] : []
  return ['fx', s.coinSel, local]
}

export function estimate(s, read) {
  if (!validInputs(s)) return null
  const price = read(s.coinSel)
  const krw = read(s.coinSel === 'usdt' ? 'upbitUsdt' : 'upbitUsdc')
  const fx = read('fx')
  const gap = krw && price && fx ? (krw / price / fx - 1) * 100 : null
  if (s.mode === 'cash') {
    const gross = krw && s.amount > s.move ? (s.amount - s.move) * krw : null
    const fee = gross == null ? null : gross * s.saleFee / 100
    const net = gross == null ? null : gross - fee - s.wire
    return { gap, gross, fee, krw, fx, price, cash: net > 0 ? net : null }
  }
  const usd = s.exitCur === 'USD'
  const base = usd ? (fx ? s.amount * fx : null) : s.amount
  const charge = usd ? s.amount : fx ? s.amount / fx : null
  const rate = s.conversion + (usd ? 0 : s.fxFee)
  const units = price && charge ? charge * (1 + rate / 100) / price + s.move : null
  const stable = units && krw ? units * krw : null
  const travel = base ? base * (1 + (usd ? s.travel : 0) / 100) : null
  const general = base ? base * (1 + (usd ? s.general : 0) / 100) : null
  const potential = s.exitCb === 'inc' && base ? Math.min(base * s.reward / 100, s.cap) : null
  return { fx, krw, price, gap, base, units, charge, rate, stable, general, travel, potential }
}

export function todayKst(now = Date.now()) {
  return new Date(now + 9 * 3600000).toISOString().slice(0,10)
}

export function nextDate(date, day) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + 2, 0)
  d.setUTCDate(Math.min(day, d.getUTCDate()))
  return d.toISOString().slice(0,10)
}

export function calendarFile(id, date, remind, now = new Date()) {
  const stamp = d => d.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/, 'Z')
  const start = new Date(date + 'T09:00:00+09:00')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//StablePass//Calendar//KO',
    'BEGIN:VEVENT','UID:' + id + '-' + date + '@stablepass.local','DTSTAMP:' + stamp(now),
    'DTSTART:' + stamp(start),'DURATION:PT15M','SUMMARY:StablePass 결제 예정일 확인',
    ...(remind ? ['BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:StablePass 결제 하루 전'] : []),
    'END:VEVENT','END:VCALENDAR',''].join('\r\n')
}
