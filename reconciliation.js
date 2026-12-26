// Amounts and unit prices use millionths. Only the final KRW valuation rounds.
const scale = 1000000n
const ratio = (n, d) => (n + d / 2n) / d
const won = (amount, rate) => Number(ratio(amount * rate, scale * scale))
const units = amount => Number(amount) / Number(scale)
function parseAmount(value, asset, zero = false) {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const decimals = asset === 'KRW' ? 0 : asset === 'USD' ? 2 : 6
  const match = /^(\d{1,15})(?:\.(\d{1,6}))?$/.exec(String(value))
  if (!match || (match[2] || '').replace(/0+$/, '').length > decimals) return null
  const n = BigInt(match[1]) * scale + BigInt((match[2] || '').padEnd(6, '0'))
  if ((!zero && n === 0n) || n > (asset === 'KRW' ? 100000000000000n : 1000000000n) * scale) return null
  return n
}
const validDate = s => typeof s === 'string' && /^20\d\d-\d\d-\d\d$/.test(s)
  && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10) === s
const validMoney = n => Number.isSafeInteger(n) && n > 0 && n <= 1e14
const hasRefund = phase => phase === 'partial' || phase === 'full'
const hasCancel = phase => hasRefund(phase) || phase === 'pending'
const hasPost = phase => hasCancel(phase) || phase === 'posted'
const coinOf = p => p.s.coinSel === 'usdt' ? 'USDT' : 'USDC'
const issue = (field, reason = 'amount') => ({ok:false, field, reason})
const snapshot = p => ({day:p.date, estimate:Math.round(p.original), rate:p.unitRate})

// The saved estimate stays with this example even after a recurring plan moves on.
export function reconcile(plan, row) {
  if (!row || plan?.method !== 'stable') return issue('phase','plan')
  const {phase, authorizedOn, postedOn, canceledOn, returnedOn, postedAsset, returnAsset} = row
  const base = row.base ?? snapshot(plan)
  if (!validDate(base.day) || !validMoney(base.estimate) || !Number.isFinite(base.rate)
    || base.rate <= 0 || base.rate > 1e9) return issue('phase','plan')
  if (!validDate(authorizedOn)) return issue('authorizedOn','date')
  const result = {ok:true, phase, base}
  if (phase === 'authorized') return result
  if (phase === 'void') {
    if (!validDate(canceledOn) || canceledOn < authorizedOn) return issue('canceledOn','order')
    // A released hold does not establish that transfer costs were refunded.
    return result
  }
  if (!hasPost(phase)) return issue('phase','plan')
  if (!validDate(postedOn) || postedOn < authorizedOn) return issue('postedOn','order')
  if (![coinOf(plan),'KRW'].includes(postedAsset)) return issue('postedAsset','plan')
  const debit = parseAmount(row.debit, postedAsset)
  const fee = parseAmount(row.fee, postedAsset, true)
  const rate = postedAsset === 'KRW' ? scale : parseAmount(row.postedRate)
  if (debit == null) return issue('debit')
  if (fee == null || fee >= debit) return issue('fee','fee')
  if (!rate) return issue('postedRate')
  const posted = won(debit,rate)
  if (!validMoney(posted)) return issue('debit','range')
  const principal = debit - fee
  Object.assign(result, {posted, postedDelta:posted-base.estimate, postedFee:posted-won(principal,rate)})
  if (phase === 'posted') return result
  if (!validDate(canceledOn) || canceledOn < postedOn) return issue('canceledOn','order')
  const sale = parseAmount(plan.s.amount)
  const canceled = phase === 'full' ? sale : parseAmount(row.canceledAmount, plan.s.exitCur)
  if (!sale || !canceled || canceled > sale || (phase === 'partial' && canceled === sale))
    return issue('canceledAmount', phase === 'partial' ? 'partial' : 'cancel')
  if (phase === 'pending') return result
  if (!validDate(returnedOn) || returnedOn < canceledOn) return issue('returnedOn','order')
  if (!['USDT','USDC','KRW'].includes(returnAsset)) return issue('returnAsset','plan')
  const credited = parseAmount(row.credited, returnAsset)
  const feeBack = fee === 0n ? 0n : parseAmount(row.feeBack, postedAsset, true)
  const returnRate = returnAsset === 'KRW' ? scale : parseAmount(row.returnRate)
  if (!credited) return issue('credited')
  if (feeBack == null || feeBack > fee) return issue('feeBack','feeBack')
  if (!returnRate) return issue('returnRate')
  const repriced = postedAsset === 'KRW' ? scale : postedAsset === returnAsset
    ? returnRate : parseAmount(row.repriced)
  if (!repriced) return issue('repriced')
  const reversal = row.reversal == null || row.reversal === '' ? null : parseAmount(row.reversal,'KRW',true)
  if (reversal == null && row.reversal != null && row.reversal !== '') return issue('reversal')

  // Compare both sides at the refund date. A higher price alone is not an excess refund.
  const step = postedAsset === 'KRW' ? scale : 1n
  const canceledUnits = ratio((principal / step) * canceled, sale) * step
  const due = canceledUnits + feeBack
  const received = won(credited,returnRate)
  const expectedReturn = won(due,repriced)
  if (![received, expectedReturn].every(validMoney)) return issue('credited','range')
  if (postedAsset === returnAsset ? credited > due : received > expectedReturn) return issue('credited','over')
  if (postedAsset === returnAsset ? credited < feeBack : received < won(feeBack,repriced))
    return issue('feeBack','feeBack')
  const remainingPrincipal = won(principal-canceledUnits,rate)
  const retained = won(debit-due,rate)
  return {...result, received, net:posted-received, remainingPrincipal,
    retainedFee:retained-remainingPrincipal, retainedUnits:units(fee-feeBack),
    rateGap:posted-retained-expectedReturn, amountGap:expectedReturn-received,
    rewardReversed:reversal == null ? null : Number(reversal/scale)}
}

