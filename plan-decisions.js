import {estimate, nextDate, required, validInputs} from './payments.js'
import {requiredUnits} from './holdings.js'

export const methods = ['stable','general','travel']
export const reasons = ['','cost','balance','benefits','convenience','acceptance','refund']
const positive = x => Number.isFinite(x) && x>0 && x<=1e14
export const validBalance = x => Number.isFinite(x) && x>=0 && x<=1e9 && Math.round(x*1e6)/1e6===x
const day = 86400000
const scale = 1e6

// A credit/travel estimate needs its own rate and eligibility, not the coin transfer cost.
export function eligible(s,method) {
  if(!s || (s.mode==='cash' ? method!=='cash' : !methods.includes(method)))return false
  if(method==='stable' || method==='cash')return validInputs(s)
  const general=method==='general'
  return (general?s.ownCredit:s.ownTravel)!==false &&
    validInputs({...s,move:0,conversion:0,fxFee:0,exitCb:'fee',ownCredit:general,ownTravel:!general})
}

export function quoteOptions(s,read,fresh) {
  const values=estimate(s,read)
  const estimates={}
  for (const method of (s.mode==='cash'?['cash']:methods)) {
    if (eligible(s,method) && positive(values?.[method]) && fresh(required(s,method),s))
      estimates[method]=values[method]
  }
  return {estimates,unitRate:estimates.stable || estimates.cash ? values.krw : null}
}

export function validDecision(p) {
  if(!p || !eligible(p.s,p.method) || !Number.isFinite(p.original) || p.original<=0 ||
    (p.reason!=null && !reasons.includes(p.reason)))return false
  if(!positive(p.unitRate) && !(p.unitRate==null && ['general','travel'].includes(p.method)))return false
  if(p.sharedBalance!=null && (p.method!=='stable'||!validBalance(p.sharedBalance)))return false
  return Array.isArray(p.records) && p.records.every(r=>r &&
    (r.planned==null || methods.includes(r.planned)) && (r.used==null || methods.includes(r.used)) &&
    (r.reason==null || reasons.includes(r.reason)) && (r.sameEstimate==null ||
      (Number.isSafeInteger(r.sameEstimate)&&r.sameEstimate>=0)))
}

// Changing the payment choice starts a new estimate. Editing only a date must keep the old one.
export function savedEstimate(p,method,quotes) {
  if (p?.method===method) return {
    method, original:p.original, unitRate:p.unitRate, estimates:p.estimates || {[method]:p.original}, carried:!!p.carried
  }
  if(!positive(quotes.estimates[method]))return null
  return {method,original:quotes.estimates[method],unitRate:quotes.unitRate,estimates:quotes.estimates,carried:false}
}

export function actualRecord(p,used,value,token=false) {
  if(p.method==='cash'?used!=='cash':!methods.includes(used))return null
  if(!Number.isFinite(value)||value<0||value>1e14)return null
  if(token ? used!=='stable'||!positive(p.unitRate)||!validBalance(value) : !Number.isSafeInteger(value))return null
  const actual=token?Math.round(value*p.unitRate):value
  if(!Number.isSafeInteger(actual)||actual>1e14)return null
  const r={date:p.date,actual,expected:Math.round(p.original),units:token?value:null}
  if(used!=='cash') {
    Object.assign(r,{planned:p.method,used,reason:p.reason||''})
    const same=used===p.method?p.original:p.estimates?.[used]
    if(positive(same))r.sameEstimate=Math.round(same)
  }
  return r
}

// One explicitly linked balance per coin, location and (for prepaid funds) product.
// Do not infer a shared wallet from matching amounts or ask for an account identifier.
export function sameSource(a,b) {
  return a.coinSel===b.coinSel && (a.location||'unspecified')===(b.location||'unspecified') &&
    (a.location!=='card'||(a.product||'')===(b.product||''))
}
export function linked(plans,s) {
  return plans.filter(q=>q.method==='stable' && !q.done && validBalance(q.sharedBalance) && sameSource(s,q.s))
}
export function setSharedBalance(plans,p,balance) {
  if(balance==null) {
    delete p.sharedBalance
    delete p.reviewBalance
    return
  }
  if(p.method!=='stable'||!validBalance(balance))throw new RangeError('balance')
  p.sharedBalance=balance
  for(const member of linked(plans,p.s)) {
    member.sharedBalance=balance
    delete member.reviewBalance
  }
}

export function applyRecord(plans,p,record,quotes) {
  if(record.used==='stable' && p.sharedBalance!=null) {
    // A new debit invalidates the shared opening balance. Never infer a new account balance.
    for(const member of linked(plans,p.s))member.reviewBalance=true
  }
  p.records.unshift(record)
  if(!p.monthly) {
    p.done=true
    delete p.sharedBalance
    delete p.reviewBalance
    return
  }
  p.date=nextDate(p.date,p.anchor)
  const next=savedEstimate(null,p.method,quotes)
  if(next)Object.assign(p,next)
  else p.carried=true
}

function period(rows,balance) {
  if(!rows.length)return {count:0}
  if(rows.some(row=>row.units==null))return {count:rows.length,unavailable:true}
  const start=BigInt(Math.round(balance*scale))
  let total=0n,first=null
  for(const row of rows){
    total+=BigInt(row.units)
    if(!first && total>start)first=row.date
  }
  const value=Number(total-start)
  if(!Number.isSafeInteger(value))return {count:rows.length,unavailable:true}
  return {count:rows.length,first,shortage:Math.max(0,value)/scale,left:Math.max(0,-value)/scale}
}

// Only scheduled occurrences in [today, today + horizon) count. Never add the balances.
export function forecasts(plans,today,unitsFor) {
  const groups=[]
  for(const p of plans) {
    const offset=(Date.parse(p.date)-Date.parse(today))/day
    if(p.done || p.method!=='stable' || !validBalance(p.sharedBalance) || !(offset>=0&&offset<30))continue
    let g=groups.find(x=>sameSource(x.s,p.s))
    if(!g) {
      g={s:p.s,balance:p.sharedBalance,review:false,rows:[]}
      groups.push(g)
    }
    if(p.reviewBalance||g.balance!==p.sharedBalance)g.review=true
    const raw=unitsFor(p)
    const micros=positive(raw)?Math.round(requiredUnits(raw)*scale):null
    g.rows.push({date:p.date,offset,units:Number.isSafeInteger(micros)?micros:null})
  }
  return groups.map(({s,balance,review,rows})=>{
    rows.sort((a,b)=>a.offset-b.offset)
    if(review)return {s,balance,review}
    return {s,balance,week:period(rows.filter(x=>x.offset<7),balance),month:period(rows,balance)}
  })
}
