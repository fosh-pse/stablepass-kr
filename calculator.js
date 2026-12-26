import { defaults, estimate, limits, required } from './payments.js'

const n = (x, digits = 2) => x.toLocaleString('en-US',{maximumFractionDigits:digits})
const coinIcon = coin => '<span aria-hidden="true" class="token-icon '+coin+'">'+(coin==='usdc'?'$':'₮')+'</span>'
const icon = kind => '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+({
  general:'<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M3 10h18M7 15h3"/>',
  travel:'<path d="M2 13l8-4V4a2 2 0 014 0v5l8 4v2l-8-2v5l3 3H7l3-3v-5l-8 2z"/>',
  cash:'<path d="M2 8l10-5 10 5H2zm4 4v5m6-5v5m6-5v5M3 21h18"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M4 11h16m-11 5h6"/>'
})[kind]+'</svg>'

export function calculator(s, L, read, status, time) {
  const c = estimate(s, read), cash = s.mode==='cash', coin=s.coinSel.toUpperCase()
  const usd = s.exitCur === 'USD'
  const unit = cash ? coin : s.exitCur
  const money = x => x == null ? '—' : L(n(x,0)+'원','₩'+n(x,0))
  const quantity = x => x == null ? '—' : n(x,6)+' '+coin
  const selected = cash ? 'cash':'stable'
  const value = c?.[selected]
  const keys = required(s)
  const current = status(keys)
  const label = {
    loading:L('조회 중','Loading'),live:L('시세 조회','Quotes loaded'),cache:L('저장 시세','Cached'),
    history:L('수집 기록','History'),unavailable:L('시세 미확인','No quote')
  }[current]
  const warning = !c ? L('금액과 수수료를 확인해 주세요.','Check the amount and fees.')
    : current==='loading' ? L('시세를 확인하고 있어요.','Fetching prices…') : current==='unavailable' ? L('필요한 시세를 가져오지 못했어요. 잠시 후 새로고침해 주세요.','A quote is unavailable. Try refreshing.')
    : value==null ? L('이전비와 출금 비용을 빼면 받을 수 있는 금액이 없어요.','Fees exceed the proceeds.')
    : current!=='live' ? L('이전 시세로 계산했어요. 최신 시세를 받아야 일정을 저장하고 금액 알림을 확인할 수 있어요.','Older data. Saving and budget reminders are paused.') : ''
  const button = (key, val, title) => '<button type="button" class="seg-btn '+(s[key]===val?'active':'')+'" data-pick="'+key+'" data-value="'+val+'" aria-pressed="'+(s[key]===val)+'">'+title+'</button>'
  const modes = '<div class="seg sp-modes">'+button('mode','pay',L('카드로 결제','Pay by card'))+button('mode','cash',L('원화로 받기','Cash out'))+'</div>'
  const coins = '<div class="seg small exit-seg">'+['usdc','usdt'].map(k=>button('coinSel',k,coinIcon(k)+k.toUpperCase())).join('')+'</div>'
  const controls = '<div class="sp-controls">'+coins+(cash?'':'<div class="seg small exit-seg">'+button('exitCur','USD','USD')+button('exitCur','KRW','KRW')+'</div>')+'</div>'
  const presets = (cash || usd ? [10,100,1000,5000] : [10000,50000,100000,500000]).map(x =>
    '<button type="button" data-amount="'+x+'" class="chip preset '+(s.amount===x?'active':'')+'">'+(cash?'':usd?'$':'₩')+n(x)+'</button>').join('')
  const headline = cash ? L('내 계좌에 받을 예상 금액','Estimated net proceeds') : L(coin+' 카드로 쓸 때의 원화 가치','Estimated value spent via '+coin+' card')
  const diff = c?.general != null && value != null && current==='live' ? Math.round(value)-Math.round(c.general) : null
  const sub = cash ? L(quantity(s.amount)+' 매도 전 기준 · 수수료 차감 후','After fees on '+quantity(s.amount)) :
    c?.units ? quantity(c.units)+(diff==null ? '' : diff===0 ? L(' · 일반 카드와 같아요',' · Same as credit') :
      L(' · 일반 카드보다 '+money(Math.abs(diff))+(diff<0?' 적어요':' 더 들어요'),' · '+money(Math.abs(diff))+(diff<0?' less':' more')+' vs credit')) : ''
  const lead = '<div class="sp-label">'+headline+'</div><div class="sp-total" aria-live="polite">'+money(value)+'</div>'+
    (value!=null?'<div class="sp-diff">'+sub+'</div>':'')+(warning?'<p class="sp-warning">'+warning+'</p>':'')
  const fees = cash ? L('이전 '+quantity(s.move)+' · 거래 '+s.saleFee+'% · 출금 '+money(s.wire),'Transfer '+quantity(s.move)+' · trade '+s.saleFee+'% · withdrawal '+money(s.wire)) :
    L('이전 '+quantity(s.move)+' · 전환 '+s.conversion+'%'+(usd?'':' · 환전 '+s.fxFee+'%'),'Transfer '+quantity(s.move)+' · conversion '+s.conversion+'%'+(usd?'':' · FX '+s.fxFee+'%'))
  const rows = cash ? [
    ['cash',L('매도 금액','Gross sale'),c?.gross,L('이전비 차감 후 수량 × 국내 시세','Units after transfer × local price')],
    ['general',L('거래·출금 수수료','Sale & withdrawal'),c?.fee!=null?c.fee+s.wire:null,fees]
  ] : [
    ['general',L('일반 신용카드','Credit card'),c?.general,L('해외 비용 ','Fees ')+(usd?s.general:0)+'%'],
    ['travel',L('트래블카드','Travel card'),c?.travel,L('환전 비용 ','FX ')+(usd?s.travel:0)+'%']
  ]
  const list = '<ul class="exit-rank-list">'+rows.map(([id,t,v,note])=>'<li class="exit-item"><span class="sp-method">'+icon(id)+'</span><span class="exit-body"><span class="exit-name">'+t+'</span><small class="exit-sub-txt">'+note+'</small></span><strong class="exit-val">'+money(v)+'</strong></li>').join('')+'</ul>'
  const room=c?.general && c?.stable ? c.general/c.krw-(c.units-s.move) : null
  const breakEven=room==null?'':'<div class="sp-help">'+(room>0 ?
    L('이전비가 '+quantity(room)+'이면 일반 카드와 비용이 같아져요.','Break-even transfer fee vs credit: '+quantity(room)) :
    L('이전비가 없어도 일반 카드보다 저렴하지 않아요.','No advantage over credit even with zero transfer fees.'))+'</div>'
  const conditions = cash ? '' : '<div class="sp-assume">'+L('가정','Model')+' · '+fees+'</div>'
  const stamp = '<div class="hero-top"><span class="hero-date">'+time+'</span><span class="badge '+(current==='live'?'live':'fallback')+'">'+label+'</span></div>'
  const save = '<button type="button" class="btn-hero primary" data-plan="new" '+(value==null || current!=='live'?'disabled':'')+'>'+icon('calendar')+L(cash?'정산 일정 저장':'결제 일정 저장','Save schedule')+'</button>'
  const bonus = cash || s.exitCb!=='inc' ? '' : '<p class="sp-reward">'+L('조건부 보상 예상액 ','Conditional reward ')+money(c?.potential)+L(' · 비용에서 빼지 않았어요.',' · Excluded from cost.')+'</p>'
  const result = lead+conditions+bonus+list
  const amountLabel = cash ? L('보유 수량','Units held') : L('청구 금액','Bill amount')
  const home = '<div class="hero-rec exit-hero" id="heroRec">'+stamp+modes+'<div class="sp-split"><div class="sp-left">'+
    '<div class="sp-sum"><span>'+amountLabel+'</span><button data-go="compare" data-seg="cost" data-scroll="amountCard">'+n(s.amount,6)+' '+unit+' <span aria-hidden="true">✎</span></button></div>'+
    '<div class="chips presets" id="homePresetRow">'+presets+'</div>'+controls+'</div><div class="sp-right">'+result+'</div></div>'+
    '<div class="rec-cta"><button type="button" class="btn-hero secondary" data-go="compare" data-seg="cost">'+L('금액·수수료 변경','Edit amount & fees')+'</button>'+save+'</div>'+
    '<div class="rec-foot">'+L('비수탁 모의 계산 · 실제 결제나 환전은 하지 않아요','Simulation only · no payments or exchange')+'</div></div>'
  const field = (key, name, step='any') => '<label class="sp-input"><span>'+name+'</span><input type="number" inputmode="decimal" min="0" max="'+limits[key]+'" step="'+step+'" required data-fee="'+key+'" value="'+(s[key]??'')+'"></label>'
  const inputs = field('move',L('이전 수수료','Transfer fee')+' ('+coin+')')+
    (cash ? field('saleFee',L('거래 수수료 (%)','Trading fee (%)'))+field('wire',L('원화 출금비 (원)','Withdrawal (₩)'),'1') :
    field('conversion',L('코인 전환 (%)','Conversion (%)'))+(usd?
    field('general',L('신용카드 총비용 (%)','Credit fees (%)'))+field('travel',L('트래블카드 환전 (%)','Travel FX (%)')) :
    field('fxFee',L('코인 카드 환전 (%)','Crypto card FX (%)'))))
  const settings = '<div class="sp-fields">'+inputs+'</div><p class="sp-help">'+
    L('예시 요율이에요. 이미 충전했다면 이전비는 0으로 두세요. 새로 옮긴다면 출금·네트워크 비용을 합쳐 코인 단위로 입력하세요.','Example rates. For preloaded funds, use zero transfer fee. Otherwise enter combined withdrawal and network costs in tokens.')+'</p>'+
    (cash?'':'<div class="ctl-row"><span class="ctl-label">'+L('캐시백','Cashback')+'</span><div class="seg small exit-seg">'+button('exitCb','fee',L('제외','Exclude'))+button('exitCb','inc',L('별도 계산','Estimate'))+'</div></div>'+
      (s.exitCb==='inc'?'<div class="sp-fields">'+field('reward',L('적용률 (%)','Rate (%)'))+field('cap',L('남은 보상 한도 (원)','Remaining cap (₩)'),'1')+'</div><p class="sp-help">'+L('대상 업종과 이번 달 잔여 한도를 확인한 뒤 입력하세요. 토큰 가격과 지급일에 따라 달라져요.','Check eligible categories and monthly cap. Token value can change before payout.')+'</p>':''))+
    '<button type="button" class="sp-link" data-reset-fees>'+L('예시 요율로 되돌리기','Restore example fees')+'</button>'
  const metadata = [!cash && c?.fx && '1 USD = '+n(c.fx)+' KRW',c?.price && '1 '+coin+' = $'+n(c.price,6), c?.krw && 'Upbit '+money(c.krw)].filter(Boolean).join(' · ')
  const formula = cash ? L('(수량 − 이전비) × 국내 체결가 × (1 − 거래 수수료율) − 출금비','(Units − transfer) × local price × (1 − trade rate) − withdrawal') :
    L('청구액을 달러로 환산하고 전환·환전 비용을 더해 코인 시세로 나눠요. 이전비를 더한 수량에 업비트 체결가를 곱한 값이에요. 일반·트래블카드는 기준환율과 입력한 요율을 적용해요.','USD equivalent plus fees, divided by token price, plus transfer units, valued at the Upbit trade price. Other cards use reference FX plus your fees.')
  const notes = '<div class="card trans-card"><h3>'+L('계산에 쓴 값','Calculation details')+'</h3><p class="sp-help">'+metadata+'</p><p class="sp-help">'+formula+'</p>'+breakEven+'<p class="sp-help">'+
    L('국내 시세는 최근 체결가예요. 호가 차이, 매입일 환율, 최소 출금액과 카드별 거래 제한은 반영하지 않았어요. 원화 결제는 국내 가맹점 기준이며 해외 원화결제(DCC)는 제외해요.','Trade prices are indicative. Spreads, posting FX, minimums and issuer restrictions vary. KRW means domestic spending, excluding DCC.')+'</p></div>'
  return {home,controls,modes,settings,presets,amountLabel,unit,notes,
    answer:'<div class="hero-rec sp-answer">'+stamp+result+'<div class="rec-cta">'+save+'<button class="btn-hero secondary" data-go="'+(cash?'safety':'cards')+'">'+(cash?L('전송 전 확인','Safety checks'):L('카드 조건 보기','See card terms'))+'</button></div></div>'}
}

export function resetFees(s) {
  for (const key of Object.keys(limits)) s[key] = defaults[key]
  s.exitCb = 'fee'
}
