import {test} from 'node:test'
import assert from 'node:assert/strict'
import {usable,referenceOnly} from '../market.js'

const ref=(day,overrides={})=>({source:'Frankfurter · ECB',status:'fresh',
  value:1400,asOf:Date.parse(day+'T00:00:00Z'),...overrides})

test('ECB expiration follows the next TARGET workday and is capped for a missed publication',()=>{
  for(const [day,until] of [['2026-12-24','2026-12-28'],['2027-03-25','2027-03-30'],
    ['2027-02-05','2027-02-08'],['2026-12-31','2027-01-04']]){
    const cutoff=Date.parse(until+'T17:00:00Z')
    for(const q of [ref(day),ref(day,{status:'cache'}),ref(day,{status:'history',source:'수집 기록',provider:'ECB via Frankfurter'})]){
      assert.ok(usable('fx',q,cutoff-1))
      assert.ok(referenceOnly(q,cutoff-1))
      assert.ok(!usable('fx',q,cutoff))
    }
    assert.ok(!usable('fx',ref(day,{source:'ExchangeRate-API'}),cutoff-1))
    assert.ok(!usable('fx',ref(day,{status:'history',source:'수집 기록'}),cutoff-1))
  }
})
test('Christmas weekend retains the dated reference, rejecting holiday and future stamps',()=>{
  const start=Date.parse('2026-12-27T00:15:00Z')
  for(let h=0;h<41;h++) assert.ok(usable('fx',ref('2026-12-24'),start+h*3600000))
  for(const day of ['2026-12-23','2026-12-25','2026-12-26','2026-12-28'])
    assert.ok(!usable('fx',ref(day),start))
})
