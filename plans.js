import {openReconciliation, reconciliationSummary, refundExample} from './reconciliation.js'
import {balanceText,requiredUnits} from './holdings.js'
import {methods, reasons, validBalance, validDecision, quoteOptions, savedEstimate, actualRecord,
  applyRecord, forecasts, linked, setSharedBalance} from './plan-decisions.js'
import {calendarFile, defaults, estimate, required, todayKst} from './payments.js'

const storageKey = 'stablepass.plans'
const get = id => document.getElementById(id)
const validDay = date => typeof date==='string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date
const validRow = p => p && /^[a-f0-9-]{36}$/.test(p.id) && validDay(p.date) &&
  validDecision(p) &&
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
  const qty=v=>v.toLocaleString('en-US',{maximumFractionDigits:6})
  const reasonLabels=()=>({
    '':L('선택 안 함','Skip'),cost:L('총비용','Total cost'),balance:L('보유 잔액 활용','Use my balance'),
    benefits:L('혜택','Rewards'),convenience:L('편리함','Convenience'),
    acceptance:L('가맹점 사용 가능 여부','Merchant acceptance'),refund:L('취소·환불 편의','Refund options')
  })
  const reasonText=code=>code?' · '+reasonLabels()[code]:''
  const source=s=>{
    const location={exchange:L('거래소','Exchange'),wallet:L('개인 지갑','Wallet'),card:L('이미 충전','Prepaid')}
    const product=s.location==='card' && typeof s.product==='string' && /^[a-z0-9-]{1,40}$/.test(s.product)?' · '+s.product:''
    return s.coinSel.toUpperCase()+' · '+(Object.hasOwn(location,s.location)?location[s.location]:L('위치 미지정','Unspecified'))+product
  }
  const picker=(key,label,items,selected,opts='')=>'<label>'+label+'<select name="'+key+'" '+opts+'>'+
    items.map(([id,title,off])=>'<option value="'+id+'"'+(id===selected?' selected':'')+(off?' disabled':'')+'>'+title+'</option>').join('')+'</select></label>'
  const unitsFor=p=>price(p)!=null?estimate(p.s,read)?.units:null
  function forecastHtml(plans,today) {
    const groups=forecasts(plans,today,unitsFor)
    if(!groups.length)return ''
    return '<section class="sp-forecast"><h3>'+L('같은 잔액으로 결제하면','Using a shared balance')+'</h3>'+
      groups.map(group=>{
        const {s,balance,review,week,month}=group, coin=s.coinSel.toUpperCase()
        const period=(label,r)=>{
          let note
          if(!r.count)note=L('예정 없음','No plans')
          else if(r.unavailable)note=L('시세 확인 후 계산','Waiting for quotes')
          else if(r.first)note=L(r.first+'부터 부족 · 총 '+qty(r.shortage)+' '+coin+' 부족','Short from '+r.first+' · '+qty(r.shortage)+' '+coin+' short in total')
          else note=L(qty(r.left)+' '+coin+' 남음',qty(r.left)+' '+coin+' left')
          return '<p'+(r.first?' class="sp-shortage"':'')+'><strong>'+label+(r.count?' · '+r.count+L('건',r.count===1?' plan':' plans'):'')+'</strong><span>'+note+'</span></p>'
        }
        return '<div><b>'+source(s)+(review?'':L(' · 시작 ',' · Start ')+qty(balance))+'</b>'+
          (review?'<p class="sp-shortage">'+L('일정·알림에서 현재 잔액을 다시 확인해 주세요.','Confirm the balance in Edit alerts to resume.')+'</p>':
          period(L('7일','7 days'),week)+period(L('30일','30 days'),month))+'</div>'
      }).join('')+'<small>'+L('오늘부터 연결한 예정 건만 합산해요. 지금 시세 기준이며 입출금과 아직 생성되지 않은 반복 일정은 반영하지 않아요.','Linked plans from today at current prices. Deposits, withdrawals and unscheduled repeats are excluded.')+'</small></section>'
  }
  function recordHtml(p,r) {
    const planned=r.planned||p.method, used=r.used||planned
    const label=names()[planned]+reasonText(r.reason)
    const route=used!==planned?label+L(' 예정 → ',' planned → ')+names()[used]:label
    const other=used===planned?'':r.sameEstimate!=null?
      L('실제 사용 수단의 예상액 대비 ','Against the used method estimate ')+change(r.actual-r.sameEstimate):
      L('사용 수단의 저장 예상액 없음','No saved estimate for the used method')
    return '<p>'+r.date+' · '+route+'<br>'+L('예상 ','Est. ')+money(r.expected)+' / '+L('실제 ','Actual ')+money(r.actual)+
      (r.units==null?'':' · '+qty(r.units)+' '+p.s.coinSel.toUpperCase()+L(' (저장 시세)',' (saved rate)'))+
      (other?'<br>'+other:'')+'</p>'
  }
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
      if(!plans.every(validRow))return toast(L('저장할 수 없는 항목을 확인해 주세요.','Check the values before saving.'))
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
    html+=forecastHtml(active,today)
    html+=plans.map(p=>{
      const now=price(p), isCash=p.method==='cash', days=Math.round((Date.parse(p.date)-Date.parse(today))/86400000)
      const dateAlert=p.remind && (today===p.date||tomorrow===p.date)
      const threshold=days>=0 && p.limit>0 && now!=null && (isCash?now>=p.limit:now>p.limit)
      const due=days===0?L('오늘','Today'):days<0?L('날짜 지남','Past due'):'D−'+days
      const unit=isCash?p.s.coinSel.toUpperCase():p.s.exitCur
      const displayMethod=(p.done && p.records[0]?.used)||p.method
      const method=displayMethod==='stable'?p.s.coinSel.toUpperCase()+L(' 결제',' payment'):names()[displayMethod]
      const line='<strong>'+method+' · '+p.s.amount.toLocaleString('en-US',{maximumFractionDigits:6})+' '+unit+'</strong>'
      let out='<article class="sp-plan"><div class="sp-plan-head">'+line+'<span>'+ (p.done?L('기록 완료','Recorded'):due)+'</span></div>'
      if (!p.done) {
        if(p.reason)out+='<p>'+L('선택 이유 · ','Reason · ')+reasonLabels()[p.reason]+'</p>'
        if (dateAlert||threshold) out+='<p class="sp-alert">'+[dateAlert?(today===p.date?L('오늘 예정','Due today'):L('하루 남았어요','Due tomorrow')):'',threshold?(isCash?L('목표액 도달','Goal reached'):L('예산 초과','Over budget')):''].filter(Boolean).join(' · ')+'</p>'
        out+='<p>'+p.date+' · '+(p.carried?L('이전 회차 기준 ','Prior estimate '):L('저장 당시 ','Saved '))+money(p.original)+'</p><p>'+L('지금 예상 ','Now ')+(now!=null?money(now)+' ('+change(Math.round(now)-Math.round(p.original))+')':L('최신 시세 미확인','Current estimate unavailable'))+'</p>'
        const units=estimate(p.s,read)?.units
        if(isCash||p.method==='stable')out+='<p>'+L('이전비 ','Transfer ')+p.s.move+' '+p.s.coinSel.toUpperCase()+
          (!isCash && now!=null && units ? L(' · 필요 수량 ',' · Required ')+requiredUnits(units).toLocaleString('en-US',{maximumFractionDigits:6})+' '+p.s.coinSel.toUpperCase():'')+'</p>'
        if(p.sharedBalance!=null)out+='<p>'+source(p.s)+L(' · 같은 잔액에 연결됨',' · Shared balance linked')+'</p>'
        else if(p.method==='stable' && now!=null && units && Number.isFinite(p.s.balance)) out+='<p>'+L('이 한 건만 계산 · 저장한 잔액 기준 · ','This plan alone · saved balance · ')+balanceText(p.s,units,L)+'</p>'
        out+='<div class="sp-actions">'+button('record',L('실제 금액 입력','Record actual'),p.id)+button('edit',L('일정·알림','Edit alerts'),p.id)+button('ics',L('캘린더 파일','Calendar file'),p.id)+'</div>'
      }
      if (p.records.length) out+='<details class="sp-log" open><summary>'+L('실제 금액과 차이','Recorded difference')+' · '+change(p.records[0].actual-p.records[0].expected)+'</summary>'+
        p.records.map(r=>recordHtml(p,r)).join('')+'</details>'
      if(p.method==='stable') {
        const summary=reconciliationSummary(p,L)
        if(summary)out+='<p class="sp-balance">'+summary+'</p>'
        out+=button('refund',L('코인 카드 승인·매입·환불 계산','Simulate crypto card posting & refund'),p.id)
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
    const cash=s.mode==='cash', coin=s.coinSel.toUpperCase()
    if (action==='ics') {
      const file=new Blob([calendarFile(p.id,p.date,p.remind)],{type:'text/calendar;charset=utf-8'})
      const a=document.createElement('a')
      a.href=URL.createObjectURL(file); a.download='stablepass-'+p.date+'.ics'; a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),15000)
      return
    }
    const date=p?.date || todayKst(Date.now()+86400000)
    const quotes=quoteOptions(s,read,fresh)
    const first=p?.method || Object.keys(quotes.estimates)[0]
    if (!p && (!first || state().manualPrice!=null)) return toast(L('최신 시세가 필요해요.','Current quotes required.'))
    const recording=action==='record', removing=action==='remove'
    const title=removing?L('일정과 기록을 지울까요?','Delete this plan and its records?'):recording?L('실제 금액 기록','Record the actual amount'):L('일정과 알림','Schedule and alerts')
    get('alertSheetKicker').textContent=qty(s.amount)+' '+(cash?coin:s.exitCur)
    get('alertSheetTitle').textContent=title
    const submit=removing?L('삭제','Delete'):L('저장하기','Save')
    const savedLabel=p?.carried?L('이전 회차 기준 ','Prior estimate '):L('저장 당시 예상액 ','Saved estimate ')
    const saved=p?'<p class="sp-help">'+names()[p.method]+reasonText(p.reason)+' · '+savedLabel+money(p.original)+'</p>':''
    const linkedOthers=linked(plans,s).filter(q=>q!==p)
    const shared=p?.sharedBalance??linkedOthers[0]?.sharedBalance
    const review=p?.reviewBalance || linkedOthers.some(q=>q.reviewBalance)
    let fields=''
    if(removing)fields=saved
    else if(recording) {
      fields=saved
      if(!cash) {
        fields+=picker('used',L('실제 결제 수단','Method actually used'),methods.map(m=>[m,names()[m]]),p.method)
        fields+=picker('currency',L('명세서에 표시된 단위','Statement unit'),
          [['krw','KRW'],['token',coin,!p.unitRate]],'krw')
      }
      fields+='<label><span id="actualLabel"></span><input name="actual" type="number" required min="0" max="100000000000000" step="1" inputmode="decimal"></label><p id="spDelta" aria-live="polite"></p>'
    } else {
      if(!cash) {
        const methodOptions=methods.map(m=>{
          const value=savedEstimate(p,m,quotes)?.original
          const blocked=!!p?.reconciliation && m!==p.method
          return [m,names()[m]+' · '+(blocked?L('변경 제한','Locked'):value==null?L('비교 불가','Unavailable'):money(value)),blocked||value==null]
        })
        fields+=picker('method',L('예정 결제 수단','Planned method'),methodOptions,first)
        if(p?.reconciliation)fields+='<small>'+L('수단을 바꾸려면 저장한 환불 모의 계산을 먼저 삭제하세요.','Delete the saved refund simulation before switching methods.')+'</small>'
        fields+=picker('reason',L('이 카드를 고른 이유 (선택)','Reason (optional)'),Object.entries(reasonLabels()),p?.reason||'')
      }
      fields+='<p class="sp-help" id="planPreview" aria-live="polite"></p>'
      if(!cash){
        fields+='<div id="planCoinGroup" class="sp-link-balance">'+
          check('combine',L('같은 잔액을 쓰는 일정끼리 합산','Combine plans using the same balance'),p?.sharedBalance!=null)+
          '<small>'+source(s)+' · '+L('연결된 다른 일정 '+linkedOthers.length+'건',linkedOthers.length+' other linked plans')+'</small>'+
          '<div id="planOpening"><label>'+(review?L('현재 잔액 다시 입력','Re-enter your current balance'):L('합산 시작 잔액','Shared opening balance'))+' ('+coin+')'+
            '<input type="number" name="opening" min="0" max="1000000000" step="0.000001" inputmode="decimal" value="'+
              (review?'':shared??(Number.isFinite(s.balance)?s.balance:''))+'"></label>'+
            '<small>'+L('같은 자금을 쓰는 경우만 선택하세요. 연결된 일정에 이 잔액을 한 번만 적용해요. 수정하면 모두 바뀌어요.','Choose only for the same funds. This balance is counted once. Changes apply to all linked plans.')+'</small></div></div>'
      }
      fields+='<label>'+L('예정일 (한국 시간)','Date (KST)')+'<input name="date" type="date" required min="'+(p && p.date<todayKst()?p.date:todayKst())+'" max="2099-12-31" value="'+date+'"></label>'+
        check('monthly',L('기록 후 다음 달 일정 만들기','Schedule next month when recorded'),p?.monthly)+
        check('remind',L('하루 전과 당일에 알려주기','Remind a day before and on the date'),p?.remind)+
        '<label>'+L(cash?'목표 수령액 이상일 때 (원, 선택)':'예산을 넘을 때 (원, 선택)',cash?'Minimum proceeds (KRW, optional)':'Budget (KRW, optional)')+'<input type="number" name="limit" inputmode="numeric" min="1" step="1" max="100000000000000" placeholder="'+L('금액 알림 끔','Off')+'" value="'+(p?.limit||'')+'"></label>'
      fields+='<p class="sp-help">'+L('이 브라우저에만 저장해요. 알림은 앱에서 확인하고, 캘린더에는 금액 없이 한 건씩 추가할 수 있어요.','Browser only. Check alerts in the app or import one date at a time without amounts.')+'</p>'
    }
    body.innerHTML='<form id="planForm" class="sp-form">'+fields+'</form>'
    const form=get('planForm'), input=form.elements
    const tokens=()=>input.currency?.value==='token'
    const actual=()=>actualRecord(p,cash?'cash':input.used.value,input.actual.valueAsNumber,tokens())
    const selected=()=>cash?'cash':input.method.value
    if (recording) {
      const update=()=>{
        const stable=!cash&&input.used.value==='stable'
        if(!cash) {
          input.currency.closest('label').hidden=!stable || !p.unitRate
          if(!stable)input.currency.value='krw'
        }
        input.actual.step=tokens()?'0.000001':'1'
        input.actual.max=tokens()?'1000000000':'100000000000000'
        get('actualLabel').textContent=tokens()?
          L('이전비 포함 차감 수량 · 저장 당시 단가 ','Units including transfer fee · saved unit rate ')+money(p.unitRate):
          cash?L('실제 입금액 (원)','Received (KRW)'):!stable?L('실제 청구액 (원)','Actual charge (KRW)'):
          p.unitRate?L('실제 차감액의 원화 가치 (원)','Value spent (KRW)'):L('저장 단가 없음 · 실제 원화 가치 (원)','No saved price · value spent (KRW)')
        const r=actual()
        let hint=''
        if(r){
          hint=money(r.actual)+' · '+L('계획 대비 ','Against plan ')+change(r.actual-r.expected)
          if(r.used!==r.planned)hint+=r.sameEstimate!=null?
            L(' · 사용 수단 예상 대비 ',' · Against used method estimate ')+change(r.actual-r.sameEstimate):
            L(' · 사용 수단의 저장 예상액 없음',' · No estimate for used method')
        }
        get('spDelta').textContent=hint
      }
      if(!cash)input.used.onchange=input.currency.onchange=()=>{input.actual.value='';update()}
      input.actual.oninput=update
      update()
    } else if(!removing) {
      const update=()=>{
        const method=selected(),stable=method==='stable'
        const item=savedEstimate(p,method,quotes)
        let text=(p?.method===method?savedLabel:L('현재 예상액 ','Current estimate '))+money(item?.original)
        if(cash||stable)text+=L(' · 이전비 ',' · Transfer fee ')+s.move+' '+coin
        if(!cash) {
          get('planCoinGroup').hidden=!stable
          const enabled=stable&&input.combine.checked
          get('planOpening').hidden=!enabled
          input.opening.required=enabled
          input.opening.disabled=!enabled
          if(stable&&!enabled&&s.balance!=null)text+=L(' · 입력한 잔액도 이 한 건에 저장해요.',' · Entered balance is saved with this plan only.')
        }
        get('planPreview').textContent=text
      }
      if(!cash)input.method.onchange=input.combine.onchange=update
      update()
    }
    get('alertSheetFoot').innerHTML='<button class="btn-primary sheet-cta" type="submit" form="planForm">'+submit+'</button>'
    form.onsubmit=e=>{
      e.preventDefault()
      if (JSON.stringify(readPlans())!==JSON.stringify(plans)) {close();render();return toast(L('일정이 바뀌었어요. 다시 확인해 주세요.','Plans changed. Please reopen.'))}
      if (removing) return commit(plans.filter(x=>x!==p))
      const f=new FormData(form)
      if (recording) {
        const record=actual()
        if(!record)return toast(L('입력한 단위와 금액을 확인해 주세요.','Check the unit and amount.'))
        applyRecord(plans,p,record,quoteOptions(s,read,fresh))
      } else {
        const due=f.get('date'), route=selected()
        const basis=savedEstimate(p,route,quotes)
        const current=quoteOptions(s,read,fresh)
        if (!basis || (p?.method!==route && (p?.reconciliation || (!p && state().manualPrice!=null) ||
          current.estimates[route]!==basis.original)))return toast(L('시세를 다시 확인해 주세요.','Refresh quotes.'))
        const item=p||{id:crypto.randomUUID(),records:[]}
        const terms={...s}
        const combine=route==='stable' && f.has('combine')
        if(!cash && (route!=='stable'||combine))terms.balance=null
        Object.assign(item,basis,{s:terms,date:due,anchor:p?.date===due?p.anchor:Number(due.slice(-2)),monthly:f.has('monthly'),remind:f.has('remind'),limit:Number(f.get('limit'))})
        if(!cash) {
          item.reason=f.get('reason')
          if(!reasons.includes(item.reason))return
          if(combine&&!validBalance(input.opening.valueAsNumber))return toast(L('잔액을 소수점 아래 여섯 자리까지 입력하세요.','Enter a balance with up to six decimal places.'))
          setSharedBalance(plans,item,combine?input.opening.valueAsNumber:null)
        }
        if(!p)plans.push(item)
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
