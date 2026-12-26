import test from 'node:test'
import assert from 'node:assert/strict'
import {reconcile,reconciliationSummary,refundExample} from '../reconciliation.js'

const plan = {method:'stable',date:'2026-12-20',original:281400,unitRate:1400,
  s:{amount:200,coinSel:'usdt',exitCur:'USD'}}
const row = {phase:'full',authorizedOn:'2026-12-20',postedOn:'2026-12-21',
  postedAsset:'USDT',debit:'201',fee:'1',postedRate:'1410',
  canceledOn:'2026-12-22',returnedOn:'2026-12-24',returnAsset:'USDT',
  credited:'200',feeBack:'0',returnRate:'1390',reversal:'2000'}
const run = changes => reconcile(plan,{...row,...changes})
const check = r => {
  assert.equal(r.ok,true)
  assert.equal(r.net,r.posted-r.received)
  assert.equal(r.net,r.remainingPrincipal+r.retainedFee+r.rateGap+r.amountGap)
}

test('full cancellation values each debit and credit once, reporting rewards separately',()=>{
  const r = run()
  const example=refundExample()
  assert.deepEqual(reconcile(example,example.reconciliation),r)
  check(r)
  assert.equal(r.posted,283410)
  assert.equal(r.postedDelta,2010)
  assert.equal(r.net,5410)
  assert.equal(r.retainedFee,1410)
  assert.equal(r.rateGap,4000)
  assert.equal(r.rewardReversed,2000)
  assert.equal(run({reversal:''}).net,r.net)
  assert.equal(run({reversal:''}).rewardReversed,null)
})
test('partial refund allocates principal only and counts returned fees inside credit',()=>{
  const r = run({phase:'partial',canceledAmount:'50',feeBack:'0.25',credited:'50.25'})
  check(r)
  assert.equal(r.remainingPrincipal,211500)
  assert.equal(r.retainedUnits,0.75)
  assert.equal(r.amountGap,0)
  const less = run({phase:'partial',canceledAmount:'50',credited:'49'})
  check(less)
  assert.equal(less.amountGap,1390)
})
test('different assets compare values at refund date and allow price gains',()=>{
  const r = run({returnAsset:'KRW',repriced:'1450',credited:'290000',returnRate:undefined})
  check(r)
  assert.equal(r.net,-6590)
  assert.equal(r.rateGap,-8000)
  assert.equal(run({returnAsset:'KRW',repriced:'1450',credited:'290001'}).reason,'over')
  assert.equal(run({returnAsset:'USDC',repriced:''}).field,'repriced')
  check(run({returnAsset:'USDC',repriced:'1400',credited:'200.5'}))
  check(run({postedAsset:'KRW',debit:'284000',fee:'2000',postedRate:undefined}))
  check(run({returnRate:'1450'}))
})
test('partial KRW posting allocates whole won and keeps exact integer totals',()=>{
  const p = {...plan,s:{amount:300,exitCur:'KRW',coinSel:'usdt'}}
  const r = reconcile(p,{...row,phase:'partial',canceledAmount:'100',postedAsset:'KRW',debit:'310',
    fee:'9',credited:'100',returnAsset:'KRW'})
  check(r)
  assert.equal(r.remainingPrincipal,201)
  assert.equal(r.retainedFee,9)
  assert.equal(reconcile(p,{...row,phase:'partial',canceledAmount:'100.01'}).field,'canceledAmount')
  for (const canceledAmount of [0.01,2.67,18.23,199.99]) {
    check(run({phase:'partial',canceledAmount,postedRate:'1399.791213',debit:'201.03251',
      fee:'1.000001',feeBack:'0.001',returnRate:'1412.941',credited:canceledAmount}))
  }
})
test('invalid quantities, precision and over-refunds are rejected',()=>{
  for (const changes of [
    {postedAsset:'USDC'},{returnAsset:'Other'},{fee:201},{debit:'1e4'},{postedRate:0},
    {fee:[0]},{feeBack:{toString:null}},{credited:null},
    {returnRate:NaN},{feeBack:2},{feeBack:1,credited:0.5},{reversal:-1},{credited:'200.000001'},
    {credited:'1.0000001'},{credited:0},{fee:''},{feeBack:''},{debit:1e9,postedRate:1e9},
    {phase:'partial',canceledAmount:200},{phase:'pending',canceledAmount:201},
    {phase:'partial',canceledAmount:'0.001'},{phase:'partial',canceledAmount:25,credited:26}
  ]) assert.equal(run(changes).ok,false,JSON.stringify(changes))
  check(run({debit:'200',fee:0,feeBack:undefined}))
  assert.equal(run({debit:'200',fee:0,returnRate:'1410'}).net,0)
})
test('invalid dates cannot pass and earlier stages ignore later amounts',()=>{
  for (const changes of [{authorizedOn:'2026-02-29'},{postedOn:'2026-12-19'},
    {canceledOn:'2026-12-20'},{returnedOn:'2026-12-21'}]) assert.equal(run(changes).ok,false)
  const minimal = {phase:'authorized',authorizedOn:plan.date}
  assert.equal(reconcile(plan,minimal).ok,true)
  assert.equal(reconcile(plan,{...minimal,phase:'void',canceledOn:plan.date}).posted,undefined)
  assert.equal(run({phase:'posted',credited:-1,canceledOn:''}).posted,283410)
  assert.equal(run({phase:'pending',canceledAmount:200,credited:201}).net,undefined)
  assert.equal(reconcile({...plan,method:'cash'},row).ok,false)
})
test('legacy plans stay empty and a recurring plan keeps the simulated period',()=>{
  assert.equal(reconciliationSummary(plan,ko=>ko),'')
  const base = run().base
  const recurring = {...plan,date:'2027-01-20',unitRate:1480,original:300000,
    reconciliation:{...row,base}}
  assert.equal(reconcile(recurring,recurring.reconciliation).postedDelta,2010)
  assert.match(reconciliationSummary(recurring,ko=>ko),/2026-12-20.*5,410원/)
  assert.match(reconciliationSummary(recurring,(_,en)=>en),/net cost ₩5,410/)
  assert.doesNotMatch(reconciliationSummary({...plan,reconciliation:{...row,credited:'<script>'}},ko=>ko),/script/)
})
