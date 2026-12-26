import {defaults, limits, holdingKey} from './payments.js'

const locations=['unspecified','exchange','wallet','card']
const number=x=>x.toLocaleString('en-US',{maximumFractionDigits:6})
const locationText=L=>[L('선택 안 함','Not set'),L('거래소','Exchange'),L('개인 지갑','Wallet'),L('이미 충전','Preloaded')]
const balanceOK=x=>Number.isFinite(x)&&x>=0&&x<=1e9

export function requiredUnits(units) {
  return Math.ceil(units*1e6-Number.EPSILON*units*2e6)/1e6
}

export function budget(s,units) {
  if(!balanceOK(s.balance)||!Number.isFinite(units)||units<=0) return null
  // Quote requirements to a full millionth without overstating an available balance.
  const needed=Math.round(requiredUnits(units)*1e6)
  return (Math.round(s.balance*1e6)-needed)/1e6
}

export function useProduct(s,id) {
  if(id===s.product)return
  if(s.location==='card') {
    s.holdings??={}
    s.holdings[holdingKey(s)]=s.balance
  }
  s.product=id
  if(s.location==='card')s.balance=s.holdings[holdingKey(s)]??null
  s.rateGuide=''
  s.conversion=id?null:defaults.conversion
  s.fxFee=id?null:defaults.fxFee
  s.exitCb='fee'
  s.reward=s.cap=0
}

export function applyGuide(s) {
  if(s.product==='etherfi') s.fxFee=0.5
  else if(s.product==='bitget') s.fxFee=1.7
  else return
  s.rateGuide=s.product
}

// Store exactly one payment profile. Manual quotes, account details and bill amounts are excluded.
export function snapshot(s) {
  const fields=['coinSel','location','balance','product','ownCredit','ownTravel','move','moveSource',
    'conversion','fxFee','rateGuide','general','travel']
  return Object.fromEntries(fields.map(k=>[k,s[k]]))
}

export function restoreProfile(p,cards) {
  if(!p||!locations.includes(p.location)||!['usdc','usdt'].includes(p.coinSel)||
    ![p.ownCredit,p.ownTravel].every(x=>typeof x==='boolean')||
    (p.balance!==null&&!balanceOK(p.balance))||!['example','input','funded'].includes(p.moveSource)||
    (p.product!==''&&!cards.some(c=>c.id===p.product))||
    !['','bitget','etherfi'].includes(p.rateGuide)||
    (p.rateGuide && (p.rateGuide!==p.product || p.fxFee!==(p.product==='etherfi'?0.5:1.7)))||
    (p.location==='card' && (p.move!==0||p.moveSource!=='funded'))||
    (p.location!=='card' && p.moveSource==='funded')||
    (p.moveSource==='example' && (p.move!==0||p.location!=='unspecified'))||
    ['move','conversion','fxFee','general','travel'].some(k=>p[k]!==null&&(!Number.isFinite(p[k])||p[k]<0||p[k]>limits[k]))) return null
  return snapshot(p)
}

export function balanceText(s,units,L) {
  const delta=budget(s,units)
  if(delta==null)return ''
  const value=number(Math.abs(delta))+' '+s.coinSel.toUpperCase()
  return delta<0?L(value+' 부족',value+' short'):L('결제 후 '+value+' 남음',value+' left')
}

export function walletPanel(s,L,{cards,card,esc,name,status,pair,saved}) {
  const option=(v,label,current)=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(label)+'</option>'
  const check=(key,label)=>'<label class="sp-check"><input type="checkbox" data-have="'+key+'"'+(s[key]?' checked':'')+'>'+label+'</label>'
  const loc=locationText(L)
  const guided=card && ['bitget','etherfi'].includes(s.product)
  const text=card?'<div class="sp-terms"><b>'+esc(status(card.status))+' · '+esc(card.checkedAt)+'</b><p>'+esc(pair(card.spendFee))+'</p><p>'+esc(pair(card.fxFee))+'</p>'+
    '<button class="sp-link" type="button" data-open-card="'+esc(card.id)+'">'+L('근거와 제한 확인','Evidence and restrictions')+'</button>'+
    (guided&&s.exitCur==='KRW'?'<button type="button" class="sp-link" data-guide>'+
       (card.id==='bitget'?L('APAC 환전 1.7% 적용','Apply APAC FX 1.7%'):L('Core 가산 0.5% 적용','Apply Core markup 0.5%'))+'</button>':'')+
    '<p>'+L('추가 요율만 적용할 수 있어요. 전환율과 실제 환율 차이는 명세서 기준으로 확인하세요.','Only the markup can be applied. Check your conversion rate and statement FX.')+'</p></div>':''
  return '<div class="sp-fields"><label class="sp-input">'+L('보관 위치','Funding source')+
    '<select id="funding">'+locations.map((k,i)=>option(k,loc[i],s.location)).join('')+'</select></label>'+
    '<label class="sp-input">'+L('보유 수량','Balance')+' ('+s.coinSel.toUpperCase()+')<input id="holdings" inputmode="decimal" type="number" placeholder="'+L('선택','Optional')+'" min="0" step="0.000001" max="1000000000" value="'+(s.balance??'')+'"></label></div>'+
    '<label class="sp-input sp-product-field">'+L('코인 카드 조건','Crypto card terms')+'<select id="myProduct">'+option('',L('직접 설정','Custom'),s.product)+
    cards.map(c=>option(c.id,name(c)+' · '+status(c.status),s.product)).join('')+'</select></label>'+text+
    '<div class="sp-methods">'+check('ownCredit',L('일반 카드와 비교','Credit'))+check('ownTravel',L('트래블카드와 비교','Travel'))+'</div>'+
    '<p class="sp-help">'+L('보유 수량과 조건은 직접 입력해요. 저장하면 이 브라우저에서만 다시 불러와요.','Manually entered balance and terms. Saving keeps one profile in this browser.')+'</p>'+
    '<div class="sp-actions"><button type="button" class="sp-link" data-remember>'+L(saved?'내 조건 덮어쓰기':'내 조건 저장',saved?'Replace saved terms':'Save my terms')+'</button>'+
    (saved?'<button type="button" class="sp-link" data-forget>'+L('저장한 조건 삭제','Delete saved terms')+'</button>':'')+'</div>'
}

export function holdingsResult(s,c,L,info) {
  if(s.mode==='cash')return ''
  const {card,status,esc,name}=info
  const balance=balanceText(s,c?.units,L)
  const location=locationText(L)[locations.indexOf(s.location)]
  const terms=card?esc(name(card))+' · '+esc(status(card.status)):''
  const context=[terms,s.location==='unspecified'?'':location].filter(Boolean).join(' · ')
  const note=card?L('가정 계산이에요. 발급·코인 지원·승인 여부는 직접 확인하세요.','Simulation only. Verify eligibility, asset support and acceptance.'):''
  return (context?'<p class="sp-help">'+context+'</p>':'')+
    (balance?'<p class="sp-balance">'+balance+L(' · 입력 수량 기준',' · entered balance')+'</p>':'')+
    (note?'<p class="sp-help">'+note+'</p>':'')
}
