import {openReconciliation, reconciliationSummary, refundExample} from './reconciliation.js'
import {balanceText,requiredUnits} from './holdings.js'
import {calendarFile, defaults, estimate, nextDate, required, todayKst, validInputs} from './payments.js'

const storageKey = 'stablepass.plans'
const get = id => document.getElementById(id)
const validDay = date => typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date
const validRow = p => p && /^[a-f0-9-]{36}$/.test(p.id) && validDay(p.date) &&
  validInputs(p.s) && Number.isFinite(p.original) && p.method===(p.s.mode==='cash'?'cash':'stable') && Number.isFinite(p.unitRate) && p.unitRate>0 &&
  Number.isInteger(p.anchor) && p.anchor>0 && p.anchor<=31 && Number.isFinite(p.limit) &&
  Array.isArray(p.records) && p.records.every(r => validDay(r.date) && Number.isFinite(r.actual) && Number.isFinite(r.expected) && (r.units==null || Number.isFinite(r.units)))
function readPlans() {
  try {
    const a = JSON.parse(localStorage.getItem(storageKey)||'[]')
    if (Array.isArray(a) && a.every(validRow)) return a.sort((a,b)=>a.date.localeCompare(b.date))
  } catch {}
  return null
}

export function planTerms(s) {
  const keys=s.mode==='cash'?['amount','mode','coinSel','move','moveSource','saleFee','wire']:
    Object.keys(defaults).filter(k=>!['saleFee','wire'].includes(k))
  return {exitCur:'USD',exitCb:'fee',...Object.fromEntries(keys.map(k=>[k,s[k]]))}
}