const number = n => n.toLocaleString('en-US',{maximumFractionDigits:6})
const money = (n,L) => L(number(n)+'원','₩'+number(n))
const delta = (n,L) => (n>0?'+':'')+money(n,L)
function label(r,L) {
  switch (r.phase) {
    case 'authorized': return L('승인 예상액 ','Estimated authorization ')+money(r.base.estimate,L)
    case 'void': return L('매입 전 승인 취소','Authorization reversed before posting')
    case 'posted': return L('매입액 ','Posted ')+money(r.posted,L)
    case 'pending': return L('환불 대기 · 매입액 ','Refund pending · posted ')+money(r.posted,L)
    default: return (r.phase==='partial'?L('부분 환불','Partial refund'):L('전액 취소','Full cancellation'))+
      L(' 후 순비용 ',' · net cost ')+money(r.net,L)
  }
}

export function reconciliationSummary(plan,L) {
  if (!plan.reconciliation) return ''
  const r = reconcile(plan,plan.reconciliation)
  return r.ok ? L('모의 계산 · ','Simulation · ')+r.base.day+' · '+label(r,L)
    : L('모의 계산의 입력값을 확인해 주세요.','Check the saved simulation.')
}

function breakdown(r,L) {
  if (r.phase==='authorized') return L('승인 금액은 매입 때 바뀔 수 있어요.','The amount may change at posting.')
  if (r.phase==='void') return L('승인 보류액이 풀린 경우예요. 이전비는 별도로 확인해 주세요.','The hold was released. Check transfer costs separately.')
  const line = (title,value) => '<div><span>'+title+'</span><b>'+value+'</b></div>'
  let html = line(L('매입액','Debit'),money(r.posted,L))+
    line(L('저장한 예상액과 차이','Compared with estimate'),delta(r.postedDelta,L))
  if (r.phase==='pending') return html+L('환불이 들어오면 다시 계산해 주세요.','Recalculate after the credit arrives.')
  if (!hasRefund(r.phase)) return html+line(L('매입액에 포함된 수수료','Fees included'),money(r.postedFee,L))
  html += line(L('돌려받은 금액','Credit'),money(r.received,L))+
    '<h3>'+L('순비용에 포함된 금액','What makes up the net cost')+'</h3>'+
    line(L('취소하지 않은 원금','Uncanceled principal'),money(r.remainingPrincipal,L))+
    line(L('남은 수수료 · 건 전체','Fees retained on the purchase'),money(r.retainedFee,L))+
    line(L('환불일 단가 차이','Rate change'),delta(r.rateGap,L))+
    line(L('환불액 부족분','Refund shortfall'),money(r.amountGap,L))+
    '<p>'+L('취소한 원금은 매입 원금에서 취소 비율만큼 계산해요. 수수료는 한 번만 반영해요.','The canceled share is proportional to posted principal. Fees are counted once.')+'</p>'
  if (r.net<0) html+='<p>'+L('환불일에 돌려받은 자산의 원화 가치가 매입액보다 커요.','The refund was worth more in KRW than the debit.')+'</p>'
  return html+line(L('회수된 보상 · 순비용 제외','Rewards reversed · excluded'),r.rewardReversed==null
    ? L('미입력','Not entered') : money(r.rewardReversed,L))
}

