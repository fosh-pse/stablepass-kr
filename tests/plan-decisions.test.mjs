import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults,estimate} from '../payments.js'
import {planTerms} from '../plans.js'
import {quoteOptions,savedEstimate,validDecision,actualRecord,applyRecord,linked,setSharedBalance,forecasts} from '../plan-decisions.js'

const today='2026-12-26'
const read=k=>({fx:1400,usdt:1,upbitUsdt:1410,usdc:1,upbitUsdc:1400}[k]??null)
const live=()=>true
const terms=(extra={})=>planTerms({...defaults,coinSel:'usdt',amount:200,location:'exchange',balance:300,move:1,moveSource:'input',...extra})
const plan=(date=today,method='stable',s=terms())=>({
  ...savedEstimate(null,method,quoteOptions(s,read,live)),s,date,anchor:Number(date.slice(-2)),records:[],reason:'cost'
})
const units=p=>estimate(p.s,read).units
const shared=(date,s)=>({...plan(date,'stable',s),sharedBalance:300})

test('choices use the saved fees and preserve a distinct baseline for the actual method',()=>{
  const p=plan(today,'travel')
  assert.equal(p.original,280000)
  assert.deepEqual(p.estimates,{stable:283410,general:286160,travel:280000})
  const r=actualRecord(p,'general',286500)
  assert.equal(r.actual-r.expected,6500)
  assert.equal(r.actual-r.sameEstimate,340)
  assert.deepEqual([r.planned,r.used,r.reason],['travel','general','cost'])
  assert.ok(validDecision({...p,records:[r]}))
})

test('non-coin routes only require their own inputs and fresh FX for dollar payments',()=>{
  const s=terms({move:null,conversion:null,ownTravel:false})
  const opts=quoteOptions(s,read,keys=>keys.length===1&&keys[0]==='fx')
  assert.deepEqual(opts,{estimates:{general:286160},unitRate:null})
  assert.ok(validDecision({...savedEstimate(null,'general',opts),s,records:[]}))
  assert.equal(savedEstimate(null,'travel',opts),null)
  assert.deepEqual(quoteOptions(s,read,()=>false).estimates,{})
  const local=terms({exitCur:'KRW',amount:300000,move:null})
  assert.deepEqual(quoteOptions(local,()=>null,keys=>!keys.length).estimates,{travel:300000,general:300000})
})

test('original plans without a reason or additional snapshots are readable without guessing',()=>{
  const old={s:terms(),method:'stable',date:today,original:283410,unitRate:1410,records:[{date:today,actual:270000,expected:283410}]}
  assert.ok(validDecision(old))
  const r=actualRecord(old,'travel',280000)
  assert.equal(r.sameEstimate,undefined)
  assert.equal(r.reason,'')
  assert.equal(actualRecord(old,'stable',201,true).actual,283410)
  assert.equal(actualRecord(old,'general',200,true),null)
  assert.equal(actualRecord(old,'cash',128000),null)
  assert.equal(actualRecord(old,'stable',200.0000001,true),null)
  assert.equal(validDecision({...old,reason:'free text'}),false)
})

test('editing a schedule keeps its estimate, changing routes needs a new quote',()=>{
  const p=plan(today,'general')
  const unavailable=quoteOptions(p.s,read,()=>false)
  assert.equal(savedEstimate(p,'general',unavailable).original,286160)
  assert.equal(savedEstimate(p,'travel',unavailable),null)
  const second=quoteOptions(p.s,k=>k==='fx'?1500:read(k),live)
  assert.equal(savedEstimate(p,'travel',second).original,300000)
  assert.equal(savedEstimate(p,'general',second).original,286160)
})

test('recording offline advances a monthly plan with the previous baseline, crediting no balance',()=>{
  const p=shared('2027-01-31'),q=shared('2027-02-04')
  p.monthly=true
  applyRecord([p,q],p,actualRecord(p,'stable',201,true),quoteOptions(p.s,read,()=>false))
  assert.equal(p.date,'2027-02-28')
  assert.equal(p.carried,true)
  assert.equal(p.original,283410)
  assert.equal(p.records[0].date,'2027-01-31')
  assert.equal(forecasts([p,q],'2027-02-01',units)[0].review,true)
  setSharedBalance([p,q],p,99)
  assert.equal(q.sharedBalance,99)
  assert.equal(forecasts([p,q],'2027-02-01',units)[0].month.shortage,303)
})