export function createPlanner({state, L, read, fresh, toast, scroll, legacyKey}) {
  const root=get('homeAlertCard'), sheet=get('alertSheet'), body=get('alertSheetBody')
  const money = amount => amount == null ? '—' : L(Math.round(amount).toLocaleString('en-US')+'원','₩'+Math.round(amount).toLocaleString('en-US'))
  const missing = () => L('브라우저 저장소를 사용할 수 없어요. 기존 기록은 변경하지 않았어요.','Storage unavailable. Existing records were not changed.')
  const names = () => ({stable:L('코인 카드','Crypto card'),general:L('신용카드','Credit card'),travel:L('트래블카드','Travel card'),cash:L('원화 정산','Cash out')})
  const change = v => (v>0?'+':'')+money(v)
  const price = p => fresh(required(p.s,p.method),p.s) ? estimate(p.s,read)?.[p.method] : null
  const button = (key,title,id='',cls='sp-link') => '<button type="button" class="'+cls+'" data-plan="'+key+'" data-id="'+id+'">'+title+'</button>'
  const check = (name,title,yes) => '<label class="sp-check"><input type="checkbox" name="'+name+'" '+(yes?'checked':'')+'>'+title+'</label>'
  let returnTo
  function close() {
    if (sheet.hidden) return
    document.querySelectorAll('header.topbar, main, nav.tabbar').forEach(el=>el.inert=false)
    sheet.hidden=true
    get('alertSheetBackdrop').hidden=true
    document.body.classList.remove('sheet-open')
    body.replaceChildren()
    returnTo?.focus({preventScroll:true})
  }
  function commit(plans) {
    try {
      if (readPlans()===null) throw new Error()
      localStorage.setItem(storageKey,JSON.stringify(plans))
      close()
      render()
      scroll('homeAlertSec')
      return true
    } catch { toast(missing()); return false }
  }
  function render() {
    const plans=readPlans()
    if (!plans) { root.textContent=missing(); return }
    const today=todayKst(), tomorrow=todayKst(Date.now()+86400000)
    const active=plans.filter(p=>!p.done)
    const week=active.filter(p=>p.date>=today && p.date<=todayKst(Date.now()+6*86400000) && p.method!=='cash')
    const weekTotal=week.reduce((sum,p)=>sum+Math.round(p.original),0)
    let html='<div class="sp-plan-head"><h2>'+L('내 결제와 정산','My plans')+'</h2><span>'+L('이 기기에만 저장','On this device')+'</span></div>'
    if (!plans.length) html+='<p class="sp-help">'+L('일정을 저장하면 결제일까지 남은 날과 예상 비용을 볼 수 있어요. 나중에 실제 청구액과 비교해 보세요.','Save a date to track cost changes and compare your final bill.')+'</p>'
    html+=button('example',L('전액 취소해도 비용이 남는 이유 ›','Why a full refund can still cost you ›'))
    if (week.length) html+='<p class="sp-help">'+L('오늘부터 7일간 결제 예정 '+week.length+'건 · 저장 기준 ','Next 7 days · '+week.length+' payments · original estimate ')+money(weekTotal)+'</p>'
    html+=plans.map(p=>{
      const now=price(p), isCash=p.method==='cash', days=Math.round((Date.parse(p.date)-Date.parse(today))/86400000)
      const dateAlert=p.remind && (today===p.date||tomorrow===p.date)
      const threshold=days>=0 && p.limit>0 && now!=null && (isCash?now>=p.limit:now>p.limit)
      const due=days===0?L('오늘','Today'):days<0?L('날짜 지남','Past due'):'D−'+days
      const unit=isCash?p.s.coinSel.toUpperCase():p.s.exitCur
      const line='<strong>'+(isCash?names().cash:p.s.coinSel.toUpperCase()+L(' 결제',' payment'))+' · '+p.s.amount.toLocaleString('en-US',{maximumFractionDigits:6})+' '+unit+'</strong>'
      let out='<article class="sp-plan"><div class="sp-plan-head">'+line+'<span>'+ (p.done?L('기록 완료','Recorded'):due)+'</span></div>'
      if (!p.done) {
        if (dateAlert||threshold) out+='<p class="sp-alert">'+[dateAlert?(today===p.date?L('오늘 예정','Due today'):L('하루 남았어요','Due tomorrow')):'',threshold?(isCash?L('목표액 도달','Goal reached'):L('예산 초과','Over budget')):''].filter(Boolean).join(' · ')+'</p>'
        out+='<p>'+p.date+' · '+(p.carried?L('이전 회차 기준 ','Prior estimate '):L('저장 당시 ','Saved '))+money(p.original)+'</p><p>'+L('지금 예상 ','Now ')+(now!=null?money(now)+' ('+change(Math.round(now)-Math.round(p.original))+')':L('최신 시세 미확인','Current estimate unavailable'))+'</p>'
        const units=estimate(p.s,read)?.units
        out+='<p>'+L('이전비 ','Transfer ')+p.s.move+' '+p.s.coinSel.toUpperCase()+
          (!isCash && now!=null && units ? L(' · 필요 수량 ',' · Required ')+requiredUnits(units).toLocaleString('en-US',{maximumFractionDigits:6})+' '+p.s.coinSel.toUpperCase():'')+'</p>'
        if(!isCash && now!=null && units && Number.isFinite(p.s.balance)) out+='<p>'+L('저장한 잔액 기준 · ','Saved balance · ')+balanceText(p.s,units,L)+'</p>'
        out+='<div class="sp-actions">'+button('record',L('실제 금액 입력','Record actual'),p.id)+button('edit',L('일정·알림','Edit alerts'),p.id)+button('ics',L('캘린더 파일','Calendar file'),p.id)+'</div>'
      }
      if (p.records.length) out+='<details class="sp-log" open><summary>'+L('실제 금액과 차이','Recorded difference')+' · '+change(p.records[0].actual-p.records[0].expected)+'</summary>'+
        p.records.map(r=>'<p>'+r.date+' · '+L('예상 ','Est. ')+money(r.expected)+' / '+L('실제 ','Actual ')+money(r.actual)+(r.units==null?'':' · '+r.units+' '+p.s.coinSel.toUpperCase()+L(' (저장 시세)',' (saved rate)'))+'</p>').join('')+'</details>'
      if(!isCash) {
        const summary=reconciliationSummary(p,L)
        if(summary)out+='<p class="sp-balance">'+summary+'</p>'
        out+=button('refund',L('승인·매입·환불 계산','Simulate posting & refund'),p.id)
      }
      return out+button('remove',L('삭제','Delete'),p.id,'sp-remove')+'</article>'
    }).join('')
    if (plans.length) html+='<p class="sp-help">'+L('금액과 날짜 알림은 앱을 열 때만 표시해요. 캘린더에 추가한 일정은 직접 관리해 주세요.','Alerts appear in the app. Manage imported dates in your calendar.')+'</p>'
    try {if(localStorage.getItem(legacyKey))html+=button('legacy',L('이전 데모 알림 정보 삭제','Clear old demo preferences'))} catch {}
    root.innerHTML=html
  }
  function open(action='new',id='') {
    const plans=readPlans()
    if (!plans) return toast(missing())
    const p=plans.find(x=>x.id===id)
    if (!p && action!=='new') return
    if(action==='refund' && p.method==='stable'){
      const unchanged=JSON.stringify(plans)
      return openReconciliation(p,L,value=>{
        if(JSON.stringify(readPlans())!==unchanged)return false
        if(value)p.reconciliation=value
        else delete p.reconciliation
        return commit(plans)
      })
    }
    const s=p?.s || planTerms(state())
    const cash=s.mode==='cash', method=p?.method || (cash?'cash':'stable')
    if (action==='ics') {
      const file=new Blob([calendarFile(p.id,p.date,p.remind)],{type:'text/calendar;charset=utf-8'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(file); a.download='stablepass-'+p.date+'.ics'; a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
      return
    }
    const date=p?.date || todayKst(Date.now()+86400000)
    const preview=estimate(s,read)
    const amount=preview?.[method]
    if (!p && (amount==null || !fresh(required(s,method),s) || state().manualPrice!=null)) return toast(L('최신 시세가 필요해요.','Current quotes required.'))
    const recording=action==='record', removing=action==='remove'
    const title=removing?L('일정과 기록을 지울까요?','Delete this plan and its records?'):recording?L('실제 금액 기록','Record the actual amount'):L('일정과 알림','Schedule and alerts')
    get('alertSheetKicker').textContent=s.amount+' '+(cash?s.coinSel.toUpperCase():s.exitCur)+' · '+names()[method]
    get('alertSheetTitle').textContent=title
    const submit=removing?L('삭제','Delete'):L('저장하기','Save')
    let fields='<p class="sp-help">'+(p?.carried?L('이전 회차 기준 ','Prior estimate '):L('저장 당시 예상액 ','Saved estimate '))+money(p?.original??amount)+'</p>'
    if (recording) {
      if (!cash) fields+='<label>'+L('명세서에 표시된 단위','Statement unit')+
        '<select name="currency"><option value="krw">KRW</option><option value="token">'+s.coinSel.toUpperCase()+'</option></select></label>'
      fields+='<label><span id="actualLabel"></span><input name="actual" type="number" required min="0" max="100000000000000" step="1" inputmode="decimal"></label><p id="spDelta" aria-live="polite"></p>'
    }
    else if (!removing) {
      if (!p) fields='<p>'+L('현재 예상액 ','Current estimate ')+money(amount)+'</p>'
      fields+='<p class="sp-help">'+s.coinSel.toUpperCase()+' · '+L('이전비 ','Transfer fee ')+s.move+' '+s.coinSel.toUpperCase()+'</p>'
      if(!cash && s.balance!=null) fields+='<p class="sp-help">'+L('입력한 보유 수량도 일정에 저장해요. 실제 잔액과 다를 수 있어요.','Your entered balance is saved as a snapshot.')+'</p>'
      fields+='<label>'+L('예정일 (한국 시간)','Date (KST)')+'<input name="date" type="date" required min="'+(p && p.date<todayKst()?p.date:todayKst())+'" max="2099-12-31" value="'+date+'"></label>'+
        check('monthly',L('기록 후 다음 달 일정 만들기','Schedule next month when recorded'),p?.monthly)+
        check('remind',L('하루 전과 당일에 알려주기','Remind a day before and on the date'),p?.remind)+
        '<label>'+L(cash?'목표 수령액 이상일 때 (원, 선택)':'예산을 넘을 때 (원, 선택)',cash?'Minimum proceeds (KRW, optional)':'Budget (KRW, optional)')+'<input type="number" name="limit" inputmode="numeric" min="1" step="1" max="100000000000000" placeholder="'+L('금액 알림 끔','Off')+'" value="'+(p?.limit||'')+'"></label>'
    }
    if (!recording && !removing) fields+='<p class="sp-help">'+L('이 브라우저에만 저장해요. 앱에서 알림을 확인하거나 저장 후 캘린더에 한 건씩 추가하세요. 파일에는 금액이 없어요.','Browser only. Open the app for alerts or import one date at a time. The calendar file contains no amount.')+'</p>'
    body.innerHTML='<form id="planForm" class="sp-form">'+fields+'</form>'
    const form=get('planForm')
    const tokens=()=>form.elements.currency?.value==='token'
    const actualValue=()=>Math.round(form.elements.actual.valueAsNumber*(tokens()?p.unitRate:1))
    if (recording) {
      const actual=form.elements.actual
      const update=()=>{
        actual.step=tokens()?'0.000001':'1'
        get('actualLabel').textContent=tokens()?
          L('이전비 포함 차감 수량 · 저장 당시 단가 ','Units including transfer fee · saved unit rate ')+money(p.unitRate):
          cash?L('실제 입금액 (원)','Received (KRW)'):L('실제 차감액의 원화 가치 (원)','Value spent (KRW)')
        get('spDelta').textContent=actual.value && actual.validity.valid ? money(actualValue())+' · '+
          L('예상과 차이 ','Difference ')+change(actualValue()-Math.round(p.original)):''
      }
      if(!cash) form.elements.currency.onchange=()=>{actual.value='';update()}
      actual.oninput=update
      update()
    }
    get('alertSheetFoot').innerHTML='<button class="btn-primary sheet-cta" type="submit" form="planForm">'+submit+'</button>'
    form.onsubmit=e=>{
      e.preventDefault()
      if (JSON.stringify(readPlans())!==JSON.stringify(plans)) {close();render();return toast(L('일정이 바뀌었어요. 다시 확인해 주세요.','Plans changed. Please reopen.'))}
      if (removing) return commit(plans.filter(x=>x!==p))
      const f=new FormData(form)
      if (recording) {
        const next=price(p)
        // Recording a past debit must not require a new quote.
        const unitRate=next!=null ? estimate(s,read)?.krw : null
        p.records.unshift({date:p.date,actual:actualValue(),units:tokens()?Number(f.get('actual')):null,expected:Math.round(p.original)})
        if (p.monthly) {
          p.date=nextDate(p.date,p.anchor)
          p.carried=next==null || !unitRate
          if(!p.carried) {
            p.original=next
            p.unitRate=unitRate
          }
        }
        else p.done=true
      } else {
        const due=f.get('date'), route=method
        const original=p?.original??amount
        if (!p && (original==null || !fresh(required(s,route),s) || state().manualPrice!=null || estimate(s,read)?.[route]!==amount)) return toast(L('시세를 다시 확인해 주세요.','Refresh quotes.'))
        const result={s,method:route,date:due,original,unitRate:p?.unitRate??preview.krw,anchor:p?.date===due?p.anchor:Number(due.slice(-2)),monthly:f.has('monthly'),remind:f.has('remind'),limit:Number(f.get('limit'))}
        if (p) Object.assign(p,result)
        else plans.push({...result,id:crypto.randomUUID(),records:[]})
      }
      commit(plans)
    }
    returnTo=document.activeElement
    sheet.hidden=false; get('alertSheetBackdrop').hidden=false
    document.querySelectorAll('header.topbar, main, nav.tabbar').forEach(el=>el.inert=true)
    document.body.classList.add('sheet-open')
    body.scrollTop=0; get('alertSheetClose').focus()
  }
  const dismiss=close
  get('alertSheetClose').onclick=dismiss
  get('alertSheetBackdrop').onclick=dismiss
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-plan]')
    if (!b) return
    if(b.dataset.plan==='example')return openReconciliation(refundExample(),L)
    if (b.dataset.plan==='legacy') {
      try {localStorage.removeItem(legacyKey);render()} catch {toast(missing())}
    } else open(b.dataset.plan,b.dataset.id)
  })
  return {open,close:dismiss,render}
}
