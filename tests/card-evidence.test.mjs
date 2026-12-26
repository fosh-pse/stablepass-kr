import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read = name=>readFileSync(new URL('../'+name,import.meta.url),'utf8')
const data=JSON.parse(read('data/cards.json'))
const find=id=>data.cards.find(c=>c.id===id)
test('the fallback and the 15 issuer references match, without referral links',()=>{
  const inline=read('app.js').split('/*__CARDS_START__*/')[1].split('/*__CARDS_END__*/')[0]
  assert.deepEqual(JSON.parse(inline),data)
  assert.equal(new Set(data.cards.map(c=>c.id)).size,15)
  for(const c of data.cards){
    for(const ref of [c.koreaSource,c.officialUrl]){
      const u=new URL(ref)
      assert.equal(u.protocol,'https:')
      assert.doesNotMatch(u.search,/referr|invite|affiliate/i)
    }
  }
})
test('residence, physical conditions and observed results are separate',()=>{
  const groups={}
  for(const {id,status,eligibility:e} of data.cards){
    ;(groups[status]??=[]).push(id)
    assert.equal(e.delivery,'unknown')
    assert.equal(e.issued,'unknown')
    assert.equal(e.domesticUse,'unknown')
    assert.equal(status==='verified',['listed','premium'].includes(e.physical))
    if(status==='conditional')assert.ok(['guide','listed'].includes(e.residence))
  }
  assert.deepEqual(groups.verified,['etherfi','bitget','plasma'])
  assert.deepEqual(groups.conditional,['coca','tria','solid'])
  assert.equal(find('kast').eligibility.residence,'app')
  assert.equal(find('bybit').eligibility.residence,'conflict')
  assert.equal(find('plasma').eligibility.physical,'premium')
  assert.doesNotMatch(JSON.stringify(find('plasma')),/한국 미지원|Not available in Korea/)
})