test('a recurring card estimate rolls forward on fresh FX without needing the token price',()=>{
  const p=plan('2027-02-28','general')
  p.anchor=31
  p.monthly=true
  const next=quoteOptions(p.s,k=>k==='fx'?1500:null,keys=>keys.length===1)
  applyRecord([p],p,actualRecord(p,'travel',280000),next)
  assert.equal(p.date,'2027-03-31')
  assert.equal(p.original,306600)
  assert.equal(p.unitRate,null)
  assert.equal(p.records[0].expected,286160)
  assert.equal(actualRecord(p,'stable',201,true),null)
  assert.ok(validDecision(p))
})

test('cash-out remains private, cannot select a card, and never participates in forecasts',()=>{
  const p=plan(today,'cash',terms({mode:'cash'}))
  assert.ok(validDecision(p))
  assert.deepEqual(Object.keys(p.estimates),['cash'])
  assert.equal(actualRecord(p,'general',2000),null)
  assert.throws(()=>setSharedBalance([p],p,300),RangeError)
  assert.ok(!('balance' in p.s))
  applyRecord([p],p,actualRecord(p,'cash',270000),{})
  assert.ok(p.done)
  assert.ok(validDecision(p))
})

test('one opening balance is counted once across two explicit purchases, never across matching snapshots alone',()=>{
  const a=plan('2026-12-27'),b=plan('2026-12-28')
  const rows=[b,a]
  assert.deepEqual(forecasts(rows,today,units),[])
  setSharedBalance(rows,a,300)
  assert.equal(forecasts(rows,today,units)[0].week.left,99)
  setSharedBalance(rows,b,300)
  assert.deepEqual(forecasts(rows,today,units)[0].week,{count:2,first:'2026-12-28',shortage:102,left:0})
  setSharedBalance(rows,b,null)
  assert.equal(forecasts(rows,today,units)[0].month.left,99)
})

test('forecast windows include today and end on days 6 and 29 in Korean time',()=>{
  const rows=['2026-12-25',today,'2027-01-01','2027-01-02','2027-01-24','2027-01-25'].map(d=>shared(d))
  rows.push({...shared(today),done:true},plan(today,'travel'))
  const [g]=forecasts(rows,today,units)
  assert.equal(g.week.count,2)
  assert.equal(g.week.first,'2027-01-01')
  assert.equal(g.month.count,4)
  assert.equal(g.month.shortage,504)
})

test('linked plans never mix coins, wallet locations or individually prepaid cards',()=>{
  const p=shared(today)
  const rows=[p,...[{coinSel:'usdc'},{location:'wallet'},{location:'card',product:'a'},{location:'card',product:'b'}].map(x=>shared(today,terms(x)))]
  assert.equal(forecasts(rows,today,units).length,5)
  assert.equal(linked(rows,p.s).length,1)
  setSharedBalance(rows,p,510)
  assert.deepEqual(rows.map(x=>x.sharedBalance),[510,300,300,300,300])
})

test('missing quotes pause only the affected window and fractional units round up per transaction',()=>{
  const a=shared(today),b=shared('2027-01-03')
  const [g]=forecasts([a,b],today,p=>p===a?1.0000001:null)
  assert.equal(g.week.left,298.999999)
  assert.equal(g.month.unavailable,true)
  b.sharedBalance=50
  assert.equal(forecasts([a,b],today,units)[0].review,true)
})

test('a different actual method leaves the linked balance untouched',()=>{
  const a=shared(today),b=shared(today)
  applyRecord([a,b],a,actualRecord(a,'travel',280000),{})
  assert.equal(a.done,true)
  assert.equal(a.sharedBalance,undefined)
  assert.equal(forecasts([a,b],today,units)[0].week.left,99)
})