function guidance(r,L) {
  const messages = {
    date:L('날짜를 입력해 주세요.','Enter a date.'),
    order:L('이전 단계와 같거나 더 늦은 날짜를 입력해 주세요.','Use the same date or a later one.'),
    fee:L('수수료는 총 차감액보다 작아야 해요. 없으면 0을 입력해 주세요.','Fees must be less than the debit. Enter 0 for no fees.'),
    feeBack:L('돌려받은 수수료는 원래 수수료와 환불액을 넘을 수 없어요. 없으면 0을 입력해 주세요.','Fee returns cannot exceed fees paid or the refund. Enter 0 for none.'),
    partial:L('부분 취소액은 원래 결제액보다 작아야 해요.','A partial cancellation must be smaller than the sale.'),
    cancel:L('취소액이 원래 결제액을 넘을 수 없어요.','The cancellation cannot exceed the sale.'),
    over:L('환불액이 취소 원금과 돌려받은 수수료의 합을 넘어요. 단위와 환불일 단가를 확인해 주세요.','The refund exceeds canceled principal plus returned fees. Check assets and rates.'),
    range:L('원화로 환산한 금액이 계산 범위를 벗어났어요.','KRW value is outside the supported range.'),
    plan:L('저장한 결제 조건을 확인해 주세요.','Check the saved payment.'),
    amount:L('금액과 소수 자릿수를 확인해 주세요.','Check the amount and decimal places.')
  }
  return messages[r.reason]
}

export function refundExample() {
  return {method:'stable',date:'2026-12-20',original:281400,unitRate:1400,
    s:{amount:200,coinSel:'usdt',exitCur:'USD'},
    reconciliation:{phase:'full',authorizedOn:'2026-12-20',postedOn:'2026-12-21',
      postedAsset:'USDT',debit:'201',fee:'1',postedRate:'1410',
      canceledOn:'2026-12-22',returnedOn:'2026-12-24',returnAsset:'USDT',
      credited:'200',feeBack:'0',returnRate:'1390',reversal:'2000'}}
}

