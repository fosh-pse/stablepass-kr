import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,switchRoute,validInputs,estimate,differences} from '../payments.js'
import {budget,useProduct,applyGuide,snapshot,restoreProfile} from '../holdings.js'
const rates={fx:1400,usdt:1,upbitUsdt:1410}
const quote=s=>estimate(s,k=>rates[k]??null)
const plan=()=>({...defaults,amount:200,coinSel:'usdt'})
test('balances and costs follow funding source, coin and mode',()=>{
  const s=plan()
  switchRoute(s,'location','exchange')
  assert.equal(s.move,null)
  s.balance=300
  s.move=1
  assert.equal(quote(s).stable,283410)
  assert.equal(budget(s,quote(s).units),99)
  switchRoute(s,'location','card')
  assert.equal(s.move,0)
  assert.equal(s.balance,null)
  s.balance=199.999999
  assert.equal(budget(s,quote(s).units),-0.000001)
  switchRoute(s,'location','wallet')
  assert.equal(s.move,null)
  switchRoute(s,'coinSel','usdc')
  switchRoute(s,'location','exchange')
  assert.equal(s.balance,null)
  switchRoute(s,'coinSel','usdt')
  assert.equal(s.balance,300)
  assert.equal(s.move,1)
})
test('rate guides never infer conversion, rewards, or fees for unrelated products',()=>{
  const s=plan()
  useProduct(s,'bitget')
  assert.equal(quote(s).stable,null)
  s.exitCur='KRW'
  applyGuide(s)
  assert.equal(s.fxFee,1.7)
  assert.equal(s.conversion,null)
  useProduct(s,'etherfi')
  assert.equal(s.fxFee,null)
  applyGuide(s)
  assert.equal(s.fxFee,0.5)
  useProduct(s,'kast')
  applyGuide(s)
  assert.equal(s.fxFee,null)
  assert.equal(quote(s).potential,null)
})
test('unavailable comparison methods cannot change the result',()=>{
  const s={...plan(),ownTravel:false,travel:null}
  assert.equal(validInputs(s),true)
  assert.equal(differences(quote(s))[0].diff,-4160)
  s.ownCredit=false
  assert.equal(differences(quote(s)).length,0)
})
test('profile allowlist drops bill, quotes, other wallets and invalid stored terms',()=>{
  const s={...plan(),manualPrice:1350,balance:300}
  const p=snapshot(s)
  assert.equal('amount' in p || 'manualPrice' in p || 'holdings' in p,false)
  assert.deepEqual(restoreProfile(p,[]),p)
  for(const bad of [{balance:'0'},{balance:-1},{product:'unknown'},{location:'card',move:1},{move:1e7},{moveSource:'other'}])
    assert.equal(restoreProfile({...p,...bad},[]),null)
})

import {requiredUnits} from '../holdings.js'
import {planTerms} from '../plans.js'
test('preloaded balances stay with each individual card and cash plans exclude them',()=>{
  const s=plan()
  switchRoute(s,'location','card')
  useProduct(s,'etherfi')
  s.balance=300
  useProduct(s,'bitget')
  assert.equal(s.balance,null)
  useProduct(s,'etherfi')
  assert.equal(s.balance,300)
  switchRoute(s,'mode','cash')
  const p=planTerms(s)
  assert.ok(validInputs(p))
  assert.ok(!('balance' in p || 'product' in p || 'holdings' in p))
})
test('required units round up consistently with the available balance',()=>{
  const units=200/0.9999
  assert.equal(requiredUnits(units),200.020003)
  assert.equal(budget({balance:200.020002},units),-0.000001)
  assert.equal(budget({balance:200.020003},units),0)
})
