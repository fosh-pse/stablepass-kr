import {useProduct, applyGuide, snapshot, restoreProfile, walletPanel} from './holdings.js';
import {defaults, limits, switchRoute, estimate} from './payments.js';
import {calculator, resetFees} from './calculator.js';
import {createPlanner} from './plans.js';
import { loadMarket, usable, referenceOnly, upbitDelay } from './market.js';

/* =====================================================================
   스테이블패스 StablePass — app.js 스테이블패스 — 원화로 뺄까, 카드로 쓸까? (4탭 웹앱: 홈 · 비교 · 카드 · 안전)
   이미 보유한 USDC·USDT·해외 달러를 USD|KRW 통화 토글로 나란히 비교.
   무료 · 비수탁(Non-custodial) 정보 제공 목적 — 지갑 연결/송금/환전/결제 대행 기능 없음.
   Pure vanilla JS. No frameworks, no build step.
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     0. Embedded fallback snapshot (kept identical to data/benchmarks.json
        by the sync step; the fetched file takes precedence when reachable).
     ------------------------------------------------------------------ */
  var EMBEDDED_BENCH = /*__BENCH_START__*/{
  "meta": {
    "name": "StablePass · transfer assumptions",
    "asOf": "2026-12-26"
  },
  "gas": {
    "sol": {
      "cu": 20000,
      "baseLamports": 5000
    },
    "evmGasUnits": 65000
  },
  "compliance": {
    "travelRuleKrw": 1000000,
    "travelRuleNoticeDate": "2026-08-18",
    "travelRuleExpandDate": "2027-02-19",
    "geniusDate": "2027-01-18",
    "asOf": "2026-12-26"
  }
}/*__BENCH_END__*/;

  /* ------------------------------------------------------------------
     0b. Embedded stablecoin-card dataset (kept identical to data/cards.json
         by scripts/sync_cards.py — the mini-app / file:// copy has no data
         fetch, so this fallback is what it renders).
     ------------------------------------------------------------------ */
  var EMBEDDED_CARDS = /*__CARDS_START__*/{
  "meta": {
    "checkedAt": "2026-12-26",
    "note": "2026년 12월 26일 기준 공개 자료를 정리했어요. 지원국 표기는 개인별 발급 승인이나 국내 가맹점 결제를 보장하지 않아요. 미확인·출처 상충 항목은 신청 전에 공식 안내에서 확인하세요. 제휴나 발급 대행은 하지 않아요.",
    "noteEn": "Public information as of 26 Dec 2026. Country support does not guarantee approval or acceptance. Check unverified and conflicting details with the provider. No affiliation or card issuance."
  },
  "cards": [
    {
      "id": "etherfi",
      "name": "ether.fi Cash Card",
      "network": "Visa",
      "networkNote": [
        "해외 발급 Visa · 계약상 발급사 확인 필요",
        "International Visa · check the issuer in your agreement"
      ],
      "custody": "noncustodial",
      "korea": "possible",
      "koreaEvidence": [
        "공식 가상·실물 카드 지원국에 한국이 있어요. 거주지와 신원 확인, 내부 심사를 거쳐야 해요.",
        "South Korea is listed for both virtual and physical cards. Residency, identity and compliance checks apply."
      ],
      "koreaSource": "https://help.ether.fi/en/articles/758780-in-which-countries-is-the-ether-fi-card-available",
      "officialUrl": "https://www.ether.fi/cash",
      "checkedAt": "2026-12-26",
      "headline": [
        "Core 월 첫 $2,000까지 달러 결제 3% · ETHFI로 지급",
        "Core · 3% in ETHFI on the first $2,000 of eligible USD spend each month"
      ],
      "headline2": [
        "정산 후 7일간 잠겨요. 이후 직접 받아야 해요.",
        "Claim manually after a 7-day lock following settlement."
      ],
      "annual": [
        "Core 외 등급별 연회비는 신청 전 확인하세요.",
        "Check current membership charges for each tier before applying."
      ],
      "issueFee": [
        "한국 거주자 발급·배송 비용은 신청 화면에서 확인하세요.",
        "Check issuance and shipping fees for Korean residents in the application."
      ],
      "spendFee": [
        "USD·EUR 결제 추가 수수료 없음 · Borrow 모드 이용 시 이자 부과",
        "No extra issuer fee on USD/EUR purchases · interest applies in Borrow mode"
      ],
      "fxFee": [
        "환전이 필요한 Core 결제는 적용 기준환율에 0.5%를 더해요. 원화 결제 시 총 환전 비용은 정산 시점에 따라 달라져요.",
        "Core adds 0.5% to the applicable base FX rate when conversion is needed. Total KRW costs vary at settlement."
      ],
      "cashback": [
        "Core 달러 적격 지출 월 $2,000까지 3%, 다음 $1,000은 1%, 이후 0.5%. 정산 후 ETHFI로 바뀌며 7일 뒤 직접 수령해요.",
        "Core eligible USD spend per month earns 3% on the first $2,000, 1% on the next $1,000 and 0.5% thereafter. ETHFI is fixed at settlement and claimable after 7 days."
      ],
      "coins": [
        "USDC · USDT · USDT0 · EURC · eUSD · frxUSD · ZCHF · ETH/WETH · weETH · ETHFI · liquidUSD 등",
        "USDC · USDT · USDT0 · EURC · eUSD · frxUSD · ZCHF · ETH/WETH · weETH · ETHFI · liquidUSD and more"
      ],
      "chains": [
        "입금: Ethereum · Optimism · Arbitrum · Base · HyperEVM (+ Solana·Tron·Polygon 등 브리지 입금)",
        "Deposits: Ethereum · Optimism · Arbitrum · Base · HyperEVM (+ bridged deposits via Solana, Tron, Polygon and more)"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Wallet·Google Pay 추가 방법을 고객센터에서 안내",
        "Help Center guides for adding to Apple Wallet and Google Pay"
      ],
      "overseas": [
        [
          "USD·EUR 결제 추가 수수료 없음 · Borrow 모드 이용 시 이자 부과",
          "No extra issuer fee on USD/EUR purchases · interest applies in Borrow mode"
        ],
        [
          "Core 달러 적격 지출 월 $2,000까지 3%, 다음 $1,000은 1%, 이후 0.5%. 정산 후 ETHFI로 바뀌며 7일 뒤 직접 수령해요.",
          "Core eligible USD spend per month earns 3% on the first $2,000, 1% on the next $1,000 and 0.5% thereafter. ETHFI is fixed at settlement and claimable after 7 days."
        ]
      ],
      "domestic": [
        [
          "한국 지원국 표기 · 원화 환전 비용 별도",
          "Korea listed · KRW conversion costs apply"
        ],
        [
          "환전이 필요한 Core 결제는 적용 기준환율에 0.5%를 더해요. 원화 결제 시 총 환전 비용은 정산 시점에 따라 달라져요.",
          "Core adds 0.5% to the applicable base FX rate when conversion is needed. Total KRW costs vary at settlement."
        ]
      ],
      "cautions": [
        [
          "ETHFI 가격이 떨어지면 수령 시 원화 가치가 줄 수 있어요.",
          "ETHFI may lose value before you can claim it."
        ],
        [
          "담보 차입을 쓰면 이자와 담보 청산 위험이 있어요.",
          "Borrowing carries interest and liquidation risk."
        ],
        [
          "유로·스위스프랑은 적립 구간이 다르며 여러 통화의 월 지출을 합산해요.",
          "EUR and CHF have different thresholds. Monthly spend is shared across currencies."
        ]
      ],
      "issuerShort": [
        "운영 Ether.Fi SEZC(케이맨) · 발급 Third National(미국)",
        "Operator Ether.Fi SEZC (Cayman) · Issuer Third National (US)"
      ],
      "issuer": [
        "Third National(미국 푸에르토리코 머니트랜스미터 Nimbus LLC의 상호) — Visa 라이선스로 카드 발행 · 카드 인프라·Visa 일일 정산: Rain(Signify Holdings, Inc.) · 약관상 프로그램 법인: Ether.Fi Cash Inc. (이용자 계약: Ether.Fi SEZC)",
        "Third National (trading name of Nimbus LLC, a Puerto Rico money transmitter) under a Visa licence · card infrastructure and daily Visa settlement: Rain (Signify Holdings, Inc.) · programme entity in the card terms: Ether.Fi Cash Inc. (user agreement: Ether.Fi SEZC)"
      ],
      "operator": [
        "ether.fi · 결제 모드에 따라 보유 자산을 쓰거나 담보를 바탕으로 차입할 수 있어요.",
        "ether.fi · Depending on the payment mode, users spend existing assets or borrow against collateral."
      ],
      "issuerSource": "https://etherfi.gitbook.io/etherfi/legal/ether.fi-legal/ether.fi-cash-cardholder-agreement-inc.-international",
      "issuerSourceLabel": [
        "ether.fi Cash Cardholder Agreement (International, 2026-09-08 개정) — “issued by Third National pursuant to a license from Visa”",
        "ether.fi Cash Cardholder Agreement (International, revised 2026-09-08) — “issued by Third National pursuant to a license from Visa”"
      ],
      "benefitsSummary": [
        "Core 달러 적격 지출 월 $2,000까지 3%, 다음 $1,000은 1%, 이후 0.5%. 정산 후 ETHFI로 바뀌며 7일 뒤 직접 수령해요. 환전이 필요한 Core 결제는 적용 기준환율에 0.5%를 더해요. 원화 결제 시 총 환전 비용은 정산 시점에 따라 달라져요.",
        "Core eligible USD spend per month earns 3% on the first $2,000, 1% on the next $1,000 and 0.5% thereafter. ETHFI is fixed at settlement and claimable after 7 days. Core adds 0.5% to the applicable base FX rate when conversion is needed. Total KRW costs vary at settlement."
      ],
      "badgeKr": [
        "한국 지원국 표기 · 원화 환전 비용 별도",
        "Korea listed · KRW conversion costs apply"
      ],
      "badgeOs": [
        "달러 결제와 유로·스위스프랑의 한도가 달라요.",
        "USD and EUR/CHF thresholds differ."
      ],
      "domesticHow": [
        [
          "공식 가상·실물 카드 지원국에 한국이 있어요. 거주지와 신원 확인, 내부 심사를 거쳐야 해요.",
          "South Korea is listed for both virtual and physical cards. Residency, identity and compliance checks apply."
        ],
        [
          "국내 가맹점에서 해외 발급 카드를 받는지 확인하세요.",
          "Check that the merchant accepts foreign-issued cards."
        ],
        [
          "환전이 필요한 Core 결제는 적용 기준환율에 0.5%를 더해요. 원화 결제 시 총 환전 비용은 정산 시점에 따라 달라져요.",
          "Core adds 0.5% to the applicable base FX rate when conversion is needed. Total KRW costs vary at settlement."
        ],
        [
          "달러로 결제해도 이번 달 누적 적격 지출과 보상 수령 시점의 ETHFI 가격을 확인하세요.",
          "Check cumulative eligible spending and the value of ETHFI at claim time."
        ]
      ],
      "overseasHow": [
        [
          "USD·EUR 결제 추가 수수료 없음 · Borrow 모드 이용 시 이자 부과",
          "No extra issuer fee on USD/EUR purchases · interest applies in Borrow mode"
        ],
        [
          "Core 달러 적격 지출 월 $2,000까지 3%, 다음 $1,000은 1%, 이후 0.5%. 정산 후 ETHFI로 바뀌며 7일 뒤 직접 수령해요.",
          "Core eligible USD spend per month earns 3% on the first $2,000, 1% on the next $1,000 and 0.5% thereafter. ETHFI is fixed at settlement and claimable after 7 days."
        ],
        [
          "2027년 1월 8일부터 신규 Core는 첫 30일간 3%, 이후 월 첫 $2,000에 지정 업종 3%·기타 2% 적용 예정이에요. 기존 회원은 2월 8일부터 바뀌어요.",
          "From 8 Jan 2027 new Core members get 3% for 30 days, then 3% on select categories and 2% otherwise on the first $2,000 per month. Existing Core members switch on 8 Feb 2027."
        ],
        [
          "결제 통화와 수수료, 환불 조건은 가맹점과 발급사에서 확인하세요.",
          "Check billing currency, fees and refund terms with the merchant and issuer."
        ]
      ],
      "status": "verified",
      "statusLine": [
        "한국 거주자 가상·실물 신청 가능 · 심사 필요",
        "South Korea listed for virtual and physical cards · approval required"
      ],
      "winCondition": [
        "달러로 결제해도 이번 달 누적 적격 지출과 보상 수령 시점의 ETHFI 가격을 확인하세요.",
        "Check cumulative eligible spending and the value of ETHFI at claim time."
      ],
      "cbBands": [
        {
          "k": [
            "첫 $2,000/월",
            "First $2,000/mo"
          ],
          "v": [
            "3%",
            "3%"
          ]
        },
        {
          "k": [
            "월 $2,000 초과~$3,000",
            "Above $2,000 to $3,000/mo"
          ],
          "v": [
            "1%",
            "1%"
          ]
        },
        {
          "k": [
            "월 $3,000 초과",
            "Above $3,000/mo"
          ],
          "v": [
            "0.5%",
            "0.5%"
          ]
        },
        {
          "k": [
            "지급 자산",
            "Paid in"
          ],
          "v": [
            "ETHFI 토큰 · 정산 후 7일 락 → 수동 클레임 → Vault 입금",
            "ETHFI token · 7-day lock after settlement → manual claim → Vault"
          ]
        },
        {
          "k": [
            "Core 변경 예정",
            "Upcoming Core changes"
          ],
          "v": [
            "2027년 1월 8일부터 신규 Core는 첫 30일간 3%, 이후 월 첫 $2,000에 지정 업종 3%·기타 2% 적용 예정이에요. 기존 회원은 2월 8일부터 바뀌어요.",
            "From 8 Jan 2027 new Core members get 3% for 30 days, then 3% on select categories and 2% otherwise on the first $2,000 per month. Existing Core members switch on 8 Feb 2027."
          ]
        }
      ],
      "changeNote": [
        "2027년 1월 8일부터 신규 Core는 첫 30일간 3%, 이후 월 첫 $2,000에 지정 업종 3%·기타 2% 적용 예정이에요. 기존 회원은 2월 8일부터 바뀌어요.",
        "From 8 Jan 2027 new Core members get 3% for 30 days, then 3% on select categories and 2% otherwise on the first $2,000 per month. Existing Core members switch on 8 Feb 2027."
      ],
      "termsUrl": "https://help.ether.fi/en/articles/262374-how-does-cashback-work",
      "feeUrl": "https://help.ether.fi/en/articles/304414-what-s-the-foreign-exchange-fx-rate-used-on-cash-transactions"
    },
    {
      "id": "kast",
      "name": "KAST",
      "network": "Visa",
      "networkNote": [
        "Visa Platinum · Infinite (티어별)",
        "Visa Platinum · Infinite (by tier)"
      ],
      "custody": "custodial",
      "korea": "conditional",
      "koreaEvidence": [
        "공식 고객센터는 가입 화면에서 지원 국가를 확인하도록 안내해요. 한국 거주자 발급 여부는 미확인입니다.",
        "KAST directs users to its sign-up country menu. Eligibility for residents of South Korea is unverified."
      ],
      "koreaSource": "https://concierge.kast.xyz/hc/en-us/articles/13939999566095-Is-the-KAST-Card-Available-in-My-Country",
      "officialUrl": "https://www.kast.xyz/",
      "checkedAt": "2026-12-26",
      "headline": [
        "Standard 적격 결제 1.5% · 월 지출 $2,000까지",
        "Standard · 1.5% on up to $2,000 in eligible monthly purchases"
      ],
      "headline2": [
        "보상은 잠금 기간이 지나야 쓸 수 있어요.",
        "Rewards are locked before redemption."
      ],
      "annual": [
        "Standard 무료 · 유료 등급은 가입 전 요금 확인",
        "Standard is free · check paid tiers before enrolling"
      ],
      "issueFee": [
        "Standard 카드 2장 포함 · 배송비와 한국 적용 조건 미확인",
        "Standard includes two cards · shipping fees and Korean terms unverified"
      ],
      "spendFee": [
        "한국 거주자 결제·충전 수수료 미확인",
        "Purchase and funding fees for Korean residents are unverified."
      ],
      "fxFee": [
        "원화 결제 환율과 소액 추가 비용은 미확인입니다. 앱의 수수료표를 확인하세요.",
        "KRW conversion rates and small-payment surcharges are unverified. Check the in-app fee schedule."
      ],
      "cashback": [
        "Standard는 월 적격 결제 $2,000까지 1.5%로 계산하면 최대 $30이에요. 제외 업종과 잠금 기간이 있어요.",
        "Standard offers 1.5% on up to $2,000 of monthly eligible spend, equivalent to at most $30. Exclusions and a lock apply."
      ],
      "coins": [
        "USDT · USDC · PYUSD · RLUSD",
        "USDT · USDC · PYUSD · RLUSD"
      ],
      "chains": [
        "Ethereum · Solana · Polygon · Arbitrum · TRON 등 (코인별 상이)",
        "Ethereum · Solana · Polygon · Arbitrum · TRON and more (varies by coin)"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "한국 계정의 간편결제 지원 여부 미확인",
        "Mobile payment support for Korean accounts is unverified."
      ],
      "overseas": [
        [
          "한국 거주자 결제·충전 수수료 미확인",
          "Purchase and funding fees for Korean residents are unverified."
        ],
        [
          "Standard는 월 적격 결제 $2,000까지 1.5%로 계산하면 최대 $30이에요. 제외 업종과 잠금 기간이 있어요.",
          "Standard offers 1.5% on up to $2,000 of monthly eligible spend, equivalent to at most $30. Exclusions and a lock apply."
        ]
      ],
      "domestic": [
        [
          "한국 발급 미확인",
          "Korean eligibility unverified"
        ],
        [
          "원화 결제 환율과 소액 추가 비용은 미확인입니다. 앱의 수수료표를 확인하세요.",
          "KRW conversion rates and small-payment surcharges are unverified. Check the in-app fee schedule."
        ]
      ],
      "cautions": [
        [
          "거주 국가와 신분증 발급 국가가 다르면 KYC가 거절될 수 있어요.",
          "KYC can fail if your country of residence and ID issuing country differ."
        ],
        [
          "환불·분쟁이 생기면 적립한 보상을 회수할 수 있어요.",
          "Refunds and disputes may reverse rewards."
        ],
        [
          "ATM 수수료와 인출 한도는 한국 거주자 기준 미확인입니다.",
          "ATM fees and withdrawal limits are unverified for Korean residents."
        ],
        [
          "실물 카드 배송 가능 국가는 가상 카드와 다를 수 있어요.",
          "Physical card delivery coverage can differ from virtual card availability."
        ]
      ],
      "issuerShort": [
        "운영 KAST Tech(코모로)/Troia Corp(세이셸) · 발급 Third National(미국) · Rain",
        "Operator KAST Tech (Comoros) / Troia Corp (Seychelles) · Issuer Third National (US) · Rain"
      ],
      "issuer": [
        "Third National — Visa 라이선스로 카드 발행(KAST US·비US 카드 약관 모두 명시). 비US 카드 계약 당사자는 Troia Corp(세이셸). 국제 발급 카드의 프로그램 매니저는 Signify Holdings, Inc.(Rain) — KAST 브라질 약관(2026-09-17)에 명시. KAST 홈페이지에는 발급사명을 따로 적지 않아요.",
        "Third National, under a Visa licence (named in both KAST’s US and non-US cardholder agreements). The non-US card contracting party is Troia Corp (Seychelles). Programme manager for internationally issued cards: Signify Holdings, Inc. (Rain), named in KAST Brazil’s terms (2026-09-17). KAST’s own site does not separately list its issuer."
      ],
      "operator": [
        "KAST — 플랫폼 운영 법인 KAST Tech(Reg. No. 16223, 코모로 앙주앙), 비US 카드 계약 당사자 Troia Corp(세이셸, 카드 약관 준거법 푸에르토리코). 카드·수탁·환전은 제휴 라이선스 사업자(Third National·Rain 등)가 맡고, KAST는 은행이 아니며 잔액은 예금자 보호 대상이 아니에요.",
        "KAST — platform operator KAST Tech (Reg. No. 16223, Anjouan, Comoros); non-US card contracting party Troia Corp (Seychelles; card terms governed by Puerto Rico law). Cards, custody and conversion are handled by licensed partners (Third National, Rain and others); KAST is not a bank and balances are not deposit-protected."
      ],
      "issuerSource": "https://www.kast.xyz/en/legal/kast-cardholder-agreement-non-us",
      "issuerSourceLabel": [
        "KAST Cardholder Agreement (Non-US) — Troia Corp · “Issuer refers to Third National” (Visa 라이선스)",
        "KAST Cardholder Agreement (Non-US) — Troia Corp · “Issuer refers to Third National” (under a Visa licence)"
      ],
      "benefitsSummary": [
        "Standard는 월 적격 결제 $2,000까지 1.5%로 계산하면 최대 $30이에요. 제외 업종과 잠금 기간이 있어요. 원화 결제 환율과 소액 추가 비용은 미확인입니다. 앱의 수수료표를 확인하세요.",
        "Standard offers 1.5% on up to $2,000 of monthly eligible spend, equivalent to at most $30. Exclusions and a lock apply. KRW conversion rates and small-payment surcharges are unverified. Check the in-app fee schedule."
      ],
      "badgeKr": [
        "한국 발급 미확인",
        "Korean eligibility unverified"
      ],
      "badgeOs": [
        "적격 결제 한도와 제외 업종 확인",
        "Check eligible spend limits and exclusions"
      ],
      "domesticHow": [
        [
          "공식 고객센터는 가입 화면에서 지원 국가를 확인하도록 안내해요. 한국 거주자 발급 여부는 미확인입니다.",
          "KAST directs users to its sign-up country menu. Eligibility for residents of South Korea is unverified."
        ],
        [
          "국내 가맹점에서 해외 발급 카드를 받는지 확인하세요.",
          "Check that the merchant accepts foreign-issued cards."
        ],
        [
          "원화 결제 환율과 소액 추가 비용은 미확인입니다. 앱의 수수료표를 확인하세요.",
          "KRW conversion rates and small-payment surcharges are unverified. Check the in-app fee schedule."
        ],
        [
          "한국 거주자 지원 여부와 환전 비용을 확인한 뒤 적격 결제액으로만 보상을 계산하세요.",
          "Confirm residency support and conversion costs before estimating rewards on eligible purchases."
        ]
      ],
      "overseasHow": [
        [
          "한국 거주자 결제·충전 수수료 미확인",
          "Purchase and funding fees for Korean residents are unverified."
        ],
        [
          "Standard는 월 적격 결제 $2,000까지 1.5%로 계산하면 최대 $30이에요. 제외 업종과 잠금 기간이 있어요.",
          "Standard offers 1.5% on up to $2,000 of monthly eligible spend, equivalent to at most $30. Exclusions and a lock apply."
        ],
        [
          "환불·분쟁이 생기면 적립한 보상을 회수할 수 있어요.",
          "Refunds and disputes may reverse rewards."
        ],
        [
          "결제 통화와 수수료, 환불 조건은 가맹점과 발급사에서 확인하세요.",
          "Check billing currency, fees and refund terms with the merchant and issuer."
        ]
      ],
      "status": "conditional",
      "statusLine": [
        "한국 발급 미확인 · 가입 화면에서 거주 국가 확인",
        "Korean eligibility unverified · check the country menu"
      ],
      "winCondition": [
        "한국 거주자 지원 여부와 환전 비용을 확인한 뒤 적격 결제액으로만 보상을 계산하세요.",
        "Confirm residency support and conversion costs before estimating rewards on eligible purchases."
      ],
      "cbBands": [
        {
          "k": [
            "Standard ($0/년)",
            "Standard ($0/yr)"
          ],
          "v": [
            "1.5% · 월 첫 $2,000 · 최대 $30/월",
            "1.5% · first $2,000/mo · max $30/mo"
          ]
        },
        {
          "k": [
            "Premium ($1,000/년)",
            "Premium ($1,000/yr)"
          ],
          "v": [
            "2% · 월 $10,000",
            "2% · up to $10,000/mo"
          ]
        },
        {
          "k": [
            "Private ($10,000/년)",
            "Private ($10,000/yr)"
          ],
          "v": [
            "3% · 월 $40,000",
            "3% · up to $40,000/mo"
          ]
        },
        {
          "k": [
            "수령 조건",
            "Redemption"
          ],
          "v": [
            "약관상 잠금 기간이 있으며 카드별로 달라질 수 있어요.",
            "A lock applies and may vary by card."
          ]
        }
      ],
      "changeNote": [
        "환불·분쟁이 생기면 적립한 보상을 회수할 수 있어요.",
        "Refunds and disputes may reverse rewards."
      ],
      "termsUrl": "https://www.kast.xyz/en/legal/rewards-program-terms-and-conditions"
    },
    {
      "id": "bitget",
      "name": "Bitget Wallet Card",
      "network": "Visa · Mastercard",
      "networkNote": [
        "아시아태평양 Visa · 유럽·남미 Mastercard — 지역 발급 파트너별 상이",
        "Visa in Asia-Pacific · Mastercard in Europe/Latin America — varies by regional issuing partner"
      ],
      "custody": "custodial",
      "korea": "possible",
      "koreaEvidence": [
        "Bitget Wallet 공식 카드 페이지·고객센터: 신청 가능 국가(APAC) 목록에 South Korea가 포함되고, 실물 카드 발급 가능 국가에도 South Korea가 명시돼 있어요 (2026-12 확인).",
        "Bitget Wallet’s official card page and Help Center list South Korea among eligible APAC countries and among countries where the physical card is available (checked 2026-12)."
      ],
      "koreaSource": "https://web3.bitget.com/card",
      "officialUrl": "https://web3.bitget.com/card",
      "checkedAt": "2026-12-26",
      "headline": [
        "기본 2% · 신규 또는 한국 월 적격 지출 $200 이상이면 3%",
        "2% base · 3% for new cardholders or $200+ monthly eligible spend in Korea"
      ],
      "headline2": [
        "정산 8일 뒤 직접 수령 · 업종·월 한도 조건",
        "Claim 8 days after settlement · exclusions and monthly limits apply"
      ],
      "annual": [
        "한국 거주자 적용 월·연회비는 신청 화면에서 확인하세요.",
        "Confirm monthly and annual fees for your location before applying."
      ],
      "issueFee": [
        "실물 카드 발급비와 배송비는 신청 화면에서 확인하세요.",
        "Check issuance and delivery costs when applying."
      ],
      "spendFee": [
        "모든 결제에 암호화폐→법정화폐 전환 0.05~0.2% · USD 결제 FX 0%",
        "0.05–0.2% crypto-to-fiat conversion on every purchase · 0% FX on USD spend"
      ],
      "fxFee": [
        "비USD 결제 1.7% (Visa 실시간 환율 기준) · APAC 크립토→법정화폐 전환 0.05~0.2%",
        "Non-USD 1.7% (Visa live rate) · APAC crypto-to-fiat conversion 0.05–0.2%"
      ],
      "cashback": [
        "기본 2%. 신규 또는 한국 기준 월 적격 결제 $200 이상이면 해당 월과 다음 달 3%가 적용돼요. 정산 8일 뒤 직접 받아야 해요.",
        "2% base. New users or those with $200+ monthly eligible spend in Korea can get 3% this month and next. Claim 8 days after settlement."
      ],
      "coins": [
        "USDT · USDC · ETH · SOL · BTC 등 충전 지원",
        "USDT · USDC · ETH · SOL · BTC and more"
      ],
      "chains": [
        "코인별 지원 체인 상이 — 앱 충전 화면에서 확인 (공식 단일 목록 미확인)",
        "Chains vary by coin — check the top-up screen in the app (no single official list)"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay·WeChat Pay·Alipay 지원",
        "Apple Pay, Google Pay, WeChat Pay and Alipay supported"
      ],
      "overseas": [
        [
          "모든 결제에 암호화폐→법정화폐 전환 0.05~0.2% · USD 결제 FX 0%",
          "0.05–0.2% crypto-to-fiat conversion on every purchase · 0% FX on USD spend"
        ],
        [
          "기본 2%. 신규 또는 한국 기준 월 적격 결제 $200 이상이면 해당 월과 다음 달 3%가 적용돼요. 정산 8일 뒤 직접 받아야 해요.",
          "2% base. New users or those with $200+ monthly eligible spend in Korea can get 3% this month and next. Claim 8 days after settlement."
        ]
      ],
      "domestic": [
        [
          "한국 지원국 표기 · 비달러 결제에 FX 1.7% 추가",
          "Korea listed · additional 1.7% FX on non-USD transactions"
        ],
        [
          "비USD 결제 1.7% (Visa 실시간 환율 기준) · APAC 크립토→법정화폐 전환 0.05~0.2%",
          "Non-USD 1.7% (Visa live rate) · APAC crypto-to-fiat conversion 0.05–0.2%"
        ]
      ],
      "cautions": [
        [
          "assetback은 적격 결제·월 한도 내에서만 지급, 심사로 조정·취소될 수 있어요.",
          "Assetback applies only to eligible purchases within the monthly cap and can be adjusted or reversed after review."
        ],
        [
          "보상은 거래 정산 8일 뒤부터 직접 받을 수 있어요.",
          "Rewards claimable 8 days after settlement; non-USDC rewards go to the Rewards account."
        ],
        [
          "실물 카드 배송 중 관세·부가세가 별도 부과될 수 있어요.",
          "Customs or import taxes may apply separately on physical card delivery."
        ],
        [
          "지역별 발급사가 달라 약관·수수료가 다를 수 있어요.",
          "Issuers differ by region, so terms and fees may differ."
        ]
      ],
      "issuerShort": [
        "운영 BGW Technology(코모로 주소·홍콩법) · 발급 DCS Card Centre(아시아)",
        "Operator BGW Technology (Comoros address, HK law) · Issuer DCS Card Centre (Asia)"
      ],
      "issuer": [
        "지역별 발급사가 달라요 — 아시아(한국 포함): DCS Card Centre Pte. Ltd.(싱가포르, Visa) · 유럽(EEA)·중남미: Immersve(Mastercard) · 중국 본토: Fiat24(가상 전용). Bitget Wallet 공식 Academy 안내 기준이며, 카드 자체의 카드약관(발급사·준거법)은 공개되지 않았어요.",
        "Issuers differ by region — Asia (incl. Korea): DCS Card Centre Pte. Ltd. (Singapore, Visa) · Europe (EEA) and Latin America: Immersve (Mastercard) · mainland China: Fiat24 (virtual only). Per Bitget Wallet’s official Academy guide; no separate cardholder terms (issuer, governing law) for the card itself are published."
      ],
      "operator": [
        "Bitget Wallet(구 BitKeep) — 지갑 약관상 운영 법인 BGW Technology Limited(약관 주소 코모로 앙주앙, 홍콩법 준거·HKIAC 중재). 거래소 Bitget과는 별도 법인. 카드 잔액은 수탁형(예금자 보호 없음).",
        "Bitget Wallet (formerly BitKeep) — the terms name BGW Technology Limited as operator (Anjouan, Comoros address; Hong Kong law, HKIAC arbitration). Separate from the Bitget exchange. Card balance is custodial (no deposit protection)."
      ],
      "issuerSource": "https://web3.bitget.com/en/academy/how-to-apply-for-the-bitget-wallet-card-step-by-step-guide-for-new-users",
      "issuerSourceLabel": [
        "Bitget Wallet Academy — “Regional Issuers & Supported Markets” (DCS Card Centre · Fiat24 · Immersve)",
        "Bitget Wallet Academy — “Regional Issuers & Supported Markets” (DCS Card Centre · Fiat24 · Immersve)"
      ],
      "benefitsSummary": [
        "기본 2%. 신규 또는 한국 기준 월 적격 결제 $200 이상이면 해당 월과 다음 달 3%가 적용돼요. 정산 8일 뒤 직접 받아야 해요. 비USD 결제 1.7% (Visa 실시간 환율 기준) · APAC 크립토→법정화폐 전환 0.05~0.2%",
        "2% base. New users or those with $200+ monthly eligible spend in Korea can get 3% this month and next. Claim 8 days after settlement. Non-USD 1.7% (Visa live rate) · APAC crypto-to-fiat conversion 0.05–0.2%"
      ],
      "badgeKr": [
        "한국 지원국 표기 · 비달러 결제에 FX 1.7% 추가",
        "Korea listed · additional 1.7% FX on non-USD transactions"
      ],
      "badgeOs": [
        "달러 결제에도 전환 비용 0.05~0.2%",
        "USD purchases also carry a 0.05–0.2% conversion fee"
      ],
      "domesticHow": [
        [
          "Bitget Wallet 공식 카드 페이지·고객센터: 신청 가능 국가(APAC) 목록에 South Korea가 포함되고, 실물 카드 발급 가능 국가에도 South Korea가 명시돼 있어요 (2026-12 확인).",
          "Bitget Wallet’s official card page and Help Center list South Korea among eligible APAC countries and among countries where the physical card is available (checked 2026-12)."
        ],
        [
          "국내 가맹점에서 해외 발급 카드를 받는지 확인하세요.",
          "Check that the merchant accepts foreign-issued cards."
        ],
        [
          "비USD 결제 1.7% (Visa 실시간 환율 기준) · APAC 크립토→법정화폐 전환 0.05~0.2%",
          "Non-USD 1.7% (Visa live rate) · APAC crypto-to-fiat conversion 0.05–0.2%"
        ],
        [
          "신규 혜택 적용 여부와 이번 달 적격 지출을 확인하세요. 취소·환불은 제외돼요.",
          "Check new-user eligibility and monthly qualifying spend. Reversals and refunds do not count."
        ]
      ],
      "overseasHow": [
        [
          "모든 결제에 암호화폐→법정화폐 전환 0.05~0.2% · USD 결제 FX 0%",
          "0.05–0.2% crypto-to-fiat conversion on every purchase · 0% FX on USD spend"
        ],
        [
          "기본 2%. 신규 또는 한국 기준 월 적격 결제 $200 이상이면 해당 월과 다음 달 3%가 적용돼요. 정산 8일 뒤 직접 받아야 해요.",
          "2% base. New users or those with $200+ monthly eligible spend in Korea can get 3% this month and next. Claim 8 days after settlement."
        ],
        [
          "월 기준을 채우면 해당 월 앞선 적격 거래에도 3%가 적용돼요.",
          "Once the threshold is met, 3% also applies to earlier eligible purchases that month."
        ],
        [
          "결제 통화와 수수료, 환불 조건은 가맹점과 발급사에서 확인하세요.",
          "Check billing currency, fees and refund terms with the merchant and issuer."
        ]
      ],
      "status": "verified",
      "statusLine": [
        "한국 신청·실물 카드 지원국 표기 · 심사 필요",
        "Korea listed for application and physical cards · approval required"
      ],
      "winCondition": [
        "신규 혜택 적용 여부와 이번 달 적격 지출을 확인하세요. 취소·환불은 제외돼요.",
        "Check new-user eligibility and monthly qualifying spend. Reversals and refunds do not count."
      ],
      "changeNote": [
        "월 기준을 채우면 해당 월 앞선 적격 거래에도 3%가 적용돼요.",
        "Once the threshold is met, 3% also applies to earlier eligible purchases that month."
      ],
      "cbBands": [
        {
          "k": [
            "기본",
            "Base"
          ],
          "v": [
            "2%",
            "2%"
          ]
        },
        {
          "k": [
            "Booster (한국)",
            "Booster (Korea)"
          ],
          "v": [
            "신규 또는 월 적격 $200 이상이면 당월·다음 달 3%",
            "3% this month and next for new users or monthly eligible spend of $200+"
          ]
        },
        {
          "k": [
            "지급 자산",
            "Paid in"
          ],
          "v": [
            "BTC·금·미국주식·USDC 중 월 1회 선택 · 8일 후 클레임",
            "Pick BTC, gold, US stocks or USDC once a month · claim after 8 days"
          ]
        },
        {
          "k": [
            "월 캡",
            "Monthly cap"
          ],
          "v": [
            "미확인 — 공식 문서는 “monthly caps apply”만 표기",
            "Unverified — official docs say only “monthly caps apply”"
          ]
        }
      ],
      "termsUrl": "https://web3.bitget.com/helpCenter/article/867",
      "feeUrl": "https://web3.bitget.com/ko/helpCenter/431"
    },
    {
      "id": "coca",
      "name": "COCA Card",
      "network": "Visa",
      "networkNote": [
        "Visa 직불 (가상·실물)",
        "Visa debit (virtual and physical)"
      ],
      "custody": "noncustodial",
      "status": "conditional",
      "statusLine": [
        "공식 지원국 목록에 한국 포함(2026-11-27) · 한국 계정 실발급 확인은 아님",
        "South Korea listed on the official country list (2026-11-27) · no first-hand Korean issuance confirmed"
      ],
      "koreaEvidence": [
        "COCA 고객센터 「How do I order a COCA card?」(2026-11-27 수정) — 카드 발급 가능 국가(Asia/Oceania/Middle East) 목록에 South Korea가 포함돼 있어요. 한국 계정으로 실제 발급된 사례는 아직 확인하지 못했어요.",
        "COCA Help Center “How do I order a COCA card?” (modified 2026-11-27) lists South Korea among countries eligible for the card (Asia/Oceania/Middle East). No first-hand Korean issuance has been confirmed yet."
      ],
      "koreaSource": "https://help.coca.xyz/support/solutions/articles/205000042704-how-do-i-order-a-coca-card-",
      "officialUrl": "https://www.coca.xyz/join-coca",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 비수탁 Visa · 캐시백 1~8%(COCA 락 티어) · 잔액 5% APY",
        "Conditional estimate · Non-custodial Visa · 1–8% cashback (COCA lock tiers) · 5% APY on balance"
      ],
      "headline2": [
        "Starter 1%(락 없음·월 청구 $15) · 실물 카드 첫 충전 €50",
        "Starter 1% (no lock · $15/mo claim) · physical card needs a €50 first top-up"
      ],
      "annual": [
        "조건부 조사값 · 연회비 — 공식 문서에서 확인되지 않음(미확인)",
        "Conditional estimate · Annual fee — not stated in the official docs (unverified)"
      ],
      "issueFee": [
        "조건부 조사값 · 가상 카드 무료(즉시 발급) · 실물 카드는 첫 충전 €50 필요(배송·발급비 포함)",
        "Conditional estimate · Virtual card free (issued instantly) · physical card requires a €50 first top-up (covers delivery and issuance)"
      ],
      "spendFee": [
        "조건부 조사값 · USD·EUR 계좌에서 결제 · Base USDC·EURC 무료 1:1 입금(로드맵 표기)",
        "Conditional estimate · Spends from your USD/EUR account · free 1:1 Base USDC/EURC deposits (roadmap)"
      ],
      "fxFee": [
        "미확인 — 통화별 FX 요율이 공식 문서에 공개되지 않았어요",
        "Unverified — no per-currency FX rate published in the official docs"
      ],
      "cashback": [
        "조건부 조사값 · 락한 COCA 수량에 따른 6단계: Starter 1%(락 없음) → Standard 3%(300) → Standard+ 4%(1,000) → Premium 5%(3,000) → Premium+ 6%(10,000) → Elite 8%(30,000) · USDC·EURC 지급 · 14일 대기 후 24시간마다 청구(최소 $1) · 월 청구 한도 $15~$350",
        "Conditional estimate · Six tiers by COCA locked: Starter 1% (no lock) → Standard 3% (300) → Standard+ 4% (1,000) → Premium 5% (3,000) → Premium+ 6% (10,000) → Elite 8% (30,000) · paid in USDC/EURC · 14-day hold, claim every 24h (min $1) · monthly claim limit $15–$350"
      ],
      "coins": [
        "USDT · USDC · EURC",
        "USDT · USDC · EURC"
      ],
      "chains": [
        "미확인 — 공식 문서는 지원 네트워크·토큰 ‘확대 중’으로만 표기",
        "Unverified — official docs only say networks and tokens are being expanded"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay 지원(공식 페이지)",
        "Apple Pay and Google Pay supported (official page)"
      ],
      "overseas": [
        [
          "해외 Visa 가맹점 — USD/EUR 잔액으로 결제해요. Apple Pay·Google Pay를 지원해요.",
          "Overseas Visa merchants — pays from your USD/EUR balance. Apple Pay and Google Pay supported."
        ],
        [
          "입금 — USDT·USDC·EURC 스테이블코인 입금 또는 은행 이체. Base USDC·EURC 무료 1:1 입금.",
          "Funding — USDT, USDC or EURC stablecoin deposits or bank transfer. Free 1:1 Base USDC/EURC deposits."
        ],
        [
          "Starter 1%는 락 없이 받지만 월 청구 한도 $15 — 큰 지출은 COCA 락 티어가 필요해요.",
          "Starter pays 1% with no lock but a $15 monthly claim limit — bigger spend needs a COCA lock tier."
        ],
        [
          "잔액 5% APY — 스테이킹·락 없이 카드 잔액에 적용(변동·조건은 앱 확인).",
          "5% APY on card balance with no staking or lock (variable; check in-app terms)."
        ]
      ],
      "domestic": [
        [
          "국내 가맹점 — Visa 단말에서 결제하면 USD·EUR 잔액에서 차감돼요. 원화 결제는 통화가 달라 FX가 붙는데, 요율이 공개되지 않았어요(미확인).",
          "Korean merchants — pays from your USD/EUR balance at Visa terminals. KRW purchases are a currency conversion with a fee whose rate is not published (unverified)."
        ],
        [
          "청구 한도 — Starter는 월 $15까지만 캐시백을 청구할 수 있어요(Elite $350).",
          "Claim limit — Starter can claim only $15 a month (Elite $350)."
        ],
        [
          "청구 방법 — 캐시백은 14일 대기 후 24시간마다 직접 청구(최소 $1), 12개월 내 미청구 시 소멸.",
          "How to claim — rewards sit 14 days, then claim every 24h (min $1); unclaimed rewards expire after 12 months."
        ],
        [
          "실물 카드 — 첫 충전 €50 후 배송·활성화. 가상 카드는 KYC 후 바로 사용.",
          "Physical card — €50 first top-up, then delivery and activation. The virtual card works right after KYC."
        ]
      ],
      "cautions": [
        [
          "캐시백이 COCA 토큰 락 티어에 연동 — 토큰 가격 변동·락 리스크가 있어요.",
          "Cashback is tied to COCA lock tiers — token price and lock-up risk."
        ],
        [
          "FX 요율·지원 네트워크 목록이 공식 문서에 없어요(미확인) — 앱에서 최종 확인하세요.",
          "FX rates and supported networks are not in the official docs (unverified) — confirm in the app."
        ],
        [
          "한국 계정 실발급 사례는 아직 확인하지 못했어요(공식 지원국 목록만 확인).",
          "No first-hand Korean issuance seen yet (only the official country list)."
        ],
        [
          "이용자 후기에서 입금 네트워크 오류·환불 지연 사례가 보고됐어요(2026-10 리뷰).",
          "User reviews report deposit network errors and slow refunds (Oct 2026 review)."
        ]
      ],
      "issuerShort": [
        "운영·발급 COCA(비수탁 스마트월렛) · 관할 미확인",
        "Operator/issuer COCA (non-custodial smart wallet) · jurisdiction unverified"
      ],
      "issuer": [
        "COCA — 비수탁 스마트월렛과 Visa 카드 결제를 묶은 서비스. 카드 발급사·관할은 공개 문서에서 확인되지 않았어요(미확인).",
        "COCA — a service bundling a non-custodial smart wallet with Visa card spending. The issuing entity and jurisdiction are not confirmed in public documents (unverified)."
      ],
      "operator": [
        "COCA(운영사·본사 관할 미확인)",
        "COCA (operator · headquarters jurisdiction unverified)"
      ],
      "issuerSource": "https://www.coca.xyz/join-coca",
      "issuerSourceLabel": [
        "COCA 공식 페이지 (2026-12-26 확인)",
        "COCA official page (checked 2026-12-26)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 비수탁 Visa 카드. 캐시백은 COCA 락 티어에 따라 1~8%(Starter 1%·월 청구 $15), USDC/EURC 지급, 14일 대기. 잔액 5% APY. 가상 카드 즉시 발급, 실물은 첫 충전 €50.",
        "Conditional estimate · Non-custodial Visa card. Cashback 1–8% by COCA lock tier (Starter 1%, $15 monthly claim), paid in USDC/EURC after 14 days. 5% APY on balance. Instant virtual card, €50 first top-up for physical."
      ],
      "badgeKr": [
        "공식 지원국에 한국 포함(조건부)",
        "South Korea on official country list (conditional)"
      ],
      "badgeOs": [
        "✈️ USD/EUR 잔액 결제 · Apple/Google Pay",
        "✈️ USD/EUR balance spending · Apple/Google Pay"
      ],
      "domesticHow": [
        [
          "오프라인 — Visa 단말이 있는 가맹점에서 IC칩·컨택리스·Apple/Google Pay로 결제해요.",
          "Offline — chip, contactless or Apple/Google Pay at Visa terminals."
        ],
        [
          "원화 결제 — USD·EUR 잔액과 통화가 달라 FX가 붙어요. 요율은 공개되지 않았어요(미확인).",
          "KRW payment — different from your USD/EUR balance, so FX applies; the rate is not published (unverified)."
        ],
        [
          "캐시백 청구 — 앱에서 14일 대기 후 24시간마다 직접 청구(최소 $1).",
          "Claim cashback — in the app after the 14-day hold, every 24h (min $1)."
        ],
        [
          "티어 — COCA 락 수량이 티어를 정해요(Starter 1% ~ Elite 8%).",
          "Tiers — how much COCA you lock decides the rate (Starter 1% to Elite 8%)."
        ]
      ],
      "overseasHow": [
        [
          "해외 결제 — USD/EUR 잔액으로 Visa 가맹점 결제. 통화가 같으면 환전 없이 차감돼요.",
          "Abroad — spend your USD/EUR balance at Visa merchants. Same-currency purchases draw down directly."
        ],
        [
          "입금 — USDT·USDC·EURC 입금 또는 은행 이체(IBAN). Base USDC·EURC 1:1 무료 입금.",
          "Funding — USDT/USDC/EURC or bank transfer (IBAN). Free 1:1 Base USDC/EURC deposits."
        ],
        [
          "실물 카드 — 첫 충전 €50 후 배송. 그 전까지는 가상 카드로 결제해요.",
          "Physical card — €50 first top-up, then shipped. Use the virtual card until it arrives."
        ],
        [
          "수익 — 카드 잔액에 5% APY(변동·조건은 앱 확인).",
          "Yield — 5% APY on the card balance (variable; check in-app terms)."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · COCA를 락해 티어를 올릴 의향이 있고, 달러·유로 결제를 한 카드로 쓸 때 — Starter(1%)만으로는 월 $15 한도가 먼저 걸려요.",
        "Conditional estimate · When you are willing to lock COCA to raise your tier and want one card for USD/EUR spending — Starter (1%) hits its $15 monthly claim limit first."
      ],
      "cbBands": [
        {
          "k": [
            "Starter",
            "Starter"
          ],
          "v": [
            "1% · 락 없음 · 월 청구 $15",
            "1% · no lock · $15/mo claim"
          ]
        },
        {
          "k": [
            "Standard",
            "Standard"
          ],
          "v": [
            "3% · COCA 300 락 · 월 청구 $25",
            "3% · lock 300 COCA · $25/mo claim"
          ]
        },
        {
          "k": [
            "Standard+",
            "Standard+"
          ],
          "v": [
            "4% · COCA 1,000 락 · 월 청구 $35",
            "4% · lock 1,000 COCA · $35/mo claim"
          ]
        },
        {
          "k": [
            "Premium",
            "Premium"
          ],
          "v": [
            "5% · COCA 3,000 락 · 월 청구 $60",
            "5% · lock 3,000 COCA · $60/mo claim"
          ]
        },
        {
          "k": [
            "Premium+",
            "Premium+"
          ],
          "v": [
            "6% · COCA 10,000 락 · 월 청구 $140",
            "6% · lock 10,000 COCA · $140/mo claim"
          ]
        },
        {
          "k": [
            "Elite",
            "Elite"
          ],
          "v": [
            "8% · COCA 30,000 락 · 월 청구 $350",
            "8% · lock 30,000 COCA · $350/mo claim"
          ]
        },
        {
          "k": [
            "지급·청구",
            "Payout"
          ],
          "v": [
            "USDC·EURC · 14일 대기 · 24시간마다 청구(최소 $1) · 12개월 미청구 소멸",
            "USDC/EURC · 14-day hold · claim every 24h (min $1) · expires after 12 months"
          ]
        },
        {
          "k": [
            "잔액 수익",
            "Balance yield"
          ],
          "v": [
            "5% APY (스테이킹·락 없음)",
            "5% APY (no staking or lock)"
          ]
        }
      ],
      "changeNote": [
        "로드맵: Base USDC·EURC 1:1 무료 입금·외부 카드 충전·$COCA Base 이전 진행 중(2026-11-19 갱신).",
        "Roadmap: free 1:1 Base USDC/EURC deposits, top-ups from external cards and $COCA migration to Base (updated 2026-11-19)."
      ],
      "termsUrl": "https://www.coca.xyz/join-coca"
    },
    {
      "id": "tria",
      "name": "Tria Card",
      "network": "Visa",
      "networkNote": [
        "Visa (Lite 가상 · Pro/Max 실물+가상)",
        "Visa (Lite virtual · Pro/Max physical + virtual)"
      ],
      "custody": "unknown",
      "status": "conditional",
      "statusLine": [
        "공식 KYC 안내에 한국 포함(2026-11-18) · 한국 계정 실발급 확인은 아님",
        "Official KYC guide names South Korea (2026-11-18) · no first-hand Korean issuance confirmed"
      ],
      "koreaEvidence": [
        "Tria 고객센터 「KYC (Know Your Customer)」(2026-11-18) — 카드 가능 국가 예시에 South Korea가 포함돼 있어요. DefiLlama는 지원국 9개국 중 하나로 한국을 표시(2026-11-19 검증). 한국 계정 실발급 사례는 확인하지 못했어요.",
        "Tria Help Center “KYC (Know Your Customer)” (2026-11-18) names South Korea among supported countries. DefiLlama lists Korea among 9 supported countries (verified 2026-11-19). No first-hand Korean issuance confirmed."
      ],
      "koreaSource": "https://help.tria.so/en/articles/14034407-kyc-know-your-customer",
      "officialUrl": "https://www.tria.so/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · Lite $20/년 · Pro $109/년 · Max $250/년 · Max 6% 캐시백(월 캡)",
        "Conditional estimate · Lite $20/yr · Pro $109/yr · Max $250/yr · Max 6% cashback (monthly cap)"
      ],
      "headline2": [
        "원화 결제 약 1.5% FX(0.5% Tria + Visa 1%) · 멤버십 선결제 후 KYC",
        "KRW spending ~1.5% FX (0.5% Tria + 1% Visa) · pay membership before KYC"
      ],
      "annual": [
        "조건부 조사값 · Lite $20/년 (가상) · Pro $109/년 (실물+가상) · Max $250/년 (메탈+가상)",
        "Conditional estimate · Lite $20/yr (virtual) · Pro $109/yr (physical + virtual) · Max $250/yr (metal + virtual)"
      ],
      "issueFee": [
        "조건부 조사값 · 멤버십에 포함 — 연회비 형태의 선결제($20/$109/$250)",
        "Conditional estimate · Included in the membership — prepaid annual fee ($20/$109/$250)"
      ],
      "spendFee": [
        "조건부 조사값 · 결제마다 Tria 수수료 0.5%(원화 기준) — 공식 페이지 확인 필요",
        "Conditional estimate · 0.5% Tria fee per purchase (KRW basis) — confirm on the official page"
      ],
      "fxFee": [
        "조건부 조사값 · 원화 결제 약 1.5% (0.5% Tria + Visa 1%) · 그 외 통화는 앱 확인",
        "Conditional estimate · KRW spending ~1.5% (0.5% Tria + 1% Visa) · other currencies check in-app"
      ],
      "cashback": [
        "조건부 조사값 · Max 6%(월 한도 있음) · Pro·Lite는 더 낮음 — 등급별 요율은 멤버십 표 확인. Max 월 $2,000 캡은 단일 출처 표기(출처 상충)",
        "Conditional estimate · Max 6% (monthly cap) · lower on Pro/Lite — see the membership table. The $2,000 monthly Max cap comes from a single source (sources conflict)"
      ],
      "coins": [
        "미확인 — Tria 지갑·카드 앱 안내 확인 필요",
        "Unverified — check the Tria wallet/card terms"
      ],
      "chains": [
        "미확인",
        "Unverified"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay ‘지원 국가에서 가능’ — 한국 지원 여부는 미확인",
        "Apple Pay/Google Pay “where available” — Korea not confirmed"
      ],
      "overseas": [
        [
          "Visa 가맹점 결제 — Pro·Max는 실물 카드 배송 전에도 가상 카드로 바로 결제해요.",
          "Visa merchants — Pro/Max earn their cashback on the virtual card even before the physical card ships."
        ],
        [
          "Max(6%)가 가장 높지만 연 $250 — 월 캡을 채우지 못하면 연회비가 먼저 나가요.",
          "Max (6%) is the highest but costs $250/yr — if you don't hit its monthly cap, the fee outweighs the cashback."
        ],
        [
          "공항 라운지·ATM은 실물 카드 배송 후에 열려요.",
          "Airport lounges and ATM access open once the physical card arrives."
        ],
        [
          "기본 통화·충전 방식은 앱 안내를 확인해야 해요(공식 문서에서 확인되지 않음).",
          "Base currency and funding method need to be checked in the app (not confirmed in official docs)."
        ]
      ],
      "domestic": [
        [
          "원화 결제 — 약 1.5% FX(0.5% Tria + Visa 1%)가 붙어요.",
          "KRW payment — ~1.5% FX (0.5% Tria + 1% Visa)."
        ],
        [
          "멤버십을 먼저 결제한 뒤 KYC를 해요 — 거주 국가·신분증 국가·접속 위치가 모두 같아야 통과해요.",
          "Pay the membership first, then complete KYC — residence, ID country and your physical location must all match."
        ],
        [
          "한국은 공식 KYC 안내에 포함돼 있지만, 한국 계정 실발급 사례는 아직 확인되지 않았어요.",
          "Korea is named in the official KYC guide, but no first-hand Korean issuance has been confirmed."
        ],
        [
          "환불·해지 정책은 앱의 멤버십 약관을 확인하세요(미확인).",
          "Check the membership terms in the app for refund and cancellation (unverified)."
        ]
      ],
      "cautions": [
        [
          "멤버십을 선결제한 뒤 KYC를 해요 — KYC가 거절되면 환불 여부를 먼저 확인하세요.",
          "You pay the membership before KYC — confirm the refund policy if KYC is rejected."
        ],
        [
          "Max 월 $2,000 캡은 단일 출처 표기예요(출처 상충).",
          "The $2,000 monthly Max cap comes from a single source (sources conflict)."
        ],
        [
          "한국 계정 실발급 사례는 확인되지 않았어요 — 공식 KYC 안내·지원국 목록만 확인.",
          "No first-hand Korean issuance confirmed — only the official KYC guide and country list."
        ],
        [
          "수탁 여부·지원 코인·환율은 공식 문서에서 확인되지 않았어요(미확인).",
          "Custody, supported coins and FX are not confirmed in official docs (unverified)."
        ]
      ],
      "issuerShort": [
        "운영·발급 Tria · 관할 미확인",
        "Operator/issuer Tria · jurisdiction unverified"
      ],
      "issuer": [
        "Tria — 카드 멤버십(Lite/Pro/Max)과 지갑 앱을 묶은 서비스. 발급사·관할·수탁 여부는 공개 문서에서 확인되지 않았어요(미확인).",
        "Tria — card memberships (Lite/Pro/Max) bundled with a wallet app. Issuer, jurisdiction and custody are not confirmed in public documents (unverified)."
      ],
      "operator": [
        "Tria(관할 미확인)",
        "Tria (jurisdiction unverified)"
      ],
      "issuerSource": "https://help.tria.so/en/articles/14056678-how-to-get-a-tria-card",
      "issuerSourceLabel": [
        "Tria 고객센터 「How to get a Tria Card」(2026-11-18)",
        "Tria Help Center “How to get a Tria Card” (2026-11-18)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 멤버십형 Visa 카드 — Lite $20/년·Pro $109/년·Max $250/년. Max 6% 캐시백(월 캡), 원화 결제 약 1.5% FX. 공식 KYC 안내에 한국이 포함돼 있지만 실발급 사례는 아직 미확인.",
        "Conditional estimate · Membership Visa card — Lite $20/yr, Pro $109/yr, Max $250/yr. Max 6% cashback (monthly cap), KRW spending ~1.5% FX. Korea is named in the official KYC guide; first-hand issuance not yet confirmed."
      ],
      "badgeKr": [
        "공식 KYC 안내에 한국 포함(조건부)",
        "Korea named in official KYC guide (conditional)"
      ],
      "badgeOs": [
        "✈️ Visa · 멤버십형(연 $20~$250)",
        "✈️ Visa · membership model ($20–$250/yr)"
      ],
      "domesticHow": [
        [
          "오프라인 — Visa 가맹점에서 결제. Pro·Max는 실물 카드 배송 전까지 가상 카드로 결제해요.",
          "Offline — pay at Visa merchants. Pro/Max use the virtual card until the physical one arrives."
        ],
        [
          "원화 결제 약 1.5% FX — 캐시백(등급별)과 상쇄되는 수준인지 먼저 계산하세요.",
          "KRW spending ~1.5% FX — check whether your tier's cashback offsets it."
        ],
        [
          "KYC는 모바일 앱에서만 — 거주 국가·신분증·실제 위치가 같아야 해요.",
          "KYC is mobile-only — residence, ID and your actual location must match."
        ],
        [
          "멤버십 결제가 KYC보다 먼저예요.",
          "You pay the membership before KYC."
        ]
      ],
      "overseasHow": [
        [
          "해외 Visa 가맹점 — USD 결제면 FX가 적어요(통화별 요율은 앱 확인).",
          "Overseas Visa merchants — USD spending carries little FX (per-currency rates in-app)."
        ],
        [
          "Max 6%가 가장 높지만 연 $250 — 월 캡 안에서 써야 본전이에요.",
          "Max 6% is the highest but costs $250/yr — you need to stay within the cap to break even."
        ],
        [
          "라운지·ATM 혜택은 실물 카드 배송 후.",
          "Lounge and ATM perks start after the physical card ships."
        ],
        [
          "지원 코인·입금 네트워크는 공식 문서에서 확인되지 않았어요(미확인).",
          "Supported coins and deposit networks are not in official docs (unverified)."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · 멤버십 연회비를 내고서라도 높은 캐시백(Max 6%)을 쓰고 싶고, 한국 발급이 실제로 되는지 앱에서 먼저 확인할 의향이 있을 때.",
        "Conditional estimate · When you would pay a membership fee for a higher cashback rate (Max 6%) and will first confirm in the app that Korea actually issues."
      ],
      "cbBands": [
        {
          "k": [
            "Lite ($20/년)",
            "Lite ($20/yr)"
          ],
          "v": [
            "가상 카드 · 낮은 캐시백(Lite 요율은 앱 확인)",
            "Virtual card · lower cashback (see in-app Lite rate)"
          ]
        },
        {
          "k": [
            "Pro ($109/년)",
            "Pro ($109/yr)"
          ],
          "v": [
            "실물+가상 · Pro 요율(앱 확인)",
            "Physical + virtual · Pro rate (in-app)"
          ]
        },
        {
          "k": [
            "Max ($250/년)",
            "Max ($250/yr)"
          ],
          "v": [
            "메탈+가상 · 6% 캐시백 · 월 캡(단일 출처 $2,000 — 출처 상충)",
            "Metal + virtual · 6% cashback · monthly cap (single source $2,000 — sources conflict)"
          ]
        },
        {
          "k": [
            "원화 FX",
            "KRW FX"
          ],
          "v": [
            "약 1.5% (0.5% Tria + Visa 1%)",
            "~1.5% (0.5% Tria + 1% Visa)"
          ]
        },
        {
          "k": [
            "한국 발급",
            "Korea issuance"
          ],
          "v": [
            "공식 KYC 안내에 포함 · 실발급 사례 미확인",
            "Named in the official KYC guide · first-hand issuance unconfirmed"
          ]
        }
      ],
      "changeNote": [
        "멤버십 3종 가격은 2026-11-18 고객센터 기준 — 변경될 수 있어요.",
        "Membership prices per the Help Center on 2026-11-18 — subject to change."
      ],
      "termsUrl": "https://help.tria.so/en/articles/14056678-how-to-get-a-tria-card"
    },
    {
      "id": "solid",
      "name": "Solid Card",
      "network": "Visa",
      "networkNote": [
        "Visa 직불 (가상 · 유료 티어에 실물)",
        "Visa debit (virtual · physical on paid tiers)"
      ],
      "custody": "noncustodial",
      "status": "conditional",
      "statusLine": [
        "공식 지원국(69개국)에 한국 포함(2026-11-20) · 미국 신규 발급 중단",
        "South Korea on the official 69-country list (2026-11-20) · US new issuance paused"
      ],
      "koreaEvidence": [
        "Solid 고객센터 「Where the Solid Card is available」(2026-11-20) — 69개 지원국 목록의 Asia에 South Korea가 포함돼 있어요. 한국 계정 실발급 사례는 확인하지 못했어요.",
        "Solid Help Center “Where the Solid Card is available” (2026-11-20) lists South Korea under Asia among 69 supported countries. No first-hand Korean issuance confirmed."
      ],
      "koreaSource": "https://support.solid.xyz/articles/where-the-solid-card-is-available",
      "officialUrl": "https://www.solid.xyz/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 비수탁 Visa · Core 3%(월 첫 $500) · FX 1.5%(Core)",
        "Conditional estimate · Non-custodial Visa · Core 3% (first $500/mo) · FX 1.5% (Core)"
      ],
      "headline2": [
        "Prime $299/년 4% · Ultra $1,199/년 5% · USD 결제 0% FX",
        "Prime $299/yr 4% · Ultra $1,199/yr 5% · 0% FX on USD"
      ],
      "annual": [
        "조건부 조사값 · Core $0 · Prime $299/년(또는 FUSE 250K 락 · Earn $15,000) · Ultra $1,199/년(또는 FUSE 1M 락 · Earn $75,000)",
        "Conditional estimate · Core $0 · Prime $299/yr (or lock 250K FUSE · $15,000 in Earn) · Ultra $1,199/yr (or lock 1M FUSE · $75,000 in Earn)"
      ],
      "issueFee": [
        "조건부 조사값 · 무료 — 가상 카드 발급비·월 수수료 없음",
        "Conditional estimate · Free — no virtual card issuance or monthly fee"
      ],
      "spendFee": [
        "조건부 조사값 · USD 결제 수수료 없음 · Credit 모드(보유 Earn을 담보로 하는 소액 대출)는 별도 조건",
        "Conditional estimate · No fee on USD purchases · Credit mode (small loan against your Earn) has its own terms"
      ],
      "fxFee": [
        "조건부 조사값 · USD 결제 0% · 달러 잔액에서 다른 통화로 전환 시 Core 1.5% / Prime 0.75% / Ultra 0%",
        "Conditional estimate · 0% on USD · converting from a dollar balance: Core 1.5% / Prime 0.75% / Ultra 0%"
      ],
      "cashback": [
        "조건부 조사값 · Core 3% (월 첫 $500, 이후 1%) · Prime 4%(월 첫 $2,000) · Ultra 5%(월 첫 $4,000) · Earn에 soUSD·soEURC로 적립(구매 14일 후) · 2026-12-26부터 결제 1건당 첫 $500까지만 적용",
        "Conditional estimate · Core 3% (first $500/mo, then 1%) · Prime 4% (first $2,000) · Ultra 5% (first $4,000) · paid into Earn as soUSD/soEURC (14 days after purchase) · from 2026-12-26 cashback applies to the first $500 of each purchase"
      ],
      "coins": [
        "USDC · USDT (Earn: soUSD · soEURC)",
        "USDC · USDT (Earn: soUSD · soEURC)"
      ],
      "chains": [
        "미확인 — 가입 후 앱에서 지갑·체인 확인",
        "Unverified — check wallet and chains in the app after sign-up"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay 원탭 추가(모바일 앱)",
        "One-tap Apple Pay/Google Pay in the mobile app"
      ],
      "overseas": [
        [
          "해외 Visa 가맹점 — USD 결제는 모든 티어 0% FX, 현지 통화 전환은 Core 1.5%·Prime 0.75%·Ultra 0%.",
          "Overseas Visa merchants — 0% FX on USD at every tier; local-currency conversion 1.5% Core, 0.75% Prime, 0% Ultra."
        ],
        [
          "캐시백은 현금이 아니라 Earn의 soUSD·soEURC로 적립돼 이자가 붙어요(구매 14일 후).",
          "Cashback goes to Earn as soUSD/soEURC (yielding), not cash — 14 days after purchase."
        ],
        [
          "Credit 모드 — Earn에 둔 자산을 담보로 소액 대출 결제. 담보 가치가 떨어지면 일부가 매도될 수 있어요.",
          "Credit mode — small loans backed by your Earn; part of it can be sold if the collateral falls."
        ],
        [
          "AI·스트리밍·음악·라이드·항공 카테고리 추가 캐시백은 Prime·Ultra에만 있어요(Core는 3%).",
          "Category boosts (AI, streaming, music, rides, airlines) exist only on Prime/Ultra (Core gets 3%)."
        ]
      ],
      "domestic": [
        [
          "원화 결제 — 달러 잔액에서 전환되면 FX Core 1.5%(Prime 0.75%·Ultra 0%).",
          "KRW payment — converting from your dollar balance costs 1.5% FX on Core (0.75% Prime, 0% Ultra)."
        ],
        [
          "Core 3% × 월 첫 $500 = 최대 $15/월 — 원화 결제면 FX 1.5%를 빼고 약 +1.5%가 남아요.",
          "Core 3% on the first $500/mo = up to $15/mo — on KRW spending, after 1.5% FX about +1.5% remains."
        ],
        [
          "2026-12-26부터 결제 1건당 첫 $500까지만 캐시백 대상 — 큰 결제는 나눠야 할 수 있어요.",
          "From 2026-12-26 cashback applies to the first $500 of each purchase — large purchases may need splitting."
        ],
        [
          "미국은 신규 발급 중단 — 한국 거주자는 지원국 목록에 있어요.",
          "US new issuance paused — Korea residents are on the supported list."
        ]
      ],
      "cautions": [
        [
          "2026-12-26부터 결제 1건당 첫 $500까지만 캐시백 — 큰 결제는 실효 요율이 떨어져요.",
          "From 2026-12-26 cashback applies only to the first $500 of each purchase — the effective rate drops on large purchases."
        ],
        [
          "캐시백은 Earn의 soUSD·soEURC로 적립 — Earn은 렌딩·스테이킹 수익상품이라 원금 손실 가능(은행 예금 아님).",
          "Cashback is paid into Earn as soUSD/soEURC — Earn is a lending/staking product, not a bank deposit; principal can be lost."
        ],
        [
          "Prime·Ultra는 연 $299/$1,199 — 캐시백 상한(월 $2,000/$4,000)을 채우지 못하면 연회비가 먼저 나가요.",
          "Prime/Ultra cost $299/$1,199 a year — if you don't fill the $2,000/$4,000 monthly cap, the fee outweighs the cashback."
        ],
        [
          "한국 계정 실발급 사례는 아직 확인하지 못했어요(공식 지원국 목록만 확인).",
          "No first-hand Korean issuance seen yet (only the official country list)."
        ]
      ],
      "issuerShort": [
        "운영·발급 Solid(비수탁 스마트월렛) · 관할 미확인",
        "Operator/issuer Solid (non-custodial smart wallet) · jurisdiction unverified"
      ],
      "issuer": [
        "Solid — 비수탁 스마트 계정 기반 스테이블코인 머니앱과 Visa 카드. Solid는 은행이 아니며 예금보험이 적용되지 않아요. 발급사·관할은 공개 문서에서 확인되지 않았어요(미확인).",
        "Solid — a stablecoin money app on a non-custodial smart account plus a Visa card. Solid is not a bank and funds are not deposit-insured. Issuer and jurisdiction are not confirmed in public documents (unverified)."
      ],
      "operator": [
        "Solid(관할 미확인 · 은행 아님)",
        "Solid (jurisdiction unverified · not a bank)"
      ],
      "issuerSource": "https://www.solid.xyz/compare",
      "issuerSourceLabel": [
        "Solid 티어·수수료 비교 페이지 (2026-12-26 확인)",
        "Solid tier and fee comparison page (checked 2026-12-26)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 비수탁 Visa 카드. Core 무료 3%(월 첫 $500, 이후 1%), Prime $299/년 4%, Ultra $1,199/년 5%. USD 0% FX, 현지 통화 FX 1.5%/0.75%/0%. 캐시백은 Earn에 soUSD·soEURC로 적립(14일 후).",
        "Conditional estimate · Non-custodial Visa card. Core free 3% (first $500/mo, then 1%), Prime $299/yr 4%, Ultra $1,199/yr 5%. 0% USD FX; local FX 1.5%/0.75%/0%. Cashback goes to Earn as soUSD/soEURC (14 days later)."
      ],
      "badgeKr": [
        "공식 지원국 69개국에 한국 포함(조건부)",
        "South Korea in the official 69-country list (conditional)"
      ],
      "badgeOs": [
        "✈️ USD 0% FX · Earn 적립",
        "✈️ 0% USD FX · Earn cashback"
      ],
      "domesticHow": [
        [
          "오프라인 — Visa 가맹점에서 IC칩·컨택리스·Apple/Google Pay로 결제해요.",
          "Offline — chip, contactless or Apple/Google Pay at Visa merchants."
        ],
        [
          "원화 결제 — 달러 잔액에서 전환 시 Core FX 1.5% + 캐시백 3%(첫 $500) → 약 +1.5%.",
          "KRW payment — converting from your dollar balance: Core FX 1.5% + 3% cashback (first $500) → about +1.5%."
        ],
        [
          "캐시백은 결제마다 14일 뒤 Earn에 적립 — 바로 현금으로 쓰지 못해요.",
          "Cashback lands in Earn 14 days after each purchase — not immediately spendable cash."
        ],
        [
          "2026-12-26부터 결제 1건당 $500 초과분은 1%만 적립돼요.",
          "From 2026-12-26 amounts above $500 per purchase earn only 1%."
        ]
      ],
      "overseasHow": [
        [
          "해외 USD 결제 — 모든 티어 0% FX + 캐시백.",
          "Overseas USD spending — 0% FX at every tier plus cashback."
        ],
        [
          "현지 통화 결제 — Core 1.5% / Prime 0.75% / Ultra 0% FX.",
          "Local-currency spending — FX 1.5% Core, 0.75% Prime, 0% Ultra."
        ],
        [
          "Earn — 보유 자산이 대출·스테이킹으로 수익을 내고, Solid가 수익의 10%를 가져가요(예금 아님).",
          "Earn — your balance is lent or staked for yield; Solid keeps 10% of the yield (not a deposit)."
        ],
        [
          "Credit 모드 — Earn을 담보로 소액 대출 결제(담보 가치 하락 시 일부 매도).",
          "Credit mode — small loan purchases backed by Earn (part of it can be sold if collateral falls)."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · USD 결제를 월 $500 넘게 하면서 캐시백을 Earn 이자로 굴리고 싶을 때 — Core는 첫 $500/월만 3%예요.",
        "Conditional estimate · When you spend over $500 a month in USD and want cashback compounding in Earn — Core pays 3% only on the first $500."
      ],
      "cbBands": [
        {
          "k": [
            "Core (무료)",
            "Core (free)"
          ],
          "v": [
            "3% · 월 첫 $500 · 이후 1%",
            "3% · first $500/mo · then 1%"
          ]
        },
        {
          "k": [
            "Prime ($299/년)",
            "Prime ($299/yr)"
          ],
          "v": [
            "4% · 월 첫 $2,000 · 이후 1% · 카테고리 부스트",
            "4% · first $2,000/mo · then 1% · category boosts"
          ]
        },
        {
          "k": [
            "Ultra ($1,199/년)",
            "Ultra ($1,199/yr)"
          ],
          "v": [
            "5% · 월 첫 $4,000 · 이후 1%",
            "5% · first $4,000/mo · then 1%"
          ]
        },
        {
          "k": [
            "지급",
            "Payout"
          ],
          "v": [
            "Earn에 soUSD·soEURC 적립 · 구매 14일 후",
            "Into Earn as soUSD/soEURC · 14 days after purchase"
          ]
        },
        {
          "k": [
            "2026-12-26 변경",
            "Change 2026-12-26"
          ],
          "v": [
            "결제 1건당 첫 $500까지만 캐시백",
            "Cashback on the first $500 of each purchase"
          ]
        },
        {
          "k": [
            "FX",
            "FX"
          ],
          "v": [
            "USD 0% · 현지 통화 Core 1.5% / Prime 0.75% / Ultra 0%",
            "USD 0% · local currency Core 1.5% / Prime 0.75% / Ultra 0%"
          ]
        }
      ],
      "changeNote": [
        "2026-12-26부터 결제 1건당 첫 $500까지만 캐시백 — Solid 비교 페이지 각주 기준.",
        "From 2026-12-26 cashback applies to the first $500 of each purchase — Solid compare page footnote."
      ],
      "termsUrl": "https://www.solid.xyz/compare"
    },
    {
      "id": "bybit",
      "name": "Bybit Card",
      "network": "Mastercard · Visa",
      "networkNote": [
        "아르헨티나·조지아·카자흐스탄·호주·멕시코·브라질 Mastercard · 페루·아시아태평양 Visa",
        "Mastercard in Argentina, Georgia, Kazakhstan, Australia, Mexico, Brazil · Visa in Peru and Asia-Pacific"
      ],
      "custody": "custodial",
      "korea": "unavailable",
      "koreaEvidence": [
        "Bybit 자체 카드 국가 안내(Bybit Card Countries, 2026-06 갱신)가 한국을 미지원 국가로 명시해요 — 지원 국가는 EEA·영국·UAE·튀르키예 및 일부 중남미·APAC이고, APAC 프로그램의 국가 목록은 비공개예요.",
        "Bybit’s own country guide (Bybit Card Countries, updated 2026-06) lists South Korea as not supported — supported markets are the EEA, UK, UAE, Türkiye and selected Latin America/APAC markets. The APAC programme’s country list is not published."
      ],
      "koreaSource": "https://www.bybit.com/en/wiki/article/bybit-card-countries-availability-2026/",
      "officialUrl": "https://www.bybit.com/en/cards/",
      "checkedAt": "2026-12-26",
      "headline": [
        "출처 상충 · 2~10% 티어 캐시백 · 비VIP Tier1 2%·월 캡 $5",
        "Sources conflict · 2–10% tiered rewards · non-VIP Tier 1: 2%, $5/mo cap"
      ],
      "headline2": [
        "EEA FX 0.5% + 전환 0.9% · 2026-10-05부터 크립토 충전 결제만 적립",
        "EEA FX 0.5% + 0.9% conversion · crypto-funded spend only since 2026-10-05"
      ],
      "annual": [
        "출처 상충 · $0 (연회비·휴면 수수료 없음)",
        "Sources conflict · $0 (no annual or dormancy fee)"
      ],
      "issueFee": [
        "출처 상충 · 가상 카드 무료 (지역별 상이 · 실물 발급비는 지역별)",
        "Sources conflict · Virtual card free (varies by region; physical issuance fee varies)"
      ],
      "spendFee": [
        "출처 상충 · 암호화폐 결제 티어 캐시백 2~10% (VIP·월 사용량) · EEA 비VIP 1% 정액",
        "Sources conflict · 2–10% tier cashback on crypto-funded spend (VIP/spend tiers) · EEA non-VIP flat 1%"
      ],
      "fxFee": [
        "출처 상충 · EEA 기준 FX 0.5% + 크립토 전환 0.9% · ATM 2%(월 €100 이후)",
        "Sources conflict · EEA: 0.5% FX + 0.9% crypto conversion · ATM 2% (after €100/mo)"
      ],
      "cashback": [
        "출처 상충 · 2~10% Rewards Points(등급·VIP) · 2026-10-05부터 크립토 충전 결제만 적립 · 비VIP Tier1 2%·월 캡 $5 상당, Tier2(월 $500 지출)부터 $50",
        "Sources conflict · 2–10% Rewards Points (tier/VIP) · crypto-funded purchases only since 2026-10-05 · non-VIP Tier 1: 2% with a ~$5/mo cap; Tier 2 ($500/mo spend) $50"
      ],
      "coins": [
        "지역별 상이 — BTC · ETH · XRP · USDT · USDC 등",
        "Varies by region — BTC · ETH · XRP · USDT · USDC and more"
      ],
      "chains": [
        "거래소(Bybit) 계정 잔액에서 결제 — 입금은 Bybit 계정 네트워크",
        "Spends from the Bybit exchange account — deposits follow Bybit account networks"
      ],
      "applePay": false,
      "googlePay": true,
      "mobileNote": [
        "지역별 상이 — APAC 프로그램은 Google Pay만 지원(공식 FAQ 표), Apple Pay는 APAC 미지원",
        "Varies by region — the APAC programme supports Google Pay only; Apple Pay is not supported in APAC (official FAQ table)"
      ],
      "overseas": [
        [
          "EEA·영국·호주·남미 등 지원 지역에서 2~10% 티어 캐시백, 연회비 0.",
          "2–10% tier cashback and $0 annual fee in supported markets such as the EEA, UK, Australia and Latin America."
        ],
        [
          "Apple Pay·Google Pay·Samsung Pay 일부 지원(지역별).",
          "Apple Pay, Google Pay and Samsung Pay are supported in some regions."
        ],
        [
          "VIP·월 사용량 티어에 따라 구독 100% 캐시백 등 혜택.",
          "Perks such as 100% subscription cashback at higher tiers."
        ]
      ],
      "domestic": [
        [
          "한국 미지원 — 발급 대상이 아니에요. 참고용 대조군입니다.",
          "Not available in Korea — included as a reference contrast."
        ],
        [
          "한국에서 발급 가능한 카드는 ether.fi·Bitget Wallet·KAST를 확인해 보세요.",
          "For cards you can actually get in Korea, see ether.fi, Bitget Wallet and KAST."
        ]
      ],
      "cautions": [
        [
          "지역별 카드 프로그램(발급사·네트워크·통화)이 달라 약관이 각각 달라요.",
          "Each region has its own card programme (issuer, network, currency) and separate terms."
        ],
        [
          "지원 국가 목록은 공지 없이 바뀔 수 있어요 — 신청 전 Bybit 카드 화면 확인.",
          "The country list can change without notice — check the Bybit Card screen before applying."
        ],
        [
          "캐시백은 암호화폐 결제에만 적용(법정화폐 결제 제외).",
          "Cashback applies to crypto-funded spending only (not fiat-funded)."
        ]
      ],
      "issuerShort": [
        "운영 Bybit · 발급 Harmoniie SAS·Moorwand(EEA/UK)·S1LK PAY(글로벌)·APAC 비공개",
        "Operator Bybit · Issuer Harmoniie SAS·Moorwand (EEA/UK), S1LK PAY (global); APAC undisclosed"
      ],
      "issuer": [
        "EEA·스위스: Harmoniie SAS(프랑스, ACPR 전자화폐기관 #89589) 발급 + Moorwand Ltd(영국 FCA)의 Mastercard 라이선스 · 영국: Moorwand Ltd(영국 FCA 900709) · 글로벌(CIS 등): S1LK PAY Ltd(카자흐스탄 AIFC, AFSA 라이선스 AFSA-A-LA-2023-0014) · 아시아태평양: Bybit Technologies Limited가 “라이선스 제3자 파트너”를 통해 Visa 신용카드 발급 — 파트너사 이름은 약관에 비공개.",
        "EEA & Switzerland: issued by Harmoniie SAS (France, ACPR e-money institution #89589) under Moorwand Ltd’s (UK FCA) Mastercard licence · UK: Moorwand Ltd (FCA 900709) · Global (CIS etc.): S1LK PAY Ltd (AIFC, Kazakhstan; AFSA licence AFSA-A-LA-2023-0014) · Asia-Pacific: Bybit Technologies Limited arranges a Visa credit card through unnamed “licensed third-party partners”."
      ],
      "operator": [
        "Bybit — 본사 두바이(UAE). EEA는 Bybit EU GmbH(오스트리아, MiCAR), 프로그램 매니저 UAB Onlychain Fintech Limited(리투아니아, 가상화폐거래소 등록). 글로벌은 Bybit Limited(카자흐스탄 AIFC, AFSA)가 프로그램 매니저. 그룹 법인 Bybit Fintech Limited(세이셸).",
        "Bybit — headquartered in Dubai (UAE). In the EEA: Bybit EU GmbH (Austria, MiCAR) with programme manager UAB Onlychain Fintech Limited (Lithuania, VASP-registered). Globally: Bybit Limited (AIFC, Kazakhstan; AFSA) is programme manager. Group entity: Bybit Fintech Limited (Seychelles)."
      ],
      "issuerSource": "https://www.bybit.com/common-static/compliance/legal/BYBIT/f74da2d9b786062b31695984ba07290d.pdf",
      "issuerSourceLabel": [
        "Bybit Cardholder Terms & Conditions (EEA & CH) §19 Issuer Information · (Asia Pacific) PDF — “licensed third-party partners”",
        "Bybit Cardholder Terms & Conditions (EEA & CH) §19 Issuer Information · (Asia Pacific) PDF — “licensed third-party partners”"
      ],
      "benefitsSummary": [
        "출처 상충 · 티어별 캐시백 2~10%(EEA 비VIP 1%), 암호화폐 결제 전용(법정화폐 결제 제외), 연회비 $0. 한국은 발급 미지원.",
        "Sources conflict · Tier cashback 2–10% (EEA non-VIP 1%), crypto-funded spending only (no fiat-funded cashback), $0 annual. Not available in Korea."
      ],
      "badgeKr": [
        "국내 발급 불가(참고용)",
        "Not available in Korea (reference)"
      ],
      "badgeOs": [
        "✈️ EEA·UK·호주·남미 등 지원 지역 전용",
        "✈️ EEA, UK, Australia, LatAm only"
      ],
      "domesticHow": [
        [
          "발급 불가 — Bybit 카드 국가 안내(2026-06 갱신)가 한국을 미지원으로 명시해요. 국내에서 이 카드로 결제할 일은 없어요(참고용 대조군).",
          "Not available — Bybit’s card country guide (updated 2026-06) lists South Korea as unsupported. You cannot use this card for domestic payments (reference contrast only)."
        ],
        [
          "한국에서 실제로 쓸 수 있는 카드 — ether.fi · Bitget Wallet · KAST(조건부) · RedotPay(조건부)를 확인하세요.",
          "Cards you can actually get in Korea — see ether.fi, Bitget Wallet, KAST (conditional) and RedotPay (conditional)."
        ],
        [
          "해외에서 발급받아 국내에서 쓴다면 — 국내 가맹점은 해외 카드 차단이 흔하고, 네이버페이·카카오페이·삼성페이 등록은 안 돼요.",
          "If issued abroad and used in Korea — Korean merchants often block foreign cards, and Naver Pay, Kakao Pay and Samsung Pay cannot register it."
        ],
        [
          "원화 결제 시 — APAC Visa 신용카드 약관 기준 전환 0.9% + 비USD 2%가 붙어 국내 결제엔 불리해요.",
          "On KRW purchases — the Asia-Pacific Visa credit card terms add 0.9% crypto conversion + 2% non-USD FX, so domestic spending is costly."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — Bybit 계정(Bybit Wallet)에 BTC·ETH·USDT·USDC 등 입금 → 카드 결제 순간 가상자산 차감·전환 → Mastercard(EEA·호주 등)/Visa(APAC·페루) 가맹점 결제.",
          "Top-up → spend — deposit BTC, ETH, USDT, USDC and more into Bybit Wallet → assets are deducted and converted at purchase → pay at Mastercard (EEA, Australia etc.) or Visa (APAC, Peru) merchants."
        ],
        [
          "유리한 지역 — EEA·영국·호주·UAE·튀르키예·남미 등 지원 지역. EEA 비VIP 캐시백 1%, 티어에 따라 2~10%.",
          "Best regions — supported markets such as the EEA, UK, Australia, UAE, Türkiye and Latin America. EEA non-VIP cashback is 1%; 2–10% by tier."
        ],
        [
          "체감 비용 — $100 USD 결제(EEA) 시 FX 0%·캐시백 1% → 순 +$1. APAC 약관은 전환 0.9% + 비USD 2%예요.",
          "Net cost — on a $100 USD purchase (EEA): 0% FX, 1% cashback → about +$1. The Asia-Pacific terms add 0.9% conversion + 2% non-USD."
        ],
        [
          "모바일 — APAC 프로그램은 Google Pay만 지원(Apple Pay 미지원), 지역에 따라 Apple Pay·Samsung Pay 일부 지원. 실물 카드 발급비는 지역별.",
          "Mobile — the Asia-Pacific programme supports Google Pay only (no Apple Pay); some regions support Apple Pay or Samsung Pay. Physical card fees vary by region."
        ]
      ],
      "status": "conflict",
      "statusLine": [
        "출처 상충 — 2026-08 목록엔 한국 포함, 2026-12 목록엔 제외 · 앱에서 최종 확인 필요",
        "Sources conflict — Korea listed in Aug 2026, removed in Dec 2026 · confirm in the app"
      ],
      "winCondition": [
        "출처 상충 · 한국 발급 가능 여부 자체가 출처마다 갈려요 — 비VIP 혜택도 월 $5 캡이라 실효가 작아요.",
        "Sources conflict · Even Korea eligibility conflicts by source, and non-VIP rewards are capped at about $5 a month."
      ],
      "cbBands": [
        {
          "k": [
            "Tier 1 (비VIP)",
            "Tier 1 (non-VIP)"
          ],
          "v": [
            "2% · 월 캡 $5 상당",
            "2% · ~$5 monthly cap"
          ]
        },
        {
          "k": [
            "Tier 2 (월 $500 지출)",
            "Tier 2 ($500/mo spend)"
          ],
          "v": [
            "월 캡 $50",
            "$50 monthly cap"
          ]
        },
        {
          "k": [
            "적립 조건",
            "Eligibility"
          ],
          "v": [
            "2026-10-05부터 크립토 충전 결제만 적립",
            "Crypto-funded spend only since 2026-10-05"
          ]
        },
        {
          "k": [
            "한국 발급",
            "Korea issuance"
          ],
          "v": [
            "출처 상충 — 2026-08 포함 vs 2026-12 제외",
            "Sources conflict — included Aug 2026, excluded Dec 2026"
          ]
        }
      ],
      "termsUrl": "https://www.bybit.com/common-static/compliance/legal/BYBIT/f74da2d9b786062b31695984ba07290d.pdf"
    },
    {
      "id": "redotpay",
      "name": "RedotPay",
      "network": "Visa",
      "networkNote": [
        "Visa 선불형 카드 (가상·실물)",
        "Visa prepaid card (virtual and physical)"
      ],
      "custody": "custodial",
      "korea": "conditional",
      "koreaEvidence": [
        "RedotPay 고객센터 제한 목록 4종(미지원 국가·카드 발급·앱 접속·배송, 2026-08~11 갱신)에 한국이 없어요. 다만 2026-09-15 서울경제 보도에서 한국 신규 카드 발급 중단 — 공식 공지는 확인되지 않아 앱의 Card 화면에서 확인이 필요해요.",
        "South Korea is not on any of RedotPay’s four restriction lists (unsupported countries, card issuance, app access, delivery; updated 2026-08~11). However, a 2026-09-15 Seoul Economic Daily report said new card issuance for Korea had stopped — no official notice was found, so check the Card screen in the app."
      ],
      "koreaSource": "https://helpcenter.redotpay.com/en/articles/14254838-card-issuance-restrictions",
      "officialUrl": "https://www.redotpay.com/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 한국 신규 중단 보도 · USD 결제 0% · 전환 1% · 캐시백 없음",
        "Conditional estimate · Reported Korea halt · 0% USD FX · 1% conversion · no cashback"
      ],
      "headline2": [
        "가상 $10 · 실물 $100 · Pro $12.90/월에 Apple/Google Pay 3%",
        "Virtual $10 · physical $100 · Pro $12.90/mo for 3% on Apple/Google Pay"
      ],
      "annual": [
        "조건부 조사값 · $0 (월·연 관리비 없음)",
        "Conditional estimate · $0 (no monthly or annual management fee)"
      ],
      "issueFee": [
        "조건부 조사값 · 가상 카드 $10 · 실물 카드 $100 (1회)",
        "Conditional estimate · Virtual card $10 · physical card $100 (one-time)"
      ],
      "spendFee": [
        "조건부 조사값 · 결제마다 암호화폐→법정화폐 전환 수수료 약 1% · 소액·일부 가맹점 추가 수수료 있음",
        "Conditional estimate · About 1% crypto-to-fiat conversion fee on every purchase · extra fees for tiny payments and some merchants"
      ],
      "fxFee": [
        "조건부 조사값 · 비USD 결제 1.2% · USD 결제 0% · ATM 2% (월 $10,000까지), 초과분 3%",
        "Conditional estimate · 1.2% on non-USD purchases · 0% on USD · ATM 2% (up to $10,000/month), then 3%"
      ],
      "cashback": [
        "조건부 조사값 · 기본 0% · Pro $12.90/월 ($129/년)에서 Apple/Google Pay 결제 3% · 월 $18 상한 · USDs 포인트 30일 만료 · 손익분기 약 $430/월",
        "Conditional estimate · Base 0% · 3% on Apple/Google Pay with Pro $12.90/mo ($129/yr) · $18 monthly cap · USDs points expire in 30 days · break-even ~$430/mo"
      ],
      "coins": [
        "USDT · USDC · BTC · ETH · SOL · TRX · BNB · XRP · LTC · BCH · SUI 등 12종",
        "USDT · USDC · BTC · ETH · SOL · TRX · BNB · XRP · LTC · BCH · SUI and more (12 assets)"
      ],
      "chains": [
        "코인별 지원 체인 상이 — 공식 단일 목록 미확인, 앱 입금 화면에서 확인",
        "Supported chains differ by coin — no single official list; check the deposit screen in the app"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay·PayPal 연결을 고객센터에서 안내 (지역·카드별 제한 가능)",
        "Help Center guides for Apple Pay, Google Pay and PayPal (may vary by region/card)"
      ],
      "overseas": [
        [
          "달러 결제는 전환 1%만 부담 — 비USD 결제(1.2% 추가)보다 달러 표시 가맹점에서 유리해요.",
          "USD purchases carry only the 1% conversion fee — better at merchants that bill in dollars than non-USD (extra 1.2%)."
        ],
        [
          "가상 카드 $10으로 즉시 발급, 실물 카드는 DHL·일반우편 배송.",
          "$10 virtual card issued in minutes; physical card by DHL or standard mail."
        ],
        [
          "Apple Pay·Google Pay·PayPal 연결 공식 안내 — 해외 구독·온라인 결제에 널리 쓰여요.",
          "Official guides for Apple Pay, Google Pay and PayPal — widely used for overseas subscriptions."
        ],
        [
          "지원 코인 12종(USDT·USDC·BTC·ETH·SOL·TRX 등)을 앱 잔액으로 충전해 사용.",
          "Top up from 12 supported assets (USDT, USDC, BTC, ETH, SOL, TRX and more)."
        ]
      ],
      "domestic": [
        [
          "원화 결제 시 전환 1% + 비USD 1.2% = 약 2.2% 비용에 캐시백이 없어요 → 국내 결제엔 불리해요.",
          "KRW purchases cost about 2.2% (1% conversion + 1.2% non-USD) with no cashback — poor value for domestic spending."
        ],
        [
          "공식 제한 목록엔 없지만 한국 신규 발급 중단 보도가 있어요 — 앱 Card 화면에서 신청 가능 여부를 먼저 확인.",
          "Not on the official restriction lists, but new Korean issuance was reported halted — check the Card screen in the app first."
        ],
        [
          "선충전 수탁 계정 — 사업자 앱에 잔액을 보관하며, 국내 신고 VASP가 아니에요.",
          "Pre-funded custodial account — the balance is held by the provider, not by a Korean-licensed VASP."
        ]
      ],
      "cautions": [
        [
          "환불 시 전환 수수료(1%)는 돌려받지 못해요.",
          "The 1% conversion fee is not refunded when a merchant refunds you."
        ],
        [
          "분쟁 차지백 $50, 사전중재 $700 (승소 시 환급) — 약관 확인.",
          "Chargeback $50 and pre-arbitration $700 (refunded if you win) — see the terms."
        ],
        [
          "게임·광고 등 일부 가맹점은 1.5% 추가 수수료.",
          "1.5% extra at some listed merchants such as game top-ups and ads."
        ],
        [
          "미신고 해외 VASP — 특금법상 이용자 보호·분쟁 구제가 취약할 수 있어요.",
          "Unregistered overseas VASP — limited user protection and dispute remedies under Korea’s FATF Act."
        ]
      ],
      "issuerShort": [
        "운영 Red F. Technology(홍콩) · 발급 비공개(홍콩)/Xfers·StraitsX(싱가포르)",
        "Operator Red F. Technology (Hong Kong) · issuer undisclosed (HK) / Xfers·StraitsX (Singapore)"
      ],
      "issuer": [
        "홍콩 프로그램: Red F. Technology Limited(홍콩, 사업자번호 75073741)이 카드를 제공하며 약관상 실제 발급사(BIN 스폰서) 이름은 공개하지 않아요. 싱가포르 프로그램: Redotpay Technology Pte. Ltd.가 프로그램 매니저, BIN 스폰서는 Xfers Pte Ltd(StraitsX, 싱가포르 MAS 라이선스) — Visa. 어느 프로그램에 배정되는지는 거주지·인증 정보로 RedotPay가 정해요.",
        "Hong Kong programme: Red F. Technology Limited (Hong Kong, BR 75073741) provides the card; the terms do not name the actual issuer (BIN sponsor). Singapore programme: Redotpay Technology Pte. Ltd. is programme manager and the BIN sponsor is Xfers Pte Ltd (StraitsX, a Singapore MAS-licensed institution) — Visa. RedotPay assigns your programme based on residence and verification."
      ],
      "operator": [
        "RedotPay — 홍콩 본사(Red F. Technology · Red Dot Technology · Red Dot Trust 등 그룹 6개 법인). 홍콩 머니서비스운영자(MSO) 라이선스, 홍콩 신탁회사(TCSP), 아르헨티나 CNV PSAV 제144호 등록, 리투아니아·멕시코 가상자산 등록(자사 안내). 수탁: Red Dot Trust Limited(홍콩).",
        "RedotPay — headquartered in Hong Kong (Red F. Technology, Red Dot Technology, Red Dot Trust and other group entities). Hong Kong Money Service Operator licence, Hong Kong TCSP trust licence, Argentina CNV PSAV registration No. 144, and crypto registrations in Lithuania and Mexico (per the company). Custody: Red Dot Trust Limited (Hong Kong)."
      ],
      "issuerSource": "https://www.redotpay.com/terms/HK-cards",
      "issuerSourceLabel": [
        "RedotPay Hong Kong Cardholder Terms (§1 Red F. Technology Limited) · Singapore Cardholder Terms (§4 Redotpay Technology Pte. Ltd. 프로그램 매니저, Visa)",
        "RedotPay Hong Kong Cardholder Terms (§1 Red F. Technology Limited) · Singapore Cardholder Terms (§4 Redotpay Technology Pte. Ltd. as programme manager, Visa)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 달러 결제 FX 0% · 암호화폐→법정화폐 전환 약 1% · 캐시백 없음. 가상 카드 $10·실물 $100, 연회비 $0. 선택형 RedotPay Credit(담보 기반 신용한도, 일 0.05% 이자).",
        "Conditional estimate · 0% FX on USD purchases · about 1% crypto-to-fiat conversion · no cashback. Virtual card $10, physical $100, $0 annual. Optional RedotPay Credit (collateral-backed credit line, 0.05%/day interest)."
      ],
      "badgeKr": [
        "한국 신규 발급 중단 보도 (제한)",
        "Reported Korea halt (restricted)"
      ],
      "badgeOs": [
        "✈️ 달러 결제 특화(전환 1%)",
        "✈️ Best for USD spend (1% conversion)"
      ],
      "domesticHow": [
        [
          "오프라인 — 국내 Visa 가맹점에서 IC칩·컨택리스 결제가 돼요. 다만 2026-09-15 보도에서 한국 신규 카드 발급 중단이 전해져 앱 Card 화면에서 신청 가능 여부를 먼저 확인해야 해요(공식 공지 미확인). 이미 카드가 있으면 가맹점 결제는 그대로 돼요.",
          "Offline — chip or contactless works at Visa merchants in Korea. A 2026-09-15 news report said new card issuance for Korea had stopped, and no official notice was found, so check the Card screen in the app first. Existing cards keep working at merchants."
        ],
        [
          "온라인 — 해외 사이트 결제는 가능. 국내 쇼핑몰·배달앱은 해외 카드 차단이 흔하고, 네이버페이·카카오페이·삼성페이 등록은 안 돼요(국내 발급 카드 전용).",
          "Online — overseas sites work. Many Korean shopping malls and delivery apps block foreign cards, and Naver Pay, Kakao Pay and Samsung Pay cannot register it (Korean-issued cards only)."
        ],
        [
          "모바일 — Apple Pay·Google Pay·PayPal 연결 방법을 고객센터에서 안내해요(지역·카드별 제한 가능).",
          "Mobile — the Help Center explains how to link Apple Pay, Google Pay and PayPal (limits may vary by region/card)."
        ],
        [
          "체감 비용 — ₩100,000(≈$75) 결제 시 전환 약 1% + 비USD 1.2% = 약 ₩2,200 비용, 캐시백 0 → 순 −2.2%. 국내 결제에는 불리해요.",
          "Net cost — on a ₩100,000 purchase (≈$75): about 1% conversion + 1.2% non-USD = about ₩2,200, no cashback → about −2.2%. Poor value for domestic spending."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — USDT·USDC·BTC·ETH 등 12종을 앱 잔액으로 충전 → 결제 순간 자동 전환(약 1%) → Visa 가맹점 결제. 잔액은 사업자가 보관하는 수탁형이에요.",
          "Top-up → spend — top up from 12 assets (USDT, USDC, BTC, ETH and more) → automatic conversion at the moment of payment (about 1%) → pay at any Visa merchant. The balance is custodial."
        ],
        [
          "유리한 통화·국가 — 달러로 청구되는 가맹점(미국·달러 구독·항공)에서 FX 0% + 전환 1%만 부담. 비USD 결제는 1.2%가 더 붙어요.",
          "Best currencies — at merchants billing in dollars (US, dollar subscriptions, airlines) you pay 0% FX plus the 1% conversion only; non-USD purchases add 1.2%."
        ],
        [
          "체감 비용 — $100 결제 시 수수료 약 $1(전환 1%), 캐시백 $0 → 순 −1%. 국내 거래소에서 USDT를 보내면 그때의 김프·전송 수수료가 별도로 붙어요.",
          "Net cost — on a $100 purchase: about $1 (1% conversion), $0 cashback → about −1%. Sending USDT from a Korean exchange adds the local premium and network fee on top."
        ],
        [
          "ATM — 수수료 2%(월 $10,000까지, 초과분 3%). 실물 카드는 $100(DHL·일반우편 배송).",
          "ATM — 2% fee (up to $10,000/month, then 3%). Physical card $100, shipped by DHL or standard mail."
        ]
      ],
      "status": "restricted",
      "statusLine": [
        "한국 신규 발급 중단 보도(2026-09-15 서울경제) · 공식 공지 미확인 · 앱에 지역 미지원 안내",
        "Reported halt of new Korean issuance (Seoul Economic Daily, 2026-09-15) · no official notice · app shows region unsupported"
      ],
      "winCondition": [
        "조건부 조사값 · 한국에서는 지금 신규 발급이 어렵고, 캐시백도 Pro 구독에서만 월 $18 한도예요 — 한국 거주자에게는 승산이 낮아요.",
        "Conditional estimate · New issuance is closed for Korea now, and cashback exists only on Pro with an $18 monthly cap."
      ],
      "cbBands": [
        {
          "k": [
            "기본",
            "Base"
          ],
          "v": [
            "0%",
            "0%"
          ]
        },
        {
          "k": [
            "Pro ($12.90/월)",
            "Pro ($12.90/mo)"
          ],
          "v": [
            "Apple/Google Pay 결제만 3% · 월 $18 상한",
            "3% only on Apple/Google Pay · $18 monthly cap"
          ]
        },
        {
          "k": [
            "지급",
            "Payout"
          ],
          "v": [
            "USDs 포인트 (30일 만료 · 카드 결제 전용)",
            "USDs points (expire in 30 days · card spending only)"
          ]
        },
        {
          "k": [
            "손익분기",
            "Break-even"
          ],
          "v": [
            "Pro 구독료를 캐시백으로 회수하려면 월 약 $430 이상",
            "~$430/mo spend to recover the Pro fee in cashback"
          ]
        },
        {
          "k": [
            "수수료",
            "Fees"
          ],
          "v": [
            "전환 1% + 비USD 1.2% · ATM 2% · 발급 $10/$100",
            "1% conversion + 1.2% non-USD · ATM 2% · issuance $10/$100"
          ]
        }
      ],
      "termsUrl": "https://www.redotpay.com/terms/HK-cards"
    },
    {
      "id": "metamask",
      "name": "MetaMask Card",
      "network": "Mastercard",
      "networkNote": [
        "Mastercard 데뷔트 · 가상 카드 전용",
        "Mastercard debit · virtual card only"
      ],
      "custody": "noncustodial",
      "korea": "unavailable",
      "koreaEvidence": [
        "지원국 목록에 한국이 없어요(DefiLlama 카드 상세, 2026-11-12 확인).",
        "South Korea is not on the supported list (DefiLlama card details, checked 2026-11-12)."
      ],
      "koreaSource": "https://metamask.io/card",
      "officialUrl": "https://metamask.io/card",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 1% mUSD 캐시백 · 비수탁 Mastercard · 가상 무료",
        "Conditional estimate · 1% mUSD cashback · non-custodial Mastercard · free virtual card"
      ],
      "headline2": [
        "한국 미지원 · 해외 가맹점 1% · Metal $199/년 신규 중단",
        "Not in Korea · 1% on cross-border merchants · Metal $199/yr closed to new"
      ],
      "annual": [
        "조건부 조사값 · $0 (가상 카드 · 연회비 없음)",
        "Conditional estimate · $0 (virtual card, no annual fee)"
      ],
      "issueFee": [
        "조건부 조사값 · 무료 (가상 카드 전용)",
        "Conditional estimate · Free (virtual card only)"
      ],
      "spendFee": [
        "조건부 조사값 · 자국·가맹점 통화 스테이블코인 0% · 기타 스테이블코인 0.5% · wETH 등 0.875% · 네트워크 가스 ~$0.01~0.02",
        "Conditional estimate · 0% for stablecoins in your or the merchant’s currency · 0.5% other stablecoins · 0.875% other crypto (e.g. wETH) · network gas ~$0.01–0.02"
      ],
      "fxFee": [
        "조건부 조사값 · 발행사 FX 마크업 0% · 해외 가맹점(국가 밖) 1% · 통화 불일치 스테이블코인 0.5% · 비스테이블 0.875%",
        "Conditional estimate · 0% issuer FX markup · 1% on cross-border merchants · 0.5% when the stablecoin currency differs · 0.875% for non-stablecoins"
      ],
      "cashback": [
        "조건부 조사값 · 가상 카드 1% mUSD · 기존 Metal 3%는 신규 중단",
        "Conditional estimate · Virtual card 1% mUSD · existing Metal 3% closed to new customers"
      ],
      "coins": [
        "mUSD · USDC · USDT · wETH · EURe · GBPe",
        "mUSD · USDC · USDT · wETH · EURe · GBPe"
      ],
      "chains": [
        "Linea · Base · Monad · Solana",
        "Linea · Base · Monad · Solana"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay 지원 (태국은 Apple Pay 미지원)",
        "Apple Pay and Google Pay supported (not Apple Pay in Thailand)"
      ],
      "overseas": [
        [
          "지갑에서 결제 순간까지 직접 보관(비수탁) · 가상 카드 무료 · 1% mUSD 캐시백.",
          "Self-custody until the moment you pay · free virtual card · 1% mUSD cashback."
        ],
        [
          "Apple Pay·Google Pay 탑재, 일일 한도 $15,000.",
          "Apple Pay and Google Pay, $15,000 daily limit."
        ],
        [
          "USDT·USDC·mUSD 등 스테이블코인을 자국 통화로 쓰면 수수료 0%.",
          "0% for stablecoins in your local currency."
        ]
      ],
      "domestic": [
        [
          "한국 가입 불가 — 대기자 명단만 가능해요. 참고용 대조군입니다.",
          "No sign-up in Korea — waitlist only. Included as a reference contrast."
        ],
        [
          "한국 거주자는 ether.fi·Bitget Wallet·KAST를 확인해 보세요.",
          "Korean residents can check ether.fi, Bitget Wallet and KAST instead."
        ]
      ],
      "cautions": [
        [
          "미국은 신규 가입 일시 중단(기존 보유자는 사용 가능).",
          "US sign-ups are temporarily closed (existing holders can keep using it)."
        ],
        [
          "역외 가맹점 1% 수수료는 FAQ와 수수료표 설명이 엇갈려요 — 공식 수수료표 기준으로 적었어요.",
          "Official wording on the 1% cross-border fee differs between the FAQ and the fee table — the fee table is used here."
        ],
        [
          "결제마다 온체인 승인·가스비(보통 $0.01~0.02)가 발생해요.",
          "On-chain approval and gas per purchase (typically $0.01–0.02)."
        ],
        [
          "가상 카드 전용 — 실물 카드가 없어요.",
          "Virtual card only — no physical card."
        ]
      ],
      "issuerShort": [
        "운영 MetaMask(Consensys) · 발급 Monavate(EEA/UK)·Cross River Bank(미국)",
        "Operator MetaMask (Consensys) · Issuer Monavate (EEA/UK), Cross River Bank (US)"
      ],
      "issuer": [
        "지역별 상이 — EEA·영국: Monavate Ltd(영국 FCA 901097) / UAB Monavate(리투아니아, Bank of Lithuania LB002139) · 미국: Cross River Bank · 일본·뉴질랜드·태국·베트남: Immersve · 프로그램 매니저: Baanx.com Ltd(Crypto Life). 가입 화면에서 내 지역 발급사를 보여줘요.",
        "Varies by region — EEA/UK: Monavate Ltd (UK FCA 901097) / UAB Monavate (Lithuania, Bank of Lithuania LB002139) · US: Cross River Bank · Japan, New Zealand, Thailand, Vietnam: Immersve · Programme manager: Baanx.com Ltd (Crypto Life). The issuer for your region is shown during card setup."
      ],
      "operator": [
        "MetaMask(Consensys, 미국) — 지갑·카드 앱. 결제 전까지 자산은 자체 보관(비수탁) 지갑에 있고, 결제 순간 법정화폐로 바뀌어 Monavate의 카드 계좌에 들어가요. 카드 네트워크 Mastercard.",
        "MetaMask (Consensys, US) — wallet and card app. Assets stay in your self-custodial wallet until the moment of purchase, then convert to fiat into a card account held by Monavate. Card network: Mastercard."
      ],
      "issuerSource": "https://www.baanxuk.com/docs/MM-Card-EU-UK-Terms-2026.pdf",
      "issuerSourceLabel": [
        "MetaMask Card EU+UK Terms and Conditions (2026-05-01) — Monavate · Baanx.com Ltd",
        "MetaMask Card EU+UK Terms and Conditions (2026-05-01) — Monavate · Baanx.com Ltd"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 1% mUSD 캐시백, 가상 카드 무료·연회비 $0, 비수탁(지갑에 보관). 가맹점 통화 스테이블코인 결제 0%, 기타 스테이블코인 0.5%, wETH 등 0.875%. 한국 가입 불가(대기자 명단).",
        "Conditional estimate · 1% mUSD cashback, free virtual card, $0 annual, non-custodial (assets stay in your wallet). 0% for stablecoins in your or the merchant’s currency, 0.5% other stablecoins, 0.875% other crypto (e.g. wETH). No Korea sign-up (waitlist only)."
      ],
      "badgeKr": [
        "국내 발급 불가 · 대기자 명단만",
        "Not available in Korea · waitlist only"
      ],
      "badgeOs": [
        "✈️ 역외 가맹점 1% · 1% mUSD 캐시백",
        "✈️ 1% cross-border · 1% mUSD cashback"
      ],
      "domesticHow": [
        [
          "발급 불가 — 가입 가능 국가 목록(약 50개국, 2026-12 기준)에 한국이 없어 대기자 명단만 등록할 수 있어요.",
          "Not available — South Korea is not on the sign-up country list (about 50 countries, as of 2026-12); you can only join the waitlist."
        ],
        [
          "한국 거주자 대안 — ether.fi · Bitget Wallet · KAST(조건부) · RedotPay(조건부).",
          "Alternatives for Korean residents — ether.fi, Bitget Wallet, KAST (conditional) and RedotPay (conditional)."
        ],
        [
          "해외에서 발급받아 국내에서 쓴다면 — 해외 발급 Mastercard로 국내 가맹점 결제는 되지만, 역외 가맹점 1% cross-border와 1% 캐시백이 서로 상쇄돼요.",
          "If issued abroad and used in Korea — a foreign Mastercard works at Korean merchants, but the 1% cross-border fee offsets the 1% cashback."
        ],
        [
          "온라인 — 국내 쇼핑몰·배달앱은 해외 카드 차단이 흔하고 간편결제 등록은 안 돼요.",
          "Online — Korean shopping malls and delivery apps often block foreign cards, and local simple-payment services cannot register it."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — mUSD·USDC·USDT·wETH를 Linea·Base·Monad·Solana 지갑에 보관 → 결제 시 온체인 승인·가스(~$0.01~0.02) → Mastercard 가맹점 결제.",
          "Top-up → spend — hold mUSD, USDC, USDT or wETH in your wallet on Linea, Base, Monad or Solana → on-chain approval and gas (~$0.01–0.02) at purchase → pay at Mastercard merchants."
        ],
        [
          "유리한 통화 — mUSD·USDC 등 가맹점 통화 스테이블코인 결제 0%. 해외(역외) 가맹점은 1% cross-border.",
          "Best currencies — 0% for stablecoins in your or the merchant’s currency (mUSD, USDC). Merchants outside your country add a 1% cross-border fee."
        ],
        [
          "체감 비용 — $100 USD 결제 시 수수료 $0(가스 ~$0.01~0.02), 캐시백 1%($1) → 순 +$1. 역외 가맹점이면 −1% + $1 = 거의 0.",
          "Net cost — on a $100 USD purchase: $0 fee (gas ~$0.01–0.02), 1% cashback ($1) → about +$1. At a cross-border merchant: −1% + $1 = roughly break-even."
        ],
        [
          "모바일·한도 — Apple Pay·Google Pay 지원(태국은 Apple Pay 미지원), 일일 한도 $15,000. 가상 카드 전용.",
          "Mobile and limits — Apple Pay and Google Pay supported (no Apple Pay in Thailand), $15,000 daily limit. Virtual card only."
        ]
      ],
      "status": "restricted",
      "statusLine": [
        "한국 미지원 — 지원국 목록에 없음(2026-11-12 DefiLlama) · 미국·EEA 발급",
        "Not available in Korea — absent from supported countries (DefiLlama, 2026-11-12) · US and EEA only"
      ],
      "winCondition": [
        "조건부 조사값 · 한국에서는 발급할 수 없어요 — 이미 MetaMask 지갑을 쓰는 미국·EEA 사용자용이에요.",
        "Conditional estimate · Not available in Korea — it is for MetaMask wallet users in the US and EEA."
      ],
      "cbBands": [
        {
          "k": [
            "가상 카드",
            "Virtual card"
          ],
          "v": [
            "1% mUSD",
            "1% mUSD"
          ]
        },
        {
          "k": [
            "기존 Metal 카드",
            "Legacy Metal"
          ],
          "v": [
            "3% — 신규 발급 중단",
            "3% — closed to new customers"
          ]
        },
        {
          "k": [
            "해외 가맹점 비용",
            "Cross-border fee"
          ],
          "v": [
            "1% (캐시백과 상쇄)",
            "1% (offsets the cashback)"
          ]
        }
      ],
      "termsUrl": "https://www.baanxuk.com/docs/MM-Card-EU-UK-Terms-2026.pdf"
    },
    {
      "id": "coinbase",
      "name": "Coinbase Card",
      "network": "Visa",
      "networkNote": [
        "Visa 데뷔트 (Pathward 발급 · 미국판)",
        "Visa debit (issued by Pathward · US version)"
      ],
      "custody": "custodial",
      "korea": "unavailable",
      "koreaEvidence": [
        "Coinbase 공식: Coinbase Card는 미국 거주자(하와이 제외) 전용이에요 — 영국·EU 고객센터에는 별도 지역 버전 안내가 있으나 한국은 대상이 아니에요.",
        "Coinbase official: the Coinbase Card is for US residents (excluding Hawaii) — UK/EU versions are covered in separate Help Center pages, but Korea is not eligible."
      ],
      "koreaSource": "https://www.coinbase.com/card",
      "officialUrl": "https://www.coinbase.com/card",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 결제·해외 수수료 0% · 가변 코인 리워드(미국 한정)",
        "Conditional estimate · 0% spend and FX fees · variable crypto rewards (US only)"
      ],
      "headline2": [
        "미국 전용(하와이 제외) · 스프레드 비공개 · 한국 불가",
        "US only (except Hawaii) · undisclosed spread · not in Korea"
      ],
      "annual": [
        "조건부 조사값 · $0 · 발급비 $0",
        "Conditional estimate · $0 annual · $0 issuance"
      ],
      "issueFee": [
        "조건부 조사값 · 무료 (신용조회 없음)",
        "Conditional estimate · Free (no credit check)"
      ],
      "spendFee": [
        "조건부 조사값 · USD·USDC·지원 코인 결제 수수료 0% (코인 전환 스프레드 별도)",
        "Conditional estimate · 0% transaction fee on USD, USDC and supported crypto (a conversion spread applies)"
      ],
      "fxFee": [
        "조건부 조사값 · USD·USDC 결제 스프레드 0% · 그 외 코인은 비공개 스프레드",
        "Conditional estimate · 0% spread on USD/USDC · undisclosed spread for other coins"
      ],
      "cashback": [
        "조건부 조사값 · 직불: 앱 표시 변동·월 로테이팅 리워드 · ‘최대 4%’는 Amex 신용(One Card) 별도",
        "Conditional estimate · Debit: variable, rotating monthly rewards shown in-app · the “up to 4%” is the separate Amex One Card"
      ],
      "coins": [
        "USD · USDC 및 Coinbase 지원 코인",
        "USD · USDC and supported Coinbase assets"
      ],
      "chains": [
        "거래소(Coinbase) 계정 잔액에서 결제",
        "Spends from the Coinbase account balance"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "미국판 Apple Pay·Google Pay 지원 (UK·EU판은 미지원 안내)",
        "US card supports Apple Pay and Google Pay (UK/EU versions: not supported)"
      ],
      "overseas": [
        [
          "해외 결제·ATM 수수료 0%(사업자 자체), Visa 가맹점 전 세계 사용.",
          "0% international transaction fee and $0 Coinbase ATM fee; works at Visa merchants worldwide."
        ],
        [
          "USD·USDC는 액면가로 결제, 연회비 0.",
          "USD and USDC spend at face value, $0 annual fee."
        ]
      ],
      "domestic": [
        [
          "한국 발급 불가 — 미국 거주자 전용. 참고용 대조군입니다.",
          "Not available in Korea — US residents only. Included as a reference contrast."
        ]
      ],
      "cautions": [
        [
          "리워드 비율·대상 코인은 매월 바뀌고 앱에서만 공지돼요.",
          "Reward rates and eligible coins rotate monthly and are shown only in the app."
        ],
        [
          "암호화폐 결제 시 전환 스프레드가 붙고, 매도는 과세 대상이 될 수 있어요.",
          "Crypto-funded purchases carry a conversion spread and may be a taxable sale."
        ],
        [
          "UK·EU 버전은 공식 문서 간 발급사·대상국 안내가 엇갈려요.",
          "Official UK/EU pages disagree on issuer and eligible countries."
        ],
        [
          "미국 외 거주자는 이용할 수 없어요.",
          "Not available to non-US residents."
        ]
      ],
      "issuerShort": [
        "운영 Coinbase(미국) · 발급 Pathward N.A.(미국)·Marqeta",
        "Operator Coinbase (US) · Issuer Pathward, N.A. (US) · Marqeta"
      ],
      "issuer": [
        "Pathward, National Association(미국 연방은행, FDIC) — Visa U.S.A. 라이선스로 선불카드 발행 · 프로그램 매니저 Marqeta, Inc.",
        "Pathward, National Association (US federally chartered bank, Member FDIC) — prepaid card issued under a licence from Visa U.S.A. · Programme manager Marqeta, Inc."
      ],
      "operator": [
        "Coinbase, Inc.(미국) — Coinbase 계정·지갑 잔액에서 충전하는 수탁형 선불카드. 미국 거주자(하와이 제외)·미국 시민/영주권자만 발급.",
        "Coinbase, Inc. (US) — custodial prepaid card funded from your Coinbase account/wallet. US residents (excluding Hawaii), US citizens or permanent residents only."
      ],
      "issuerSource": "https://www.coinbase.com/card",
      "issuerSourceLabel": [
        "Coinbase Card — “issued by Pathward, N.A., Member FDIC, pursuant to a license from Visa U.S.A. Inc. · powered by Marqeta”",
        "Coinbase Card — “issued by Pathward, N.A., Member FDIC, pursuant to a license from Visa U.S.A. Inc. · powered by Marqeta”"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 결제·해외 수수료 0%, ATM 수수료 0%(자사), 연회비·발급비 $0. 리워드는 미국 카드 사용자 한정 가변 암호화폐(앱에서 월별 선택). 미국 거주자(하와이 제외) 전용.",
        "Conditional estimate · 0% spend and overseas fees, $0 Coinbase ATM fee, $0 annual and issuance. Rewards are variable crypto chosen monthly in the app for US cardholders only. US residents only (excluding Hawaii)."
      ],
      "badgeKr": [
        "국내 발급 불가 · 미국 전용",
        "Not available in Korea · US only"
      ],
      "badgeOs": [
        "✈️ 해외 결제·ATM 수수료 0%(미국판)",
        "✈️ 0% overseas and ATM fees (US card)"
      ],
      "domesticHow": [
        [
          "발급 불가 — Coinbase Card는 미국 거주자 전용이라 한국에서는 발급·사용할 수 없어요(참고용 대조군).",
          "Not available — the Coinbase Card is for US residents only, so it cannot be issued or used in Korea (reference contrast only)."
        ],
        [
          "한국 거주자 대안 — ether.fi · Bitget Wallet · KAST(조건부) · RedotPay(조건부).",
          "Alternatives for Korean residents — ether.fi, Bitget Wallet, KAST (conditional) and RedotPay (conditional)."
        ],
        [
          "미국에서 발급받아 한국에서 쓴다면 — 해외 결제 수수료 0%(Visa 환율)로 국내 Visa 가맹점 결제는 되지만 원화 금액이 Visa 환율로 달러 청구되고, 국내 간편결제 등록은 안 돼요.",
          "If issued in the US and used in Korea — 0% overseas fee (Visa rate) works at Visa merchants, but KRW amounts are billed in dollars at the Visa rate and local simple-payment registration is not possible."
        ],
        [
          "국내 온라인 — 해외 카드 차단이 흔해요.",
          "Online in Korea — foreign cards are often blocked."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — Coinbase 계정의 USD·USDC·지원 코인에서 결제 순간 USD로 전환·충전 → Visa 데빗 가맹점 결제. USD·USDC는 액면가.",
          "Top-up → spend — USD, USDC or supported coins in your Coinbase account convert and load to the card at purchase → pay at Visa debit merchants. USD and USDC spend at face value."
        ],
        [
          "유리한 곳 — 해외 결제 수수료 0%, Visa 환율 그대로. 전 세계 Visa 가맹점.",
          "Best for — 0% international transaction fee at the Visa rate, at Visa merchants worldwide."
        ],
        [
          "체감 비용 — $100 해외 결제 시 수수료 $0, ATM 인출 수수료 $0(사업자 자체) → 순 0%. 코인 결제 시 전환 스프레드·과세 가능성이 따로 있어요.",
          "Net cost — on a $100 overseas purchase: $0 fee and $0 Coinbase ATM fee → 0%. Crypto-funded purchases carry a conversion spread and may be taxable."
        ],
        [
          "모바일 — 미국판 Apple Pay·Google Pay 지원. ATM 24시간 $1,000 한도(3~6회).",
          "Mobile — the US card supports Apple Pay and Google Pay. ATM limit $1,000 per 24 hours (3–6 withdrawals)."
        ]
      ],
      "status": "restricted",
      "statusLine": [
        "미국(하와이 제외) 전용 — 한국 발급 불가",
        "US only (except Hawaii) — not available in Korea"
      ],
      "winCondition": [
        "조건부 조사값 · 한국에서는 발급할 수 없어요 — 미국 Coinbase 계좌 사용자용이에요.",
        "Conditional estimate · Not available in Korea — it is for US Coinbase account holders."
      ],
      "cbBands": [
        {
          "k": [
            "직불 카드",
            "Debit card"
          ],
          "v": [
            "변동·월 로테이팅 (앱 표시)",
            "Variable, rotating monthly (shown in app)"
          ]
        },
        {
          "k": [
            "Amex 신용 (One Card)",
            "Amex credit (One Card)"
          ],
          "v": [
            "최대 4% — 별도 상품",
            "Up to 4% — separate product"
          ]
        },
        {
          "k": [
            "한국 발급",
            "Korea issuance"
          ],
          "v": [
            "불가 (미국·하와이 제외)",
            "Not available (US except Hawaii)"
          ]
        }
      ],
      "termsUrl": "https://www.coinbase.com/card"
    },
    {
      "id": "plasma",
      "name": "Plasma One",
      "network": "Visa",
      "networkNote": [
        "Visa (비수탁 USD 잔액 결제)",
        "Visa (non-custodial USD balance)"
      ],
      "custody": "noncustodial",
      "status": "restricted",
      "statusLine": [
        "미국·영국·EEA 중심 — 한국 미지원",
        "US, UK and EEA only — not available in Korea"
      ],
      "koreaEvidence": [
        "지원 지역이 미국·영국·EEA 중심이에요(2026-12-26 확인, Plasma 수수료 약관 plasma.org/legal/fees). 한국은 지원국에 없어요(2026-12-13 카드 비교 사이트).",
        "Supported regions centre on the US, UK and EEA (checked 2026-12-26, plasma.org/legal/fees). Korea is not a supported country (card comparison site, 2026-12-13)."
      ],
      "koreaSource": "https://plasma.org/legal/fees",
      "officialUrl": "https://plasma.org/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 비수탁 Visa · Standard FX 2% · Premium $600/년은 월 $3,000까지 FX 0%",
        "Conditional estimate · Non-custodial Visa · Standard FX 2% · Premium $600/yr: 0% FX up to $3,000/mo"
      ],
      "headline2": [
        "캐시백 1~3% XPL 지급(주간) · Standard 첫 $500 1%",
        "1–3% cashback paid weekly in XPL · Standard 1% on the first $500"
      ],
      "annual": [
        "조건부 조사값 · Standard $0 · Premium $600/년(또는 XPL 40,000 락) · Platinum $2,500/년(XPL 200,000 락)",
        "Conditional estimate · Standard $0 · Premium $600/yr (or lock 40,000 XPL) · Platinum $2,500/yr (lock 200,000 XPL)"
      ],
      "issueFee": [
        "미확인 — 앱·약관 확인 필요",
        "Unverified — check the app and terms"
      ],
      "spendFee": [
        "조건부 조사값 · USD 잔액 결제 · 통화별 FX는 아래 참고",
        "Conditional estimate · Spends a USD balance · FX by tier below"
      ],
      "fxFee": [
        "조건부 조사값 · Standard 2% (Plasma 1% + Visa 약 1%) · Premium 월 $3,000까지 0% 이후 1.5% · Platinum 0%",
        "Conditional estimate · Standard 2% (Plasma 1% + Visa ~1%) · Premium 0% up to $3,000/mo then 1.5% · Platinum 0%"
      ],
      "cashback": [
        "조건부 조사값 · Standard 첫 $500 1% 이후 0.1% · Premium 첫 $1,000 2%·다음 $1,000 1%·이후 0.25% · Platinum 첫 $3,000 3%·다음 $7,000 2%·이후 1% · XPL 지급(주간)",
        "Conditional estimate · Standard 1% on first $500 then 0.1% · Premium 2% first $1,000, 1% next $1,000, then 0.25% · Platinum 3% first $3,000, 2% next $7,000, then 1% · paid in XPL weekly"
      ],
      "coins": [
        "USD 잔액(스테이블코인) — 지원 코인 목록 미확인",
        "USD balance (stablecoin) — supported coin list unverified"
      ],
      "chains": [
        "미확인",
        "Unverified"
      ],
      "applePay": false,
      "googlePay": false,
      "mobileNote": [
        "미확인",
        "Unverified"
      ],
      "overseas": [
        [
          "Visa 가맹점에서 USD 잔액으로 결제해요(비수탁).",
          "Pays from a non-custodial USD balance at Visa merchants."
        ],
        [
          "Premium($600/년)은 월 $3,000까지 FX 0% — 그 이상은 1.5%.",
          "Premium ($600/yr) is 0% FX up to $3,000/mo — 1.5% above that."
        ],
        [
          "캐시백은 XPL 토큰으로 주간 지급 — 토큰 가격 리스크가 있어요.",
          "Cashback is paid weekly in XPL — token price risk."
        ],
        [
          "Standard는 FX 2%·캡 $500로 실효가 낮아요.",
          "Standard has 2% FX and a $500 cap, so the net gain is low."
        ]
      ],
      "domestic": [
        [
          "한국 미지원 — 발급 대상이 아니에요. 참고용 대조군이에요.",
          "Not available in Korea — not an eligible country. For reference only."
        ],
        [
          "같은 조건이면 USD 결제는 Standard도 FX 2%가 붙어요.",
          "Even on USD spending, Standard carries 2% FX."
        ],
        [
          "유료 등급은 XPL 락(40,000/200,000)으로도 받을 수 있어요.",
          "Paid tiers can also be unlocked by locking XPL (40,000/200,000)."
        ],
        [
          "한국에서 쓰려면 Plasma의 지원국 확대를 기다려야 해요.",
          "Using it from Korea means waiting for Plasma to expand its country list."
        ]
      ],
      "cautions": [
        [
          "XPL 토큰 가격 리스크 — 캐시백·락이 모두 XPL에 연동돼요.",
          "XPL token price risk — cashback and locks are both in XPL."
        ],
        [
          "Standard는 FX 2%·캡 $500로 실효가 낮아요.",
          "Standard’s 2% FX and $500 cap keep the net gain low."
        ],
        [
          "한국 미지원(미국·영국·EEA 중심).",
          "Not available in Korea (US, UK, EEA focus)."
        ],
        [
          "수수료·혜택은 2026-12-26 Plasma 수수료 약관 기준 — 변경될 수 있어요.",
          "Fees and rewards per Plasma fee terms on 2026-12-26 — subject to change."
        ]
      ],
      "issuerShort": [
        "운영 Plasma(관할 미확인) · Visa · 비수탁",
        "Operator Plasma (jurisdiction unverified) · Visa · non-custodial"
      ],
      "issuer": [
        "Plasma — 비수탁 USD 잔액과 Visa 카드를 묶은 서비스. 발급사·관할은 공개 문서에서 확인되지 않았어요(미확인).",
        "Plasma — a non-custodial USD balance with a Visa card. Issuer and jurisdiction are not confirmed in public documents (unverified)."
      ],
      "operator": [
        "Plasma(관할 미확인)",
        "Plasma (jurisdiction unverified)"
      ],
      "issuerSource": "https://plasma.org/legal/fees",
      "issuerSourceLabel": [
        "Plasma 수수료 약관 (2026-12-26 확인)",
        "Plasma fee terms (checked 2026-12-26)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 비수탁 Visa. Standard 무료(FX 2%·첫 $500 1%), Premium $600/년(월 $3,000까지 FX 0%·2%), Platinum $2,500/년(XPL 락·3%). 캐시백은 XPL 주간 지급. 한국 미지원.",
        "Conditional estimate · Non-custodial Visa. Standard free (2% FX, 1% first $500), Premium $600/yr (0% FX to $3,000/mo, 2%), Platinum $2,500/yr (XPL lock, 3%). Cashback paid weekly in XPL. Not available in Korea."
      ],
      "badgeKr": [
        "한국 미지원 (제한)",
        "Not available in Korea (restricted)"
      ],
      "badgeOs": [
        "✈️ 미국·영국·EEA 중심",
        "✈️ US, UK, EEA focus"
      ],
      "domesticHow": [
        [
          "한국 미지원 — 발급 대상이 아니에요.",
          "Not available in Korea — not an eligible country."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ],
        [
          "USD 결제도 Standard는 FX 2%가 붙어요.",
          "Even USD spending carries 2% FX on Standard."
        ],
        [
          "유료 등급은 XPL 락으로 받을 수 있어요.",
          "Paid tiers can be unlocked by locking XPL."
        ]
      ],
      "overseasHow": [
        [
          "미국·영국·EEA Visa 가맹점에서 USD 잔액으로 결제.",
          "Spend a USD balance at Visa merchants in the US, UK and EEA."
        ],
        [
          "Premium은 월 $3,000까지 FX 0%, 이후 1.5%.",
          "Premium: 0% FX to $3,000/mo, then 1.5%."
        ],
        [
          "캐시백은 XPL 주간 지급.",
          "Cashback paid weekly in XPL."
        ],
        [
          "Standard는 캡 $500·FX 2%로 실효가 낮음.",
          "Standard: $500 cap and 2% FX keep the net low."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · 한국에서는 지원하지 않아요 — 미국·영국·EEA 거주자용이에요.",
        "Conditional estimate · Not supported in Korea — it is for US, UK and EEA residents."
      ],
      "cbBands": [
        {
          "k": [
            "Standard ($0)",
            "Standard ($0)"
          ],
          "v": [
            "첫 $500 1% · 이후 0.1% · FX 2%",
            "1% first $500 · then 0.1% · FX 2%"
          ]
        },
        {
          "k": [
            "Premium ($600/년)",
            "Premium ($600/yr)"
          ],
          "v": [
            "첫 $1,000 2% · 다음 $1,000 1% · 이후 0.25% · 월 $3,000까지 FX 0%",
            "2% first $1,000 · 1% next $1,000 · then 0.25% · 0% FX to $3,000/mo"
          ]
        },
        {
          "k": [
            "Platinum ($2,500/년)",
            "Platinum ($2,500/yr)"
          ],
          "v": [
            "첫 $3,000 3% · 다음 $7,000 2% · 이후 1% · FX 0%",
            "3% first $3,000 · 2% next $7,000 · then 1% · 0% FX"
          ]
        },
        {
          "k": [
            "지급",
            "Payout"
          ],
          "v": [
            "XPL 토큰 · 주간",
            "XPL token · weekly"
          ]
        },
        {
          "k": [
            "ATM",
            "ATM"
          ],
          "v": [
            "2% + $2",
            "2% + $2"
          ]
        }
      ],
      "termsUrl": "https://plasma.org/legal/fees"
    },
    {
      "id": "okx",
      "name": "OKX Card",
      "network": "Mastercard",
      "networkNote": [
        "Mastercard (미국판 · WebBank 발급 가상 charge 카드)",
        "Mastercard (US: WebBank-issued virtual charge card)"
      ],
      "custody": "custodial",
      "status": "restricted",
      "statusLine": [
        "미국(2026-11-02 출시)·EEA만 — 한국 미지원",
        "US (live 2026-11-02) and EEA only — not available in Korea"
      ],
      "koreaEvidence": [
        "OKX Card는 미국(WebBank 발급, 2026-11-02 출시)과 EEA에서만 발급돼요. 한국은 지원국이 아니에요(2026-12-06 Card Map·OKX 도움말).",
        "OKX Card is issued only in the US (WebBank, live 2026-11-02) and the EEA. Korea is not a supported country (Card Map 2026-12-06 · OKX Help)."
      ],
      "koreaSource": "https://www.okx.com/en-us/card",
      "officialUrl": "https://www.okx.com/en-us/card",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · USDG 결제 캐시백 2%~10%(티어) · Classic 2%·월 $50 캡",
        "Conditional estimate · 2–10% cashback on USDG spending (tiers) · Classic 2%, $50/mo cap"
      ],
      "headline2": [
        "미국 가상 charge 카드 · EEA Non-VIP 2%·월 €50 캡",
        "US virtual charge card · EEA non-VIP 2%, €50/mo cap"
      ],
      "annual": [
        "조건부 조사값 · $0 (연회비 없음)",
        "Conditional estimate · $0 (no annual fee)"
      ],
      "issueFee": [
        "미확인 — 미국은 2026-11-02 출시된 가상 charge 카드",
        "Unverified — a virtual charge card live in the US since 2026-11-02"
      ],
      "spendFee": [
        "조건부 조사값 · OKX 자체 FX 수수료 없음 · 법정화폐 전환 시 0.1% 시장 스프레드(EEA)",
        "Conditional estimate · No OKX FX fee · 0.1% market spread on fiat conversion (EEA)"
      ],
      "fxFee": [
        "조건부 조사값 · USDG 결제만 캐시백 대상 · EUR 결제는 캐시백 없음(EEA)",
        "Conditional estimate · Cashback only on USDG purchases · EUR spending earns no cashback (EEA)"
      ],
      "cashback": [
        "조건부 조사값 · 미국: Classic 2%·월 $50 → Plus 4%·$400 → Premium 4.5%·$900 → Signature 5%·$1,500 → Infinite 10%·$1,500 · USDG 결제·Autopay만 · EEA: Non-VIP 2%·월 €50 (2026-09-01~)",
        "Conditional estimate · US: Classic 2% ($50/mo) → Plus 4% ($400) → Premium 4.5% ($900) → Signature 5% ($1,500) → Infinite 10% ($1,500) · USDG + Autopay only · EEA: non-VIP 2%, €50/mo (from 2026-09-01)"
      ],
      "coins": [
        "USDG (캐시백 대상) · USDC·USDT는 보유·담보용",
        "USDG (cashback eligible) · USDC/USDT for holding/collateral"
      ],
      "chains": [
        "OKX 계정 내 잔액(수탁)",
        "OKX account balance (custodial)"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay 지원",
        "Apple Pay and Google Pay supported"
      ],
      "overseas": [
        [
          "Mastercard 가맹점 — USDG가 결제 담보로 예약되고 Autopay로 상환돼요.",
          "Mastercard merchants — USDG is reserved against spending and repaid via Autopay."
        ],
        [
          "캐시백은 USDG 결제·Autopay만 — USDC·USDT·수동 상환은 제외돼요.",
          "Cashback only on USDG with Autopay — USDC, USDT and manual repayment are excluded."
        ],
        [
          "티어는 OKX Pay 잔액·카드 지출·VIP 등급으로 올라가요(Plus $40K/$10K/VIP1).",
          "Tiers rise with OKX Pay balance, card spend or VIP level (Plus $40K/$10K/VIP1)."
        ],
        [
          "미국판은 뉴욕·매사추세츠 등 일부 주에서 발급 불가.",
          "The US card is not available in New York, Massachusetts and some territories."
        ]
      ],
      "domestic": [
        [
          "한국 미지원 — 발급 대상이 아니에요. 참고용 대조군이에요.",
          "Not available in Korea — not an eligible country. For reference only."
        ],
        [
          "EEA는 EUR 결제 캐시백이 없어요 — USDG 결제만 적립.",
          "In the EEA EUR spending earns no cashback — only USDG purchases accrue."
        ],
        [
          "수동 상환(Manual)은 캐시백이 없어요.",
          "Manual repayment earns no cashback."
        ],
        [
          "캐시백은 USDG로 OKX Pay 지갑에 자동 지급.",
          "Cashback is paid automatically in USDG to the OKX Pay wallet."
        ]
      ],
      "cautions": [
        [
          "캐시백은 USDG 결제·Autopay만 — USDC·USDT·수동 상환은 제외.",
          "Cashback only on USDG with Autopay — USDC, USDT and manual repayment are excluded."
        ],
        [
          "한국 미지원(미국·EEA만).",
          "Not available in Korea (US and EEA only)."
        ],
        [
          "미국은 뉴욕·매사추세츠 등 일부 주 제외.",
          "US: excluded in New York, Massachusetts and some territories."
        ],
        [
          "EEA EUR 결제는 캐시백 없음(2026-09-01 요율).",
          "EEA EUR spending earns no cashback (rates from 2026-09-01)."
        ]
      ],
      "issuerShort": [
        "운영 OKX · 발급 WebBank(미국 유타주)",
        "Operator OKX · issuer WebBank (Utah, US)"
      ],
      "issuer": [
        "미국판 OKX Card는 WebBank(미국 유타주 은행)가 발급하는 가상 charge 카드예요(2026-11-02 출시). EEA판 발급사는 공개 문서에서 확인되지 않았어요(미확인).",
        "The US OKX Card is a virtual charge card issued by WebBank (Utah-chartered bank), live 2026-11-02. The EEA issuer is not confirmed in public docs (unverified)."
      ],
      "operator": [
        "OKX(수탁 거래소)",
        "OKX (custodial exchange)"
      ],
      "issuerSource": "https://www.okx.com/en-us/card",
      "issuerSourceLabel": [
        "OKX Card 공식 페이지(미국) (2026-12-26 확인)",
        "OKX Card official page (US), checked 2026-12-26"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 미국·EEA 전용 OKX Mastercard. USDG 결제·Autopay에 캐시백 2~10%(티어별·월 캡), OKX FX 수수료 0%(전환 스프레드 0.1%), 연회비 $0. 한국 미지원.",
        "Conditional estimate · OKX Mastercard for the US and EEA. 2–10% cashback on USDG with Autopay (tiered, monthly caps), no OKX FX fee (0.1% conversion spread), $0 annual. Not available in Korea."
      ],
      "badgeKr": [
        "한국 미지원 (제한)",
        "Not available in Korea (restricted)"
      ],
      "badgeOs": [
        "✈️ 미국·EEA 전용 · USDG 결제",
        "✈️ US & EEA only · USDG spending"
      ],
      "domesticHow": [
        [
          "한국 미지원 — 발급 대상이 아니에요.",
          "Not available in Korea — not an eligible country."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ],
        [
          "EEA도 EUR 결제는 캐시백 0%.",
          "Even in the EEA, EUR spending earns 0% cashback."
        ],
        [
          "수동 상환은 캐시백 0%.",
          "Manual repayment earns 0% cashback."
        ]
      ],
      "overseasHow": [
        [
          "Mastercard 가맹점 결제 — USDG를 담보로 예약하고 Autopay로 상환.",
          "Pay at Mastercard merchants — USDG is reserved and repaid via Autopay."
        ],
        [
          "캐시백 USDG 자동 지급(거래 정산 후).",
          "Cashback paid automatically in USDG once the purchase settles."
        ],
        [
          "티어 — OKX Pay 잔액·카드 지출·VIP로 상승.",
          "Tiers rise with OKX Pay balance, card spend or VIP level."
        ],
        [
          "미국 일부 주(뉴욕·매사추세츠) 발급 불가.",
          "Unavailable in New York, Massachusetts and some territories."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · 미국·EEA 거주자이고 OKX Pay에 USDG를 두고 Autopay로 쓸 때.",
        "Conditional estimate · When you live in the US or EEA and keep USDG in OKX Pay with Autopay on."
      ],
      "cbBands": [
        {
          "k": [
            "Classic",
            "Classic"
          ],
          "v": [
            "2% · 월 캡 $50 (EEA €50) · 월 $2,500 결제",
            "2% · $50/mo cap (EEA €50) · $2,500/mo spend"
          ]
        },
        {
          "k": [
            "Plus",
            "Plus"
          ],
          "v": [
            "4% · 월 캡 $400",
            "4% · $400/mo cap"
          ]
        },
        {
          "k": [
            "Premium",
            "Premium"
          ],
          "v": [
            "4.5% · 월 캡 $900",
            "4.5% · $900/mo cap"
          ]
        },
        {
          "k": [
            "Signature",
            "Signature"
          ],
          "v": [
            "5% · 월 캡 $1,500",
            "5% · $1,500/mo cap"
          ]
        },
        {
          "k": [
            "Infinite",
            "Infinite"
          ],
          "v": [
            "10% · 월 캡 $1,500",
            "10% · $1,500/mo cap"
          ]
        },
        {
          "k": [
            "조건",
            "Condition"
          ],
          "v": [
            "USDG 결제 + Autopay만 · USDC·USDT·수동 상환 제외",
            "USDG + Autopay only · USDC/USDT/manual excluded"
          ]
        }
      ],
      "termsUrl": "https://www.okx.com/en-us/card"
    },
    {
      "id": "ready",
      "name": "Ready (구 Argent)",
      "network": "Visa",
      "networkNote": [
        "Visa Platinum 가상 카드 (커뮤니티 카드)",
        "Visa Platinum virtual card (community card)"
      ],
      "custody": "noncustodial",
      "status": "restricted",
      "statusLine": [
        "제한 국가(목록 미공개) — 한국 발급 불가 · 캐시백 없음(커뮤니티 포인트)",
        "Restricted countries (list unpublished) — not available in Korea · no cashback (community points)"
      ],
      "koreaEvidence": [
        "Ready(구 Argent)는 2026-11 셀프커스터디 USDC(Base) 기반 커뮤니티 카드(가상 Visa Platinum)로 재출시했어요. 제한 국가 목록이 공개되지 않았고 한국은 대상이 아니에요(finflags 2026-11-24).",
        "Ready (formerly Argent) relaunched in Nov 2026 as a self-custodial USDC (Base) community card (virtual Visa Platinum). The restricted-country list is not published and Korea is not eligible (finflags, 2026-11-24)."
      ],
      "koreaSource": "https://www.ready.co/",
      "officialUrl": "https://www.ready.co/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 2026-11 커뮤니티 카드(가상 Visa Platinum) 재출시 · USD 0%",
        "Conditional estimate · Relaunched Nov 2026 as a community card (virtual Visa Platinum) · 0% USD"
      ],
      "headline2": [
        "통화 변환 2% · 기존 Metal $120/년 폐지 · ATM 불가",
        "2% currency conversion · old $120/yr Metal dropped · no ATM"
      ],
      "annual": [
        "조건부 조사값 · 없음 (구 Metal $120/년 → 없음)",
        "Conditional estimate · None (old Metal $120/yr → dropped)"
      ],
      "issueFee": [
        "미확인",
        "Unverified"
      ],
      "spendFee": [
        "조건부 조사값 · USD 결제 0% · 통화 변환 2% · 분쟁 패소 시 $15",
        "Conditional estimate · 0% on USD · 2% currency conversion · $15 dispute fee if lost"
      ],
      "fxFee": [
        "조건부 조사값 · USD 결제 0% · 통화 변환 2%",
        "Conditional estimate · 0% on USD · 2% currency conversion"
      ],
      "cashback": [
        "조건부 조사값 · 커뮤니티 포인트(현금성 없음) · 과거 3% STRK 캐시백은 2026-05-01 종료",
        "Conditional estimate · Community points (no cash value) · the old 3% STRK cashback ended 2026-05-01"
      ],
      "coins": [
        "USDC (Base)",
        "USDC (Base)"
      ],
      "chains": [
        "Base",
        "Base"
      ],
      "applePay": false,
      "googlePay": false,
      "mobileNote": [
        "미확인",
        "Unverified"
      ],
      "overseas": [
        [
          "셀프커스터디 USDC(Base) 잔액으로 결제 — USD 결제 0%.",
          "Spends your self-custodial USDC (Base) — 0% on USD."
        ],
        [
          "통화 변환 2% — 원화·유로 등은 2%가 붙어요.",
          "2% currency conversion — KRW, EUR and other currencies carry 2%."
        ],
        [
          "캐시백은 커뮤니티 포인트라 현금·토큰 가치가 없어요.",
          "Rewards are community points with no cash or token value."
        ],
        [
          "ATM 인출 불가 · 분쟁 패소 시 $15.",
          "No ATM withdrawals · $15 dispute fee if lost."
        ]
      ],
      "domestic": [
        [
          "한국 발급 불가 — 제한 국가 목록이 공개되지 않았어요.",
          "Not available in Korea — the restricted-country list is not published."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ],
        [
          "원화 결제 시 통화 변환 2%.",
          "KRW spending carries 2% currency conversion."
        ],
        [
          "캐시백 없음(포인트만).",
          "No cashback (points only)."
        ]
      ],
      "cautions": [
        [
          "제한 국가 목록 미공개 — 한국 대상 여부는 앱에서 확인해야 해요.",
          "Restricted-country list not published — check Korea eligibility in the app."
        ],
        [
          "캐시백은 현금성이 없는 커뮤니티 포인트예요.",
          "Rewards are community points with no cash value."
        ],
        [
          "ATM 불가 · 분쟁 패소 시 $15.",
          "No ATM · $15 dispute fee if lost."
        ]
      ],
      "issuerShort": [
        "운영 Ready(구 Argent, 런던) · 발급 Rain",
        "Operator Ready (ex-Argent, London) · issuer Rain"
      ],
      "issuer": [
        "Ready(구 Argent) — 런던 기반 셀프커스터디 지갑. 카드 발급은 Rain이 맡아요. 관할 세부는 공개 문서에서 확인되지 않았어요(미확인).",
        "Ready (formerly Argent) — a London-based self-custodial wallet. Cards are issued by Rain. Jurisdiction details are not confirmed in public docs (unverified)."
      ],
      "operator": [
        "Ready(구 Argent, 런던)",
        "Ready (ex-Argent, London)"
      ],
      "issuerSource": "https://www.ready.co/",
      "issuerSourceLabel": [
        "Ready 공식 사이트 (2026-12-26 확인)",
        "Ready official site (checked 2026-12-26)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 2026-11 재출시한 셀프커스터디 USDC(Base) 커뮤니티 카드(가상 Visa Platinum). USD 결제 0%·통화 변환 2%, 연회비 없음. 캐시백은 커뮤니티 포인트(현금성 없음). 한국 발급 불가.",
        "Conditional estimate · Self-custodial USDC (Base) community card relaunched Nov 2026 (virtual Visa Platinum). 0% USD, 2% conversion, no annual fee. Rewards are community points with no cash value. Not available in Korea."
      ],
      "badgeKr": [
        "한국 발급 불가 (제한)",
        "Not available in Korea (restricted)"
      ],
      "badgeOs": [
        "✈️ 셀프커스터디 · USD 0% · 전환 2%",
        "✈️ Self-custodial · 0% USD · 2% conversion"
      ],
      "domesticHow": [
        [
          "한국 발급 불가 — 제한 국가 목록이 공개되지 않았어요.",
          "Not available in Korea — the restricted list is not published."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ],
        [
          "원화 결제 시 통화 변환 2%.",
          "KRW spending carries 2% currency conversion."
        ],
        [
          "캐시백 없음(포인트만).",
          "No cashback (points only)."
        ]
      ],
      "overseasHow": [
        [
          "셀프커스터디 USDC(Base)로 결제.",
          "Spends self-custodial USDC on Base."
        ],
        [
          "USD 결제 0% · 통화 변환 2%.",
          "0% USD · 2% currency conversion."
        ],
        [
          "캐시백은 커뮤니티 포인트.",
          "Rewards are community points."
        ],
        [
          "ATM 불가.",
          "No ATM."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · 한국에서는 발급할 수 없어요 — 제한 국가 목록도 공개돼 있지 않아요.",
        "Conditional estimate · Not available in Korea — and the restricted list is not even published."
      ],
      "cbBands": [
        {
          "k": [
            "캐시백",
            "Cashback"
          ],
          "v": [
            "커뮤니티 포인트 (현금성 없음)",
            "Community points (no cash value)"
          ]
        },
        {
          "k": [
            "과거",
            "Former"
          ],
          "v": [
            "3% STRK 캐시백 — 2026-05-01 종료",
            "3% STRK cashback — ended 2026-05-01"
          ]
        },
        {
          "k": [
            "수수료",
            "Fees"
          ],
          "v": [
            "USD 0% · 통화 변환 2% · 분쟁 패소 $15",
            "0% USD · 2% conversion · $15 lost dispute"
          ]
        }
      ],
      "nameEn": "Ready (ex-Argent)",
      "termsUrl": "https://www.ready.co/"
    },
    {
      "id": "moonpay",
      "name": "MoonPay Cards",
      "network": "Visa",
      "networkNote": [
        "Visa 직불 (가상·실물) — 법인 파트너용 카드 프로그램",
        "Visa debit (virtual and physical) — a card programme for business partners"
      ],
      "custody": "unknown",
      "status": "waitlist",
      "statusLine": [
        "2027-01 출시 예정(미국 Lead Bank 발급) · 법인 파트너 대기자 명단 — 소비자 직접 신청 상품 아님 · 한국 포함 여부 미확인",
        "Rolling out Jan 2027 (US, Lead Bank) · waitlist for business partners — not a direct-to-consumer card · Korea not confirmed"
      ],
      "koreaEvidence": [
        "MoonPay Cards는 2027-01부터 미국 적격 법인을 대상으로 출시 예정이에요(Lead Bank 발급, 2026-12-21 발표). 일부 해외 시장과 EU 발급 계획이 있지만 한국 포함 여부는 공개되지 않았어요(미확인).",
        "MoonPay Cards rolls out from Jan 2027 for eligible US businesses (issued by Lead Bank, announced 2026-12-21). Select international markets and EU issuance are planned, but Korea is not confirmed (unverified)."
      ],
      "koreaSource": "https://www.moonpay.com/newsroom/moonpay-cards-stablecoin-card",
      "officialUrl": "https://www.moonpay.com/business/cards",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 2027-01 롤아웃 예정 · USDC·USDT·PYUSD · Solana·EVM",
        "Conditional estimate · Rolling out Jan 2027 · USDC/USDT/PYUSD · Solana and EVM"
      ],
      "headline2": [
        "법인(B2B) 카드 프로그램 · 인터체인지 공유 · 한국 포함 여부 미확인",
        "B2B card programme · interchange share · Korea not confirmed"
      ],
      "annual": [
        "미확인 — 파트너가 정함",
        "Unverified — set by partners"
      ],
      "issueFee": [
        "미확인 — 파트너·발급 은행이 조건 설정",
        "Unverified — set by partners and the issuing bank"
      ],
      "spendFee": [
        "미확인",
        "Unverified"
      ],
      "fxFee": [
        "미확인",
        "Unverified"
      ],
      "cashback": [
        "미확인 — 파트너가 자체 프로그램 조건을 정하고, MoonPay는 인터체인지 일부를 가져가는 구조",
        "Unverified — partners set programme terms; MoonPay takes a share of interchange"
      ],
      "coins": [
        "USDC · USDT · PYUSD (출시 시)",
        "USDC · USDT · PYUSD at launch"
      ],
      "chains": [
        "Solana · EVM 호환 네트워크",
        "Solana · EVM-compatible networks"
      ],
      "applePay": true,
      "googlePay": true,
      "mobileNote": [
        "Apple Pay·Google Pay 지원 예정",
        "Apple Pay and Google Pay planned"
      ],
      "overseas": [
        [
          "지갑·핀테크·송금·페이롤 플랫폼이 자사 브랜드 카드로 고객에게 제공해요 — 개인이 MoonPay에 직접 신청하는 상품이 아니에요.",
          "Wallets, fintechs, remittance and payroll platforms offer it to their customers under their own brand — consumers do not apply with MoonPay directly."
        ],
        [
          "두 가지 모델 — MoonPay가 관리하는 카드 잔액에 충전하거나, 사용자 지갑에서 바로 결제.",
          "Two models — top up a MoonPay-managed card balance, or spend straight from the user’s wallet."
        ],
        [
          "발급 — Lead Bank(미국, FDIC). 기존 MoonPay 인증 사용자는 KYC를 다시 하지 않아요.",
          "Issuance — Lead Bank (US, FDIC). Existing verified MoonPay users skip another KYC."
        ],
        [
          "수익 — MoonPay는 인터체인지 일부를 가져가고, 파트너도 인터체인지 일부를 공유해요.",
          "Revenue — MoonPay takes a share of interchange, and partners share in it too."
        ]
      ],
      "domestic": [
        [
          "한국 포함 여부 미확인 — 2027-01 출시는 미국 법인 대상이에요.",
          "Korea not confirmed — the Jan 2027 launch is for US businesses."
        ],
        [
          "소비자 직접 신청 상품이 아니에요 — 파트너 플랫폼이 카드 프로그램을 붙여야 쓸 수 있어요.",
          "Not a direct-to-consumer product — a partner platform must launch a programme first."
        ],
        [
          "웨이트리스트는 법인 파트너용이에요.",
          "The waitlist is for business partners."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ]
      ],
      "cautions": [
        [
          "소비자 직접 발급 상품이 아니라 B2B 카드 프로그램 — 파트너용 웨이트리스트만 공개돼 있어요.",
          "Not a direct consumer card but a B2B card programme — only a partner waitlist is public."
        ],
        [
          "미국 Lead Bank 발급·미국 법인 대상, 일부 해외 시장 확대 예정 — 한국 포함 여부 미확인.",
          "US-issued by Lead Bank for US businesses, with select international markets planned — Korea unconfirmed."
        ],
        [
          "출시 시점·수수료·캐시백 모두 2026-12-21 발표 기준 미확인.",
          "Launch date, fees and cashback are all unverified as of the 2026-12-21 announcement."
        ]
      ],
      "issuerShort": [
        "발급 Lead Bank(미국) · 운영 MoonPay (미국)",
        "Issuer Lead Bank (US) · operator MoonPay (US)"
      ],
      "issuer": [
        "Lead Bank(미국 미주리주 은행 · FDIC 가입) — 미국 내 발급. MoonPay Cards Services Inc.는 핀테크(은행 아님), 디지털 자산은 예금이 아니고 FDIC 보호 대상이 아니에요.",
        "Lead Bank (Missouri-chartered, FDIC member) — US issuance. MoonPay Cards Services Inc. is a fintech, not a bank; digital assets are not deposits and not FDIC-insured."
      ],
      "operator": [
        "MoonPay(미국) — 카드 프로그램 관리·정산·분쟁·사기 모니터링",
        "MoonPay (US) — programme management, processing, disputes, fraud monitoring"
      ],
      "issuerSource": "https://www.moonpay.com/newsroom/moonpay-cards-stablecoin-card",
      "issuerSourceLabel": [
        "MoonPay Cards 발표문 (2026-12-21)",
        "MoonPay Cards announcement (2026-12-21)"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 2027-01 출시 예정인 B2B 스테이블코인 Visa 카드 프로그램. USDC·USDT·PYUSD, Solana·EVM, 가상·실물·Apple/Google Pay. Lead Bank 발급, MoonPay가 인터체인지 일부 수취. 소비자 직접 신청 아님 · 한국 포함 미확인.",
        "Conditional estimate · A B2B stablecoin Visa card programme rolling out Jan 2027. USDC/USDT/PYUSD, Solana/EVM, virtual and physical with Apple/Google Pay. Issued by Lead Bank; MoonPay takes an interchange share. Not direct-to-consumer · Korea unconfirmed."
      ],
      "badgeKr": [
        "한국 포함 여부 미확인 (대기자)",
        "Korea unconfirmed (waitlist)"
      ],
      "badgeOs": [
        "✈️ 2027-01 예정 · 법인 파트너용",
        "✈️ Jan 2027 · for business partners"
      ],
      "domesticHow": [
        [
          "한국 포함 여부 미확인 — 2027-01 출시는 미국 법인 대상.",
          "Korea not confirmed — the Jan 2027 launch is for US businesses."
        ],
        [
          "소비자 직접 신청 상품이 아니에요.",
          "Not a direct-to-consumer product."
        ],
        [
          "파트너 플랫폼이 카드를 붙여야 쓸 수 있어요.",
          "A partner platform must launch the card first."
        ],
        [
          "참고용 대조군으로만 봐 주세요.",
          "Reference only."
        ]
      ],
      "overseasHow": [
        [
          "파트너 브랜드의 Visa 카드로 고객에게 제공.",
          "Offered to customers as a partner-branded Visa card."
        ],
        [
          "MoonPay 관리 잔액 또는 사용자 지갑에서 바로 결제.",
          "Top up a MoonPay-managed balance or spend straight from the user’s wallet."
        ],
        [
          "Lead Bank 발급 · 기존 MoonPay KYC 재사용.",
          "Issued by Lead Bank · reuses existing MoonPay KYC."
        ],
        [
          "인터체인지 일부를 MoonPay와 파트너가 나눠 가져요.",
          "Interchange is shared between MoonPay and the partner."
        ]
      ],
      "winCondition": [
        "조건부 조사값 · 아직 소비자용 카드가 아니에요 — 지갑·핀테크가 2027년 카드 프로그램을 붙일 때 참고하는 B2B 상품이에요.",
        "Conditional estimate · Not a consumer card yet — a B2B product wallets and fintechs can attach in 2027."
      ],
      "cbBands": [
        {
          "k": [
            "출시",
            "Launch"
          ],
          "v": [
            "2027-01 롤아웃 예정 (미국 Lead Bank 발급)",
            "Rolling out Jan 2027 (US, Lead Bank)"
          ]
        },
        {
          "k": [
            "결제 자산",
            "Assets"
          ],
          "v": [
            "USDC · USDT · PYUSD · Solana·EVM",
            "USDC · USDT · PYUSD · Solana/EVM"
          ]
        },
        {
          "k": [
            "수익 구조",
            "Revenue"
          ],
          "v": [
            "MoonPay·파트너가 인터체인지 일부 공유",
            "MoonPay and partners share interchange"
          ]
        },
        {
          "k": [
            "웨이트리스트",
            "Waitlist"
          ],
          "v": [
            "법인 파트너용 — 소비자 직접 신청 아님",
            "For business partners — not direct to consumers"
          ]
        },
        {
          "k": [
            "한국",
            "Korea"
          ],
          "v": [
            "미확인 — 일부 해외 시장·EU 계획만 공개",
            "Unverified — only select international markets and EU planned"
          ]
        }
      ],
      "termsUrl": "https://www.moonpay.com/newsroom/moonpay-cards-stablecoin-card"
    },
    {
      "id": "gnosispay",
      "name": "Gnosis Pay",
      "network": "Visa",
      "networkNote": [
        "Visa · Monavate 발급 (종료 전)",
        "Visa · issued by Monavate (before shutdown)"
      ],
      "custody": "noncustodial",
      "korea": "unavailable",
      "koreaEvidence": [
        "서비스 종료 — 공식 공지(2026-09-21): 2026-09-30 신규 가입·카드 신청 종료, 2026-12-20 23:59 UTC 카드 결제·ATM 중지. 이용 국가는 EEA·영국·스위스·아르헨티나·브라질·콜롬비아 등으로 한국은 미포함이었어요.",
        "Service ended — official notice (2026-09-21): new sign-ups and card orders closed 2026-09-30, and card payments/ATM stopped at 23:59 UTC on 2026-12-20. Eligible countries were the EEA, UK, Switzerland, Argentina, Brazil and Colombia — not Korea."
      ],
      "koreaSource": "https://help.gnosispay.com/articles/1662387556-eligible-countries-for-gnosis-pay",
      "officialUrl": "https://gnosispay.com/",
      "checkedAt": "2026-12-26",
      "headline": [
        "조건부 조사값 · 2026-12-20 소비자 카드 종료 → B2B 전환",
        "Conditional estimate · Consumer card ended 2026-12-20 → B2B pivot"
      ],
      "headline2": [
        "GNO 캐시백 2026-09-30 종료 · EEA·영국 한정 · 한국 미포함",
        "GNO cashback ended 2026-09-30 · EEA/UK only · never in Korea"
      ],
      "annual": [
        "조건부 조사값 · $0 (종료 전 기준)",
        "Conditional estimate · $0 (before shutdown)"
      ],
      "issueFee": [
        "조건부 조사값 · 무료 (종료 전 기준)",
        "Conditional estimate · Free (before shutdown)"
      ],
      "spendFee": [
        "조건부 조사값 · 종료 — 거래 불가",
        "Conditional estimate · Ended — no transactions"
      ],
      "fxFee": [
        "조건부 조사값 · 종료 전: 발행사 FX 추가 0% (Visa 환율)",
        "Conditional estimate · Before shutdown: 0% provider FX markup (Visa rate)"
      ],
      "cashback": [
        "조건부 조사값 · 2026-09-30 종료 (이전 GNO 보유 연동 1~4% · 주간 $250~$1,250 캡)",
        "Conditional estimate · Ended 2026-09-30 (previously 1–4% linked to GNO holdings · weekly $250–$1,250 cap)"
      ],
      "coins": [
        "EURe · GBPe · USDC.e (종료 전)",
        "EURe · GBPe · USDC.e (before shutdown)"
      ],
      "chains": [
        "Gnosis Chain (Safe 스마트 계정)",
        "Gnosis Chain (Safe smart account)"
      ],
      "applePay": false,
      "googlePay": false,
      "mobileNote": [
        "서비스 종료로 사용 불가",
        "Unavailable — service ended"
      ],
      "overseas": [
        [
          "종료 전에는 EEA·영국 등에서 Visa 카드 + EURe/GBPe 1:1 결제, 발행사 FX 마크업 0%.",
          "Before shutdown: Visa card with 1:1 EURe/GBPe settlement and 0% provider FX markup in the EEA, UK and more."
        ],
        [
          "Gnosis Safe 기반 비수탁 계정.",
          "Non-custodial account built on Gnosis Safe."
        ]
      ],
      "domestic": [
        [
          "한국 미포함 + 서비스 종료 — 참고용 대조군입니다.",
          "Never included Korea and the service has ended — included as a reference contrast."
        ],
        [
          "비슷한 비수탁 카드는 MetaMask Card(한국 불가)와 ether.fi(한국 가능)를 참고하세요.",
          "For similar non-custodial cards see MetaMask Card (not Korea) and ether.fi (available in Korea)."
        ]
      ],
      "cautions": [
        [
          "카드 결제·ATM은 2026-12-20 23:59 UTC 종료, 자산 출금은 계속 가능.",
          "Card payments and ATM ended 23:59 UTC on 2026-12-20; fund withdrawals continue."
        ],
        [
          "신규 가입은 2026-09-30 종료.",
          "New sign-ups closed 2026-09-30."
        ]
      ],
      "issuerShort": [
        "운영 Gnosis Pay(영국/포르투갈) · 발급 Monavate(영국/리투아니아)",
        "Operator Gnosis Pay (UK/Portugal) · Issuer Monavate (UK/Lithuania)"
      ],
      "issuer": [
        "Monavate Ltd(영국 FCA 901097) / UAB Monavate(리투아니아, Bank of Lithuania LB002139) — Visa · 카드 프로그램 매니저·기술 제공자 Gnosis Pay.",
        "Monavate Ltd (UK FCA 901097) / UAB Monavate (Lithuania, Bank of Lithuania LB002139) — Visa · card programme manager and technology provider Gnosis Pay."
      ],
      "operator": [
        "Gnosis Pay Co Ltd(영국, 14919639 · 비EEA) · Gnosis P. Tech, Unipessoal Lda(포르투갈 · EEA) — Gnosis Chain의 Safe 스마트 계정(비수탁)에서 결제 금액 차감. 카드 서비스는 2026-12-20 종료, 자산 출금은 계속 가능.",
        "Gnosis Pay Co Ltd (UK, 14919639 · non-EEA) · Gnosis P. Tech, Unipessoal Lda (Portugal · EEA) — spends from a Safe smart account on Gnosis Chain (non-custodial). Card service ended 2026-12-20; fund withdrawals continue."
      ],
      "issuerSource": "https://help.gnosispay.com/articles/3325511963-monavate-cardholder-terms-non-eea-and-eea",
      "issuerSourceLabel": [
        "Monavate Cardholder Terms (Non-EEA and EEA) — “The Card is issued by us – Monavate Ltd”",
        "Monavate Cardholder Terms (Non-EEA and EEA) — “The Card is issued by us – Monavate Ltd”"
      ],
      "benefitsSummary": [
        "조건부 조사값 · 2026-12-20 23:59 UTC 카드 결제·ATM 종료(2026-09-30 신규 가입 종료). 종료 전에는 GNO 보유 기반 1~5% 캐시백·발행사 FX 0%·EURe/GBPe 1:1 결제.",
        "Conditional estimate · Card payments and ATM ended at 23:59 UTC on 2026-12-20 (new sign-ups closed 2026-09-30). Before the shutdown: 1–5% GNO-based cashback, 0% provider FX and 1:1 EURe/GBPe settlement."
      ],
      "badgeKr": [
        "국내 미포함 · 서비스 종료",
        "Never included Korea · service ended"
      ],
      "badgeOs": [
        "✈️ EEA·영국 등 한정 · 2026-12-20 종료",
        "✈️ EEA/UK etc. only · ended 2026-12-20"
      ],
      "domesticHow": [
        [
          "발급 불가 + 종료 — 이용 국가(EEA·영국·스위스·아르헨티나·브라질·콜롬비아)에 한국이 없었고, 2026-12-20 23:59 UTC 카드 결제·ATM이 완전히 종료됐어요(참고용 대조군).",
          "Not available and ended — Korea was never among the eligible countries (EEA, UK, Switzerland, Argentina, Brazil, Colombia), and card payments and ATM stopped at 23:59 UTC on 2026-12-20 (reference contrast only)."
        ],
        [
          "한국 거주자 대안 — ether.fi · Bitget Wallet · KAST(조건부) · RedotPay(조건부).",
          "Alternatives for Korean residents — ether.fi, Bitget Wallet, KAST (conditional) and RedotPay (conditional)."
        ],
        [
          "비슷한 비수탁 카드 — ether.fi(한국 가능), MetaMask Card(한국 불가).",
          "Similar non-custodial cards — ether.fi (available in Korea) and MetaMask Card (not Korea)."
        ],
        [
          "국내에서 쓸 일 없음 — 종료로 국내 결제 관련 안내는 해당 없음.",
          "Nothing to use in Korea — with the service ended, no domestic payment guidance applies."
        ]
      ],
      "overseasHow": [
        [
          "종료 전에는 EEA·영국 등에서 Visa 가맹점 + EURe/GBPe 1:1 결제, 발행사 FX 마크업 0%.",
          "Before shutdown: Visa merchants in the EEA, UK and more with 1:1 EURe/GBPe settlement and 0% provider FX markup."
        ],
        [
          "Safe 스마트 계정(비수탁)에서 결제 금액이 차감되는 구조였어요.",
          "Spending drew directly from a non-custodial Safe smart account."
        ],
        [
          "2026-12-20 23:59 UTC 이후 거래 불가. 남은 자산은 출금 가능.",
          "No transactions after 23:59 UTC on 2026-12-20. Remaining funds can still be withdrawn."
        ],
        [
          "파트너 카드 프로그램은 새 약관·새 발급사로 별도 안내 예정(공지 기준).",
          "A partner card programme would be a new programme with new terms and a new issuer (per the notice)."
        ]
      ],
      "status": "ended",
      "statusLine": [
        "2026-12-20 소비자 카드 서비스 종료 → B2B 카드 프로그램으로 전환",
        "Consumer card service ended 2026-12-20 → pivoted to a B2B card programme"
      ],
      "winCondition": [
        "조건부 조사값 · 이미 종료된 카드예요 — 캐시백이 토큰·프로모에만 의존했던 카드의 사례예요.",
        "Conditional estimate · The card is already closed — a case of cashback resting only on a token and promos."
      ],
      "cbBands": [
        {
          "k": [
            "종료일",
            "Ended"
          ],
          "v": [
            "2026-12-20 23:59 UTC (소비자 카드)",
            "2026-12-20 23:59 UTC (consumer card)"
          ]
        },
        {
          "k": [
            "캐시백",
            "Cashback"
          ],
          "v": [
            "GNO 1~4% (+OG NFT 1%) — 2026-09-30 종료",
            "GNO 1–4% (+1% OG NFT) — ended 2026-09-30"
          ]
        },
        {
          "k": [
            "이후",
            "After"
          ],
          "v": [
            "B2B 카드 프로그램으로 전환",
            "Pivoted to a B2B card programme"
          ]
        }
      ],
      "termsUrl": "https://help.gnosispay.com/articles/3325511963-monavate-cardholder-terms-non-eea-and-eea"
    }
  ]
}/*__CARDS_END__*/;

  // Reuse existing local preferences when upgrading an installation.
  var LS_PREFIX = 'stablepass:';
  try {
    for (let i=0;i<localStorage.length;i++) {
      const match=/^(stable[a-z]+:v\d+:)(?:pref:(?:alert|target|threshold)|checkHistory)$/.exec(localStorage.key(i));
      if(match && match[1].length===15) { LS_PREFIX=match[1]; break }
    }
  } catch {}
  var FETCH_TIMEOUT_MS = 9000;
  var NETWORKS = [
    { key: 'base', label: 'Base', type: 'evm', chain: 'base' },
    { key: 'sol', label: 'Solana', type: 'sol', chain: 'sol' },
    { key: 'arb', label: 'Arbitrum', type: 'evm', chain: 'arb' },
    { key: 'eth', label: 'Ethereum', type: 'evm', chain: 'eth' },
    { key: 'tron', label: 'Tron', type: 'tron', chain: null }
  ];
  var PLACES = ['upbit', 'bithumb', 'global', 'personal'];
  var TABS = ['home', 'compare', 'cards', 'safety'];
  var PEG_SAFE_PCT = 0.2;    // |price − 1| < 0.20%  → green
  var PEG_CAUTION_PCT = 0.5; // < 0.50% → amber, otherwise red
  /* ------------------------------------------------------------------
     1b. ☕ 오늘의 3분 한 입 · 데일리 마이크로러닝
         3 tracks × 4 lessons (12) · 24 questions (OX + 4-choice) · 6 confusing pairs.
         Examples are illustrative. Regulatory sources are linked in Safety.
         Progress is saved in localStorage under sp_learn_* keys.
     ------------------------------------------------------------------ */
  var LEARN_TRACKS = [
    {
      id: 'stable', badge: 'A', title: ['스테이블코인 기초', 'Stablecoin basics'], short: ['A · 스테이블코인 기초', 'A · Stablecoin basics'],
      lessons: [
        {
          id: 'stable-1',
          title: ["USDC·USDT와 준비자산","USDC, USDT and reserves"],
          hook: ["1개를 사면 1달러를 언제든 돌려받을 수 있을까요?","Can anyone redeem a coin for $1 at any time?"],
          analogy: ["달러로 바꾸려는 순간, 거래소에서 파는 가격과 발행사가 직접 상환하는 조건은 다를 수 있어요.","A sale on an exchange and redemption with the issuer can have different prices and conditions."],
          nums: [
            ["USDC는 서클, USDT는 테더가 발행해요.","Circle issues USDC. Tether issues USDT."],
            ["두 코인은 1달러를 목표로 해요. 준비자산에는 현금 외에 단기 국채 등도 포함될 수 있어요.","Both target $1. Reserves can include cash and short-term government debt."],
            ["발행사가 공개하는 자산 구성과 기준일, 상환 자격을 확인하세요.","Check the reserve mix, reporting date and redemption eligibility."]
          ],
          key: ["가격 목표가 원금 보장을 뜻하지는 않아요.","A price target does not guarantee principal."],
          link: {"label":["1달러와의 차이 보기 →","Compare prices with $1 →"],"go":"compare","seg":"timing","scroll":"pegSec"},
          quiz: [
            {"t":"ox","q":["USDC와 USDT의 발행사는 같다.","USDC and USDT have the same issuer."],"a":false,"ex":["서클과 테더는 다른 회사예요.","Circle and Tether are separate issuers."]},
            {"t":"mc","q":["준비자산을 확인하려면 무엇을 봐야 할까요?","Where can you check reserves?"],"o":[["카드 한도","Card limit"],["발행사 공시","Issuer disclosures"],["거래소 앱 순위","Exchange app ranking"],["지갑 디자인","Wallet design"]],"a":1,"ex":["공시 기준일과 자산 종류를 함께 살펴보세요.","Read the asset breakdown and reporting date."]}
          ],
        },
        {
          id: 'stable-2',
          title: ["1달러에서 벗어나는 디페깅","When the peg slips"],
          hook: ["100개가 100달러보다 적게 거래될 수도 있을까요?","Could 100 coins trade for less than $100?"],
          analogy: ["예를 들어 1개가 0.99달러라면 100개의 시장 가치는 수수료를 빼기 전 99달러예요.","At $0.99 per coin, 100 coins are worth $99 before fees."],
          nums: [
            ["목표 가격에서 멀어지는 현상을 디페깅이라고 해요.","A departure from the target price is called depegging."],
            ["매도 주문이 몰리거나 거래량이 적으면 거래소별 가격이 달라질 수 있어요.","Heavy selling or thin liquidity can produce different prices on different exchanges."],
            ["준비자산의 유동성과 상환 지연 공지도 확인하세요.","Check reserve liquidity and redemption delay notices."]
          ],
          key: ["한 거래소의 현재가만으로 발행사의 지급 능력을 판단하기 어려워요.","One market quote cannot establish solvency."],
          link: {"label":["1달러와의 차이 보기 →","Compare prices with $1 →"],"go":"compare","seg":"timing","scroll":"pegSec"},
          quiz: [
            {"t":"ox","q":["시장 가격은 1달러 아래로 내려갈 수 있다.","The market price can fall below $1."],"a":true,"ex":["수요와 공급에 따라 거래 가격이 변해요.","Prices change with supply and demand."]},
            {"t":"mc","q":["0.99달러와 1달러의 가격 차이는 몇 퍼센트일까요?","How far is $0.99 below $1?"],"o":[["0.01%","0.01%"],["0.1%","0.1%"],["1%","1%"],["10%","10%"]],"a":2,"ex":["0.01달러를 목표 가격 1달러로 나누면 1%예요.","The $0.01 difference divided by $1 is 1%."]}
          ],
        },
        {
          id: 'stable-3',
          title: ["국내외 가격 차이","Why local prices differ"],
          hook: ["거래소의 원화 가격은 환율만 따라갈까요?","Does the KRW price just follow the exchange rate?"],
          analogy: ["해외 가격이 원화로 1,400원이고 국내 가격이 1,428원이라면 국내에서 2% 더 비싸게 거래되는 셈이에요.","At ₩1,428 locally versus a converted reference of ₩1,400, the local premium is 2%."],
          nums: [
            ["국내 가격 차이(%) = (국내 가격 ÷ 해외 원화 환산가 − 1) × 100","Gap (%) = (Local price ÷ Converted reference price − 1) × 100."],
            ["국내가 비싸면 흔히 김프, 더 싸면 역프라고 불러요.","A higher local price is called a kimchi premium. A lower price is a discount."],
            ["환율 발표 시각과 거래소의 마지막 체결 시각이 다를 수 있어요.","The FX reference and last trade can have different timestamps."]
          ],
          key: ["가격 차이에 거래 비용까지 더해야 결제 수단을 비교할 수 있어요.","Include all fees when comparing payment methods."],
          link: {"label":["국내외 가격 비교하기 →","Check the domestic gap →"],"go":"compare","seg":"timing","scroll":"kimchiSection"},
          quiz: [
            {"t":"ox","q":["국내 가격이 더 낮으면 가격 차이는 음수다.","A lower local price produces a negative gap."],"a":true,"ex":["국내 가격을 환산가로 나눈 값이 1보다 작아요.","The price ratio is below one."]},
            {"t":"mc","q":["국내 가격이 해외보다 2% 높을 때 확실한 사실은?","What does a 2% local premium establish?"],"o":[["카드가 항상 저렴해요","Cards are always cheaper"],["송금 비용이 없어요","Transfers cost nothing"],["수익이 확정돼요","Profit is guaranteed"],["관측한 두 가격에 차이가 있어요","The two observed prices differ"]],"a":3,"ex":["최종 비용은 수수료와 환율에 따라 달라져요.","Fees and rates affect final costs."]}
          ],
        },
        {
          id: 'stable-4',
          title: ["카드 승인과 정산","Card authorization and settlement"],
          hook: ["결제 알림이 뜨면 가맹점에도 돈이 들어온 걸까요?","Does the merchant get paid when you get an alert?"],
          analogy: ["결제 직후 앱에서 금액이 빠져나가도 가맹점에 대금이 입금되는 시각은 다를 수 있어요.","A balance reduction and a merchant payout can happen at different times."],
          nums: [
            ["일반적으로 카드망이 승인 요청을 전달하고 발급사가 승인 여부를 결정해요.","The network typically routes the request to the issuer, which decides whether to approve."],
            ["코인 잔액을 언제 어떤 통화로 바꾸는지는 상품마다 달라요.","Conversion timing and currency depend on the product."],
            ["카드사 간 정산에 코인을 쓰더라도 가맹점은 법정화폐로 받을 수 있어요.","Merchants can receive fiat even when participating institutions settle in stablecoins."]
          ],
          key: ["온체인 전송이 끝나도 가맹점 지급이나 고객 환불이 끝났다고 볼 수 없어요.","Blockchain finality does not confirm a merchant payout or refund."],
          link: {"label":["카드 결제 흐름 보기 →","See the payment flow →"],"go":"cards","open":"ccFlow"},
          quiz: [
            {"t":"ox","q":["스테이블코인 카드로 결제하면 가맹점은 반드시 코인을 받는다.","Stablecoin cards always pay merchants in crypto."],"a":false,"ex":["가맹점이 받는 통화는 결제 계약에 따라 달라져요.","The merchant’s contract determines the payout currency."]},
            {"t":"mc","q":["가맹점 입금일을 알려면 무엇을 확인해야 할까요?","Where should a merchant check payout timing?"],"o":[["매입사나 결제사의 정산 조건","Acquirer or processor payout terms"],["고객 지갑 주소","Customer wallet address"],["블록 생성 시간만","Block time alone"],["고객의 앱 알림 시각","Customer notification time"]],"a":0,"ex":["실제 입금일은 정산 계약과 영업일 등에 따라 달라져요.","Contracts and business days affect payout dates."]}
          ],
        },
      ],
    },
    {
      id: 'crypto', badge: 'B', title: ['크립토·규제 실전', 'Crypto & regulation in practice'], short: ['B · 크립토·규제 실전', 'B · Crypto & regulation'],
      lessons: [
        {
          id: 'crypto-1',
          title: ["지갑과 보관 책임","Who controls the wallet?"],
          hook: ["휴대전화를 잃으면 자산은 누가 복구해 줄까요?","Who can restore access after you lose your phone?"],
          analogy: ["거래소 계정 복구는 고객센터에 문의할 수 있지만 개인 지갑은 복구 수단을 직접 챙겨야 할 수 있어요.","An exchange may help recover an account. A personal wallet may depend on your own backup."],
          nums: [
            ["수탁형은 사업자가 자산을 관리해요. 출금 제한이나 사업자 부실 위험을 살펴보세요.","Custodial providers manage the assets. Review withdrawal limits and counterparty risks."],
            ["비수탁형은 주로 사용자가 키를 관리해요. 복구 방법은 지갑마다 달라요.","With self-custody, users typically manage their keys. Recovery methods vary."],
            ["카드 결제에 연동할 때는 지출 승인 한도와 해제 방법을 확인하세요.","Before linking a card, check spending permissions and how to revoke them."]
          ],
          key: ["복구 문구나 개인 키는 고객센터에도 보내지 마세요.","Never share a recovery phrase or private key with support."],
          link: {"label":["카드별 보관 방식 보기 →","Check card custody models →"],"go":"cards"},
          quiz: [
            {"t":"ox","q":["비수탁 지갑을 쓰면 복구 절차를 미리 확인해야 한다.","Check how to recover a self-custodial wallet in advance."],"a":true,"ex":["복구 수단을 잃으면 다시 접근하기 어려울 수 있어요.","Losing recovery credentials can lock you out."]},
            {"t":"mc","q":["복구 문구를 요구하는 메시지를 받으면 어떻게 할까요?","What should you do if a message asks for a recovery phrase?"],"o":[["일부만 전송해요","Send part of it"],["캡처해서 보내요","Share a screenshot"],["중단하고 공식 고객센터를 직접 찾아요","Stop and contact support independently"],["새 계정으로 보내요","Send it from a different account"]],"a":2,"ex":["메시지에 있는 링크도 누르지 마세요.","Avoid links in that message."]}
          ],
        },
        {
          id: 'crypto-2',
          title: ["네트워크와 전송 비용","Networks and transfer fees"],
          hook: ["주소가 같아 보이면 어디로 보내도 될까요?","Can similar-looking addresses be used on any network?"],
          analogy: ["이더리움과 베이스 모두 0x로 시작하는 주소를 써요. 받는 거래소가 두 네트워크를 모두 지원한다는 뜻은 아니에요.","Ethereum and Base share an address format. The receiving exchange may support only one."],
          nums: [
            ["입금 화면과 출금 화면의 코인, 네트워크, 메모 조건을 대조하세요.","Compare the asset, network and memo requirements on both screens."],
            ["네트워크에서 드는 비용과 거래소가 정한 출금 수수료는 다를 수 있어요.","Network costs can differ from exchange withdrawal fees."],
            ["수수료를 제외한 수량도 최소 입금액을 충족해야 해요.","Check that the net amount meets the deposit minimum."]
          ],
          key: ["잘못 보낸 자산은 복구가 어렵거나 추가 비용이 들 수 있어요.","Recovery can be difficult or costly."],
          link: {"label":["송금 조건 확인하기 →","Review transfer checks →"],"go":"safety","scroll":"checkFormCard"},
          quiz: [
            {"t":"ox","q":["전송 비용이 가장 낮은 네트워크면 언제나 입금할 수 있다.","The lowest-cost network is always supported for deposits."],"a":false,"ex":["받는 곳이 지원하는 네트워크여야 해요.","The receiver must support that network."]},
            {"t":"mc","q":["거래소에서 출금할 때 실제로 내는 수수료는 어디서 확인할까요?","Where can you check your actual withdrawal fee?"],"o":[["거래소 출금 확인 화면","Exchange withdrawal confirmation"],["해외 카드 광고","A card ad"],["환율 표","FX rate table"],["코인 이름","Token name"]],"a":0,"ex":["출금 직전 표시되는 수수료와 받는 수량을 확인하세요.","Review the final fee and net amount before confirming."]}
          ],
        },
        {
          id: 'crypto-3',
          title: ["트래블룰과 적용 범위","The Korean Travel Rule"],
          hook: ["보내는 곳과 받는 곳을 먼저 묻는 이유가 뭘까요?","Why does the route matter?"],
          analogy: ["서로 다른 국내 신고 거래소 사이로 보낼 때와 개인 지갑에서 직접 보낼 때는 확인 절차가 달라요.","A transfer between Korean registered exchanges differs from a direct wallet transfer."],
          nums: [
            ["트래블룰은 사업자가 송수신인의 성명과 지갑 주소 등 정보를 전달하는 의무예요.","Providers share details including names and wallet addresses."],
            ["국내 신고 사업자 간에는 2027년 2월 18일까지 100만 원 이상, 19일부터는 금액과 관계없이 적용돼요.","Between registered Korean providers the threshold is ₩1 million through 18 Feb 2027. It is removed on 19 Feb."],
            ["해외 거래소나 개인 지갑과 주고받을 때는 거래 상대방과 지갑 소유 확인 절차가 다를 수 있어요.","Overseas providers and personal wallets have separate counterparty and ownership checks."]
          ],
          key: ["작은 금액도 본인 확인이나 거래 제한이 있을 수 있어요.","Small transfers may require verification or be restricted."],
          link: {"label":["규제 원문 확인하기 →","Read regulatory sources →"],"go":"safety","scroll":"regRadarSec"},
          quiz: [
            {"t":"ox","q":["국내 신고 사업자 간 트래블룰의 금액 기준은 2027년 2월 19일부터 폐지된다.","The threshold between registered Korean providers is removed on 19 Feb 2027."],"a":true,"ex":["금액 기준 폐지는 국내 신고 사업자 사이의 이전에 관한 내용이에요.","The change concerns transfers between registered domestic providers."]},
            {"t":"mc","q":["개인 지갑을 쓸 때 먼저 확인할 내용은?","What should you check when using a personal wallet?"],"o":[["카드 연회비","Annual card fee"],["지갑 소유 확인 조건","Proof-of-ownership requirements"],["휴대전화 요금","Mobile bill"],["카드 결제일","Card billing date"]],"a":1,"ex":["거래소가 지갑 등록이나 소유 증명을 요구할 수 있어요.","Exchanges may ask you to register or verify a wallet."]}
          ],
        },
        {
          id: 'crypto-4',
          title: ["의심 거래와 사기 예방","Suspicious transfers and scams"],
          hook: ["지갑 주소 형식이 맞으면 믿어도 될까요?","Does an address that looks right mean the recipient is trustworthy?"],
          analogy: ["거래 내역에 보이는 주소가 평소 쓰는 주소와 몇 글자만 다를 수도 있어요.","A look-alike address can differ by just a few characters."],
          nums: [
            ["자금세탁방지(AML)에는 고객 확인과 의심 거래 보고가 포함돼요.","Anti-money laundering measures include customer checks and suspicious transaction reporting."],
            ["거래소가 추가 자료를 요구하거나 입출금을 제한할 수 있어요.","An exchange may ask for more details or restrict transfers."],
            ["이 앱은 주소의 글자 수와 문자만 확인해요. 제재 여부나 사기 이력은 판단할 수 없어요.","This app checks length and characters only. It cannot screen for sanctions or scams."]
          ],
          key: ["상대가 수수료를 먼저 보내라고 재촉하면 멈추고 공식 창구로 확인하세요.","Pause and verify through official channels if someone pressures you to pay upfront."],
          link: {"label":["주소 형식 확인하기 →","Check address format →"],"go":"safety","scroll":"addrCard"},
          quiz: [
            {"t":"ox","q":["주소의 형식이 맞아도 사기일 수 있다.","A plausible address can still be part of a scam."],"a":true,"ex":["주소 형식은 상대방의 신원을 증명하지 못해요.","Address syntax cannot identify the owner."]},
            {"t":"mc","q":["주소를 대조할 때 확인할 범위는?","How much of the address should you compare?"],"o":[["맨 앞 4자리","First four characters"],["맨 뒤 4자리","Last four characters"],["글자 수만","Length alone"],["받는 곳에 표시된 주소 전체","The entire original address"]],"a":3,"ex":["앞뒤만 같아도 중간에 다른 글자가 있을 수 있어요.","Matching ends can hide differences in the middle."]}
          ],
        },
      ],
    },
    {
      id: 'defi', badge: 'C', title: ['DeFi 입문', 'DeFi 101'], short: ['C · DeFi 입문', 'C · DeFi 101'],
      lessons: [
        {
          id: 'defi-1',
          title: ["유동성 풀과 실제 교환 가격","Liquidity pools and swap prices"],
          hook: ["같은 코인도 수량을 늘리면 단가가 달라질까요?","Can changing the amount affect the price?"],
          analogy: ["작은 유동성 풀에서 많은 코인을 바꾸면 내 주문 자체가 가격에 영향을 줄 수 있어요.","A large trade in a small liquidity pool can move the price."],
          nums: [
            ["자동화 시장조성자(AMM)는 풀에 맡긴 자산과 정해진 규칙으로 교환 가격을 계산해요.","Automated market makers use pooled assets and pricing rules to quote swaps."],
            ["내 거래가 가격을 바꾸는 효과와 예상가와 체결가가 달라지는 현상은 구분해야 해요.","Price impact from your order differs from slippage between quote and execution."],
            ["유동성을 공급해 수수료를 받아도 단순 보유보다 손해를 볼 수 있어요.","Liquidity providers can earn fees yet underperform holding the assets."]
          ],
          key: ["화면에 처음 보인 가격보다 최종 수령량과 비용을 확인하세요.","Check the final amount received and costs."],
          link: {"label":["비용 비교하기 →","Compare costs →"],"go":"compare","seg":"cost"},
          quiz: [
            {"t":"ox","q":["내 주문도 교환 가격을 움직일 수 있다.","My own order can move the price."],"a":true,"ex":["풀 규모와 주문 크기에 따라 영향이 달라져요.","The effect depends on pool depth and trade size."]},
            {"t":"mc","q":["예상한 가격과 실제 체결 가격의 차이는?","What is the difference between quoted and executed price called?"],"o":[["준비자산","Reserves"],["슬리피지","Slippage"],["카드 한도","Card limit"],["복구 문구","Recovery phrase"]],"a":1,"ex":["거래가 처리되는 동안 시세가 달라질 수 있어요.","Prices can change while a swap is pending."]}
          ],
        },
        {
          id: 'defi-2',
          title: ["담보 대출과 청산","Secured borrowing and liquidation"],
          hook: ["빌린 돈이 그대로여도 청산 위험이 커질까요?","Can liquidation risk increase even if the debt stays the same?"],
          analogy: ["예를 들어 100달러어치 담보로 60달러를 빌리면 담보가치 대비 대출 비율(LTV)은 60%예요.","Borrowing $60 against $100 of collateral gives a 60% loan-to-value ratio."],
          nums: [
            ["LTV(%) = 대출 잔액 ÷ 담보 평가액 × 100","LTV (%) = Outstanding debt ÷ Collateral value × 100."],
            ["담보가 80달러로 떨어지면 이자를 빼고 계산한 LTV는 75%예요.","If collateral drops to $80, LTV rises to 75%, ignoring interest."],
            ["청산 기준에 도달하면 담보 일부나 전부가 처분될 수 있어요.","Part or all of the collateral may be sold at the liquidation threshold."]
          ],
          key: ["빌릴 수 있는 한도와 청산되는 기준은 상품마다 달라요.","Borrowing limits and liquidation thresholds vary by product."],
          link: {"label":["카드별 이용 조건 보기 →","See card conditions →"],"go":"cards"},
          quiz: [
            {"t":"ox","q":["담보 가치가 떨어지면 대출 잔액이 같아도 LTV가 낮아진다.","If the debt stays the same, falling collateral value reduces LTV."],"a":false,"ex":["나누는 값이 작아져서 LTV가 올라가요.","A smaller denominator raises the ratio."]},
            {"t":"mc","q":["80달러어치 담보로 60달러를 빌렸다면 LTV는?","What is the LTV on $60 of debt against $80 in collateral?"],"o":[["20%","20%"],["60%","60%"],["75%","75%"],["100%","100%"]],"a":2,"ex":["60을 80으로 나누면 0.75예요. 청산 기준은 별도로 확인해야 해요.","60 divided by 80 is 0.75. Check the liquidation threshold separately."]}
          ],
        },
        {
          id: 'defi-3',
          title: ["표시 수익률과 실제 수익","Advertised and realized yields"],
          hook: ["연 10%라고 써 있으면 1년 뒤 10%를 받게 될까요?","Is a quoted annual yield of 10% guaranteed?"],
          analogy: ["보상으로 받은 토큰 가격이 떨어지면 토큰 수가 늘어도 원화로 환산한 가치는 줄 수 있어요.","More reward tokens can still be worth less in KRW if their price falls."],
          nums: [
            ["연 수익률(APY)은 복리 효과를 반영하지만 실제 적용 금리는 달라질 수 있어요.","APY includes compounding, but the rate can change."],
            ["대출 이자, 거래 수수료, 한시적 보상 중 무엇이 수익의 재원인지 확인하세요.","Check whether yield comes from loan interest, trading fees or temporary rewards."],
            ["출금 제한, 손실 위험, 토큰 가격 변동을 따져 보세요.","Consider withdrawal restrictions, possible losses and token price changes."]
          ],
          key: ["코인 가격이 안정적이어도 수익 상품에서 원금을 잃을 수 있어요.","Even with a steady token price, yield products can lose principal."],
          link: {"label":["비용 비교하기 →","Compare costs →"],"go":"compare","seg":"cost"},
          quiz: [
            {"t":"ox","q":["화면에 표시된 APY만큼 수익이 확정된다.","The displayed APY locks in my return."],"a":false,"ex":["변동 금리와 보상 정책에 따라 달라질 수 있어요.","Variable rates and reward policies can change."]},
            {"t":"mc","q":["표시된 보상의 원화 가치가 줄어드는 이유는?","Why might rewards be worth less in KRW?"],"o":[["보상 토큰 가격 하락","Reward token price decline"],["지갑 이름 변경","Renaming a wallet"],["카드 색상 변경","Changing card color"],["앱 테마 변경","Changing app theme"]],"a":0,"ex":["지급받는 자산의 시세도 수익에 영향을 줘요.","The value of the reward asset affects the return."]}
          ],
        },
        {
          id: 'defi-4',
          title: ["브리지와 스마트계약 위험","Bridge and smart contract risk"],
          hook: ["다른 네트워크로 옮긴 코인은 원래 코인과 같을까요?","Is a bridged token the same as the original?"],
          analogy: ["브리지로 받은 코인은 이름이 비슷해도 거래소가 지원하는 발행사 원본과 다를 수 있어요.","Bridged tokens can resemble issuer-native tokens but may not be accepted for deposits."],
          nums: [
            ["브리지는 네트워크 사이에서 자산이나 정보를 옮기는 수단이에요.","Bridges transfer assets or information between networks."],
            ["스마트계약 코드 오류나 관리 권한 남용으로 손실이 생길 수 있어요.","Contract bugs and misuse of administrator privileges can cause losses."],
            ["감사 보고서가 있어도 모든 오류가 발견됐다고 볼 수는 없어요.","An audit cannot rule out every flaw."]
          ],
          key: ["이름만 보고 보내지 말고 입금처가 지원하는 네트워크와 토큰 종류를 대조하세요.","Match the network and token variant to the deposit instructions."],
          link: {"label":["보내기 전 확인하기 →","Open transfer checklist →"],"go":"safety","scroll":"checkFormCard"},
          quiz: [
            {"t":"ox","q":["같은 이름의 토큰이라도 입금이 지원되지 않을 수 있다.","Tokens with the same name may have different deposit support."],"a":true,"ex":["발행 경로와 네트워크에 따라 달라져요.","Issuance method and network both matter."]},
            {"t":"mc","q":["입금 전 어디서 지원 여부를 확인할까요?","Where should you check deposit support?"],"o":[["모르는 사람이 보낸 채팅","A stranger’s message"],["토큰 로고","Token logo"],["과거 수익률","Historical yield"],["받는 곳의 공식 입금 안내","Official deposit instructions"]],"a":3,"ex":["입금처의 최신 안내에서 코인과 네트워크를 함께 확인하세요.","Check both the asset and network in current deposit instructions."]}
          ],
        },
      ],
    },
  ];

  var LEARN_PAIRS = [
    { id: 'usdc-usdt', title: ['USDC와 USDT', 'USDC and USDT'],
      aTitle: ['USDC', 'USDC'], a: ['서클이 발행하며 1달러를 목표로 해요.', 'Issued by Circle with a target value of $1.'],
      bTitle: ['USDT', 'USDT'], b: ['테더가 발행하며 1달러를 목표로 해요.', 'Issued by Tether with a target value of $1.'],
      tip: ['준비자산, 상환 조건, 지원 네트워크는 각각 확인하세요.', 'Check the reserves, redemption terms and networks for each.'] },
    { id: 'custody-card', title: ['수탁형과 비수탁형 카드', 'Custodial and non-custodial cards'],
      aTitle: ['수탁형', 'Custodial'], a: ['사업자가 카드와 연결된 자산을 관리해요.', 'A provider manages the assets connected to the card.'],
      bTitle: ['비수탁형', 'Non-custodial'], b: ['본인이 관리하는 지갑과 연결해요. 상품별 지출 권한을 확인하세요.', 'You control the linked wallet. Check spending permissions.'],
      tip: ['키를 관리하는 사람과 출금·지출을 제한할 수 있는 사람을 확인하세요.', 'Check who controls the keys and who can limit withdrawals or spending.'] },
    { id: 'travel-aml', title: ['트래블룰과 자금세탁방지', 'Travel Rule and AML'],
      aTitle: ['트래블룰', 'Travel Rule'], a: ['규정 대상 거래에서 사업자끼리 송수신인 정보를 전달해요.', 'Providers share sender and recipient details on covered transfers.'],
      bTitle: ['자금세탁방지', 'AML'], b: ['고객 확인, 거래 감시, 의심 거래 보고 등을 포함해요.', 'Includes identity checks, monitoring and suspicious transaction reporting.'],
      tip: ['트래블룰은 자금세탁방지 절차의 일부예요.', 'The Travel Rule is one part of anti-money laundering controls.'] },
    { id: 'settle', title: ['카드 승인과 정산', 'Card authorization and settlement'],
      aTitle: ['승인', 'Authorization'], a: ['일반적으로 발급사가 결제 요청을 수락할지 결정해요.', 'The issuer typically decides whether to approve the request.'],
      bTitle: ['정산', 'Settlement'], b: ['참여 기관들이 확정된 거래 대금을 주고받아요.', 'Participating institutions transfer funds for cleared transactions.'],
      tip: ['승인 알림 시간과 가맹점 입금 시간은 다를 수 있어요.', 'An approval notification and a merchant payout can happen at different times.'] },
    { id: 'apy-apr', title: ['APR과 APY', 'APR and APY'],
      aTitle: ['APR', 'APR'], a: ['연이율로 표시해요. 상품별 수수료 포함 여부를 확인하세요.', 'Annual percentage rate. Check which fees the product includes.'],
      bTitle: ['APY', 'APY'], b: ['복리 효과를 반영한 연 수익률이에요.', 'Annual percentage yield accounts for compounding.'],
      tip: ['비교할 때는 복리 주기와 적용 기간, 변동 조건을 확인하세요.', 'Compare compounding periods, terms and variable rates.'] },
    { id: 'l1-l2', title: ['기본 체인과 확장 네트워크', 'Layer 1 and Layer 2'],
      aTitle: ['L1', 'Layer 1'], a: ['이더리움과 솔라나처럼 자체 합의 방식이 있는 기본 네트워크예요.', 'A base network with its own consensus, such as Ethereum or Solana.'],
      bTitle: ['L2', 'Layer 2'], b: ['베이스와 아비트럼처럼 기본 네트워크를 활용해 거래 처리량을 늘려요.', 'Base and Arbitrum use the underlying network to scale transactions.'],
      tip: ['입금처의 지원 여부와 출금 시간을 네트워크별로 확인하세요.', 'Check support and withdrawal timing for each network.'] }
  ];

  /* ------------------------------------------------------------------
     1. Static UI dictionary (English). Korean originals live in index.html.
     ------------------------------------------------------------------ */
  var EN = {
    'brand.name': 'StablePass',
    'brand.aria': 'StablePass',
    'compare.amountAria': 'Amount (USD)',
    'compare.ctlCbAria': 'Cashback',
    'target.minusAria': 'Lower target',
    'target.plusAria': 'Raise target',
    'target.rangeAria': 'Target gap (%)',
    'chart.rangeAria': 'Period',
    'thr.aria': 'Kimchi threshold (%)',
    'field.amountAria': 'Amount to send',
    'cur.aria': 'Currency',
    'learn.kicker': '☕ 3-minute bite today',
    'learn.start': 'Start 3 min →',
    'learn.backAria': 'Back',
    'learn.closeAria': 'Close',
    'top.refresh': 'Refresh live data',
    'nav.aria': 'Main menu',
    'nav.home': 'Home',
    'nav.compare': 'Compare',
    'nav.cards': 'Cards',
    'nav.safety': 'Safety',

    'home.key': "USDC · USDT",
    'home.identity': 'Cash out or <b class="id-hl">pay by card?</b>',
    'home.qk1': 'Kimchi gap now',
    'home.qk2': 'Before sending',
    'home.qk2Val': 'Travel Rule · wrong deposit',
    'home.qk2Sub': "Checks by wallet and exchange",
    'home.qk3Title': 'New here? Stablecoin card in 4 steps',
    'home.qk3Sub': "Funding → authorization → clearing → reconciliation",
    'flow.s1': 'Get &amp; move<br>coins',
    'flow.s2': 'Card spend<br>· approval',
    'flow.s3': 'Clearing<br>· settlement',
    'flow.s4': 'Bill<br>· rewards',
    'home.flowCta': 'See the full flow & FAQ',
    'home.pegTitle': "How close to $1?",
    'home.pegSub': "Prices vary across venues.",

    'compare.fees': 'Transfer, fees & rewards',
    'compare.title': 'Payment vs cash-out',
    'compare.sub': "Enter the bill or units held and adjust your fees.",
    'compare.segAria': 'Switch compare view',
    'compare.segCost': 'Payment vs cash-out',
    'compare.segTiming': 'Kimchi gap · timing',
    'compare.amountLabel': 'Payment / withdrawal amount (USD)',
    'compare.ctlCur': 'Billing currency',
    'compare.ctlCb': 'Cashback',
    'compare.cbInc': 'With cashback',
    'compare.cbFee': 'Fees only',
    'compare.ctlCoin': 'Coin held',
    'compare.railHint': 'Tap a method to open the itemised breakdown, conditions and official sources with checked dates.',

    'target.title': 'USDC gap target',
    'target.saved': 'Off',
    'target.desc': "Check when the local USDC gap is at or below your target.",
    'target.below': 'or below',
    'target.endLeft': '−1.0% (negative)',
    'target.endRight': '+3.0%',
    'target.note': 'Saved in this browser. Checked only while the app is open with fresh prices. No push messages.',
    'timing.methodSummary': 'How is this number calculated?',
    'timing.cardCta': "Review card terms",
    'chart.title': 'Domestic price gap trend',
    'chart.sub': "Hourly collection attempts. Missing hours are skipped.",
    'chart.all': 'All',
    'chart.recent': 'Recent',
    'thr.label': 'Threshold',

    'cards.title': "Card terms for Korean residents",
    'cards.sub': "Based on published information. Confirm eligibility and usage with the issuer.",
    'cards.disclaim': 'Links to official issuers (we do not issue, broker or take referral fees · comparison only)',
    'cards.filterAria': 'Card status filter',
    'cards.fAll': 'All',
    'cards.fVerified': "Evidence",
    'cards.fConditional': 'Conditional',
    'cards.fRestricted': 'Restricted',
    'cards.fConflict': 'Sources conflict',
    'cards.fWaitlist': 'Waitlist',
    'cards.fEnded': 'Ended',
    'cards.empty': 'No cards match this filter.',
    'cards.note': 'Each card shows its status badge and checked date, issuer · operator · jurisdiction, cashback bands, Korea and overseas usage and the official URL. Tap Details for the evidence and cautions. Checked 2026-12-26 against issuer-published sources.',
    'cards.close': 'Close',
    'cards.why.title': 'Why a stablecoin card?',
    'cards.why.sub': 'Regular card vs travel card vs stablecoin card',
    'cards.why.tableAria': 'Payment method comparison',
    'cards.why.hCard': 'Regular card',
    'cards.why.hTravel': 'Travel card',
    'cards.why.hStable': 'Stablecoin card',
    'cards.why.rSource': 'Funded by',
    'cards.why.c1': 'KRW credit line',
    'cards.why.c2': 'Prepaid in KRW',
    'cards.why.c3': 'USDC/USDT etc.',
    'cards.why.rFee': 'FX · rewards',
    'cards.why.d1': "Cross-border fees",
    'cards.why.d2': "FX terms",
    'cards.why.d3': "Conversion & transfer",
    'cards.why.rLimit': 'Limits · watch-outs',
    'cards.why.e1': 'Fee & point conditions',
    'cards.why.e2': 'Top-up cap · rate',
    'cards.why.e3': 'Caps · token lock · KRW FX',
    'cards.cost.l1k': 'Regular overseas credit card',
    'cards.cost.l1v': "Check foreign fees and posting FX",
    'cards.cost.l2k': 'Travel card',
    'cards.cost.l2v': "Check eligible currencies and limits",
    'cards.cost.l3k': 'Stablecoin card',
    'cards.cost.l3v': "Check transfer cost, conversion and rewards",
    'cards.why.more': 'See details ▾',
    'cards.why.when1': '<b>When a travel card wins</b> — if you fund fresh KRW only, need 0% FX or ATM withdrawals, or want to avoid crypto price swings and overseas-VASP regulatory risk.',
    'cards.why.when2': '<b>When a stablecoin card wins</b> — if you already hold USDC/USDT, bill mostly in dollars, and will actually use the card’s own perks such as 1–3% cashback or a non-custodial structure.',
    'cards.why.when3': "KRW purchases may incur both FX and conversion fees. Edit them in Compare.",
    'cards.why.note': 'This app recommends no card. Figures are from public sources as of 2026-12-26; each issuer’s final notice prevails.',

    'cards.flow.pmTag': 'Check point',
    'cards.flow.title': 'Stablecoin card payment flow (4 steps)',
    'cards.flow.sub': "Funding → authorization → clearing → reconciliation",
    'cards.flow.t1': 'Get & move coins',
    'cards.flow.d1': "Verify token and network support. Some cards require preloading, others debit a wallet.",
    'cards.flow.p1': "Do not count a network fee twice.",
    'cards.flow.t2': 'Card spend & approval',
    'cards.flow.d2': "The network routes an authorization request. The issuer checks the limit, balance and fraud signals.",
    'cards.flow.p2': "The authorization may differ from the final charge.",
    'cards.flow.t3': "Clearing and settlement",
    'cards.flow.d3': "Conversion timing varies. The acquirer settles according to the merchant agreement.",
    'cards.flow.p3': "On-chain confirmation and merchant payout are separate events.",
    'cards.flow.t4': "Review billing and rewards",
    'cards.flow.d4': "Check debited units and fees. Refunds may differ due to FX and reward reversals.",
    'cards.flow.p4': "Check the reward asset, payout date and amount received.",
    'cards.flow.note': 'Step descriptions summarise public sources as of 2026-12-26 and may differ from each issuer/card company/custodian’s actual process. Not legal or investment advice.',

    'cards.faq.title': 'Frequently asked questions (5)',
    'cards.faq.sub': 'Cards issued in Korea · what the 3% depends on · KRW billing · tax & reporting · travel card compared',
    'cards.faq.q1': 'Which cards can be issued in Korea?',
    'cards.faq.a1': "A supported-country list is separate from issuance evidence. Residency, identity and product type matter.",
    'cards.faq.q2': 'Is the 3% cashback real?',
    'cards.faq.a2': "Rewards are conditional. Check categories, caps, token and lock period. Compare estimates rewards separately within your cap.",
    'cards.faq.q3': 'What happens when I pay in KRW?',
    'cards.faq.a3': "USD-based cards may charge FX or conversion fees. Overseas DCC is excluded.",
    'cards.faq.q4': 'What about tax and FX reporting?',
    'cards.faq.a4': "Duties vary by residency, purpose and route. Provider registration differs from personal reporting. See Safety for laws.",
    'cards.faq.q5': 'I have a travel card — why bother?',
    'cards.faq.a5': "Compare the value of tokens spent with the cost of a KRW-funded card. Preferential FX may have limits.",

    'safety.title': 'Safety',
    'safety.sub': 'Check the route, receiving details and applicable rules before a transfer.',
    'safety.bannerTitle': 'Five checks before a transfer',
    'safety.bannerSub': 'Verify each item on both sides. These checks do not confirm transfer approval or card eligibility.',
    'safety.bannerBtn': 'Compare card terms',
    'safety.radarTitle': 'Regulatory updates',
    'safety.radarSub': 'Public sources as of 26 Dec 2026. Check the latest rules before using a service.',
    'safety.histTitle': 'Check history',
    'safety.histClear': 'Clear',
    'safety.histSub': 'Only the last five copied checks are kept in memory, without an amount, address or provider. Reload to clear.',

    'check.title': 'Check your transfer',
    'check.sub': 'Select a route to see which checks may apply. The choices below do not indicate supported routes.',
    'field.from': 'From',
    'field.to': 'To',
    'field.coin': 'Coin',
    'field.network': 'Network',
    'field.amount': 'How much?',
    'cur.krw': 'KRW',
    'cur.usd': 'USD',
    'addr.title': 'Address format only (optional)',
    'addr.placeholder': 'Receiving address only',
    'addr.clear': 'Clear address',
    'addr.caveat': 'Never enter a private key or recovery phrase. This app does not store or send your address. It cannot verify the owner, checksum, sanctions status or deposit support.',
    'copy.text': 'Copy check summary',
    'copy.hint': 'The summary excludes the amount, address and provider names. A brief record stays until reload.',

    'alert.title': 'Get change alerts (optional)',

    'foot.thin': 'Non-custodial live comparison service · no issuance, custody or referrals · sources: open.er-api / Kraken / Upbit / PublicNode RPC',
    'foot.srcTitle': 'Data sources · updates',
    'foot.disclaimer': '<strong>Disclaimer</strong> — StablePass is a free information tool built on public data. It has no wallet connection, transfer, exchange, buy-recommendation or payment-processing functions. It is not affiliated with or sponsored by any card issuer, exchange or token issuer, and recommends no product. The card tab summarises issuer-published sources for comparison only and does not issue, broker or intermediate cards. Results vary with assumptions and live prices; actual billing and withdrawal amounts follow each provider’s final notice. Regulatory notes reflect public sources as of 2026-12-26 and are not legal or investment advice.',
    'foot.sources': 'View sources',
    'foot.built': "StablePass · Free information tool"
  };

  /* ------------------------------------------------------------------
     2. Runtime state
     ------------------------------------------------------------------ */
  var bench = null;
  var DEFAULTS = {};
  var state = null;
  var data = null;
  var lastUpdated = 0;
  var loading = false;
  var DEFAULT_THRESHOLD = 1.8;
  var staticOriginals = new WeakMap();
  var refreshTimer = null;
  var toastTimer = null;
  var targetFlashTimer = null;
  var urlDebounce = null;
  var historyData = null;
  var historyError = false;
  var historyLoaded = false;
  var REDUCE_MOTION = false;
  try { REDUCE_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* noop */ }


  var sheetCloseTimer = null;

  function L(ko, en) { return state && state.lang === 'en' ? en : ko; }
  function $(id) { return document.getElementById(id); }
  function el(sel, root) { return (root || document).querySelector(sel); }
  function els(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------------------------------------------
     3. Formatting helpers
     ------------------------------------------------------------------ */
  var nfInt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function fmtInt(n) { return nfInt.format(Math.round(n)); }
  function fmtNum(n, d) { return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n); }
  function fmtKrw(n) {
    var a = Math.abs(n), s = n < 0 ? '−' : '';
    var body = (a > 0 && a < 10) ? (Math.round(a * 10) / 10).toFixed(1) : fmtInt(a);
    return state && state.lang === 'en' ? s + '₩' + body : s + body + '원';
  }
  function fmtKrwShort(n) {
    var a = Math.abs(n), s = n < 0 ? '−' : '';
    return state && state.lang === 'en' ? s + '₩' + fmtInt(a) : s + fmtInt(a) + '원';
  }
  function fmtKrwBig(n) {
    var a = Math.abs(n), s = n < 0 ? '−' : '';
    if (state && state.lang === 'en') return s + '₩' + fmtInt(a);
    if (a >= 1e8) return s + (a / 1e8).toFixed(1) + '억원';
    if (a >= 1e4) return s + fmtInt(a / 1e4) + '만원';
    return s + fmtInt(a) + '원';
  }
  function fmtRateKrw(v) { return state && state.lang === 'en' ? '₩' + fmtNum(v, 2) : fmtNum(v, 2) + '원'; }
  function fmtPctSigned(p) { return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(2) + '%'; }
  function fmtPct(p) { return p.toFixed(2) + '%'; }
  function fmtPct1Signed(p) { return (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p).toFixed(1) + '%'; }
  function fmtBpAbs(p) { return Math.round(p * 100) + 'bp'; }
  function fmtUsd(x) {
    if (!isFinite(x)) return '—';
    var v = Math.round(x * 100) / 100;
    return '$' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(v);
  }
  function fmtUsdFine(x) {
    if (!isFinite(x)) return '—';
    if (x >= 1) return '$' + fmtNum(x, 2);
    if (x >= 0.01) return '$' + x.toFixed(3);
    return '$' + x.toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
  }
  function fmtUsdCents(p) { return '$' + p.toFixed(5).replace(/0+$/, '').replace(/\.$/, ''); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtInput(v, dec) {
    if (!isFinite(v)) return '';
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: dec == null ? 2 : dec }).format(v);
  }
  function parseNumStr(s) {
    var t = String(s == null ? '' : s).replace(/,/g, '').replace(/\s/g, '');
    if (!/^\d*\.?\d*$/.test(t) || t === '' || t === '.') return NaN;
    var v = parseFloat(t);
    return isFinite(v) ? v : NaN;
  }
  /* Live comma formatting for text inputs, keeping the caret after the same digit. */
  function formatLiveInput(inp, maxDec) {
    var raw = inp.value || '';
    var caret = (inp.selectionStart != null) ? inp.selectionStart : raw.length;
    var digitsBefore = raw.slice(0, caret).replace(/[^\d.]/g, '').length;
    var cleaned = raw.replace(/[^\d.]/g, '');
    var firstDot = cleaned.indexOf('.');
    if (firstDot !== -1) cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
    if (maxDec === 0 && firstDot !== -1) cleaned = cleaned.slice(0, firstDot);
    if (cleaned === '' || cleaned === '.') { inp.value = ''; return NaN; }
    var num = parseFloat(cleaned);
    if (!isFinite(num)) { inp.value = ''; return NaN; }
    if (maxDec === 0) num = Math.round(num);
    var formatted = fmtInput(num, maxDec);
    inp.value = formatted;
    var count = 0, pos = formatted.length;
    for (var i = 0; i < formatted.length; i++) {
      if (/[\d.]/.test(formatted[i])) count++;
      if (count >= digitsBefore) { pos = i + 1; break; }
    }
    try { inp.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
    return num;
  }
  function fmtKst(ms, withSec) {
    if (!ms) return '—';
    try {
      var f = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
        second: withSec ? '2-digit' : undefined, hour12: false
      });
      var parts = {};
      f.formatToParts(new Date(ms)).forEach(function (p) { parts[p.type] = p.value; });
      if (parts.hour === '24') parts.hour = '00';
      return parts.month + '-' + parts.day + ' ' + parts.hour + ':' + parts.minute + (withSec ? ':' + parts.second : '');
    } catch (e) { return '—'; }
  }
  function fmtClock(ms) { return fmtKst(ms, true) + ' KST'; }
  function kstTodayStr() {
    try {
      var f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
      return f.format(new Date());
    } catch (e) {
      var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
  }
  function heroDateLabel() {
    try {
      var f = new Intl.DateTimeFormat(state.lang === 'en' ? 'en-US' : 'ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });
      return f.format(new Date());
    } catch (e) { return kstTodayStr(); }
  }
  function daysUntil(isoDate, fromIso) {
    var today = Date.parse((fromIso || kstTodayStr()) + 'T00:00:00Z');
    var target = Date.parse(isoDate + 'T00:00:00Z');
    return Math.round((target - today) / 86400000);
  }
  function ddayText(isoDate, fromIso) {
    var d = daysUntil(isoDate, fromIso);
    if (d > 0) return 'D-' + d;
    if (d === 0) return 'D-DAY';
    return 'D+' + (-d);
  }
  function badgeHTML(status) {
    var map = {
      live: ['live', L('직접 조회', 'API')],
      reference: ['cache', L('휴장 기준환율','Prior business day')],
      cache: ['cache', L('저장된 값', 'Cached')],
      history: ['cache', L('수집 기록', 'Snapshot')],
      unavailable: ['fallback', L('미확인', 'Unavailable')],
      loading: ['fallback', L('조회 중', 'Loading')],
      fixed: ['fixed', L('가정', 'Assumption')]
    };
    var m = map[status] || map.unavailable;
    return '<span class="badge ' + m[0] + '">' + m[1] + '</span>';
  }
  function hasBatchim(s) {
    if (!s) return false;
    var c = s.charCodeAt(s.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 !== 0;
    if (c >= 48 && c <= 57) return true;
    return false;
  }
  function iGa(name) { return hasBatchim(name) ? '이' : '가'; }
  function tlHTML(level) {
    // level: safe | check | warn  → 3-light traffic signal
    if (level === 'safe') return '<span class="tl safe" aria-hidden="true"><i class="on"></i><i></i><i></i></span>';
    if (level === 'check') return '<span class="tl caution" aria-hidden="true"><i></i><i class="on"></i><i></i></span>';
    return '<span class="tl danger" aria-hidden="true"><i></i><i></i><i class="on"></i></span>';
  }

  /* ------------------------------------------------------------------
     4. Storage / fetch helpers
     ------------------------------------------------------------------ */
  function prefGet(name) {
    try { var raw = localStorage.getItem(LS_PREFIX + 'pref:' + name); return raw == null ? null : JSON.parse(raw); } catch (e) { return null; }
  }
  function prefSet(name, v) {
    try { localStorage.setItem(LS_PREFIX + 'pref:' + name, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }
  function fetchJSON(url, opts, timeoutMs) {
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || FETCH_TIMEOUT_MS) : null;
    var o = Object.assign({ cache: 'no-store' }, opts || {});
    if (ctrl) o.signal = ctrl.signal;
    return fetch(url, o).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).finally(function () { if (timer) clearTimeout(timer); });
  }

  /* ------------------------------------------------------------------
     5. Market data. Read through the freshness check even after a long sleep.
     ------------------------------------------------------------------ */
  var quotes = {};
  function currentQuote(key) {
    return usable(key, quotes[key]) ? quotes[key].value : null;
  }
  function allFresh(keys) {
    return keys.length > 0 && keys.every(function (key) {
      return usable(key, quotes[key]) && quotes[key].status === 'fresh' && !(key==='fx' && referenceOnly(quotes.fx));
    });
  }
  function statusFor(keys) {
    if (!keys.length || keys.some(function (key) { return currentQuote(key) === null; })) {
      return loading && !lastUpdated ? 'loading' : 'unavailable';
    }
    if(keys.includes('fx') && referenceOnly(quotes.fx))return 'reference';
    if (allFresh(keys)) return 'live';
    return keys.some(function (key) { return quotes[key].status === 'history'; }) ? 'history' : 'cache';
  }
  function quoteTime(key) {
    return currentQuote(key) === null ? null : quotes[key].asOf;
  }
  function localPriceKey(token) { return token === 'usdt' ? 'upbitUsdt' : 'upbitUsdc'; }
  function gasInfo(key) {
    return {
      get gwei() { return key === 'solPriority' ? null : currentQuote(key); },
      get prioMedian() { return key === 'solPriority' ? currentQuote(key) : null; },
      get status() { return statusFor([key]); },
      get at() { return quoteTime(key); }
    };
  }

  // Only assumptions come from the bundled benchmark. Prices start unavailable.
  function initDataFromBench() {
    data = {
      fx: {
        get krwPerUsd() { return currentQuote('fx'); },
        get asOf() { return quoteTime('fx'); },
        get source() { return currentQuote('fx') === null ? '' : quotes.fx.source; },
        get status() { return statusFor(['fx']); }
      },
      prices: {
        get usdcUsd() { return currentQuote('usdc'); },
        get usdtUsd() { return currentQuote('usdt'); },
        get ethUsd() { return currentQuote('eth'); },
        get solUsd() { return currentQuote('sol'); },
        get status() { return statusFor(['usdc', 'usdt', 'eth', 'sol']); }
      },
      upbit: {
        get usdcKrw() { return currentQuote('upbitUsdc'); },
        get usdtKrw() { return currentQuote('upbitUsdt'); },
        get asOf() { return quoteTime(localPriceKey(state.coinSel)); },
        get status() { return statusFor([localPriceKey(state.coinSel)]); }
      },
      gas: {
        base: gasInfo('baseGas'), arb: gasInfo('arbGas'), eth: gasInfo('ethGas'), sol: gasInfo('solPriority')
      }
    };
  }

  function buildDefaults() {
    DEFAULTS = {
      lang: 'ko', tab: 'home', cseg: 'cost',
      cardFilter: 'all', cardOpen: null,
      threshold: DEFAULT_THRESHOLD,
      kimchiTarget: 0,
      range: 'all',
      ...defaults,
      from: 'upbit', to: 'personal', coin: 'usdc', network: 'base',
      checkAmt: 500000, checkCur: 'KRW', checkMemo: { KRW: 500000, USD: null }, checks: [false, false, false, false, false]
    };
  }
  function freshState() { return JSON.parse(JSON.stringify(DEFAULTS)); }

  function numParam(p, key, min, max, cur) {
    if (!p.has(key)) return cur;
    var v = parseFloat(p.get(key));
    if (!isFinite(v)) return cur;
    return Math.min(max, Math.max(min, v));
  }

  function readURL() {
    var p = new URLSearchParams(location.search);
    state = freshState();
    var tab = (p.get('tab') || '').toLowerCase();
    if (tab === 'timing') { state.tab = 'compare'; state.cseg = 'timing'; }      /* legacy links */
    else if (tab === 'check') { state.tab = 'safety'; }
    else if (TABS.indexOf(tab) !== -1) state.tab = tab;
    var seg = (p.get('seg') || '').toLowerCase();
    if (seg === 'timing' || seg === 'cost') state.cseg = seg;
    state.lang = (p.get('lang') || '').toLowerCase() === 'en' ? 'en' : 'ko';
    state.amount = numParam(p, 'amount', 0, 1e9, state.amount);
    if (p.get('mode') === 'cash') state.mode = 'cash';
    var exCur = (p.get('cur') || '').toUpperCase();
    if (exCur === 'USD' || exCur === 'KRW') state.exitCur = exCur;
    if (state.exitCur === 'KRW' && state.mode==='pay' && !p.has('amount')) state.amount=100000;
    if (p.get('cb') === 'fee' || p.get('cb') === 'inc') state.exitCb = p.get('cb');
    if (p.get('coin') === 'usdt') state.coinSel = 'usdt';
    const preset=restoreProfile(prefGet('profile'),cardsList());
    if(preset){
      const coin=state.coinSel, mode=state.mode;
      Object.assign(state,preset,{mode:'pay'});
      if(p.has('coin') && coin!==preset.coinSel) switchRoute(state,'coinSel',coin);
      if(mode==='cash') switchRoute(state,'mode','cash');
    }
    /* saved preferences (local only) */
    var savedTarget = prefGet('target');
    if (typeof savedTarget === 'number' && isFinite(savedTarget)) state.kimchiTarget = Math.min(3, Math.max(-1, savedTarget));
    var savedThr = prefGet('threshold');
    if (typeof savedThr === 'number' && isFinite(savedThr)) state.threshold = Math.min(3, Math.max(-0.5, savedThr));
  }



  function writeURL() {
    try {
      var p = new URLSearchParams();
      if (state.tab !== DEFAULTS.tab) p.set('tab', state.tab);
      if (state.lang === 'en') p.set('lang', 'en');
      if (state.mode === 'cash') p.set('mode','cash');
      if (state.cseg !== DEFAULTS.cseg) p.set('seg', state.cseg);
      if (state.exitCur !== DEFAULTS.exitCur) p.set('cur', state.exitCur);
      if (state.exitCb !== DEFAULTS.exitCb) p.set('cb', state.exitCb);
      if (state.coinSel !== DEFAULTS.coinSel) p.set('coin', state.coinSel);
      var q = p.toString();
      history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
    } catch (e) { /* ignore (file:// etc.) */ }
  }
  function scheduleURL() {
    clearTimeout(urlDebounce);
    urlDebounce = setTimeout(writeURL, 120);
  }

  /* ------------------------------------------------------------------
     7. Rates & compare engine
     ------------------------------------------------------------------ */
  function tokenPriceUsd(token) { return token === 'usdt' ? data.prices.usdtUsd : data.prices.usdcUsd; }
  function tokenUpbitKrw(token) { return token === 'usdt' ? data.upbit.usdtKrw : data.upbit.usdcKrw; }

  function kimchiInfo(token) {
    var p = tokenPriceUsd(token), u = tokenUpbitKrw(token), R0 = currentQuote('fx');
    var fairGlobalKrw = p === null || R0 === null ? null : p * R0;
    return {
      p: p, u: u, fairGlobalKrw: fairGlobalKrw,
      kimchi: u === null || fairGlobalKrw === null ? null : u / fairGlobalKrw - 1,
      depegBp: p === null ? null : (p - 1) * 10000
    };
  }

  function gasFeeUsd(chain, mult) {
    var g = data.gas[chain];
    if (!g || (chain === 'sol' ? g.prioMedian : g.gwei) === null || currentQuote(chain === 'sol' ? 'sol' : 'eth') === null) return null;
    mult = mult || 1;
    if (chain === 'sol') {
      var lamports = bench.gas.sol.baseLamports + (g.prioMedian || 0) * bench.gas.sol.cu / 1e6;
      return lamports / 1e9 * mult * data.prices.solUsd;
    }
    var gwei = (g.gwei || 0) * mult;
    var eth = gwei * 1e-9 * bench.gas.evmGasUnits;
    return eth * data.prices.ethUsd;
  }

  /* ------------------------------------------------------------------
     8. Travel Rule & address checks (pure, testable)
     ------------------------------------------------------------------ */
  function travelRuleVerdict(amountKrw, from, to, isoDate) {
    var cfg = bench.compliance;
    var today = isoDate || kstTodayStr();
    var expanded = today >= cfg.travelRuleExpandDate;
    var over = amountKrw >= cfg.travelRuleKrw;
    var personal = from === 'personal' || to === 'personal';
    var foreign = from === 'global' || to === 'global';
    var out = { today: today, expanded: expanded, over: over, personal: personal, level: 'check',
      dday: ddayText(cfg.travelRuleExpandDate, today), expandDate: cfg.travelRuleExpandDate };
    if (!Number.isFinite(amountKrw) || amountKrw <= 0 || PLACES.indexOf(from) < 0 || PLACES.indexOf(to) < 0) {
      out.badge = L('입력 확인', 'Check input');
      out.title = L('보낼 곳과 금액을 확인해 주세요', 'Check the route and amount');
      out.desc = L('양쪽을 고르고 0보다 큰 금액을 입력해 주세요.', 'Choose both endpoints and enter a positive amount.');
    } else if (foreign) {
      out.badge = L('해외 사업자', 'Overseas provider');
      out.title = L('입출금이 가능한 상대인지 확인하세요', 'Check the provider’s transfer policy');
      out.desc = L('국내 금액 기준만으로 판단하기 어려워요. 양쪽의 지원 목록과 본인 명의 조건, 소재국 규정을 확인하세요.',
        'The domestic threshold alone does not settle this. Check both providers’ supported routes, ownership requirements and applicable local rules.');
    } else if (personal) {
      out.badge = L('개인 지갑', 'Personal wallet');
      out.title = from === to ? L('받는 사람과 주소를 직접 대조하세요', 'Confirm the recipient and full address')
        : L('지갑 소유를 증명해야 할 수 있어요', 'The provider may require proof of ownership');
      out.desc = from === to ? L('두 개인 지갑 사이의 직접 전송에는 국내 사업자 간 기준을 그대로 적용할 수 없어요. 상대방 신원과 자금 출처를 확인하세요.',
        'Direct wallet-to-wallet transfers differ from provider transfers. Confirm the counterparty and source of funds.')
        : L('국내 사업자 간 이전과 적용 기준이 달라요. 거래소의 개인 지갑 등록 방법과 입출금 제한을 확인하세요.',
          'Check the exchange’s wallet registration process and transfer restrictions. Rules differ from transfers between domestic providers.');
    } else if (from === to) {
      out.badge = L('같은 사업자', 'Same provider');
      out.title = L('거래소 내부 이체인지 확인하세요', 'Check whether this is an internal transfer');
      out.desc = L('다른 사업자로 보내는 경우와 절차가 다를 수 있어요. 해당 거래소의 안내를 확인하세요.',
        'Internal transfers may follow different procedures. Check the exchange’s guidance.');
    } else if (expanded || over) {
      out.badge = L('사업자 간 정보 제공', 'Provider information sharing');
      out.title = L('송수신인 정보가 필요한 구간이에요', 'Sender and recipient details are required');
      out.desc = L((expanded ? '개정 기준은 금액과 관계없이' : '거래소 환산액이 100만 원 이상이면') +
        ' 국내 신고 사업자 간 이전 때 양쪽의 성명과 주소 정보를 전달해요. 거래소의 최종 안내를 확인하세요.',
        'Korean registered providers share names and wallet addresses ' + (expanded ? 'at all amounts under the revised rule.' : 'for transfers valued by the provider at ₩1 million or more.') + ' Check the provider’s final instructions.');
    } else {
      out.badge = L('100만 원 미만 추정', 'Estimated below ₩1 million');
      out.title = L('소액도 본인 확인이 필요할 수 있어요', 'Small transfers may require verification');
      out.desc = L('입력한 금액은 국내 신고 사업자 간 정보 제공 기준보다 낮아요. 실제 환산액과 추가 확인 절차는 거래소에서 확인하세요.',
        'This estimate is below the domestic reporting threshold. The provider’s valuation and additional checks may differ.');
    }
    return out;
  }

  function netByKey(k) {
    for (var i = 0; i < NETWORKS.length; i++) if (NETWORKS[i].key === k) return NETWORKS[i];
    return NETWORKS[0];
  }
  function placeLabel(k) {
    if (k === 'upbit') return L('업비트', 'Upbit');
    if (k === 'bithumb') return L('빗썸', 'Bithumb');
    if (k === 'global') return L('해외 거래소', 'Global exchange');
    return L('개인 지갑', 'Personal wallet');
  }
  // Basic shape only. Never infer network support, ownership or sanctions status from an address.
  function checkAddress(addr, network) {
    var a = String(addr || '').trim();
    if (!a) return { state: 'empty' };
    var net = NETWORKS.find(function (item) { return item.key === network; });
    if (!net) return { state: 'invalid', reason: L('네트워크를 다시 선택하세요.', 'Select a network.') };
    var valid = false, reason;
    if (net.type === 'evm') {
      valid = /^0x[0-9a-fA-F]{40}$/.test(a) && !/^0x0{40}$/.test(a);
      reason = L('0x 다음에 16진수 40자리가 와야 해요. 모두 0인 주소는 쓰지 마세요.',
        'Expected 0x and 40 hexadecimal digits. Avoid the all-zero address.');
    } else if (net.type === 'sol') {
      valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) && !/^1+$/.test(a);
      reason = L('Solana 주소는 32~44자예요. 0, O, I, l은 쓸 수 없어요. 받는 지갑의 주소를 다시 확인하세요.',
        'Check the receiving wallet. Solana addresses have 32–44 characters and exclude 0, O, I and l.');
    } else if (net.type === 'tron') {
      valid = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a);
      reason = L('여기서는 T로 시작하는 34자리 Tron 주소만 확인해요.', 'Only 34-character Tron addresses beginning with T are checked here.');
    }
    return valid ? { state: 'format', network: net.key } : { state: 'invalid', reason: reason, network: net.key };
  }

  /* ------------------------------------------------------------------
     9. CHROME · tab switching, static language
     ------------------------------------------------------------------ */
  function scrollToId(id) {
    var node = $(id);
    if (!node) return;
    try { node.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    catch (e) { try { node.scrollIntoView(); } catch (e2) { /* noop */ } }
  }

  function switchTab(tab, doUrl, scrollId) {
    if (TABS.indexOf(tab) === -1) tab = 'home';
    if (tab !== 'safety') clearAddress();
    state.tab = tab;
    TABS.forEach(function (t) {
      var pnl = $('panel-' + t), btn = $('tab-' + t);
      if (pnl) pnl.hidden = (t !== tab);
      if (btn) { btn.classList.toggle('active', t === tab); btn.setAttribute('aria-selected', t === tab ? 'true' : 'false'); }
    });
    if (doUrl !== false) writeURL();
    if (scrollId) setTimeout(function () { scrollToId(scrollId); }, 40);
    else { try { window.scrollTo(0, 0); } catch (e) { /* noop */ } }
  }

  /* Compare tab · segmented control: cost | timing */
  function setCompareSeg(seg, doUrl) {
    if (seg !== 'timing' && seg !== 'cost') seg = 'cost';
    state.cseg = seg;
    var cost = $('cseg-cost'), tim = $('cseg-timing');
    if (cost) cost.hidden = (seg !== 'cost');
    if (tim) tim.hidden = (seg !== 'timing');
    els('#compareSeg .seg-btn').forEach(function (b) {
      var on = b.getAttribute('data-cseg') === seg;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var ind = $('compareSegInd');
    if (ind) ind.style.transform = (seg === 'timing') ? 'translateX(calc(100% + 3px))' : 'translateX(0)';
    if (seg === 'timing') { renderTiming(); renderChart(); }
    if (doUrl !== false) writeURL();
  }

  /* Cross-tab funnel links: [data-go] + optional data-seg / data-scroll / data-filter / data-open / data-pmopen */
  function handleGo(button) {
    const {go,seg,filter,scroll,open}=button.dataset;
    if(go==='compare') setCompareSeg(seg||'cost', false);
    if(go==='cards') {
      state.cardFilter=filter||'all';
      renderCards();
    }
    if (open && $(open)?.tagName==='DETAILS' && !$(open).open) $(open).querySelector('summary').click();
    switchTab(go,true,scroll||open);
  }
  function captureOriginals() {
    els('[data-i18n]').forEach(function (node) { staticOriginals.set(node, node.textContent); });
    els('[data-i18n-html]').forEach(function (node) { staticOriginals.set(node, node.innerHTML); });
    els('[data-i18n-aria]').forEach(function (node) { staticOriginals.set(node, node.getAttribute('aria-label') || ''); });
    els('[data-i18n-ph]').forEach(function (node) { staticOriginals.set(node, node.getAttribute('placeholder') || ''); });
  }
  function applyStaticLang() {
    var en = state.lang === 'en';
    document.documentElement.lang = en ? 'en' : 'ko';
    document.title = en
      ? 'StablePass — Cash out or pay by card?'
      : '스테이블패스 — 원화로 뺄까, 카드로 쓸까?';
    els('[data-i18n]').forEach(function (node) {
      var key = node.getAttribute('data-i18n');
      if (en && EN[key]) node.textContent = EN[key];
      else if (staticOriginals.has(node)) node.textContent = staticOriginals.get(node);
    });
    els('[data-i18n-html]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-html');
      if (en && EN[key]) node.innerHTML = EN[key];
      else if (staticOriginals.has(node)) node.innerHTML = staticOriginals.get(node);
    });
    els('[data-i18n-aria]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-aria');
      if (en && EN[key]) node.setAttribute('aria-label', EN[key]);
      else if (staticOriginals.has(node)) node.setAttribute('aria-label', staticOriginals.get(node));
    });
    els('[data-i18n-ph]').forEach(function (node) {
      var key = node.getAttribute('data-i18n-ph');
      if (en && EN[key]) node.setAttribute('placeholder', EN[key]);
      else if (staticOriginals.has(node)) node.setAttribute('placeholder', staticOriginals.get(node));
    });
    $('langKo').classList.toggle('active', !en);
    $('langEn').classList.toggle('active', en);
  }

  /* ------------------------------------------------------------------
     9b. Micro-animation helpers (transform/opacity only · reduced-motion aware)
     ------------------------------------------------------------------ */
  function animateCount(el, from, to, fmt, dur) {
    if (!el) return;
    if (from == null || !isFinite(from)) from = 0;
    if (!isFinite(to)) { el.textContent = fmt(0); return; }
    if (REDUCE_MOTION || typeof requestAnimationFrame !== 'function' || document.hidden) { el.textContent = fmt(to); return; }
    var t0 = null, d = dur || 380;
    el.classList.remove('num-bump');
    void el.offsetWidth;
    el.classList.add('num-bump');
    function step(ts) {
      if (t0 === null) t0 = ts;
      var p = Math.min(1, (ts - t0) / d);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function animateAccordion(details, body, open) {
    if (!details || !body) return;
    if (REDUCE_MOTION || typeof requestAnimationFrame !== 'function') { details.open = open; return; }
    clearTimeout(body._accT);
    if (open) {
      details.open = true;
      var h = body.scrollHeight;
      body.style.overflow = 'hidden';
      body.style.height = '0px';
      body.style.opacity = '0';
      void body.offsetHeight;
      body.style.transition = 'height 230ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease';
      body.style.height = h + 'px';
      body.style.opacity = '1';
      body._accT = setTimeout(function () {
        body.style.height = ''; body.style.opacity = ''; body.style.transition = ''; body.style.overflow = '';
      }, 250);
    } else {
      var h2 = body.scrollHeight;
      body.style.overflow = 'hidden';
      body.style.height = h2 + 'px';
      void body.offsetHeight;
      body.style.transition = 'height 200ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease';
      body.style.height = '0px';
      body.style.opacity = '0';
      body._accT = setTimeout(function () {
        details.open = false;
        body.style.height = ''; body.style.opacity = ''; body.style.transition = ''; body.style.overflow = '';
      }, 215);
    }
  }

  function bindAccordion(details, bodySel) {
    if (!details) return;
    var body = bodySel ? details.querySelector(bodySel) : null;
    var sum = details.querySelector('summary');
    if (!body || !sum) return;
    sum.addEventListener('click', function (ev) {
      ev.preventDefault();
      var want = (details.dataset.want != null) ? (details.dataset.want === '1') : details.open;
      want = !want;
      details.dataset.want = want ? '1' : '0';
      animateAccordion(details, body, want);
    });
  }

  /* ------------------------------------------------------------------
     10. TAB 1 · HOME rendering
     ------------------------------------------------------------------ */
  function kimchiTone(kPct) {
    if (kPct <= 0) return 'green';
    if (kPct <= state.threshold) return 'amber';
    return 'red';
  }

  function fmtKrwCompact(n) {
    var a = Math.abs(n), s = n < 0 ? '−' : '';
    if (state && state.lang === 'en') return s + '₩' + fmtInt(a);
    if (a >= 100000000) return s + (a / 1e8).toFixed(1) + '억원';
    if (a >= 10000) return s + (Math.round(a / 1000) / 10) + '만원';
    return s + fmtInt(a) + '원';
  }

  function pegCard(token, info) {
    var p = info.p, tk = token.toUpperCase();
    var status = statusFor([token]);
    var devPct = p === null ? null : (p - 1) * 100;
    var magnitude = Math.abs(devPct);
    var level = magnitude < PEG_SAFE_PCT ? 'safe' : magnitude < PEG_CAUTION_PCT ? 'caution' : 'danger';
    var tone = level === 'safe' ? 'green' : level === 'caution' ? 'amber' : 'red';
    var label = level === 'safe' ? L('0.2% 미만', 'Under 0.2%') : level === 'caution' ? L('0.2% 이상', '0.2% or more') : L('0.5% 이상', '0.5% or more');
    var pill = status !== 'live' ? badgeHTML(status) : '<span class="pill ' + level + '">' + label + '</span>';
    return '<div class="peg-card" data-coin="' + token + '">' +
      '<div class="peg-top"><div class="peg-name"><span class="peg-logo ' + token + '">' + tk + '</span><div><strong>' + tk +
      '</strong><small>' + (token === 'usdc' ? 'Circle' : 'Tether') + '</small></div></div>' + pill + '</div>' +
      '<div class="peg-price" data-peg-price>' + (p === null ? '—' : fmtUsdCents(p)) + '</div>' +
      '<div class="peg-delta ' + (status === 'live' ? 'tone-' + tone : '') + '" data-peg-delta>' +
      L('1달러 대비 ', 'vs $1 ') + (devPct === null ? '—' : fmtPctSigned(devPct)) + '</div>' +
      '<div class="peg-meta">Kraken · ' + L('조회 ', 'queried ') + (p === null ? '—' : fmtClock(quoteTime(token))) + '</div>' +
      '<details class="more"><summary>' + L('가격 차이를 볼 때', 'Reading this price') + '</summary><div class="more-body"><p>' +
      L('가격이 1달러에 가까워도 원금이나 상환을 보장하지 않아요. 준비금과 상환 조건은 발행사에서 확인하세요.',
        'A price near $1 does not guarantee redemption or principal. Check the issuer’s reserves and redemption terms.') + '</p></div></details></div>';
  }

  function targetStr() { return fmtPct1Signed(state.kimchiTarget); }

  function renderTarget() {
    var range = $('targetRange');
    if (range) range.value = state.kimchiTarget;
    $('targetVal').textContent = targetStr();
    var gap = kimchiInfo('usdc').kimchi;
    var box = $('targetStatus');
    var saved = prefGet('target');
    var hasTarget = Number.isFinite(saved) && saved >= -1 && saved <= 3;
    var changed = !hasTarget || saved !== state.kimchiTarget;
    var badge = $('targetSaved');
    if (badge) badge.textContent = !hasTarget ? L('미설정', 'Off') :
      changed ? L('수정 중', 'Editing') : L('저장됨', 'Saved');
    var actions = (changed ? '<button type="button" class="btn-soft" data-target-action="save">' +
      L('이 기기에 목표 저장', 'Save target on this device') + '</button>' : '') +
      (hasTarget ? '<button type="button" class="btn-soft" data-target-action="clear">' +
        L('목표 해제', 'Remove target') + '</button>' : '');
    var message, hit = false;
    if (changed) {
      message = hasTarget ? L('저장한 목표는 ' + fmtPct1Signed(saved) + '예요. 바꾼 값을 저장해 주세요.',
        'Saved target: ' + fmtPct1Signed(saved) + '. Save to apply changes.') :
        L('목표를 저장하면 이 화면에서 USDC 가격 차이를 확인해요.', 'Save a target to check the USDC price gap here.');
    } else if (gap === null || !allFresh(['fx', 'usdc', 'upbitUsdc'])) {
      message = L('환율과 두 거래소의 USDC 가격을 다시 조회한 뒤 목표를 확인할게요.',
        'Waiting for a fresh rate and both USDC prices before checking the target.');
    } else {
      var kPct = gap * 100;
      hit = kPct <= saved + 1e-9;
      message = '<strong>' + (hit ? L('목표에 도달했어요', 'Target reached') : L('아직 목표보다 높아요', 'Still above target')) +
        '</strong><br>USDC ' + fmtPctSigned(kPct) + ' · ' + L('목표 ', 'Target ') + targetStr() + L(' 이하', ' or less');
    }
    box.innerHTML = '<div class="status-line ' + (hit ? 'hit' : 'wait') + '" id="' + (hit ? 'targetHit' : 'targetWait') +
      '"><span class="dot"></span><div>' + message + '</div></div>' + actions;
  }

  /* ------------------------------------------------------------------
     11. TAB 2 · TIMING rendering
     ------------------------------------------------------------------ */
  function chartPoints() {
    var points = historyData && Array.isArray(historyData.points) ? historyData.points : [];
    var now = Date.now();
    var seenHours = new Set();
    var filtered = points.slice(-720).filter(function (point) {
      if (!point || typeof point.ts !== 'string' || !point.ts.endsWith('Z')) return false;
      var time = Date.parse(point.ts);
      if (!Number.isFinite(time) || time > now + 300000) return false;
      var hour = Math.floor(time / 3600000);
      if (seenHours.has(hour)) return false;
      seenHours.add(hour);
      return true;
    });
    filtered.sort(function (a, b) { return Date.parse(a.ts) - Date.parse(b.ts); });
    return state.range === 'recent' ? filtered.slice(-24) : filtered;
  }

  function renderChart() {
    var wrap = $('chartWrap'), note = $('chartNote');
    if (!wrap || !note) return;
    els('#rangeSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-range') === state.range); });
    if (!historyLoaded && !historyData) { note.className = ''; note.textContent = L('불러오는 중…', 'Loading…'); wrap.innerHTML = ''; return; }
    var pts = chartPoints();
    if (historyError && !pts.length) {
      note.className = ''; note.textContent = L('가격 기록을 불러오지 못했어요. 잠시 후 다시 조회해 주세요.', 'Could not load price history. Try refreshing later.');
      wrap.innerHTML = ''; return;
    }
    if (!pts.length) {
      note.className = ''; note.textContent = L('아직 수집된 스냅샷이 없어요.', 'No snapshot collected yet.');
      wrap.innerHTML = '<div class="hist-empty">' + L('데이터 없음', 'No data') + '</div>'; return;
    }
    var n = pts.length;
    var last = pts[n - 1], first = pts[0];
    var lastMs = Date.parse(last.ts), firstMs = Date.parse(first.ts);

    var hours = Math.floor(lastMs / 3600000) - Math.floor(firstMs / 3600000) + 1;
    var missing = Math.max(0, hours - n);
    var partial = 0;
    var T = state.threshold;
    var usdc = [], usdt = [];
    pts.forEach(function (p) {
      var t = Date.parse(p.ts);
      var c = Number.isFinite(p.kimchi_usdc_pct), u = Number.isFinite(p.kimchi_usdt_pct);
      if (c) usdc.push({ t: t, v: p.kimchi_usdc_pct });
      if (u) usdt.push({ t: t, v: p.kimchi_usdt_pct });
      if (!c || !u) partial++;
    });
    var old = Date.now() - lastMs > 7200000;
    note.className = n <= 2 || historyError || old ? 'seed' : '';
    note.textContent = [
      historyError ? L('갱신 실패 · 저장된 기록', 'Refresh failed · saved history') : '',
      L('수집 ' + fmtInt(n) + '건', fmtInt(n) + ' samples'),
      L('마지막 ', 'Last ') + fmtKst(lastMs) + ' KST',
      old ? L('2시간 이상 경과', 'Over 2 hours old') : '',
      missing ? L('빈 시간대 ' + fmtInt(missing) + '개', fmtInt(missing) + ' missing hours') : '',
      partial ? L('가격 차이 누락 ' + fmtInt(partial) + '건', fmtInt(partial) + ' incomplete gaps') : ''
    ].filter(Boolean).join(' · ');
    var vals = usdc.concat(usdt).map(function (p) { return p.v; });
    if (!vals.length) { wrap.innerHTML = '<div class="hist-empty">' + L('국내 가격 차이를 계산할 자료가 없어요.', 'No price gap data') + '</div>'; return; }
    vals.push(0, T);
    var W = 340, H = 176, PL = 49, PR = 14, PT = 14, PB = 24;
    var rawMin = Math.min.apply(null, vals), rawMax = Math.max.apply(null, vals);
    var pad = Math.max(0.08, (rawMax - rawMin) * 0.16);
    var min = rawMin - pad, max = rawMax + pad;
    var t0 = firstMs, t1 = lastMs;
    function X(t) { return t1 === t0 ? (PL + (W - PL - PR) * 0.64) : (PL + (t - t0) / (t1 - t0) * (W - PL - PR)); }
    function Y(v) { return PT + (max - v) / (max - min) * (H - PT - PB); }
    var out = '';
    /* axis */
    out += '<line x1="' + PL + '" y1="' + (H - PB) + '" x2="' + (W - PR) + '" y2="' + (H - PB) + '" stroke="#E5E8EB" stroke-width="1"/>';
    out += '<text x="' + (PL - 5) + '" y="' + (PT + 4) + '" font-size="9.5" fill="#8B95A1" text-anchor="end">' + fmtPctSigned(rawMax) + '</text>';
    out += '<text x="' + (PL - 5) + '" y="' + (H - PB) + '" font-size="9.5" fill="#8B95A1" text-anchor="end">' + fmtPctSigned(rawMin) + '</text>';
    /* zero line */
    if (min < 0 && max > 0) {
      out += '<line x1="' + PL + '" y1="' + Y(0).toFixed(1) + '" x2="' + (W - PR) + '" y2="' + Y(0).toFixed(1) + '" stroke="#03B26C" stroke-width="1.3" stroke-dasharray="3 4"/>';
      out += '<text x="' + (W - PR) + '" y="' + (Y(0) - 4).toFixed(1) + '" font-size="9.5" fill="#03B26C" text-anchor="end">0% ' + L('역프 경계', 'zero') + '</text>';
    }
    /* threshold line */
    out += '<line x1="' + PL + '" y1="' + Y(T).toFixed(1) + '" x2="' + (W - PR) + '" y2="' + Y(T).toFixed(1) + '" stroke="#F59E0B" stroke-width="1.4" stroke-dasharray="5 4"/>';
    out += '<text x="' + (PL + 3) + '" y="' + (Y(T) - 4).toFixed(1) + '" font-size="9.5" fill="#B87700">' + L('기준선 ', 'threshold ') + fmtPctSigned(T) + '</text>';

    function series(list, color, labelDy, name) {
      var s = '';
      var ptsF = list.filter(function (p) { return p.v != null && isFinite(p.v); });
      if (!ptsF.length) return s;
      if (ptsF.length === 1) {
        var x = X(ptsF[0].t), y = Y(ptsF[0].v);
        s += '<line x1="' + PL + '" y1="' + y.toFixed(1) + '" x2="' + (W - PR) + '" y2="' + y.toFixed(1) + '" stroke="' + color + '" stroke-opacity=".28" stroke-width="1.1" stroke-dasharray="2 4"/>';
        s += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="10" fill="' + color + '" fill-opacity=".14"/>';
        s += '<circle class="hist-dot" data-series="' + name + '" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4.4" fill="' + color + '"/>';
        s += '<text x="' + Math.min(W - 60, x + 9).toFixed(1) + '" y="' + (y + labelDy).toFixed(1) + '" font-size="11" font-weight="700" fill="' + color + '">' + fmtPctSigned(ptsF[0].v) + '</text>';
      } else {
        var d = ptsF.map(function (p, i) {
          var adjacent = i && Math.floor(p.t / 3600000) === Math.floor(ptsF[i - 1].t / 3600000) + 1;
          return (adjacent ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1);
        }).join(' ');
        s += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
        ptsF.forEach(function (p, i) {
          var lastOne = i === ptsF.length - 1;
          s += '<circle' + (lastOne ? ' class="hist-dot" data-series="' + name + '"' : '') + ' cx="' + X(p.t).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (lastOne ? 3.6 : 2) + '" fill="' + color + '"/>';
        });
        var lp = ptsF[ptsF.length - 1];
        if (lp.t === t1) s += '<text x="' + (X(lp.t) - 6).toFixed(1) + '" y="' + (Y(lp.v) + labelDy).toFixed(1) + '" font-size="11" font-weight="700" fill="' + color + '" text-anchor="end">' + fmtPctSigned(lp.v) + '</text>';
      }
      return s;
    }
    out += series(usdt, '#8B95A1', 14, 'usdt');
    out += series(usdc, '#3182F6', -7, 'usdc');
    /* x labels */
    out += '<text x="' + PL + '" y="' + (H - 6) + '" font-size="9" fill="#8B95A1">' + fmtKst(firstMs) + '</text>';
    out += '<text x="' + (W - PR) + '" y="' + (H - 6) + '" font-size="9" fill="#8B95A1" text-anchor="end">' + fmtKst(lastMs) + '</text>';

    var kUsdc = Number.isFinite(last.kimchi_usdc_pct) ? last.kimchi_usdc_pct : null;
    var kUsdt = Number.isFinite(last.kimchi_usdt_pct) ? last.kimchi_usdt_pct : null;
    wrap.innerHTML = '<svg class="hist-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + L('국내 가격 차이 추이 (USDC·USDT)', 'Domestic price gap trend (USDC · USDT)') + '" data-points="' + n + '">' + out + '</svg>' +
      '<div class="hist-legend">' +
      '<span><i style="background:#3182F6"></i>USDC ' + (kUsdc != null ? fmtPctSigned(kUsdc) : '—') + '</span>' +
      '<span><i style="background:#8B95A1"></i>USDT ' + (kUsdt != null ? fmtPctSigned(kUsdt) : '—') + '</span>' +
      '<span style="color:#B87700"><i class="dash"></i>' + L('기준선 ', 'threshold ') + fmtPctSigned(T) + '</span>' +
      '<span style="color:#03B26C"><i class="dash"></i>0% ' + L('역프 경계', 'negative boundary') + '</span>' +
      '</div>';
  }

  /* ------------------------------------------------------------------
     12. TAB 3 · CHECK rendering
     ------------------------------------------------------------------ */
  function amountKrw() {
    var rate = data.fx.krwPerUsd;
    if (state.checkCur === 'KRW') return state.checkAmt;
    return Number.isFinite(rate) && rate > 0 ? state.checkAmt * rate : null;
  }

  function checkNetworks() {
    return state.coin === 'usdc' ? ['base', 'sol', 'arb', 'eth'] : ['eth', 'sol', 'tron'];
  }

  function renderCheckOptions() {
    function chips(attr, keys, labelFn) {
      return keys.map(function (k) {
        var active = state[attr] === k;
        return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-' + attr + '="' + k + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + labelFn(k) + '</button>';
      }).join('');
    }
    $('fromChips').innerHTML = chips('from', PLACES, placeLabel);
    $('toChips').innerHTML = chips('to', PLACES, placeLabel);
    $('coinChips').innerHTML = chips('coin', ['usdc', 'usdt'], function (k) { return k.toUpperCase(); });
    $('netChips').innerHTML = chips('network', checkNetworks(), function (k) { return netByKey(k).label; });
    els('#checkCurSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-cur') === state.checkCur); });
    renderCheckAmountUI();
  }

  function renderCheckAmountUI() {
    var R0 = data.fx.krwPerUsd;
    var inp = $('checkAmtInput');
    inp.setAttribute('aria-invalid', String(!state.checkAmt));
    if (document.activeElement !== inp) inp.value = state.checkAmt ? fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2) : '';
    var krw = amountKrw();
    var hasFx = Number.isFinite(R0) && R0 > 0;
    $('checkAmtHint').innerHTML = !state.checkAmt ? L('원화는 정수로, 달러는 소수 둘째 자리까지 입력하세요.', 'Enter whole won or USD to two decimal places.') : !hasFx
      ? L('환율을 확인할 수 없어요. 원화로 입력해 주세요.', 'FX rate unavailable. Enter the amount in KRW.')
      : (state.checkCur === 'KRW' ? L('약 ', '≈ ') + '<strong>' + fmtUsd(krw / R0) + '</strong>'
        : L('약 ', '≈ ') + '<strong>' + fmtKrw(krw) + '</strong>') + ' · USD/KRW ' + fmtNum(R0, 2) + ' ' + badgeHTML(data.fx.status);
    els('#checkCurSeg .seg-btn').forEach(function (b) {
      b.disabled = !hasFx && b.getAttribute('data-cur') === 'USD' && state.checkCur !== 'USD';
      b.setAttribute('aria-pressed', String(b.getAttribute('data-cur') === state.checkCur));
    });
    var presets = [100000, 1000000, 5000000];
    var curKrw = krw;
    $('checkPresets').innerHTML = !hasFx && state.checkCur === 'USD' ? '' : presets.map(function (k) {
      var active = Math.abs(curKrw - k) / k < 0.01;
      var lab = k === 100000 ? L('10만 원', '₩100K') : k === 1000000 ? L('100만 원', '₩1M') : L('500만 원', '₩5M');
      return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-preset-krw="' + k + '">' + lab + '</button>';
    }).join('');
  }

  function checklistItems() {
    var route = state.coin.toUpperCase() + ' · ' + netByKey(state.network).label;
    return [
      { t: L('코인과 네트워크가 양쪽에서 같아요', 'The asset and network match'),
        s: L(route + ' 입출금이 양쪽에서 가능한지 확인하세요. 같은 주소 형식을 쓰는 네트워크가 있어요.', 'Check ' + route + ' support on both sides. Different networks can use the same address format.') },
      { t: L('받는 사람과 주소 전체를 대조했어요', 'I verified the recipient and full address'),
        s: L('최근 이체 목록 대신 받는 곳의 입금 화면을 열고 한 글자씩 비교하세요.', 'Compare every character against the deposit screen. Recent activity may contain look-alike addresses.') },
      { t: L('메모나 태그가 필요한지 확인했어요', 'I checked the memo or tag requirements'),
        s: L('입금 안내에서 요구하면 주소와 함께 정확히 입력하세요.', 'Include the exact memo or tag if the recipient requires one.') },
      { t: L('수수료를 빼도 최소 입금액을 넘어요', 'The amount after fees meets the minimum'),
        s: L('최소 입금액에 못 미치면 잔액에 반영되지 않을 수 있어요.', 'Deposits below the minimum may not be credited.') },
      { t: L('입출금 제한과 본인 확인 조건을 살폈어요', 'I checked restrictions and verification requirements'),
        s: L('점검 공지, 주소 등록, 본인 명의 조건을 확인하세요. 모르는 사람이 재촉하면 멈추세요.', 'Check maintenance notices, address registration and ownership rules. Stop if a stranger pressures you.') }
    ];
  }

  function checkGasLine() {
    var net = netByKey(state.network);
    var usd = net.chain && gasFeeUsd(net.chain, 1);
    var rate = data.fx.krwPerUsd;
    if (!Number.isFinite(usd) || !Number.isFinite(rate) || rate <= 0) {
      return '<div class="gas-line">' + L(net.label + ' 수수료 추정 불가 · 출금 화면에서 확인하세요.',
        net.label + ' fee unavailable. Check the withdrawal screen.') + '</div>';
    }
    return '<div class="gas-line"><span>' + L(net.label + ' 전송 비용 추정', 'Estimated ' + net.label + ' network cost') +
      ' ' + badgeHTML(statusFor(net.chain === 'sol' ? ['solPriority', 'sol', 'fx'] : [net.chain + 'Gas', 'eth', 'fx'])) +
      '</span><strong>' + fmtKrw(usd * rate) + '</strong><span>' +
      fmtUsdFine(usd) + ' · ' + L('거래소 출금 수수료는 별도 확인', 'Check exchange fees separately') + '</span></div>';
  }

  function renderCheckVerdict() {
    var krw = amountKrw();
    var tr = travelRuleVerdict(krw, state.from, state.to, kstTodayStr());
    if (state.checkCur === 'USD' && krw !== null && !tr.expanded &&
        !tr.personal && state.from !== 'global' && state.to !== 'global' && state.from !== state.to &&
        Math.abs(krw - bench.compliance.travelRuleKrw) <= data.fx.krwPerUsd * 0.005 + Number.EPSILON * krw) {
      tr.badge = L('100만 원 부근', 'Near ₩1 million');
      tr.title = L('거래소의 원화 환산액을 확인하세요', 'Check the provider’s KRW valuation');
      tr.desc = L('달러 금액 반올림과 환율에 따라 적용 여부가 달라질 수 있어요.', 'Rounding and exchange rates can change whether the threshold is met.');
    }
    var ddayChip = L('국내 사업자 간 ', 'Domestic providers · ') + tr.expandDate + ' ' + tr.dday;
    var travelDesc = L('국내 신고 가상자산사업자 사이의 이전은 2027년 2월 18일까지 100만 원 이상, 19일부터는 금액에 관계없이 정보 제공 대상이에요. 해외 거래소와 개인 지갑은 별도 기준을 확인하세요.',
      'Between registered Korean providers, the threshold is ₩1 million through 18 Feb 2027. The revised rule removes this threshold on 19 Feb. Overseas providers and personal wallets have separate checks.');
    var travelCard =
      '<div class="vcard check" id="travelCard" data-level="check">' +
      '<div class="vcard-top"><span class="vcard-title"><span class="num">1</span>' + L('특금법 트래블룰', 'Korean Travel Rule') + '</span><span class="dday-chip">' + ddayChip + '</span></div>' +
      '<div style="margin-top:12px"><span class="pill caution">' + tr.badge + '</span></div>' +
      '<div class="vcard-verdict" id="travelTitle">' + tr.title + '</div>' +
      '<div class="vcard-desc" id="travelDesc">' + tr.desc + '</div>' +
      '<details class="more"><summary>' + L('적용 범위와 기준일', 'Scope and dates') + '</summary><div class="more-body">' +
      '<p>' + travelDesc + '</p><p>' + placeLabel(state.from) + ' → ' + placeLabel(state.to) +
      (Number.isFinite(krw) && krw > 0 ? ' · ' + fmtKrw(krw) : '') + ' · ' + tr.today + ' KST</p>' +
      '<p>' + L('사업자별 기준과 환산 시점에 따라 달라질 수 있어요. 아래 규제 레이더에서 원문을 확인하세요.', 'Valuations and provider policies vary. See the official sources below.') + '</p></div></details></div>';

    var items = checklistItems();
    var done = state.checks;
    var n = done.filter(Boolean).length;
    var all = n === items.length;
    var chkHtml = items.map(function (it, i) {
      return '<button type="button" class="chk-item' + (done[i] ? ' done' : '') + '" data-chk="' + i + '" aria-pressed="' + (done[i] ? 'true' : 'false') + '">' +
        '<span class="chk-mark"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<span class="chk-body"><strong>' + it.t + '</strong><small>' + it.s + '</small></span></button>';
    }).join('');
    var doneCard = all
      ? '<div class="done-card" id="doneCard"><span class="big-check"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7.5" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
        '<div><strong>' + L('5개 항목을 직접 확인했어요', 'You reviewed five items') + '</strong><small>' + L('실제 송금 가능 여부와 주소 소유자는 확인할 수 없어요.', 'This does not verify ownership or transfer eligibility.') + '</small></div></div>'
      : '';
    var chkCard =
      '<div class="vcard" id="checklistCard">' +
      '<div class="vcard-top"><span class="vcard-title"><span class="num">2</span>' + L('오입금 방지 체크리스트', 'Wrong-deposit prevention checklist') + '</span><span class="dday-chip" id="chkCount">' + n + ' / ' + items.length + '</span></div>' +
      '<div class="prog-row"><div class="prog-track"><div class="prog-fill' + (all ? ' full' : '') + '" id="chkProgFill" style="width:' + (n / items.length * 100).toFixed(1) + '%"></div></div><span class="prog-txt" id="chkProgTxt">' + L(n + ' / ' + items.length + ' 확인했어요', n + ' of ' + items.length + ' checked') + '</span></div>' +
      '<div class="chk-list">' + chkHtml + '</div>' +
      doneCard +
      checkGasLine() +
      '</div>';

    $('verdictWrap').innerHTML = travelCard + chkCard;
    renderSafetyBanner();
  }

  function clearAddress() {
    var field = $('addrInput');
    if (!field || !field.value) return;
    field.value = '';
    renderAddrResult();
  }

  function renderAddrResult() {
    var res = checkAddress($('addrInput').value, state.network);
    var box = $('addrResult');
    if (res.state === 'empty') {
      box.innerHTML = '<div class="addr-res empty">' + L('선택한 네트워크의 글자 수와 문자만 확인해요.', 'Only the length and characters for this network are checked.') + '</div>';
    } else if (res.state === 'invalid') {
      box.innerHTML = '<div class="addr-res invalid" id="addrInvalid"><strong>' + L('받는 주소를 다시 확인하세요', 'Check the receiving address') + '</strong>' + res.reason + '</div>';
    } else {
      var label = netByKey(state.network).label;
      box.innerHTML = '<div class="addr-res empty" id="addrOk"><strong>' +
        L(label + '의 기본 형식과 맞아요', 'Matches the basic ' + label + ' format') + '</strong>' +
        L('다른 네트워크도 같은 형식을 쓸 수 있어요. 받는 곳의 입금 화면과 주소 전체를 비교하세요.',
          'Other networks can use this format. Compare every character with the original deposit address.') + '</div>';
    }
  }

  // Keep only the asset, network, time and check count in page memory.
  var CHECK_HIST_KEY = 'checkHistory';
  var recentChecks = [];
  function getCheckHistory() {
    return recentChecks.map(function (item) { return Object.assign({}, item); });
  }
  function saveCheckHistory(entry) {
    recentChecks.unshift(entry);
    recentChecks.length = Math.min(5, recentChecks.length);
    renderCheckHistory();
  }
  function renderCheckHistory() {
    var box = $('checkHistoryList');
    if (!box) return;
    var legacyNotice = '';
    try {
      if (localStorage.getItem(LS_PREFIX + CHECK_HIST_KEY)) {
        legacyNotice = '<div class="hist-empty">' + L('이전에 저장한 점검 이력이 있어요. 지우기를 누르면 이 브라우저의 과거 이력도 삭제돼요.',
          'Older checks are stored on this browser. Clear will delete those as well.') + '</div>';
      }
    } catch (e) { /* Storage unavailable. New checks only live in memory. */ }
    box.innerHTML = legacyNotice + (recentChecks.length ? recentChecks.map(function (item) {
      return '<div class="hist-item"><div class="hist-main"><strong>' + item.coin.toUpperCase() + ' · ' +
        netByKey(item.network).label + '</strong><span class="hist-badge check">' +
        L('확인 ', 'Reviewed ') + item.checks + '/5</span></div><div class="hist-meta">' +
        fmtKst(item.t) + ' KST</div></div>';
    }).join('') : '<div class="hist-empty">' + L('아직 복사한 요약이 없어요.', 'No summaries copied yet.') + '</div>');
  }
  function renderCheck() {
    renderCheckOptions();
    renderCheckVerdict();
    renderAddrResult();
  }

  function buildSummary() {
    var reviewed = checklistItems().map(function (item, i) {
      return (state.checks[i] ? '[✓] ' : '[ ] ') + item.t;
    });
    return [L('스테이블패스 · 송금 전 확인 사항', 'StablePass · Transfer checklist'),
      state.coin.toUpperCase() + ' · ' + netByKey(state.network).label + ' · ' + kstTodayStr() + ' KST']
      .concat(reviewed, L('직접 확인한 항목이에요. 송금 가능 여부와 입금 조건은 각 사업자에게 확인하세요.',
        'Self-reported checks. Verify eligibility and deposit requirements with each provider.')).join('\n');
  }

  /* ------------------------------------------------------------------
     13. CARDS (stablecoin cards · official links only)
     ------------------------------------------------------------------ */
  var cardsData = null;
  var lastCardTrigger = null;

  function pairT(p) { return (state && state.lang === 'en') ? p[1] : p[0]; }
  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function cardsList() { return (cardsData && Array.isArray(cardsData.cards)) ? cardsData.cards : []; }
  function cardById(id) {
    var arr = cardsList();
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function urlLabel(u) {
    try {
      var x = new URL(u);
      var host = x.hostname.replace(/^www\./, '');
      var path = x.pathname.replace(/\/+$/, '');
      return host + path;
    } catch (e) { return String(u || ''); }
  }
  function badgePair(p) { return p ? escHtml(pairT(p)) : ''; }
  function cardBadgeTone(c, kind) {
    if (kind === 'kr') return c.korea === 'possible' ? 'ok' : (c.korea === 'conditional' ? 'warn' : 'no');
    return 'os';
  }

  function specRow(k, v) { return '<tr><th scope="row">' + k + '</th><td>' + v + '</td></tr>'; }
  function pairList(arr) {
    return '<ul class="sheet-list">' + (arr || []).map(function (p) { return '<li>' + escHtml(pairT(p)) + '</li>'; }).join('') + '</ul>';
  }

  function showCardSheet(id, trigger) {
    var c = cardById(id);
    if (!c) return;
    lastCardTrigger = trigger || null;
    state.cardOpen = id;
    renderCardSheet();
    clearTimeout(sheetCloseTimer);
    $('cardSheetBackdrop').classList.remove('closing');
    $('cardSheet').classList.remove('closing');
    $('cardSheetBackdrop').hidden = false;
    $('cardSheet').hidden = false;
    document.body.classList.add('sheet-open');
    try { $('cardSheetBody').scrollTop = 0; } catch (e) { /* noop */ }
    try { $('cardSheetClose').focus(); } catch (e) { /* noop */ }
  }

  function closeCardSheet() {
    if (!state.cardOpen) return;
    state.cardOpen = null;
    var sh = $('cardSheet'), bd = $('cardSheetBackdrop');
    if (REDUCE_MOTION) {
      sh.hidden = true; bd.hidden = true;
    } else {
      sh.classList.add('closing'); bd.classList.add('closing');
      clearTimeout(sheetCloseTimer);
      sheetCloseTimer = setTimeout(function () {
        sh.hidden = true; bd.hidden = true;
        sh.classList.remove('closing'); bd.classList.remove('closing');
      }, 180);
    }
    document.body.classList.remove('sheet-open');
    if (lastCardTrigger && document.body.contains(lastCardTrigger)) { try { lastCardTrigger.focus(); } catch (e) { /* noop */ } }
    lastCardTrigger = null;
  }

  /* ------------------------------------------------------------------
     13c. ☕ 오늘의 3분 한 입 · daily micro-learning (sp_learn_* in localStorage)
     ------------------------------------------------------------------ */
  var LEARN_LS = { done: 'sp_learn_done', streak: 'sp_learn_streak', last: 'sp_learn_last', wrong: 'sp_learn_wrong' };
  var learnState = { open: false, view: 'hub', lessonId: null, answers: {}, prevFocus: null };

  function learnAllLessons() {
    var arr = [];
    LEARN_TRACKS.forEach(function (t) {
      t.lessons.forEach(function (l) { l._trackId = t.id; arr.push(l); });
    });
    return arr;
  }
  function learnFind(id) {
    var all = learnAllLessons();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }
  function learnTrackById(id) {
    for (var i = 0; i < LEARN_TRACKS.length; i++) if (LEARN_TRACKS[i].id === id) return LEARN_TRACKS[i];
    return LEARN_TRACKS[0];
  }
  function learnLsGet(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch (e) { return fallback; }
  }
  function learnLsSet(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* quota */ }
  }
  function learnDoneIds() { var d = learnLsGet(LEARN_LS.done, []); return Array.isArray(d) ? d : []; }
  function learnWrongList() { var w = learnLsGet(LEARN_LS.wrong, []); return Array.isArray(w) ? w : []; }
  function learnDateMinus(iso, days) { return new Date(Date.parse(iso + 'T00:00:00Z') - days * 86400000).toISOString().slice(0, 10); }
  function learnStreakValue() {
    var n = learnLsGet(LEARN_LS.streak, 0); n = (typeof n === 'number' && isFinite(n)) ? n : 0;
    var last = learnLsGet(LEARN_LS.last, '');
    if (!last) return 0;
    var todayStr = kstTodayStr();
    return (last === todayStr || last === learnDateMinus(todayStr, 1)) ? n : 0;
  }
  function learnTodayLesson() {
    var todayStr = kstTodayStr();
    var done = learnDoneIds(), all = learnAllLessons();
    if (learnLsGet(LEARN_LS.last, '') === todayStr) {
      var tid = learnLsGet('sp_learn_today_id', '');
      var tl = tid ? learnFind(tid) : null;
      if (tl) return tl;                       /* today's bite stays on today's lesson once done */
    }
    for (var i = 0; i < all.length; i++) if (done.indexOf(all[i].id) === -1) return all[i];
    var day = Math.floor(Date.parse(todayStr + 'T00:00:00Z') / 86400000);
    return all[day % all.length];
  }
  function learnStreakText(n) { return L('🔥 ' + n + '일', '🔥 ' + n + ' day' + (n === 1 ? '' : 's')); }

  function renderLearnCard() {
    var today = learnTodayLesson();
    var done = learnDoneIds(), all = learnAllLessons();
    var n = done.length, total = all.length, streak = learnStreakValue();
    var st = $('learnStreak'); if (st) st.textContent = learnStreakText(streak);
    var tt = $('learnTodayTitle'); if (tt) tt.textContent = pairT(today.title);
    var th = $('learnTodayHook'); if (th) th.textContent = pairT(today.hook);
    var fill = $('learnProgFill'); if (fill) fill.style.width = (total ? (n / total * 100) : 0).toFixed(1) + '%';
    var pt = $('learnProgTxt'); if (pt) pt.textContent = L(n + ' / ' + total + ' 레슨', n + ' / ' + total + ' lessons');
    var bt = $('learnStartTxt');
    if (bt) bt.textContent = (done.indexOf(today.id) !== -1) ? L('복습하기 →', 'Review →') : L('3분 시작 →', 'Start 3 min →');
  }

  function learnGoAttrs(link) {
    if (!link) return '';
    var a = ' data-go="' + escHtml(link.go) + '"';
    if (link.seg) a += ' data-seg="' + escHtml(link.seg) + '"';
    if (link.scroll) a += ' data-scroll="' + escHtml(link.scroll) + '"';
    if (link.open) a += ' data-open="' + escHtml(link.open) + '"';
    if (link.filter) a += ' data-filter="' + escHtml(link.filter) + '"';
    if (link.pm) a += ' data-pmopen="1"';
    return a;
  }

  function learnHubHTML() {
    var today = learnTodayLesson();
    var done = learnDoneIds();
    var todayDone = done.indexOf(today.id) !== -1;
    var h = '';
    h += '<section class="ls-today">' +
      '<div class="ls-today-tag">' + L('오늘의 한 입', 'Today’s bite') + '</div>' +
      '<strong class="ls-today-title">' + pairT(today.title) + '</strong>' +
      '<p class="ls-today-hook">' + pairT(today.hook) + '</p>' +
      '<button type="button" class="ls-cta primary" data-ls="open" data-lesson="' + today.id + '">' + (todayDone ? L('오늘 복습하기 →', 'Review today’s bite →') : L('3분 시작 →', 'Start 3 min →')) + '</button>' +
      '</section>';
    h += '<section class="ls-tracks">';
    LEARN_TRACKS.forEach(function (t) {
      var tDone = t.lessons.filter(function (l) { return done.indexOf(l.id) !== -1; }).length;
      h += '<div class="ls-track"><div class="ls-track-head"><span class="ls-track-badge">' + t.badge + '</span><strong>' + pairT(t.title) + '</strong><span class="ls-track-cnt">' + tDone + ' / ' + t.lessons.length + '</span></div>';
      t.lessons.forEach(function (l, i) {
        var isDone = done.indexOf(l.id) !== -1;
        var isToday = l.id === today.id;
        h += '<button type="button" class="ls-row' + (isDone ? ' done' : '') + (isToday ? ' today' : '') + '" data-ls="open" data-lesson="' + l.id + '">' +
          '<span class="ls-row-num">' + (isDone ? '✓' : (i + 1)) + '</span>' +
          '<span class="ls-row-main"><strong>' + pairT(l.title) + '</strong><small>' + pairT(l.hook) + '</small></span>' +
          '<span class="ls-row-tag">' + (isDone ? L('완료', 'Done') : isToday ? L('오늘', 'Today') : '') + '</span>' +
          '</button>';
      });
      h += '</div>';
    });
    h += '</section>';
    h += '<section class="ls-pairs"><div class="ls-sec-head"><strong>' + L('≠ 헷갈리는 개념 쌍 6선', '≠ 6 easily confused pairs') + '</strong><small>' + L('눌러서 한눈에 비교해요', 'Tap to compare side by side') + '</small></div>';
    LEARN_PAIRS.forEach(function (p) {
      h += '<details class="ls-pair"><summary><span class="ls-pair-n">≠</span><span class="ls-pair-t">' + pairT(p.title) + '</span></summary>' +
        '<div class="ls-pair-body"><div class="ls-pair-cols">' +
        '<div class="ls-pair-col"><b>' + pairT(p.aTitle) + '</b><p>' + pairT(p.a) + '</p></div>' +
        '<div class="ls-pair-col"><b>' + pairT(p.bTitle) + '</b><p>' + pairT(p.b) + '</p></div>' +
        '</div><p class="ls-pair-tip">' + pairT(p.tip) + '</p></div></details>';
    });
    h += '</section>';
    return h;
  }

  function learnLessonHTML(lesson) {
    var t = learnTrackById(lesson._trackId);
    var ans = learnState.answers;
    var answered = 0, correct = 0;
    lesson.quiz.forEach(function (q, i) { var a = ans[i]; if (a) { answered++; if (a.ok) correct++; } });
    var h = '';
    h += '<article class="ls-lesson">' +
      '<div class="ls-lesson-tag">' + t.badge + ' · ' + pairT(t.title) + '</div>' +
      '<h3 class="ls-lesson-title">' + pairT(lesson.title) + '</h3>' +
      '<p class="ls-lesson-hook">' + pairT(lesson.hook) + '</p>' +
      '<section class="ls-block analogy"><div class="ls-block-k">' + L('예를 들어', 'Example') + '</div><p>' + pairT(lesson.analogy) + '</p></section>' +
      '<section class="ls-block nums"><div class="ls-block-k">' + L('확인할 점', 'What to check') + '</div><ul>' + lesson.nums.map(function (n) { return '<li>' + pairT(n) + '</li>'; }).join('') + '</ul></section>' +
      '<section class="ls-block key"><div class="ls-block-k">' + L('핵심 1줄', 'One-line takeaway') + '</div><p>' + pairT(lesson.key) + '</p></section>' +
      '</article>';
    h += '<section class="ls-quiz"><div class="ls-sec-head"><strong>' + L('3분 퀴즈 2문항', '2-question quiz') + '</strong><small>' + L('틀려도 돼요 — 바로 해설이 나와요', 'Wrong is fine — explanations appear right away') + '</small></div>';
    lesson.quiz.forEach(function (q, qi) {
      var a = ans[qi];
      h += '<div class="ls-q" data-q="' + qi + '">';
      h += '<div class="ls-q-head"><span class="ls-q-num">Q' + (qi + 1) + '</span><span class="ls-q-type">' + (q.t === 'ox' ? 'O / X' : L('4지선다', 'Multiple choice')) + '</span></div>';
      h += '<p class="ls-q-text">' + pairT(q.q) + '</p>';
      if (q.t === 'ox') {
        h += '<div class="ls-opts ox">' +
          '<button type="button" class="ls-opt' + (a && a.pick === true ? (a.ok ? ' right' : ' wrong') : '') + '" data-ls="ans" data-q="' + qi + '" data-opt="1"' + (a ? ' disabled' : '') + '>O</button>' +
          '<button type="button" class="ls-opt' + (a && a.pick === false ? (a.ok ? ' right' : ' wrong') : '') + '" data-ls="ans" data-q="' + qi + '" data-opt="0"' + (a ? ' disabled' : '') + '>X</button>' +
          '</div>';
      } else {
        h += '<div class="ls-opts mc">' + q.o.map(function (o, oi) {
          var cls = '';
          if (a) { if (oi === q.a) cls = ' right'; else if (a.pick === oi) cls = ' wrong'; }
          return '<button type="button" class="ls-opt' + cls + '" data-ls="ans" data-q="' + qi + '" data-opt="' + oi + '"' + (a ? ' disabled' : '') + '>' + pairT(o) + '</button>';
        }).join('') + '</div>';
      }
      if (a) {
        var ansTxt = (q.t === 'ox') ? (q.a ? 'O' : 'X') : pairT(q.o[q.a]);
        h += '<div class="ls-explain ' + (a.ok ? 'ok' : 'bad') + '">' + (a.ok ? L('정답! ', 'Correct! ') : L('아쉬워요 — 정답은 ', 'Not quite — answer: ') + ansTxt + '. ') + pairT(q.ex) + '</div>';
      }
      h += '</div>';
    });
    h += '</section>';
    if (answered === lesson.quiz.length) {
      var all = learnAllLessons(), idx = -1;
      for (var k = 0; k < all.length; k++) if (all[k].id === lesson.id) idx = k;
      var nextLesson = (idx >= 0 && idx + 1 < all.length) ? all[idx + 1] : null;
      var doneN = learnDoneIds().length;
      h += '<section class="ls-result" id="learnResult">' +
        '<div class="ls-result-line">' + (correct === lesson.quiz.length ? L('2 / 2 정답! 오늘의 한 입 완료 ☕', '2 / 2 correct! Today’s bite done ☕') : L(correct + ' / 2 정답 · 오답은 저장됐어요', correct + ' / 2 correct · misses saved')) + '</div>' +
        '<p class="ls-result-sub">' + L('스트릭 ' + learnStreakValue() + '일 · 완료 ' + doneN + ' / 12 레슨', 'Streak ' + learnStreakValue() + ' · ' + doneN + ' / 12 lessons done') + '</p>' +
        '<div class="ls-result-k">' + L('관련 탭에서 이어 보기', 'Continue in the app') + '</div>' +
        '<button type="button" class="ls-link"' + learnGoAttrs(lesson.link) + '>' + pairT(lesson.link.label) + '</button>' +
        '<div class="ls-result-row">' +
          (nextLesson ? '<button type="button" class="ls-cta primary" data-ls="next" data-lesson="' + nextLesson.id + '">' + L('다음 레슨 →', 'Next lesson →') + '</button>' : '') +
          '<button type="button" class="ls-cta" data-ls="hub">' + L('레슨 목록', 'Lesson list') + '</button>' +
        '</div>' +
        '</section>';
    }
    return h;
  }

  function renderLearnSheet() {
    if (!learnState.open) return;
    var done = learnDoneIds(), all = learnAllLessons();
    var n = done.length, total = all.length;
    var st = $('learnSheetStreak'); if (st) st.textContent = learnStreakText(learnStreakValue());
    var fill = $('learnSheetFill'); if (fill) fill.style.width = (total ? (n / total * 100) : 0).toFixed(1) + '%';
    var lesson = learnState.lessonId ? learnFind(learnState.lessonId) : null;
    var ti = $('learnSheetTitle'); if (ti) ti.textContent = lesson ? pairT(lesson.title) : L('오늘의 3분 한 입', 'Today’s 3-minute bite');
    var back = $('learnBackBtn'); if (back) back.style.visibility = lesson ? 'visible' : 'hidden';
    var body = $('learnSheetBody');
    if (body) body.innerHTML = lesson ? learnLessonHTML(lesson) : learnHubHTML();
  }

  function openLearnSheet(lessonId) {
    var wasOpen = learnState.open;
    if (!wasOpen) {
      learnState.prevFocus = document.activeElement;
      learnState.open = true;
      $('learnSheet').hidden = false;
      document.body.classList.add('learn-open');
    }
    learnState.view = lessonId ? 'lesson' : 'hub';
    learnState.lessonId = lessonId || null;
    learnState.answers = {};
    renderLearnSheet();
    var body = $('learnSheetBody'); if (body) { try { body.scrollTop = 0; } catch (e) { /* noop */ } }
    if (!wasOpen) { try { $('learnCloseBtn').focus(); } catch (e) { /* noop */ } }
  }

  function closeLearnSheet() {
    if (!learnState.open) return;
    learnState.open = false;
    $('learnSheet').hidden = true;
    document.body.classList.remove('learn-open');
    if (learnState.prevFocus && document.body.contains(learnState.prevFocus)) { try { learnState.prevFocus.focus(); } catch (e) { /* noop */ } }
    learnState.prevFocus = null;
  }

  function recordLearnWrong(qid) {
    var arr = learnWrongList(), found = null;
    for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id === qid) found = arr[i];
    if (found) { found.n = (found.n || 1) + 1; found.ts = Date.now(); }
    else arr.push({ id: qid, n: 1, ts: Date.now() });
    learnLsSet(LEARN_LS.wrong, arr);
  }

  function completeLesson(lesson) {
    var done = learnDoneIds();
    if (done.indexOf(lesson.id) === -1) { done.push(lesson.id); learnLsSet(LEARN_LS.done, done); }
    var todayStr = kstTodayStr();
    var last = learnLsGet(LEARN_LS.last, '');
    var streak = learnLsGet(LEARN_LS.streak, 0); if (typeof streak !== 'number' || !isFinite(streak)) streak = 0;
    if (last !== todayStr) {
      streak = (last === learnDateMinus(todayStr, 1)) ? streak + 1 : 1;
      learnLsSet(LEARN_LS.streak, streak);
      learnLsSet(LEARN_LS.last, todayStr);
      learnLsSet('sp_learn_today_id', lesson.id);
    }
    renderLearnCard();
  }

  function answerLearnOption(qi, opt) {
    var lesson = learnState.lessonId ? learnFind(learnState.lessonId) : null;
    if (!lesson) return;
    if (learnState.answers[qi]) return;
    var q = lesson.quiz[qi];
    var pick = (q.t === 'ox') ? (opt === '1') : +opt;
    var ok = (pick === q.a);
    learnState.answers[qi] = { pick: pick, ok: ok };
    if (!ok) recordLearnWrong(lesson.id + ':q' + (qi + 1));
    var allAnswered = lesson.quiz.every(function (q2, i) { return !!learnState.answers[i]; });
    if (allAnswered) completeLesson(lesson);
    var body = $('learnSheetBody');
    var st = body ? body.scrollTop : 0;
    renderLearnSheet();
    if (body) { try { body.scrollTop = st; } catch (e) { /* noop */ } }
    if (allAnswered) {
      var res = $('learnResult');
      if (res) { try { res.scrollIntoView({ behavior: REDUCE_MOTION ? 'auto' : 'smooth', block: 'nearest' }); } catch (e) { /* noop */ } }
    }
  }

  /* ===================================================================== 스테이블패스 — 홈 · 결제·환전 비교 · 카드 · 알림
     ===================================================================== */

  /* ------------------------------------------------------------------
     Payment calculator and on-device plans
     ------------------------------------------------------------------ */
  const planner = createPlanner({
    state: () => state, L, read:currentQuote, fresh:(keys,s)=>{
      if (!allFresh(keys)) return false;
      const q=quotes[localPriceKey(s.coinSel)];
      return q?.kind!=='bid' || (s.mode==='cash'?s.amount-s.move:estimate(s,currentQuote)?.units)<=q.bidSize;
    },
    toast:showToast, legacyKey:LS_PREFIX + 'pref:alert',
    scroll:id=>switchTab('home',true,id)
  });

  function priceLabel(key) {
    return quotes[key]?.kind==='bid' ? L('최우선 매수호가 ', 'Best bid ') : L('최근 체결 ', 'Last trade ');
  }
  function results() {
    const key=localPriceKey(state.coinSel), time=quoteTime(key);
    const local = state.manualPrice!=null ? L('직접 입력','Manual') :
      time ? priceLabel(key)+fmtClock(time) : L('국내 시세','Local market');
    const abroad = quoteTime(state.coinSel);
    return calculator(state,L,currentQuote,statusFor,local,{
      card:cardById(state.product),status:cardStatusLabel,name:cardName,esc:escHtml,
      quote: time ? quotes[key] : null, fx:fxReference(), tokenTime:abroad ? fmtClock(abroad) : ''
    });
  }

  function renderHome() {
    $('homeHero').innerHTML=results().home;
    const coin=state.coinSel;
    const gap=kimchiInfo(coin).kimchi;
    el('.qk-cur',$('homeKimchiChip')).textContent=coin.toUpperCase();
    $('homeKimchiChipNum').textContent=gap==null?'—':fmtPctSigned(gap*100);
    $('homeKimchiChipSub').textContent=gap==null ? L('가격 비교 불가','No price data') : L('해외 가격 대비 국내 차이','Local vs offshore price');
    $('homeKimchiChipTl').hidden=true;
    planner.render();
    const feed=$('homeFeed');
    const open=feed.querySelector('details')?.open;
    feed.innerHTML='<details'+(open?' open':'')+'><summary>'+L('카드 약관과 제도 변경','Terms and policy updates')+
      '</summary><p class="sp-help">'+L('자료 기준 2026.12.26 · 변경 시점과 대상은 공식 안내에서 확인하세요.','As of Dec 26, 2026. Confirm dates and eligibility at the source.')+'</p>'+
      '<button class="sp-link" data-open-card="etherfi">'+L('ether.fi 보상 조건 확인','Check ether.fi rewards')+'</button>'+
      '<button class="sp-link" data-go="safety" data-scroll="regRadar">'+L('트래블룰과 미국 규제 일정','Travel Rule and US dates')+'</button></details>';
  }

  function renderCompare() {
    const ui=results();
    const input=$('amountInput');
    if(document.activeElement!==input) {input.value=state.amount ? fmtInput(state.amount,6) : '';input.setAttribute('aria-invalid',String(!state.amount))}
    $('spProfile').hidden=state.mode==='cash';
    $('profileTitle').textContent=L('내 잔액과 카드','My balance & cards');
    if(state.mode==='pay' && !document.activeElement.matches('#holdings')){
      $('profileBody').innerHTML=walletPanel(state,L,{cards:cardsList(),card:cardById(state.product),
        status:cardStatusLabel,esc:escHtml,name:cardName,pair:pairT,saved:!!prefGet('profile')});
    }
    $('spModes').innerHTML=ui.modes;
    $('spLabel').textContent=ui.amountLabel+' ('+ui.unit+')';
    $('spUnit').textContent=state.mode==='cash'?'#':state.exitCur==='USD'?'$':'₩';
    $('presetRow').innerHTML=ui.presets;
    $('exitCtl').innerHTML=ui.controls;
    if (!document.activeElement.matches('[data-fee]')) $('spSettings').innerHTML=ui.settings;
    $('exitAnswer').innerHTML=ui.answer;
    $('exitTransparency').innerHTML=ui.notes+
      (state.mode==='pay'?'<section class="card xcards-card"><h3>'+L('카드별 전환·환전 조건','Conversion and FX terms')+'</h3><p class="sp-help">'+
      L('공개 자료의 조건부 요율이에요. 내 카드에 적용되는 값만 직접 입력하세요.','Indicative terms. Enter your own applicable fees.')+'<br>'+fxReference()+'</p>'+
      cardsList().filter(c=>['etherfi','bitget','kast'].includes(c.id)).map(c=>'<button class="xcard-row sp-product" data-open-card="'+escHtml(c.id)+'"><span class="xcard-main"><strong>'+escHtml(cardName(c))+'</strong><small>'+escHtml(pairT(c.fxFee))+'</small></span><span>›</span></button>').join('')+'</section>':'');
  }

  function renderTiming() {
    var kc = kimchiInfo('usdc'), ku = kimchiInfo('usdt');
    var R0 = currentQuote('fx'), T = state.threshold;
    var direct = allFresh(['fx', 'usdc', 'upbitUsdc']) && kc.kimchi !== null;
    var verdict = L('시세를 모두 확인하면 가격 차이를 보여드려요.', 'The price gap needs all three quotes.');
    var sub = L('저장된 값은 참고용이에요. 목표 알림에 쓰지 않아요.', 'Saved prices are for reference only and never trigger alerts.');
    var tone = 'good';
    if (direct) {
      var pct = kc.kimchi * 100;
      verdict = pct === 0 ? L('USDC 국내외 가격이 같아요', 'USDC prices match') :
        L('국내 USDC 가격이 해외보다 ' + Math.abs(pct).toFixed(2) + '% ' + (pct > 0 ? '높아요' : '낮아요'),
          'USDC in Korea is ' + Math.abs(pct).toFixed(2) + '% ' + (pct > 0 ? 'higher' : 'lower'));
      sub = L('매매·이전 수수료를 빼기 전이에요. 실제 체결가는 달라질 수 있어요.', 'Before trading and transfer fees. Execution prices can differ.');
    } else if (kc.kimchi !== null) {
      verdict = L('USDC는 저장된 값으로 계산했어요', 'USDC uses stored data');
    }
    function tile(token, info) {
      var pct = info.kimchi === null ? null : info.kimchi * 100;
      var key = localPriceKey(token), status = statusFor(['fx', token, key]);
      var color = status === 'live' ? ' tone-' + kimchiTone(pct) : '';
      return '<div class="tile" data-tile="' + token + '">' +
        '<div class="tile-k">' + token.toUpperCase() + ' ' + L('국내 가격 차이', 'domestic gap') + '</div>' +
        '<div class="tile-v' + color + '">' + (pct === null ? '—' : fmtPctSigned(pct)) + '</div>' +
        '<div class="tile-s">' + L('국내 ', 'KR ') + (info.u === null ? '—' : fmtKrwShort(info.u)) +
        '<br>' + L('해외 환산 ', 'Global ') + (info.fairGlobalKrw === null ? '—' : fmtKrwShort(info.fairGlobalKrw)) +
        '<br>' + (status === 'live' ? priceLabel(key) + fmtKst(quoteTime(key)) + ' KST' : badgeHTML(status)) + '</div></div>';
    }
    $('timingHero').innerHTML = '<div class="timing-hero">' +
      '<div class="hero-top"><span class="hero-date">' + L('미국 달러 기준환율', 'USD reference rate') + '</span>' + badgeHTML(data.fx.status) + '</div>' +
      '<div class="rate-num" id="timingRate">' + (R0 === null ? '—' : fmtRateKrw(R0)) + '</div>' +
      '<div class="rate-sub">' + fxReference() + '</div>' +
      '<div class="tiles">' + tile('usdc', kc) + tile('usdt', ku) + '</div>' +
      '<div class="verdict-bar ' + tone + '" id="timingVerdict">' + verdict + '<small>' + sub + '</small></div></div>';
    var thr = $('thrRange');
    if (thr && Math.abs(parseFloat(thr.value) - T) > 1e-9) thr.value = T;
    $('thrVal').textContent = fmtPctSigned(T);
    $('thrLegend').innerHTML =
      '<div class="row"><span class="sw" style="background:#3182F6"></span>' + L('기준선은 비교를 위해 직접 정할 수 있어요.', 'Set your own reference line for comparison.') + '</div>' +
      '<div class="row"><span class="sw" style="background:#03B26C"></span>' + L('0% 미만이면 국내 가격이 더 낮아요.', 'Below zero, the Korean price is lower.') + '</div>';
    $('pegCards').innerHTML = pegCard('usdc', kc) + pegCard('usdt', ku);
    renderTarget();
    renderChart();
    renderTimingMethod();
  }

  function renderTimingMethod() {
    var kc = kimchiInfo('usdc');
    var example = kc.kimchi === null ? '' : '<p>USDC · ' + fmtKrwShort(kc.u) + ' ÷ (' + fmtUsdCents(kc.p) +
      ' × ' + fmtNum(data.fx.krwPerUsd, 2) + ') − 1 ≈ ' + fmtPctSigned(kc.kimchi * 100) + '</p>';
    $('timingMethod').innerHTML =
      '<p><b>' + L('국내 가격 차이', 'Domestic gap') + '</b> = <code>' +
      L('업비트 참고 시세 ÷ (Kraken 달러 가격 × 달러 기준환율) − 1', 'Upbit price ÷ (Kraken USD price × USD/KRW) − 1') + '</code></p>' + example +
      '<p>' + L('기준환율은 일 단위로 발표해요. 두 거래소의 가격과 환율은 기준 시각이 달라요. 카드사의 적용 환율과 실제 수수료는 따로 확인하세요.',
        'The reference rate is published daily. The two exchange prices and FX rate have different timestamps. Check your card rate and fees separately.') + '</p>' +
      '<p>' + L('최우선 매수호가는 2분, 네트워크 단가는 10분, 거래소 시세는 30분, 환율은 원칙적으로 72시간까지 써요. ECB 휴장 시 직전 기준환율은 다음 영업일 17시(UTC) 전까지 참고용으로 보여드려요. API 연결이 끊기면 최대 2시간 이내의 수집 시세도 참고값으로 표시해요.',
        'Best bids expire after 2 minutes, network quotes after 10 minutes, market quotes after 30 minutes, and reference FX normally after 72 hours. During ECB closures we may show the previous reference until 17:00 UTC on the next working day. When a market API fails, snapshots up to two hours old can appear for reference.') + '</p>';
  }

  function renderRegRadar() {
    var box = $('regRadar');
    if (!box) return;
    var c = bench.compliance;
    function effective(date) {
      return L(daysUntil(date) > 0 ? '시행 예정 ' : '시행 ', 'Effective ') + date;
    }
    var rows = [
      { title: L('외국환거래법', 'Korean FX law'), tag: effective('2026-12-03'), cls: 'now',
        text: L('국경 간 가상자산이전업무를 하는 사업자에게 별도 등록 요건이 생겼어요. 해외로 보낼 때는 취급 기관과 거래 목적에 따른 절차를 확인하세요.',
          'Providers of regulated cross-border crypto transfers must register separately. Check the provider and requirements for your payment purpose.'),
        links: [['https://www.law.go.kr/법령/외국환거래법/제8조의2', L('제8조의2', 'Article 8-2')]] },
      { title: L('특금법 트래블룰', 'Korean Travel Rule'), tag: effective(c.travelRuleExpandDate),
        cls: daysUntil(c.travelRuleExpandDate) > 0 ? 'soon' : 'now',
        text: L('개정 기준은 국내 신고 사업자 사이의 100만 원 미만 이전에도 송수신인 정보 제공을 요구해요. 해외 사업자와 개인 지갑은 별도 기준이 있어요.',
          'For transfers between registered Korean providers, information sharing expands from ₩1 million or more to all amounts. Overseas providers and personal wallets have separate checks.'),
        links: [['https://www.fsc.go.kr/no010101/87499', L('금융위 설명', 'FSC notice')],
          ['https://www.law.go.kr/LSW/lsInfoP.do?chrClsCd=010202&amp;lsiSeq=288765&amp;urlMode=lsInfoP', L('시행령 부칙', 'Decree')]] },
      { title: L('미국 GENIUS Act', 'US GENIUS Act'), tag: effective(c.geniusDate),
        cls: daysUntil(c.geniusDate) > 0 ? 'soon' : 'now',
        text: L('미국 지급형 스테이블코인 발행사의 준비자산과 상환 절차 등을 규율해요. 국내 카드 발급이나 원금 보장을 뜻하지 않아요.',
          'US rules set reserve and redemption requirements for payment stablecoin issuers. They do not guarantee principal or access to a card in Korea.'),
        links: [['https://www.govinfo.gov/content/pkg/PLAW-119publ27/html/PLAW-119publ27.htm', L('법률 원문', 'Statute')],
          ['https://www.govinfo.gov/content/pkg/FR-2026-10-23/html/2026-21706.htm', L('미국 통화감독청 최종 규칙', 'OCC final rule')]] },
      { title: L('국내 디지털자산 입법', 'Korean digital asset bills'), tag: L('논의 중', 'Pending'), cls: 'pending',
        text: L('디지털자산기본법안 등 관련 법안을 논의 중이에요. 원화 스테이블코인 발행 요건이나 시행 시기는 확정되지 않았어요.',
          'Proposals include a digital asset framework. Rules and dates for issuing KRW stablecoins are not final.'),
        links: [['https://www.korea.kr/briefing/pressReleaseView.do?newsId=156790569', L('금융위 제정안', 'FSC proposal')],
          ['https://www.korea.kr/briefing/pressReleaseView.do?newsId=156795192', L('금융정보분석원 발표', 'KoFIU update')]] }
    ];
    box.innerHTML = rows.map(function (r) {
      var sources = r.links.map(function (link) {
        return '<a href="' + link[0] + '" target="_blank" rel="noopener noreferrer">' + link[1] + ' ↗</a>';
      }).join(' · ');
      return '<div class="radar-row"><div class="radar-top"><strong>' + r.title + '</strong><span class="radar-dday ' + r.cls + '">' + r.tag + '</span></div>' +
        '<p class="radar-concl">' + r.text + '<br>' + sources + '</p></div>';
    }).join('');
  }
  function renderSafetyBanner() {
    var n = state.checks.filter(Boolean).length, total = 5;
    var ready = n === total;
    var prog = $('safetyBannerProg');
    if (prog) prog.textContent = n + ' / ' + total;
    var note = $('safetyBannerNote');
    if (note) note.textContent = ready
      ? L('직접 확인한 항목 5개 · 사업자 심사와는 별개예요.', 'You reviewed all five items. Provider checks are separate.')
      : L('남은 항목 ' + (total - n) + '개', (total - n) + (n === 4 ? ' item left' : ' items left'));
  }

  /* ------------------------------------------------------------------
     카드 탭 — 15종 · 6단계 상태 배지
     ------------------------------------------------------------------ */
  var CARD_STATUS = {
    verified: { ko: '지원 근거', en: 'Evidence' },
    conditional: { ko: '조건부', en: 'Conditional' },
    restricted: { ko: '제한', en: 'Restricted' },
    conflict: { ko: '출처 상충', en: 'Sources conflict' },
    waitlist: { ko: '대기자', en: 'Waitlist' },
    ended: { ko: '종료', en: 'Ended' }
  };
  function cardStatusLabel(code) {
    var m = CARD_STATUS[code];
    return m ? L(m.ko, m.en) : code;
  }
  function cardName(c) { return (state && state.lang === 'en' && c.nameEn) ? c.nameEn : c.name; }
  function cardFilterMatch(c, f) {
    if (!f || f === 'all') return true;
    return c.status === f;
  }
  function cardCustodyLabel(code) {
    if (code === 'noncustodial') return L('비수탁', 'Non-custodial');
    if (code === 'unknown') return L('수탁 여부 미확인', 'Custody unverified');
    return L('수탁', 'Custodial');
  }
  function renderCards() {
    var list = cardsList();
    if (!list.length) return;
    var f = state.cardFilter || 'all';
    els('#cardFilters .chip').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-cfilter') === f); });
    var shown = list.filter(function (c) { return cardFilterMatch(c, f); });
    var cnt = $('cardCount');
    if (cnt) cnt.textContent = L(shown.length + ' / ' + list.length + '개 카드 · 확인일 2026-12-26', shown.length + ' of ' + list.length + ' cards · checked 2026-12-26');
    var empty = $('cardEmpty');
    if (empty) empty.hidden = shown.length !== 0;
    $('cardList').innerHTML = shown.map(function (c) {
      var dom = urlLabel(c.officialUrl);
      var st = c.status || 'restricted';
      var krBadge = c.badgeKr ? '<span class="cc-badge kr">' + badgePair(c.badgeKr) + '</span>' : '';
      var osBadge = c.badgeOs ? '<span class="cc-badge os">' + badgePair(c.badgeOs) + '</span>' : '';
      return '<article class="cc-card cc-st-' + st + '" data-card="' + escHtml(c.id) + '">' +
        '<button type="button" class="cc-tap" data-card="' + escHtml(c.id) + '">' +
          '<div class="cc-top"><span class="cc-status ' + st + '"><i aria-hidden="true"></i>' + cardStatusLabel(st) + '</span>' +
          '<span class="cc-meta">' + escHtml(c.network) + ' · ' + cardCustodyLabel(c.custody) + ' · ' + L('확인 ', 'Checked ') + escHtml(c.checkedAt || '2026-12-26') + '</span></div>' +
          '<strong class="cc-name">' + escHtml(cardName(c)) + '</strong>' +
          (c.issuerShort ? '<div class="cc-issuer">' + badgePair(c.issuerShort) + '</div>' : '') +
          (c.statusLine ? '<div class="cc-statusline">' + badgePair(c.statusLine) + '</div>' : '') +
          (c.headline ? '<div class="cc-benefit"><span class="cc-benefit-label">' + L('핵심', 'Key') + '</span><p>' + badgePair(c.headline) + '</p></div>' : '') +
          '<div class="cc-badges">' + krBadge + osBadge + '</div>' +
        '</button>' +
        '<div class="cc-actions">' +
          '<button type="button" class="cc-more" data-card="' + escHtml(c.id) + '">' + L('자세히 보기', 'Details') + ' <span aria-hidden="true">›</span></button>' +
          '<a class="cc-official" href="' + escHtml(c.officialUrl) + '" target="_blank" rel="noopener noreferrer"><span class="cc-official-text">' + escHtml(dom) + '</span> <span aria-hidden="true">↗</span></a>' +
        '</div>' +
      '</article>';
    }).join('');
  }
  function renderCardSheet() {
    var c = cardById(state.cardOpen);
    if (!c) return;
    var st = c.status || 'restricted';
    $('cardSheetKicker').innerHTML = '<span class="cc-status ' + st + '"><i aria-hidden="true"></i>' + cardStatusLabel(st) + '</span>' +
      '<span class="sheet-kicker-net">' + escHtml(c.network) + ' · ' + cardCustodyLabel(c.custody) + ' · ' + L('확인일 ', 'checked ') + escHtml(c.checkedAt || '2026-12-26') + '</span>';
    $('cardSheetTitle').textContent = cardName(c);
    var apple = c.applePay ? '✓' : '—';
    var google = c.googlePay ? '✓' : '—';
    var h = '';
    h += '<section class="sheet-block korea-block st-' + st + '">' +
      '<div class="sheet-label">' + L('한국 거주자 발급 상태', 'Korea eligibility status') + '</div>' +
      '<div class="sheet-korea-line"><b>' + cardStatusLabel(st) + '</b><span>' + L('확인일 ', 'Checked ') + escHtml(c.checkedAt || (cardsData && cardsData.meta && cardsData.meta.checkedAt) || '') + '</span></div>' +
      (c.statusLine ? '<p class="sheet-strongline">' + escHtml(pairT(c.statusLine)) + '</p>' : '') +
      '<p class="sheet-evidence">' + escHtml(pairT(c.koreaEvidence)) + '</p>' +
      (c.koreaSource ? '<a class="sheet-srclink" href="' + escHtml(c.koreaSource) + '" target="_blank" rel="noopener noreferrer">' + L('공식 근거 문서 보기 ↗', 'View official evidence ↗') + '</a>' : '') +
    '</section>';
    if (c.termsUrl) h+='<a class="sp-link" href="'+escHtml(c.termsUrl)+'" target="_blank" rel="noopener noreferrer">'+L('공식 요율과 보상 조건 ↗','Official terms ↗')+'</a>';
    if (c.feeUrl) h+='<a class="sp-link" style="margin-left:14px" href="'+escHtml(c.feeUrl)+'" target="_blank" rel="noopener noreferrer">'+L('수수료 보기 ↗','View fees ↗')+'</a>';
    if (c.winCondition) {
      h += '<section class="sheet-block sheet-win"><div class="sheet-label">' + L('확인할 조건', 'Conditions to check') + '</div><p class="sheet-benefit-text">' + badgePair(c.winCondition) + '</p></section>';
    }
    h += '<section class="sheet-block sheet-benefit-box" id="sheetBenefits">' +
      '<div class="sheet-label">' + L('혜택 조건 · 적용 여부 미확인', 'Conditional rewards · eligibility unconfirmed') + '</div>' +
      '<p class="sheet-benefit-text" id="sheetBenefitsText">' + badgePair(c.benefitsSummary) + '</p>' +
    '</section>';
    if (Array.isArray(c.cbBands) && c.cbBands.length) {
      h += '<section class="sheet-block" id="sheetCbBands"><div class="sheet-label">' + L('캐시백 밴드 · 조건', 'Cashback bands · conditions') + '</div>' +
        '<div class="sheet-table-scroll"><table class="sheet-table cb-table"><tbody>' +
        c.cbBands.map(function (b) { return '<tr><th scope="row">' + escHtml(pairT(b.k)) + '</th><td>' + escHtml(pairT(b.v)) + '</td></tr>'; }).join('') +
        '</tbody></table></div>' +
        (c.changeNote ? '<p class="sheet-change-note"><b>' + L('변경 예고 · ', 'Change · ') + '</b>' + escHtml(pairT(c.changeNote)) + '</p>' : '') +
        '</section>';
    }
    h += '<section class="sheet-block sheet-issuer" id="sheetIssuer">' +
      '<div class="sheet-label">' + L('발급사 / 운영사 / 관할', 'Issuer / operator / jurisdiction') + '</div>' +
      '<dl class="sheet-kv">' +
        '<div class="sheet-kv-row"><dt>' + L('발급사', 'Issuer') + '</dt><dd id="sheetIssuerText">' + badgePair(c.issuer) + '</dd></div>' +
        '<div class="sheet-kv-row"><dt>' + L('운영 · 관할', 'Operator · jurisdiction') + '</dt><dd id="sheetOperatorText">' + badgePair(c.operator) + '</dd></div>' +
      '</dl>' +
      '<a class="sheet-srclink" id="cardIssuerSource" href="' + escHtml(c.issuerSource) + '" target="_blank" rel="noopener noreferrer">' + L('발급사 근거 약관 보기 ↗', 'Issuer source document ↗') + '</a>' +
      (c.issuerSourceLabel ? '<p class="sheet-src-label">' + badgePair(c.issuerSourceLabel) + '</p>' : '') +
    '</section>';
    h += '<section class="sheet-block sheet-how kr" id="sheetDomestic">' +
      '<h3 class="sheet-how-title">' + L('국내 결제 조건', 'Domestic spending conditions') + '</h3>' +
      pairList(c.domesticHow) +
    '</section>';
    h += '<section class="sheet-block sheet-how os" id="sheetOverseas">' +
      '<h3 class="sheet-how-title">✈️ ' + L('해외 결제 조건', 'International spending conditions') + '</h3>' +
      pairList(c.overseasHow) +
    '</section>';
    h += '<section class="sheet-block"><div class="sheet-label">' + L('수수료 · 네트워크 · 지갑', 'Fees · networks · wallets') + '</div>' +
      '<div class="sheet-table-scroll"><table class="sheet-table"><tbody>' +
      specRow(L('연회비', 'Annual fee'), escHtml(pairT(c.annual))) +
      specRow(L('카드 발급비', 'Card issuance'), escHtml(pairT(c.issueFee))) +
      specRow(L('결제 · 전환 수수료', 'Spend / conversion'), escHtml(pairT(c.spendFee))) +
      specRow(L('해외결제 FX', 'FX fee'), escHtml(pairT(c.fxFee))) +
      specRow(L('캐시백', 'Cashback'), escHtml(pairT(c.cashback))) +
      specRow(L('지원 코인', 'Supported coins'), escHtml(pairT(c.coins))) +
      specRow(L('지원 네트워크(체인)', 'Networks (chains)'), escHtml(pairT(c.chains))) +
      specRow(L('카드 네트워크', 'Card network'), escHtml(c.network) + (c.networkNote ? '<br><span class="sheet-sub">' + escHtml(pairT(c.networkNote)) + '</span>' : '')) +
      specRow(L('수탁 여부', 'Custody'), c.custody === 'noncustodial'
        ? L('비수탁 — 자산이 내 Vault·지갑에 있음', 'Non-custodial — assets stay in your Vault/wallet')
        : (c.custody === 'unknown' ? L('미확인 — 공개 문서에서 확인되지 않음', 'Unverified — not confirmed in public docs')
          : L('수탁 — 앱에 충전한 잔액을 사업자가 보관', 'Custodial — the provider holds the topped-up balance'))) +
      specRow('Apple Pay / Google Pay', 'Apple Pay ' + apple + ' · Google Pay ' + google + (c.mobileNote ? '<br><span class="sheet-sub">' + escHtml(pairT(c.mobileNote)) + '</span>' : '')) +
      '</tbody></table></div></section>';
    h += '<section class="sheet-block"><div class="sheet-label">' + L('주의사항', 'Cautions') + '</div>' + pairList(c.cautions) + '</section>';
    h += '<section class="sheet-block reg-callout"><div class="sheet-label">' + L('규제 · 유의사항 (충전 전 꼭 읽어 주세요)', 'Regulatory notes (read before funding)') + '</div>' +
      '<ul class="sheet-list">' +
      '<li>' + L('국내 신고 여부나 본인의 발급 가능 여부는 이 화면에서 확인할 수 없어요. 충전 전 환불 조건과 분쟁 접수처를 확인하세요.', 'Confirm registration, eligibility, refunds and the dispute channel before funding.') + '</li>' +
      '<li>' + L('국경 간 이전업자의 등록과 개인의 신고 의무는 다릅니다. 안전 탭에서 법령과 적용 범위를 확인하세요.', 'Provider registration and individual reporting are separate. See Safety for the scope of each rule.') + '</li>' +
      '</ul></section>';
    $('cardSheetBody').innerHTML = h;
    $('cardSheetFoot').innerHTML = '<div class="sheet-url-row"><span class="sheet-url-label">' + L('공식 주소', 'Official URL') + '</span>' +
        '<a class="sheet-url-text" id="cardOfficialUrl" href="' + escHtml(c.officialUrl) + '" target="_blank" rel="noopener noreferrer">' + escHtml(c.officialUrl) + '</a></div>' +
      '<button type="button" class="btn-primary sheet-cta" id="useTerms">'+L('이 조건으로 계산','Calculate with these terms')+'</button>' +
      '<a class="sp-link" id="cardOfficialLink" href="' + escHtml(c.officialUrl) + '" target="_blank" rel="noopener noreferrer">' + L('공식 사이트에서 확인 ↗', 'Official site ↗') + '</a>' +
      '<p class="sheet-cta-note">' + L('외부 공식 페이지로 이동합니다. 스테이블패스는 발급·중개·대행하지 않으며 레퍼럴 수수료를 받지 않아요.', 'Opens an external official page. StablePass does not issue, broker or earn referral fees.') + '</p>';
  }


  /* ------------------------------------------------------------------
     14. Footer: data sources status, links
     ------------------------------------------------------------------ */
  var SOURCES = [
    ['업비트 · 거래 수수료 산정 방식', 'Upbit · trading fee calculation', 'https://support.upbit.com/hc/ko/articles/900006143046'],
    ['업비트 · 원화와 코인 출금 수수료', 'Upbit · withdrawal fees', 'https://support.upbit.com/hc/ko/articles/900006050706'],
    ['ExchangeRate-API · USD/KRW', 'ExchangeRate-API · USD/KRW', 'https://open.er-api.com/v6/latest/USD'],
    ['유럽중앙은행 · 휴장일','ECB · TARGET closing days','https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html'],
    ['Frankfurter · 유럽중앙은행 기준환율', 'Frankfurter · ECB reference rate', 'https://api.frankfurter.dev/v2/providers/ecb/rate/usd/krw'],
    ['업비트 · 호가 조회','Upbit order book','https://docs.upbit.com/kr/reference/list-orderbooks'],
    ['Upbit ticker — KRW-USDT, KRW-USDC', 'Upbit ticker — KRW-USDT, KRW-USDC', 'https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC'],
    ['Kraken Ticker — USDCUSD · USDTUSD · ETHUSD · SOLUSD (1차 가격 소스)', 'Kraken Ticker — USDCUSD · USDTUSD · ETHUSD · SOLUSD (primary price source)', 'https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD'],
    ['PublicNode RPC — Base / Arbitrum / Ethereum / Solana', 'PublicNode RPC — Base / Arbitrum / Ethereum / Solana', 'https://www.publicnode.com/'],
    ['ether.fi Help Center — Cashback rates · Supported countries (2026-12-09 · 2026-11-25)', 'ether.fi Help Center — Cashback rates · Supported countries (2026-12-09 · 2026-11-25)', 'https://help.ether.fi/en/articles/758780-in-which-countries-is-the-ether-fi-card-available'],
    ['KAST — Cards · Cardholder Agreement (kast.xyz)', 'KAST — Cards · Cardholder Agreement (kast.xyz)', 'https://www.kast.xyz/en/cards'],
    ['Bitget Wallet Card — 공식 페이지·도움말 #867 Assetback', 'Bitget Wallet Card — official page & Help #867 Assetback', 'https://web3.bitget.com/card'],
    ['COCA Help Center — How do I order a COCA card? (2026-11-27 · 한국 포함)', 'COCA Help Center — How do I order a COCA card? (2026-11-27 · includes Korea)', 'https://help.coca.xyz/support/solutions/articles/205000042704-how-do-i-order-a-coca-card-'],
    ['Tria Help Center — KYC · Supported countries (2026-11-18)', 'Tria Help Center — KYC · Supported countries (2026-11-18)', 'https://help.tria.so/en/articles/14034407-kyc-know-your-customer'],
    ['Solid Help Center — Where the Solid Card is available (2026-11-20) · 티어 비교', 'Solid Help Center — Where the Solid Card is available (2026-11-20) · tier compare', 'https://support.solid.xyz/articles/where-the-solid-card-is-available'],
    ['RedotPay 도움말 — Card issuance restrictions · 서울경제 보도 (2026-09-15)', 'RedotPay Help — Card issuance restrictions · Seoul Economic Daily (2026-09-15)', 'https://helpcenter.redotpay.com/en/articles/14254838-card-issuance-restrictions'],
    ['Bybit Card — 국가별 발급 가능 여부 (2026)', 'Bybit Card — country availability (2026)', 'https://www.bybit.com/en/wiki/article/bybit-card-countries-availability-2026/'],
    ['MetaMask Card · Coinbase Card — 공식 페이지', 'MetaMask Card · Coinbase Card — official pages', 'https://metamask.io/card'],
    ['Gnosis Pay — Eligible countries · 소비자 카드 종료 (2026-12-20)', 'Gnosis Pay — Eligible countries · consumer card ended (2026-12-20)', 'https://help.gnosispay.com/articles/1662387556-eligible-countries-for-gnosis-pay'],
    ['Plasma — fees terms (2026-12-26) · Ready (구 Argent) 공식 사이트', 'Plasma — fee terms (2026-12-26) · Ready (ex-Argent) official site', 'https://plasma.org/legal/fees'],
    ['OKX Card — 미국 공식 페이지·캐시백 FAQ (2026-10-28)', 'OKX Card — US official page & cashback FAQ (2026-10-28)', 'https://www.okx.com/en-us/card'],
    ['MoonPay Cards — 발표문 (2026-12-21)', 'MoonPay Cards — announcement (2026-12-21)', 'https://www.moonpay.com/newsroom/moonpay-cards-stablecoin-card'],
    ['미국 GENIUS Act 원문', 'US GENIUS Act', 'https://www.govinfo.gov/content/pkg/PLAW-119publ27/html/PLAW-119publ27.htm'],
    ['금융위원회 · 가상자산 이전 시 확인 의무', 'FSC · Virtual asset transfers', 'https://www.fsc.go.kr/no010101/87499'],
    ['국가법령정보센터 · 외국환거래법', 'Foreign Exchange Transactions Act', 'https://www.law.go.kr/법령/외국환거래법'],
    ['국회 의안정보시스템', 'National Assembly bill tracker', 'https://likms.assembly.go.kr/']
  ];
  function renderSources() {
    $('sourceLinks').innerHTML = SOURCES.map(function (s) {
      var label = state.lang === 'en' ? s[1] : s[0];
      return '<li><a href="' + s[2] + '" target="_blank" rel="noopener noreferrer">' + label + '</a></li>';
    }).join('');
  }

  function fxSrcLabel(fx) {
    if (fx.source === '수집 기록') return L('수집 기록', 'Snapshot');
    return fx.source || L('미확인', 'Unavailable');
  }
  function fxReference() {
    if (currentQuote('fx') === null) return L('환율을 확인할 수 없어요', 'Rate unavailable');
    var fx = data.fx;
    if (fx.source === 'ExchangeRate-API') return fxSrcLabel(fx) + ' · ' + L('공시 ', 'published ') + fmtClock(fx.asOf);
    return fxSrcLabel(fx) + (referenceOnly(quotes.fx)?L(' · 휴장 참고값',' · closure reference'):'') + ' · ' + L('기준일 ', 'reference date ') + new Date(fx.asOf).toISOString().slice(0, 10);
  }

  function renderFooterStatus() {
    function row(id, title, keys, meta) {
      return '<div class="src-row"><div class="src-top"><strong>' + title + '</strong><span id="' + id + '">' +
        badgeHTML(statusFor(keys)) + '</span></div><div class="src-meta">' + meta.join('<br>') + '</div></div>';
    }
    function line(name, key, format) {
      var value = currentQuote(key);
      if (value === null) return name + ' · ' + L('미확인', 'Unavailable');
      var status = statusFor([key]);
      var marker = status === 'live' ? '' : ' ' + badgeHTML(status);
      return name + ' ' + format(value) + ' · ' + fmtClock(quoteTime(key)) + marker;
    }
    function gwei(n) { return fmtNum(n, 4) + ' Gwei'; }
    var html = row('srcFxBadge', L('달러 기준환율', 'USD reference rate'), ['fx'], [
      (currentQuote('fx') === null ? '' : fmtRateKrw(data.fx.krwPerUsd) + ' · ') + fxReference()
    ]);
    html += row('srcPriceBadge', L('Kraken · 조회 시각', 'Kraken · query time'), ['usdc','usdt','eth','sol'],
      ['usdc','usdt','eth','sol'].map(function (key) { return line(key.toUpperCase(), key, fmtUsdCents); }));
    html += row('srcUpbitBadge', L('업비트 · 국내 시세', 'Upbit · local price'), ['upbitUsdc','upbitUsdt'], [
      line('USDC '+priceLabel('upbitUsdc'), 'upbitUsdc', fmtKrwShort), line('USDT '+priceLabel('upbitUsdt'), 'upbitUsdt', fmtKrwShort)
    ]);
    html += row('srcGasBadge', L('PublicNode · 조회 시각', 'PublicNode · query time'), ['baseGas','arbGas','ethGas','solPriority'], [
      line('Base', 'baseGas', gwei), line('Arbitrum', 'arbGas', gwei), line('Ethereum', 'ethGas', gwei),
      line('Solana (USDC)', 'solPriority', function (n) { return fmtNum(n, 1) + ' µlamports/CU'; }),
      L('네트워크 단가예요. 실제 출금 수수료는 거래소에서 확인하세요.', 'Network unit prices. Check the exchange for withdrawal fees.')
    ]);
    $('srcCard').innerHTML = html;
  }

  /* ------------------------------------------------------------------
     15. Master render
     ------------------------------------------------------------------ */
  function renderAll() {
    if (!bench || !state || !data) return;
    renderHome();
    renderTiming();
    renderCheck();
    renderRegRadar();
    renderCheckHistory();
    renderCompare();
    renderCards();
    renderLearnCard();
    if (learnState.open) {
      var lb = $('learnSheetBody'); var lst = lb ? lb.scrollTop : 0;
      renderLearnSheet();
      if (lb) { try { lb.scrollTop = lst; } catch (e) { /* noop */ } }
    }
    if (state.cardOpen) renderCardSheet();
    renderFooterStatus();
  }

  function syncAllInputs() {
    $('amountInput').value = fmtInput(state.amount, 2);
    $('checkAmtInput').value = fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2);
    clearAddress();
    $('targetRange').value = state.kimchiTarget;
    $('thrRange').value = state.threshold;
  }

  function showToast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); t.textContent = ''; }, 2200);
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    try {
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      return document.execCommand('copy');
    } catch (e) { return false; }
    finally { ta.remove(); }
  }

  async function copySummary() {
    var text = buildSummary();
    var entry = { t: Date.now(), coin: state.coin, network: state.network, checks: state.checks.filter(Boolean).length };
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      if (!fallbackCopy(text)) {
        showToast(L('복사할 수 없어요. 브라우저 권한을 확인하세요.', 'Copy failed. Check browser permissions.'));
        return;
      }
    }
    saveCheckHistory(entry);
    showToast(L('코인과 네트워크, 확인 항목을 복사했어요', 'Copied the asset, network and checklist'));
  }

  /* ------------------------------------------------------------------
     16. Events
     ------------------------------------------------------------------ */
  function bindEvents() {
    /* tabs */
    els('.tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.getAttribute('data-tab')); });
    });
    $('brandLink').addEventListener('click', function (ev) { ev.preventDefault(); switchTab('home'); });

    /* header */
    $('refreshBtn').addEventListener('click', function () {
      if (loading) return;
      var ico = el('svg', this);
      if (ico) { ico.classList.add('spin'); setTimeout(function () { ico.classList.remove('spin'); }, 500); }
      refreshAll();
    });
    $('langKo').addEventListener('click', function () { setLang('ko'); });
    $('langEn').addEventListener('click', function () { setLang('en'); });

    function recalc() {scheduleURL();renderHome();renderCompare()}
    const amounts = {};
    function amountKey() {return state.mode==='cash'?state.coinSel:state.exitCur}
    $('profileBody').addEventListener('input',ev=>{
      if(ev.target.id!=='holdings')return;
      state.balance=ev.target.validity.valid && ev.target.value!==''?ev.target.valueAsNumber:null;
      recalc();
    });
    $('profileBody').addEventListener('change',ev=>{
      const el=ev.target;
      if(el.id==='funding')switchRoute(state,'location',el.value);
      else if(el.id==='myProduct')useProduct(state,el.value);
      else if(el.dataset.have)state[el.dataset.have]=el.checked;
      else return;
      if(document.activeElement.matches('#holdings,[data-fee]'))document.activeElement.blur();
      if(state.move==null||state.product)$('spFees').open=true;
      recalc();
    });
    $('cardSheetFoot').addEventListener('click',ev=>{
      if(!ev.target.closest('#useTerms'))return;
      const id=state.cardOpen;
      closeCardSheet();
      if(state.mode==='cash'){
        amounts[amountKey()]=state.amount;
        switchRoute(state,'mode','pay');
        state.amount=amounts[amountKey()]??(amountKey()==='KRW'?100000:100);
        state.manualPrice=null;
      }
      useProduct(state,id);
      recalc();
      $('spProfile').open=true;
      $('spFees').open=true;
      setCompareSeg('cost',false);
      switchTab('compare',true,'amountCard');
    });
    $('main').addEventListener('click', function(ev) {
      if(ev.target.closest('[data-guide]')) {
        applyGuide(state);$('spFees').open=true;recalc();return;
      }
      if(ev.target.closest('[data-remember]')) {
        if(!$('holdings').reportValidity())return;
        const value=snapshot(state);
        prefSet('profile',value);
        showToast(JSON.stringify(prefGet('profile'))===JSON.stringify(value)?
          L('이 기기에 내 조건을 저장했어요.','Saved on this device.'):L('저장할 수 없어요.','Storage unavailable.'));
        recalc();return;
      }
      if(ev.target.closest('[data-forget]')){
        try {localStorage.removeItem(LS_PREFIX+'pref:profile');showToast(L('저장한 조건을 삭제했어요. 현재 입력과 일정은 유지해요.','Saved terms removed. Current inputs and schedules remain.'))}
        catch {showToast(L('삭제할 수 없어요.','Storage unavailable.'))}
        recalc();return;
      }
      const pick=ev.target.closest('[data-pick]');
      if(pick) {
        const {pick:key,value}=pick.dataset;
        if(state[key]===value)return;
        const before=amountKey();
        amounts[before]=state.amount;
        if(key==='coinSel'||key==='mode') {
          switchRoute(state,key,value);
          state.manualPrice=null;
        } else state[key]=value;
        if(amountKey()!==before)state.amount=amounts[amountKey()]??(amountKey()==='KRW'?100000:100);
        recalc();return;
      }
      const preset=ev.target.closest('[data-amount]');
      if(preset){state.amount=Number(preset.dataset.amount);recalc();return}
      if(ev.target.closest('[data-market]')){state.manualPrice=null;recalc();return}
      if(ev.target.closest('[data-reset-fees]')){
        resetFees(state);$('spSettings').innerHTML='';recalc();return
      }
      var op = ev.target.closest('[data-open-card]');
      if (op) { showCardSheet(op.getAttribute('data-open-card'), op); return; }
      var b = ev.target.closest('[data-go]');
      if (!b) return;
      if (b.tagName === 'A' && b.getAttribute('href')) return;
      handleGo(b);
    });

    /* compare segmented control · 결제·환전 비교 | 김프 · 타이밍 */
    $('compareSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest('.seg-btn');
      if (!b) return;
      setCompareSeg(b.getAttribute('data-cseg'));
    });

    /* check history clear */
    $('historyClearBtn').addEventListener('click', function () {
      recentChecks.length = 0;
      try { localStorage.removeItem(LS_PREFIX + CHECK_HIST_KEY); } catch (e) {
        renderCheckHistory();
        showToast(L('이번 이력만 지웠어요. 이전 이력은 브라우저에서 확인하세요.', 'Session cleared. Review older data in browser settings.'));
        return;
      }
      renderCheckHistory();
      showToast(L('점검 이력을 지웠어요', 'Check history cleared'));
    });

    /* A threshold is active only after storage is verified. */
    $('targetRange').addEventListener('input', function () {
      state.kimchiTarget = Math.round(parseFloat(this.value) * 10) / 10;
      renderTarget();
    });
    $('targetStatus').addEventListener('click', function (ev) {
      var button = ev.target.closest('[data-target-action]');
      if (!button) return;
      var save = button.dataset.targetAction === 'save';
      try {
        if (save) {
          prefSet('target', state.kimchiTarget);
          if (prefGet('target') !== state.kimchiTarget) throw new Error('storage unavailable');
        } else {
          var key = LS_PREFIX + 'pref:target';
          localStorage.removeItem(key);
          if (localStorage.getItem(key) !== null) throw new Error('storage unavailable');
          state.kimchiTarget = 0;
        }
        showToast(save ? L('이 기기에 저장했어요', 'Saved on this device') : L('목표를 해제했어요', 'Target removed'));
      } catch {
        showToast(L('목표를 변경하지 못했어요. 브라우저 저장 설정을 확인하세요.', 'Could not change the target. Check browser storage.'));
      }
      renderTarget();
    });
    function stepTarget(delta) {
      state.kimchiTarget = Math.min(3, Math.max(-1, Math.round((state.kimchiTarget + delta) * 10) / 10));
      renderTarget();
    }
    $('targetMinus').addEventListener('click', function () { stepTarget(-0.1); });
    $('targetPlus').addEventListener('click', function () { stepTarget(0.1); });

    /* timing */
    $('rangeSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest('.seg-btn');
      if (!b) return;
      state.range = b.getAttribute('data-range') === 'recent' ? 'recent' : 'all';
      renderChart();
    });
    $('thrRange').addEventListener('input', function () {
      state.threshold = Math.round(parseFloat(this.value) * 20) / 20;
      prefSet('threshold', state.threshold);
      renderTiming();
      renderHome();
    });

    /* check · option chips */
    $('checkFormCard').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-from],[data-to],[data-coin],[data-network]');
      if (!b) return;
      if (b.getAttribute('aria-pressed') === 'true') return;
      state.checks.fill(false);
      clearAddress();
      if (b.hasAttribute('data-from')) state.from = b.getAttribute('data-from');
      else if (b.hasAttribute('data-to')) state.to = b.getAttribute('data-to');
      else if (b.hasAttribute('data-coin')) state.coin = b.getAttribute('data-coin');
      else if (b.hasAttribute('data-network')) state.network = b.getAttribute('data-network');
      if (checkNetworks().indexOf(state.network) < 0) state.network = checkNetworks()[0];
      renderCheckOptions();
      renderCheckVerdict();
      renderAddrResult();
    });
    $('checkAmtInput').addEventListener('input', function () {
      state.checks.fill(false);
      var raw = this.value.trim().replace(/,/g, '');
      var pattern = state.checkCur === 'KRW' ? /^\d+$/ : /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/;
      var value = Number(raw);
      var valid = pattern.test(raw) && value > 0 && value <= 1e12;
      state.checkAmt = valid ? value : 0;
      this.setAttribute('aria-invalid', String(!valid));
      state.checkMemo[state.checkCur] = state.checkAmt;
      state.checkMemo[state.checkCur === 'KRW' ? 'USD' : 'KRW'] = null;
      renderCheckAmountUI();
      renderCheckVerdict();
    });
    $('checkAmtInput').addEventListener('change', function () {
      if (state.checkAmt) this.value = fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2);
    });
    $('checkCurSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest('.seg-btn');
      if (!b || b.disabled) return;
      var cur = b.getAttribute('data-cur');
      if (cur === state.checkCur) return;
      var R0 = data.fx.krwPerUsd;
      var hasFx = Number.isFinite(R0) && R0 > 0;
      if (!hasFx && cur === 'USD') return;
      state.checks.fill(false);
      state.checkMemo[state.checkCur] = state.checkAmt;
      var target = state.checkMemo[cur];
      if (target == null) {
        if (!hasFx) target = 0;
        else target = cur === 'USD' ? Math.round(state.checkAmt / R0 * 100) / 100 : Math.round(state.checkAmt * R0);
        state.checkMemo[cur] = target;
      }
      state.checkAmt = target;
      state.checkCur = cur;
      renderCheckOptions();
      renderCheckVerdict();
    });
    $('checkPresets').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-preset-krw]');
      if (!b) return;
      var krw = +b.getAttribute('data-preset-krw');
      var R0 = data.fx.krwPerUsd;
      if (state.checkCur === 'USD' && (!Number.isFinite(R0) || R0 <= 0)) return;
      state.checks.fill(false);
      state.checkMemo.KRW = krw;
      state.checkMemo.USD = state.checkCur === 'USD' ? Math.round(krw / R0 * 100) / 100 : null;
      state.checkAmt = state.checkMemo[state.checkCur];
      renderCheckAmountUI();
      renderCheckVerdict();
    });
    $('verdictWrap').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-chk]');
      if (!b) return;
      var i = +b.getAttribute('data-chk');
      state.checks[i] = !state.checks[i];
      renderCheckVerdict();
      $('verdictWrap').querySelector('[data-chk="' + i + '"]').focus({ preventScroll: true });
    });
    $('addrInput').addEventListener('input', function () {
      if (state.checks[1]) {
        state.checks[1] = false;
        renderCheckVerdict();
      }
      renderAddrResult();
    });
    $('addrClearBtn').addEventListener('click', clearAddress);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) clearAddress();
    });
    window.addEventListener('pagehide', clearAddress);
    $('copySummaryBtn').addEventListener('click', copySummary);

    $('amountInput').addEventListener('input', function() {
      const dec=state.mode==='cash'?6:state.exitCur==='USD'?2:0;
      const raw=this.value.replace(/,/g,'').trim();
      const v=parseNumStr(raw);
      const ok=Number.isFinite(v)&&v>0&&v<=1e9&&(raw.split('.')[1]?.length||0)<=dec;
      state.amount=ok?v:0;
      this.setAttribute('aria-invalid',String(!ok));
      recalc();
    });
    $('amountInput').addEventListener('blur', function() {
      if(state.amount) this.value=fmtInput(state.amount,6);
    });
    $('spSettings').addEventListener('input',function(ev) {
      const key=ev.target.dataset.fee;
      if(key==='manualPrice') {
        state.manualPrice=ev.target.value && ev.target.validity.valid ? ev.target.valueAsNumber : ev.target.value ? 0 : null;
        recalc();return;
      }
      if(Object.hasOwn(limits,key)) {
        if(key==='move') state.moveSource='input';
        if(key==='fxFee') state.rateGuide='';
        state[key]=ev.target.validity.valid ? ev.target.valueAsNumber : null;
        recalc();
      }
    });
    $('spSettings').addEventListener('focusout', function(ev){
      if(ev.target.matches('[data-fee]')&&ev.target.validity.valid) ev.target.value=state[ev.target.dataset.fee];
    });

    /* ☕ 오늘의 3분 한 입 · daily micro-learning */
    $('learnStartBtn').addEventListener('click', function () {
      var t = learnTodayLesson();
      if (learnDoneIds().indexOf(t.id) === -1) openLearnSheet(t.id);
      else openLearnSheet(null);
    });
    $('learnCloseBtn').addEventListener('click', closeLearnSheet);
    $('learnBackBtn').addEventListener('click', function () {
      if (learnState.lessonId) openLearnSheet(null); else closeLearnSheet();
    });
    $('learnSheetBody').addEventListener('click', function (ev) {
      var goBtn = ev.target.closest('[data-go]');
      if (goBtn) { closeLearnSheet(); handleGo(goBtn); return; }
      var sum = ev.target.closest('.ls-pair > summary');
      if (sum) { ev.preventDefault(); var pd = sum.parentElement; animateAccordion(pd, pd.querySelector('.ls-pair-body'), !pd.open); return; }
      var elx = ev.target.closest('[data-ls]');
      if (!elx) return;
      var act = elx.getAttribute('data-ls');
      if (act === 'open' || act === 'next') openLearnSheet(elx.getAttribute('data-lesson'));
      else if (act === 'ans') answerLearnOption(+elx.getAttribute('data-q'), elx.getAttribute('data-opt'));
      else if (act === 'hub') openLearnSheet(null);
    });

    /* cards · smooth accordions (4-step flow + FAQ) */
    bindAccordion($('ccFlow'), '.acc-body');
    bindAccordion($('ccFaq'), '.acc-body');
    els('.faq-q').forEach(function (d) { bindAccordion(d, '.faq-a'); });

    /* cards */
    $('cardFilters').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-cfilter]');
      if (!b) return;
      state.cardFilter = b.getAttribute('data-cfilter');
      renderCards();
    });
    $('cardList').addEventListener('click', function (ev) {
      if (ev.target.closest('.cc-official')) return;              // let the official link open in a new tab
      var b = ev.target.closest('[data-card]');
      if (!b) return;
      showCardSheet(b.getAttribute('data-card'), b.closest('.cc-card') || b);
    });
    $('cardSheetClose').addEventListener('click', closeCardSheet);
    $('cardSheetBackdrop').addEventListener('click', closeCardSheet);

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.cardOpen) closeCardSheet();
      if (ev.key === 'Escape' && learnState.open) closeLearnSheet();
      if (ev.key === 'Escape') planner.close();
    });

    window.addEventListener('popstate', function () {
      closeCardSheet(); planner.close();
      readURL(); syncAllInputs(); applyStaticLang(); renderSources(); renderAll(); switchTab(state.tab, false); setCompareSeg(state.cseg, false);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (Date.now() - lastUpdated > 60000) {
        renderAll();
        refreshAll();
      }
    });
    window.addEventListener('offline', function () { markOffline(); renderAll(); });
    window.addEventListener('online', function () {
      // A reconnect may race an earlier request that is still timing out.
      if (loading) pendingReconnect=true;
      else refreshAll();
    });
  }

  function setLang(lang) {
    if (state.lang === lang) return;
    state.lang = lang;
    applyStaticLang();
    renderSources();
    renderAll();
    scheduleURL();
  }

  /* ------------------------------------------------------------------
     17. Refresh loop & boot
     ------------------------------------------------------------------ */
  function markOffline() {
    Object.values(quotes).forEach(function (quote) {
      if (quote.status === 'fresh') quote.status = 'cache';
    });
  }

  let pendingReconnect=false;
  let domesticRetry
  async function refreshAll(retry=true) {
    if (loading) return;
    clearTimeout(domesticRetry);
    loading = true;
    var b = $('refreshBtn');
    if (b) b.disabled = true;
    var historyRequest = loadHistory();
    try {
      quotes = await loadMarket(historyRequest);
      if (navigator.onLine === false) markOffline();
    } catch {
      quotes = {};
    } finally {
      lastUpdated = Date.now();
      loading = false;
      if (b) b.disabled = false;
    }
    renderAll();
    if (pendingReconnect) {
      pendingReconnect=false;
      if (navigator.onLine) refreshAll();
    } else if (retry && navigator.onLine && !['upbitUsdc','upbitUsdt'].every(k=>allFresh([k]))) {
      // One retry after the cooldown. Never present a past trade as a new one.
      domesticRetry=setTimeout(()=>{
        if (navigator.onLine && !document.hidden) refreshAll(false);
      },Math.max(1200,upbitDelay()+500));
    }
  }

  function loadHistory() {
    return fetchJSON('data/history.json', { cache: 'no-store' }, 4500).catch(()=>null).then(async function (j) {
      // A bot-authored push can update the branch without rebuilding Pages.
      if (location.hostname==='fosh-pse.github.io' && !(Date.parse(j?.meta?.lastTs)>Date.now()-5400000)) {
        const branch=await fetchJSON('https://raw.githubusercontent.com/fosh-pse/stablepass-kr/main/data/history.json',
          {cache:'no-cache',credentials:'omit',referrerPolicy:'no-referrer'},3500).catch(()=>null);
        const stamp=Date.parse(branch?.meta?.lastTs);
        if(Array.isArray(branch?.points) && stamp<=Date.now()+300000 && stamp>(Date.parse(j?.meta?.lastTs)||0)) j=branch;
      }
      if (!j || !Array.isArray(j.points)) throw new Error('bad history');
      historyData = j; historyError = false; historyLoaded = true;
      renderChart();
      return j;
    }).catch(function () {
      historyError = true; historyLoaded = true;
      renderChart();
      return null;
    });
  }

  function loadBench() {
    return fetchJSON('data/benchmarks.json', { cache: 'no-cache' }, 6000).then(function (j) {
      if (!j || !j.meta || !j.gas || !j.compliance) throw new Error('bad bench');
      return j;
    }).catch(function () {
      if (EMBEDDED_BENCH && EMBEDDED_BENCH.compliance) return EMBEDDED_BENCH;
      throw new Error('benchmarks unavailable');
    });
  }

  function loadCards() {
    return fetchJSON('data/cards.json', { cache: 'no-cache' }, 6000).then(function (j) {
      if (!j || !Array.isArray(j.cards)) throw new Error('bad cards');
      cardsData = j;
      return j;
    }).catch(function () {
      if (!cardsData) cardsData = EMBEDDED_CARDS;
      return cardsData;
    });
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      try { navigator.serviceWorker.register('sw.js').catch(function () { /* ignore */ }); } catch (e) { /* ignore */ }
    }
  }

  function boot() {
    captureOriginals();
    loadBench().then(function (b) {
      bench = b;
      cardsData = EMBEDDED_CARDS;
      buildDefaults();
      initDataFromBench();
      readURL();
      syncAllInputs();
      applyStaticLang();
      renderSources();
      bindEvents();
      switchTab(state.tab, false);
      setCompareSeg(state.cseg, false);
      refreshAll();
      renderAll();
      loadCards().then(function () { renderCards(); renderCompare(); if (state.cardOpen) renderCardSheet(); });
      clearInterval(refreshTimer);
      refreshTimer = setInterval(function () {
        if (document.hidden) return;
        refreshAll();
      }, 90000);
    }).catch(function (err) {
      if (window.console && console.error) console.error('boot failed', err);
      var box = $('homeHero');
      if (box) box.innerHTML = '<div class="card"><p class="hint">화면을 불러오지 못했어요. 페이지를 새로고침해 주세요.</p></div>';
    });
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

})();
