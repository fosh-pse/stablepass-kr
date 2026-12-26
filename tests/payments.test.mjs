import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults, estimate, nextDate, calendarFile, validInputs, required, todayKst} from '../payments.js'

const quotes={fx:1400,usdc:1,usdt:0.98,upbitUsdc:1410,upbitUsdt:1390}
const calc=(overrides={},source=quotes)=>estimate({...defaults,...overrides},k=>source[k]??null)
const near=(x,y)=>assert(Math.abs(x-y)<0.000001)
test('same USD charge. Transfer is charged once. Rewards never change the price',()=>{
  const a=calc({move:0.5,conversion:0.1,exitCb:'inc',reward:3,cap:1500})
  near(a.units,100.6)
  near(a.general,143080)
  near(a.stable,141846)
  assert.equal(a.travel,140000)
  assert.equal(a.potential,1500)
  assert.equal(a.stable,calc({move:0.5,conversion:0.1}).stable)
  assert.equal(calc().potential,null)
})
test('local KRW purchase uses KRW amount, token price, FX fee and selected coin',()=>{
  const a=calc({amount:140000,exitCur:'KRW',coinSel:'usdt',fxFee:1.5})
  near(a.units,101.5/0.98)
  near(a.stable,101.5/0.98*1390)
  assert.equal(a.general,140000)
})
test('cash-out ignores USD and deducts token transfer before sale and bank fee once',()=>{
  const s={mode:'cash',move:1}
  assert.deepEqual(required({...defaults,...s}),['upbitUsdc'])
  const a=calc(s,{upbitUsdc:1410})
  near(a.cash,99*1410*0.9995-1000)
  assert.equal(a.stable,undefined)
  assert.equal(calc({...s,amount:1}).cash,null)
  assert.equal(calc({...s,wire:150000}).cash,null)
})
test('missing quotes and invalid amounts do not create fabricated prices',()=>{
  assert.equal(calc({},{}).stable,null)
  assert.equal(calc({},{fx:1400}).general,143080)
  for(const amount of [0,-1,Infinity,NaN,1e10,'1']) assert.equal(calc({amount}),null)
  assert.equal(validInputs({...defaults,move:null}),false)
  assert.equal(calc({wire:-1}),null)
})
test('month end uses original anchor including leap years and KST midnight',()=>{
  assert.equal(nextDate('2027-01-31',31),'2027-02-28')
  assert.equal(nextDate('2027-02-28',31),'2027-03-31')
  assert.equal(nextDate('2028-01-31',31),'2028-02-29')
  assert.equal(todayKst(Date.parse('2026-12-31T15:00:00Z')),'2027-01-01')
})
test('calendar is one occurrence at 9am KST with explicit reminder opt-in',()=>{
  const plain=calendarFile('sample','2027-02-01',false)
  assert.match(plain,/DTSTART:20270201T000000Z/)
  assert.doesNotMatch(plain,/VALARM|RRULE|USDC|KRW/)
  assert.match(calendarFile('sample','2027-02-01',true),/TRIGGER:-P1D/)
})