// A separate scenario. Saving never posts a payment or advances a recurring plan.
export function openReconciliation(plan,L,onSave) {
  if (plan.method!=='stable' || document.getElementById('reconciliationDialog')) return
  const demo=!onSave
  const old = plan.reconciliation
  const saved = old && reconcile(plan,old).ok ? old : null
  const coin = coinOf(plan), currency = plan.s.exitCur === 'USD' ? 'USD' : 'KRW'
  const base = saved?.base ?? snapshot(plan)
  const dialog = document.createElement('dialog')
  dialog.className = 'sheet sp-reconciliation'
  dialog.id = 'reconciliationDialog'
  dialog.setAttribute('aria-labelledby','reconcileTitle')
  const field = (key,title,input) => '<label><span>'+title+'</span>'+input+'</label>'
  const date = (key,title) => field(key,title,'<input name="'+key+'" type="date" required min="2000-01-01" max="2099-12-31">')
  const amount = (key,title,zero=false,optional=false) => field(key,title,
    '<input name="'+key+'" type="number" inputmode="decimal" step="0.000001" min="'+(zero?'0':'0.000001')+'" '+(optional?'':'required')+'>')
  const choice = (key,title,items) => field(key,title,'<select name="'+key+'">'+items.map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select>')
  const assets = [coin,'KRW',coin==='USDT'?'USDC':'USDT'].map(x=>[x,x])
  const postedUnit = ' (<span data-posted></span>)'
  const refundUnit = ' (<span data-return></span>)'
  const phases = [
    ['authorized',L('승인','Authorized')],['void',L('매입 전 승인 취소','Reversed before posting')],
    ['posted',L('매입 완료','Posted')],['pending',L('취소 후 환불 대기','Refund pending')],
    ['partial',L('부분 취소 후 환불','Partial refund')],['full',L('전액 취소 후 환불','Full cancellation and refund')]
  ]
  dialog.innerHTML =
    '<div class="sheet-grip"></div><div class="sheet-head"><div class="sheet-head-text">'+
    '<div class="sheet-kicker">'+number(plan.s.amount)+' '+currency+' · '+coin+L(' 결제',' payment')+'</div>'+
    '<h2 id="reconcileTitle">'+(demo?L('전액 취소 예시 · 모의 계산','Full refund example'):L('승인부터 환불까지','From hold to refund'))+'</h2></div>'+
    '<button type="button" class="sheet-close" autofocus aria-label="'+L('닫기','Close')+'">✕</button></div>'+
    '<div class="sheet-body"><form class="sp-form" id="reconciliationForm" novalidate>'+
    '<div class="rc-estimate"><strong></strong><p class="sp-help"></p>'+
    '<p class="sp-help">'+(demo?L('가상 예시예요. 201 USDT가 차감되고 200 USDT를 돌려받았어요. 값을 바꿔 봐도 저장되지 않아요.','Illustration with 201 USDT debited and 200 returned. Edits are not saved.'):
      L('이 기기에서만 쓰는 모의 계산이에요. 실제 내역과 다음 일정은 바뀌지 않아요.','Local simulation only. Your records and next date stay unchanged.'))+'</p>'+
    (!old?'<button class="sp-link" type="button" data-example>'+L('전액 취소 예시 보기','Try a full cancellation')+'</button>':'')+
    '<p class="sp-help" data-note hidden></p></div>'+
    choice('phase',L('어디까지 진행됐나요?','Current stage'),phases)+date('authorizedOn',L('승인일','Authorization date'))+
    '<div class="rc-group">'+date('postedOn',L('매입일','Posting date'))+
    choice('postedAsset',L('차감 단위','Debited in'),assets.slice(0,2))+
    '<div class="rc-pair">'+amount('debit',L('총 차감액','Total debit')+postedUnit)+
    amount('fee',L('포함된 수수료','Included fees')+postedUnit,true)+'</div>'+
    '<p class="sp-help">'+L('이전비까지 합산한 총액을 적고, 그중 수수료가 얼마인지 알려주세요. 없으면 0을 입력하세요.','Include transfer fees in both debit and fee fields. Enter 0 for no fees.')+'</p>'+
    amount('postedRate',L('매입일 단가 (원)','Posting price (KRW per unit)'))+'</div>'+
    '<div class="rc-group">'+date('canceledOn',L('취소일','Cancellation date'))+
    amount('canceledAmount',L('취소한 결제액','Canceled amount')+' ('+currency+')')+'</div>'+
    '<div class="rc-group">'+date('returnedOn',L('환불 입금일','Credit date'))+
    choice('returnAsset',L('돌려받은 자산','Refund asset'),assets)+
    amount('credited',L('실제 돌려받은 총액','Total credited')+refundUnit)+
    amount('feeBack',L('환불액에 포함된 수수료 · 없으면 0','Returned fees included in credit · 0 for none')+postedUnit,true)+
    amount('returnRate',L('환불일 단가 (원)','Refund price (KRW per unit)'))+
    amount('repriced',L('환불일 '+coin+' 단가 (원)','Price of '+coin+' on credit date (KRW)'))+
    amount('reversal',L('회수된 보상 가치 (원, 선택)','Rewards reversed (KRW, optional)'),true,true)+'</div>'+
    '<div class="rc-breakdown" tabindex="-1" hidden></div>'+
    (old&&!demo?'<button type="button" class="sp-remove" data-delete>'+L('이 모의 계산 삭제','Delete simulation')+'</button>':'')+
    '</form></div><div class="sheet-foot"><div class="rc-result">'+
    '<div class="rc-total" aria-live="polite"></div>'+
    '<button type="button" class="sp-link" data-details hidden>'+L('계산 근거 보기','See breakdown')+'</button></div>'+
    (demo?'<button type="button" class="btn-primary sheet-cta" data-finish>'+L('예시 닫기','Close example')+'</button>':
      '<button type="submit" class="btn-primary sheet-cta" form="reconciliationForm">'+L('모의 계산 저장','Save simulation')+'</button>')+'</div>'
  const find = q => dialog.querySelector(q)
  const form = find('form'), inputs = form.elements
  const out = find('.rc-total'), info = find('.rc-breakdown')
  const details = find('[data-details]')
  details.onclick = () => {
    info.focus({preventScroll:true})
    info.scrollIntoView({block:'nearest'})
  }
  find('.rc-estimate strong').textContent = base.day+L(' 예상액 ',' estimate ')+money(base.estimate,L)
  find('.rc-estimate p').textContent = L('저장 단가 ','Saved price ')+money(base.rate,L)+' · ≈ '+number(base.estimate/base.rate)+' '+coin
  let example = saved?.example === true
  const fill = data => {
    for (const input of inputs) if (input.name && data[input.name]!=null) input.value = data[input.name]
  }
  fill(saved || {authorizedOn:base.day})
  const show = (key,enabled) => {
    inputs[key].disabled = !enabled
    inputs[key].closest('label').hidden = !enabled
  }
  const precision = (input,asset) => {
    input.step = asset==='KRW'?'1':asset==='USD'?'0.01':'0.000001'
    if (input.min!=='0') input.min = input.step
    input.inputMode = asset==='KRW'?'numeric':'decimal'
  }
  function update() {
    const phase = inputs.phase.value, postedAsset = inputs.postedAsset.value, returnAsset = inputs.returnAsset.value
    const post = hasPost(phase), refund = hasRefund(phase)
    for (const k of ['postedOn','postedAsset','debit','fee']) show(k,post)
    show('postedRate',post && postedAsset!=='KRW')
    show('canceledOn',hasCancel(phase) || phase==='void')
    show('canceledAmount',phase==='partial'||phase==='pending')
    for (const k of ['returnedOn','returnAsset','credited','reversal']) show(k,refund)
    show('feeBack',refund && inputs.fee.valueAsNumber>0)
    show('returnRate',refund && returnAsset!=='KRW')
    show('repriced',refund && postedAsset!=='KRW' && returnAsset!==postedAsset)
    const groups = form.querySelectorAll('.rc-group')
    groups[0].hidden = !post
    groups[1].hidden = !hasCancel(phase) && phase!=='void'
    groups[2].hidden = !refund
    for (const node of form.querySelectorAll('[data-posted]')) node.textContent = postedAsset
    for (const node of form.querySelectorAll('[data-return]')) node.textContent = returnAsset
    inputs.returnRate.previousElementSibling.textContent = L('환불일 '+returnAsset+' 단가 (원)','Refund price (KRW per '+returnAsset+')')
    for (const key of ['debit','fee','feeBack']) precision(inputs[key],postedAsset)
    precision(inputs.credited,returnAsset)
    precision(inputs.canceledAmount,currency)
    precision(inputs.reversal,'KRW')
    const data = {...Object.fromEntries(new FormData(form)),base,example}
    const r = reconcile(plan,data)
    const note = find('[data-note]')
    note.hidden = !example
    note.textContent = L('처음 예시에서는 '+(currency==='USD'?'1달러를 1 '+coin+'으로 보고':'원금을 저장 단가로 환산하고')+
      ' 수수료 1 '+coin+' 미환급과 단가 1% 하락을 가정했어요.',
      'Initial example uses '+(currency==='USD'?'1 '+coin+' per USD':'the saved rate for principal')+
      ', a nonrefundable fee of 1 '+coin+' and a 1% price drop.')
    info.hidden = !r.ok
    details.hidden = !r.ok || !post
    info.innerHTML = r.ok ? breakdown(r,L) : ''
    out.classList.toggle('rc-invalid',!r.ok)
    out.textContent = r.ok ? label(r,L) : !inputs[r.field].value
      ? L('입력하면 차이를 계산해요.','Fill in the fields to compare.') : guidance(r,L)
    return {r,data}
  }
  const save = data => {
    if (demo) return
    if (onSave(data) !== false) dialog.close()
    else out.textContent = L('저장하지 못했어요. 일정을 다시 확인해 주세요.','Could not save. Reopen the plan.')
  }
  form.oninput = e => {
    if (e.target===inputs.postedAsset) fill({debit:'',fee:'',feeBack:'',postedRate:'',repriced:''})
    if (e.target===inputs.returnAsset) fill({credited:'',returnRate:'',repriced:''})
    update()
  }
  form.onsubmit = e => {
    e.preventDefault()
    const {r,data} = update()
    if (r.ok) return save(data)
    const input = inputs[r.field]
    input.focus()
    out.textContent = !input.value ? L('선택한 칸을 채워 주세요.','Fill in the selected field.') : guidance(r,L)
  }
  find('[data-example]')?.addEventListener('click',e=>{
    const principal = Math.round(plan.s.amount/(currency==='USD'?1:base.rate)*1e6)
    example = true
    fill({phase:'full',postedAsset:coin,returnAsset:coin,authorizedOn:base.day,postedOn:base.day,
      canceledOn:base.day,returnedOn:base.day,debit:(principal+1e6)/1e6,fee:1,postedRate:+base.rate.toFixed(6),
      credited:principal/1e6,feeBack:0,returnRate:+(base.rate*0.99).toFixed(6),reversal:'',canceledAmount:''})
    e.currentTarget.hidden = true
    update()
  })
  find('[data-delete]')?.addEventListener('click',()=>{
    if (confirm(L('이 일정의 모의 계산만 지울까요?','Delete just this simulation?'))) save(null)
  })
  find('[data-finish]')?.addEventListener('click',()=>dialog.close())
  find('.sheet-close').onclick = () => dialog.close()
  dialog.onclick = e => { if (e.target === dialog && e.clientY < dialog.getBoundingClientRect().top) dialog.close() }
  dialog.onclose = () => {
    document.body.classList.remove('sheet-open')
    dialog.remove()
  }
  document.body.append(dialog)
  document.body.classList.add('sheet-open')
  update()
  dialog.showModal()
  if(demo) details.click()
}
