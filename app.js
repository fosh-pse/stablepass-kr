/* =====================================================================
   스테이블패스 StablePass — app.js
   v5 · 스테이블패스 — 원화로 뺄까, 카드로 쓸까? (4탭 웹앱: 홈 · 비교 · 카드 · 안전)
   이미 보유한 USDC·USDT·해외 달러를 USD|KRW 통화 토글로 나란히 비교.
   무료 · 비수탁(Non-custodial) 정보 제공 목적 — 지갑 연결/송금/환전/결제 대행 기능 없음.
   Pure vanilla JS. No frameworks, no build step.
   실시간 데이터 체인과 6개 레일 계산 엔진은 PayCompare KR에서 검증된 것을 그대로 사용.
   ===================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     0. Embedded fallback snapshot (kept identical to data/benchmarks.json
        by the sync step; the fetched file takes precedence when reachable).
     ------------------------------------------------------------------ */
  var EMBEDDED_BENCH = /*__BENCH_START__*/{
  "meta": {
    "version": "1.0.0",
    "generatedAt": "2026-12-26T08:25:00+09:00",
    "note": "모든 실시간 API 호출이 실패했을 때만 사용하는 마지막 기준치(폴백)입니다. 화면에는 반드시 '기준치' 배지로 표시됩니다.",
    "noteEn": "Fallback snapshot used ONLY when every live API call fails. Always labelled 'Fallback' in the UI.",
    "name": "StableCheck KR fallback benchmark snapshot"
  },
  "fx": {
    "asOf": "2026-12-26T00:02:31Z",
    "asOfLabel": "2026-12-26 00:02 UTC (ExchangeRate-API 일간 갱신)",
    "source": "open.er-api.com (ExchangeRate-API free)",
    "krwPerUsd": 1334.691173,
    "perUsd": {
      "EUR": 0.934272,
      "JPY": 161.934861,
      "GBP": 0.782334
    },
    "secondary": {
      "frankfurter": {
        "date": "2026-12-24",
        "krwPerUsd": 1334.75,
        "perUsd": {
          "EUR": 0.93502,
          "JPY": 161.95,
          "GBP": 0.78278
        }
      },
      "currencyApi": {
        "date": "2026-12-25",
        "krwPerUsd": 1334.06961639,
        "perUsd": {
          "EUR": 0.9343218,
          "JPY": 161.94077995,
          "GBP": 0.7820925
        }
      }
    }
  },
  "stable": {
    "asOf": 1798240237,
    "source": "CoinGecko /api/v3/simple/price (usd-coin, tether, ethereum, solana)",
    "usdcUsd": 0.999795,
    "usdtUsd": 0.999513,
    "usdcKrw": 1332.9,
    "usdtKrw": 1332.52,
    "ethUsd": 1592.85,
    "solUsd": 61.51
  },
  "upbit": {
    "asOf": 1798240268656,
    "source": "Upbit /v1/ticker?markets=KRW-USDT,KRW-USDC",
    "usdtKrw": 1349.0,
    "usdcKrw": 1350.0
  },
  "gas": {
    "measuredAt": "2026-12-26T08:23:00+09:00",
    "note": "실시간 RPC 호출이 실패했을 때 쓰는 폴백 값. gwei는 eth_gasPrice 기준, Solana는 getRecentPrioritizationFees 중위값.",
    "base": {
      "gwei": 0.006
    },
    "arb": {
      "gwei": 0.02
    },
    "eth": {
      "gwei": 0.06
    },
    "sol": {
      "baseLamports": 5000,
      "prioMedianMicroLamportsPerCu": 0,
      "cu": 20000
    },
    "evmGasUnits": 65000,
    "measured": {
      "baseRecentUsdcTransferFeeUsd": [
        0.0003,
        0.0009
      ],
      "ethereumRecentUsdcTransferFeeUsd": [
        0.004,
        0.01
      ],
      "ethereumRecentUsdcTransferFeeUsdAt2gwei": [
        0.16,
        0.2
      ],
      "observedGasUsed": [
        40271,
        62171
      ],
      "observedBlocks": "2026-12-26 08:22 KST · Base block 75,251,615 · Ethereum block 26,710,599 (PublicNode RPC 실측 표본)"
    }
  },
  "assumptions": {
    "card": {
      "brandPct": 1.0,
      "servicePct": 0.18,
      "fxSpreadPct": 0.96,
      "rewardPct": 0.0
    },
    "travel": {
      "spreadPct": 0.0,
      "extraPct": 0.0
    },
    "stable": {
      "offrampPct": 0.3,
      "tradeFeePct": 0.05,
      "manualOnrampPct": 0.5
    },
    "margin": {
      "mdrPct": 2.0,
      "issuerSharePct": 55,
      "stIssuerSharePct": 60,
      "monthlyTxns": 30000
    },
    "gasMultipliers": [
      1,
      50,
      500
    ]
  },
  "presets": [
    10,
    100,
    1000,
    5000
  ],
  "compliance": {
    "travelRuleKrw": 1000000,
    "travelRuleNoticeDate": "2026-08-18",
    "travelRuleExpandDate": "2027-02-19",
    "geniusDate": "2027-01-18",
    "digitalAssetActDate": "2026-11-26",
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
    "version": "3.0.0",
    "checkedAt": "2026-12-26",
    "note": "각 카드의 상태 배지·수수료·혜택·발급사·운영사는 2026-12-26 기준 발행사 공식 사이트·약관·고객센터와 검증일이 표시된 독립 리뷰에서 확인한 값입니다. 확인되지 않은 항목은 '미확인', 출처가 어긋나면 '출처 상충'으로 표시했어요. StablePass는 카드를 발급·중개·대행하지 않으며 어떤 카드사와도 제휴·후원 관계가 없어요. 레퍼럴 수수료도 받지 않아요.",
    "noteEn": "Card status, fees, rewards, issuer and operator were checked on 2026-12-26 against each issuer’s official site, terms and Help Center, plus independent reviews with a stated verification date. Unverified items are marked “미확인 (unverified)” and conflicting sources “sources conflict”. StablePass does not issue, broker or intermediate cards, has no affiliation with any issuer and earns no referral fees."
  },
  "cards": [
    {
      "id": "etherfi",
      "name": "ether.fi Cash Card",
      "network": "Visa",
      "networkNote": [
        "표준 Visa 신용카드 (ether.fi 발급)",
        "Standard Visa credit card (issued via ether.fi)"
      ],
      "custody": "noncustodial",
      "korea": "possible",
      "koreaEvidence": [
        "ether.fi 고객센터 「In which countries is the ether.fi card available?」(2026-11-25 갱신) — 가상·실물 카드 모두 가능한 국가 목록에 South Korea가 포함돼 있어요. 한국 계정 가상카드 발급 사례도 확인(2026-09-03).",
        "ether.fi Help Center “In which countries is the ether.fi card available?” (updated 2026-11-25) lists South Korea for both virtual and physical cards. A Korean account issuing a virtual card was also confirmed (2026-09-03)."
      ],
      "koreaSource": "https://help.ether.fi/en/articles/758780-in-which-countries-is-the-ether-fi-card-available",
      "officialUrl": "https://www.ether.fi/cash",
      "checkedAt": "2026-12-26",
      "headline": [
        "3% 캐시백(월 $2,000) · 비수탁 Vault · FX 1.5%",
        "3% cashback (first $2,000/mo) · non-custodial Vault · FX 1.5%"
      ],
      "headline2": [
        "Core 연회비 $0 · 2027-01-08 신규 Core부터 2% 인하 예고",
        "Core $0 annual · cut to 2% for new Core from 2027-01-08"
      ],
      "annual": [
        "Core $0 · Luxe $199/년 · Pinnacle $999/년",
        "Core $0 · Luxe $199/yr · Pinnacle $999/yr"
      ],
      "issueFee": [
        "가상 카드 Core 첫 장 무료(한국은 $10 발급 지역 아님) · 실물 카드 Core $50",
        "Core first virtual card free (Korea not in the $10 region list) · Core physical $50"
      ],
      "spendFee": [
        "USD·EUR 결제 추가 수수료 없음 · Borrow 모드 이용 시 이자 부과",
        "No extra issuer fee on USD/EUR purchases · interest applies in Borrow mode"
      ],
      "fxFee": [
        "USD·EUR·CHF 결제 0% · 그 외 통화: Core 마크업 0.5% + Visa 약 1% ≈ 실효 1.5% · 크립토→법정화폐 전환 스프레드 0%",
        "USD/EUR/CHF 0% · other currencies: 0.5% Core markup + Visa ~1% ≈ 1.5% effective · 0% crypto-to-fiat conversion spread"
      ],
      "cashback": [
        "Core 3% (월 첫 $2,000) → 이후 1% ($5,000까지) → 0.5% · ETHFI 지급·7일 락·수동 클레임 · 2027-01-08 신규 Core부터 지정 카테고리 3%·그 외 2% (기존 2027-02-08)",
        "Core 3% (first $2,000/mo) → 1% to $5,000 → 0.5% · paid in ETHFI, 7-day lock, manual claim · from 2027-01-08 new Core: 3% on designated categories, 2% otherwise (existing 2027-02-08)"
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
          "Visa 가맹점 어디서나 결제 — 달러·유로 결제는 발행사 추가 수수료 없음, EURC·CHF 결제는 FX 0%.",
          "Pay anywhere Visa is accepted — no extra issuer fee on USD/EUR, 0% FX on EURC/CHF purchases."
        ],
        [
          "결제마다 3% 캐시백(Core 월 $2,000까지) — 해외·국내 구분 없이 적격 결제에 적용.",
          "3% cashback on every eligible purchase (Core up to $2,000/month), at home or abroad."
        ],
        [
          "자산을 팔지 않고 담보로 빌려 쓰는 Borrow 모드 — ETH·BTC 등 보유 자산 유지.",
          "Borrow mode lets you spend against ETH, BTC and other assets without selling them."
        ],
        [
          "유럽 여행 중 EURC·Liquid EUR 결제는 FX 마크업 0%.",
          "0% FX markup on EURC / Liquid EUR purchases while travelling in Europe."
        ]
      ],
      "domestic": [
        [
          "국내 원화 결제는 비USD 통화 → FX 기본 1% + Core 0.5% = 최대 1.5%. 3% 캐시백이 월 $2,000 한도 안이면 비용을 상쇄하고 남아요.",
          "KRW purchases are non-USD: 1% FX base + 0.5% Core = up to 1.5%. Within the $2,000 monthly cap, the 3% cashback more than offsets it."
        ],
        [
          "국내 Visa 가맹점·Apple Pay·Google Pay 사용은 가능하지만, 원화 충전·환전이 되는 국내 트래블카드보다 편의성은 낮아요.",
          "Works at Visa merchants and with Apple Pay/Google Pay in Korea, but is less convenient than a domestic travel card with KRW top-up."
        ],
        [
          "국내 신고 거래소 계정이 아니에요 — 원화 입출금 불가, 코인으로만 충전. 수수료·한도는 앱에서 최종 확인.",
          "Not a Korean-licensed exchange account — no KRW deposits/withdrawals, crypto funding only. Confirm final fees and limits in the app."
        ]
      ],
      "cautions": [
        [
          "Borrow 모드: 결제 즉시 이자 발생, 담보 가치(LTV) 하락 시 청산 위험.",
          "Borrow mode: interest starts at purchase and collateral can be liquidated if LTV falls."
        ],
        [
          "가상 카드 $10 지역·실물 카드 발급비는 앱에서 최종 표시되는 값이 우선.",
          "The $10 virtual-card region list and the physical-card fee shown in the app take precedence."
        ],
        [
          "지원하지 않는 자산·네트워크로 입금하면 복구되지 않을 수 있음.",
          "Deposits on an unsupported asset/network may not be recoverable."
        ],
        [
          "거주 증빙·KYC 필요, 국가 목록은 사전 공지 없이 바뀔 수 있음.",
          "Proof of residency and KYC required; the country list can change without notice."
        ],
        [
          "캐시백은 ETHFI 토큰 지급·7일 락·수동 클레임 — 토큰 가격 하락·미청구 소멸 위험이 있어요.",
          "Cashback is paid in ETHFI with a 7-day lock and manual claim — token price risk and expiry if unclaimed."
        ],
        [
          "2027-01-08부터 지정 카테고리 외 2%로 인하 예고 — 지정 카테고리 목록은 아직 미공개(미확인).",
          "From 2027-01-08 non-designated spending drops to 2% — the category list is not published yet (unverified)."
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
        "ether.fi — Ether.Fi SEZC(케이맨 제도) · Ether.Fi Cash Inc.(미국). 비수탁 구조로 자산은 내 Vault에 두고, 신용 한도는 은행이 아니라 DeFi(Aave) 대출로 제공. 카드 네트워크 Visa.",
        "ether.fi — Ether.Fi SEZC (Cayman Islands) and Ether.Fi Cash Inc. (US). Non-custodial: assets stay in your Vault, and the credit line comes from DeFi (Aave) lending, not a bank. Card network: Visa."
      ],
      "issuerSource": "https://etherfi.gitbook.io/etherfi/legal/ether.fi-legal/ether.fi-cash-cardholder-agreement-inc.-international",
      "issuerSourceLabel": [
        "ether.fi Cash Cardholder Agreement (International, 2026-09-08 개정) — “issued by Third National pursuant to a license from Visa”",
        "ether.fi Cash Cardholder Agreement (International, revised 2026-09-08) — “issued by Third National pursuant to a license from Visa”"
      ],
      "benefitsSummary": [
        "결제액 3% 캐시백(Core 월 첫 $2,000까지 · ETHFI 지급), 연회비 $0. USD·EUR 0% FX, KRW 약 1.5%. 담보를 팔지 않고 빌려 쓰는 Borrow 모드와 비수탁 Vault.",
        "3% cashback (Core first $2,000/mo, paid in ETHFI), $0 annual. 0% FX on USD/EUR, ~1.5% on KRW. Borrow mode against collateral and a non-custodial Vault."
      ],
      "badgeKr": [
        "한국 발급 확인 · 국내 원화 FX 최대 1.5%",
        "Confirmed in Korea · KRW FX up to 1.5%"
      ],
      "badgeOs": [
        "✈️ 해외 USD/EUR 결제 0% FX",
        "✈️ 0% FX on USD/EUR spending"
      ],
      "domesticHow": [
        [
          "오프라인 — 한국 발급 카드가 아닌 해외 Visa 카드로, 백화점·마트·프랜차이즈 카페처럼 Visa 단말이 있는 곳에서 IC칩·컨택리스(태그) 결제가 돼요. 소형 식당·시장·택시 등 해외카드를 받지 않는 가맹점도 있어요.",
          "Offline — a foreign Visa card: chip or contactless tap works at department stores, supermarkets and chain cafés that take Visa. Some small restaurants, markets and taxis decline foreign cards."
        ],
        [
          "온라인 — 아마존·애플·구글플레이·항공·호텔 같은 해외 사이트는 그대로 결제돼요. 국내 쇼핑몰·배달앱은 해외 발급 카드를 막는 곳이 많고, 네이버페이·카카오페이·삼성페이에는 등록할 수 없어요(국내 발급 카드 전용).",
          "Online — overseas sites (Amazon, Apple, Google Play, airlines, hotels) accept it as usual. Many Korean shopping malls and delivery apps block foreign-issued cards, and Naver Pay, Kakao Pay and Samsung Pay cannot register it (Korean-issued cards only)."
        ],
        [
          "모바일 — Apple Wallet·Google Pay에 등록해 국내 컨택리스 단말에서 태그 결제. 애플페이 가맹점(편의점·카페·백화점)에서 Visa 컨택리스가 되면 쓸 수 있어요.",
          "Mobile — add it to Apple Wallet or Google Pay and tap at contactless terminals in Korea wherever Visa contactless is accepted (convenience stores, cafés, department stores)."
        ],
        [
          "체감 비용 — ₩100,000 결제(≈$75) 시 FX 1.5%(₩1,500)가 붙고 3% 캐시백(₩3,000)이 돌아와 순 +₩1,500(약 +1.5%). Core 월 $2,000 한도를 넘으면 캐시백이 붙지 않아 순 −1.5%가 돼요.",
          "Net cost — on a ₩100,000 purchase (≈$75): a 1.5% FX fee (₩1,500) and 3% cashback (₩3,000) → about +₩1,500 (+1.5%) in your favour. Above the Core $2,000/month cap no cashback is earned, leaving about −1.5%."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — USDC·USDT·ETH 등을 Vault에 입금 → Direct Pay(USDC 우선) 또는 Borrow 모드 선택 → Visa 가맹점 결제. Borrow 모드는 ETH·BTC를 팔지 않고 담보로 빌려 써요.",
          "Top-up → spend — deposit USDC, USDT, ETH and more into your Vault → choose Direct Pay (USDC first) or Borrow mode → pay at any Visa merchant. Borrow mode borrows against your ETH/BTC without selling it."
        ],
        [
          "유리한 통화·국가 — USD·EUR 결제는 발행사 추가 수수료 0%, EURC·CHF 결제는 FX 0%. 달러·유로로 청구되는 미국·유럽 여행에서 가장 유리해요.",
          "Best currencies — 0% issuer fee on USD/EUR purchases and 0% FX on EURC/CHF purchases; strongest in the US and Europe where merchants bill in dollars or euros."
        ],
        [
          "체감 비용 — $100 결제 시 수수료 $0, 3% 캐시백 $3 → 순 +$3(+3%). 유로 결제도 USD와 같은 0% 수수료라 유럽에서도 약 +3%예요.",
          "Net cost — on a $100 purchase: $0 fee, $3 cashback → about +$3 (+3%). Euro purchases carry the same 0% issuer fee, so Europe is also about +3%."
        ],
        [
          "ATM·실물 카드 — 실물 Core 카드 $50(가상 카드 무료), 연회비 $0. 해외 ATM 인출 수수료·한도는 앱의 최신 요금표에서 확인하세요. Apple Wallet·Google Pay 등록 가능.",
          "ATM and physical card — Core physical card $50 (virtual free), $0 annual fee. Check current ATM fees and limits in the app; Apple Wallet and Google Pay supported."
        ]
      ],
      "status": "verified",
      "statusLine": [
        "한국 발급 확인(2026-09-03) · 지원국 목록에 한국(2026-11-25)",
        "Issued in Korea confirmed (2026-09-03) · South Korea on supported list (2026-11-25)"
      ],
      "winCondition": [
        "USD로 청구되는 해외 결제를 월 $2,000 안에서 쓸 때 — 3% 캐시백이 FX 0%와 겹쳐 가장 많이 남아요.",
        "When you bill overseas purchases in USD within $2,000 a month — the 3% cashback stacks with 0% FX."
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
            "$2,000~$5,000/월",
            "$2,000–$5,000/mo"
          ],
          "v": [
            "1%",
            "1%"
          ]
        },
        {
          "k": [
            "$5,000 초과/월",
            "Above $5,000/mo"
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
            "2027-01-08 (신규 Core)",
            "2027-01-08 (new Core)"
          ],
          "v": [
            "지정 카테고리 3% · 그 외 2% (기존 회원 2027-02-08)",
            "3% on designated categories · 2% otherwise (existing members 2027-02-08)"
          ]
        },
        {
          "k": [
            "2027 지정 카테고리 목록",
            "2027 category list"
          ],
          "v": [
            "미확인 — 헬프센터는 예시(여행·의료·세금·명품 등)만 제시",
            "Unverified — Help Center gives examples only (travel, medical, tax, luxury)"
          ]
        },
        {
          "k": [
            "월 캐시백 상한",
            "Monthly cashback cap"
          ],
          "v": [
            "출처 상충 — 리뷰는 $1,000 상한 언급, 헬프센터는 구간표만 공개",
            "Sources conflict — a review mentions a $1,000 cap; Help Center shows only the tier table"
          ]
        },
        {
          "k": [
            "제외 업종",
            "Excluded merchants"
          ],
          "v": [
            "미확인 — 약관·앱 안내 확인 필요",
            "Unverified — check in-app terms"
          ]
        },
        {
          "k": [
            "ATM",
            "ATM"
          ],
          "v": [
            "출처 상충 — 리뷰는 Core 월 10회 무료 vs ATM 2%·24시간 $250 표기",
            "Sources conflict — review: 10 free Core withdrawals/mo vs ATM 2% · $250/24h"
          ]
        }
      ],
      "changeNote": [
        "2027-01-08 신규 Core부터 지정 카테고리 3%·그 외 2%로 인하 예고 (기존 회원 2027-02-08).",
        "From 2027-01-08 new Core members drop to 3% on designated categories and 2% elsewhere (existing members 2027-02-08)."
      ]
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
        "한국 계정 가입·KYC·가상카드 발급 사례 확인(2026-09-07). 공식 국가 목록은 공개되지 않아 가입 화면의 국가 목록 기준이에요(미확인).",
        "Korean account sign-up, KYC and virtual card issuance confirmed (2026-09-07). No official country list is published — the app’s country menu decides (unverified)."
      ],
      "koreaSource": "https://concierge.kast.xyz/hc/en-us/articles/13939999566095-Is-the-KAST-Card-Available-in-My-Country",
      "officialUrl": "https://www.kast.xyz/en/cards",
      "checkedAt": "2026-12-26",
      "headline": [
        "USD 결제 0% · 비USD FX 0.5~1.75% · 캐시백 1.5%(월 최대 $30)",
        "USD spending 0% · non-USD FX 0.5–1.75% · 1.5% cashback (max $30/mo)"
      ],
      "headline2": [
        "Standard 연회비 $0 · Premium $1,000/년 · Private $10,000/년",
        "Standard $0/yr · Premium $1,000/yr · Private $10,000/yr"
      ],
      "annual": [
        "Standard $0 · Premium $1,000/년 · Private $10,000/년",
        "Standard $0 · Premium $1,000/yr · Private $10,000/yr"
      ],
      "issueFee": [
        "Standard 가상 카드 2장 포함(일부 지역 $2) · 실물 카드비 $0 + 배송비 $50",
        "Standard includes 2 virtual cards ($2 in some regions) · physical $0 card fee + $50 delivery"
      ],
      "spendFee": [
        "USD 결제 0% · 충전 0% · 암호화폐→USD 1:1 전환(0% 스프레드)",
        "0% on USD spend · 0% top-up · crypto to USD at 1:1 (0% spread)"
      ],
      "fxFee": [
        "비USD 결제 목표 FX 수수료 0.5~1.75% (거주 국가·결제 국가·프로그램별) · $25 미만 비USD +$0.10",
        "Non-USD FX 0.5–1.75% (by residence, merchant country, programme) · +$0.10 on non-USD under $25"
      ],
      "cashback": [
        "Standard 1.5% USD (월 첫 $2,000·최대 $30/월) · Premium 2% (월 $10,000) · Private 3% (월 $40,000)",
        "Standard 1.5% USD (first $2,000/mo · max $30/mo) · Premium 2% (up to $10,000/mo) · Private 3% (up to $40,000/mo)"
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
        "Apple Pay·Google Pay 수수료 0% (공식 수수료표)",
        "0% Apple Pay and Google Pay fee (official fee table)"
      ],
      "overseas": [
        [
          "USD 결제 0% — 달러 표시 결제 비중이 높으면 사실상 무료에 가까워요.",
          "0% on USD purchases — close to free if most of your spending is billed in dollars."
        ],
        [
          "스테이블코인을 1:1 USD로 0% 스프레드 전환해 보관, Level 3 KYC 후 USD·EUR 계정 사용.",
          "Stablecoins convert to USD 1:1 with 0% spread; USD/EUR accounts unlock after Level 3 KYC."
        ],
        [
          "비USD FX 0.5~1.75%에 USD 캐시백 1.5%(Standard) — 순효과 최대 +1%.",
          "Non-USD FX 0.5–1.75% with 1.5% USD cashback (Standard) — net effect up to +1%."
        ],
        [
          "Apple Pay·Google Pay 수수료 0%.",
          "0% Apple Pay and Google Pay fee."
        ]
      ],
      "domestic": [
        [
          "원화 결제는 비USD → FX 0.5~1.75% + 캐시백 1.5% = Standard 기준 −0.25%~+1%.",
          "KRW purchases are non-USD: FX 0.5–1.75% plus 1.5% cashback = −0.25% to +1% net at Standard."
        ],
        [
          "한국 지원 여부가 공개 목록에 없어요 — 앱 가입 시 국가 목록에서 South Korea를 먼저 확인하세요(VPN 우회 금지).",
          "Korea is not on a published list — check that South Korea appears in the app’s sign-up country list first (no VPN)."
        ],
        [
          "수탁 USD 잔액(앱 보관) — 국내 신고 VASP가 아니고 원화 입출금은 불가해요.",
          "Custodial USD balance held in the app — not a Korean-licensed VASP, and no KRW deposits."
        ]
      ],
      "cautions": [
        [
          "거주 국가와 신분증 발급 국가가 다르면 KYC가 거절될 수 있어요.",
          "KYC can fail if your country of residence and ID issuing country differ."
        ],
        [
          "Premium·Private 연회비는 $1,000·$10,000 — Standard 혜택과 비교 후 선택.",
          "Premium/Private annual fees are $1,000/$10,000 — compare with Standard benefits first."
        ],
        [
          "ATM $3 + 2% (1회 $500·24시간 $1,500 한도).",
          "ATM $3 + 2% (limit $500 per withdrawal, $1,500 per 24h)."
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
        "USD 결제 0%·충전 0%, 스테이블코인→USD 1:1(0% 스프레드). USD 캐시백 Standard 1.5%(Premium 2%·Private 3%, 한도·조건 있음). 비USD FX 0.5~1.75%. Standard 연회비 $0.",
        "0% on USD spend and top-up; stablecoins convert to USD 1:1 (0% spread). USD cashback 1.5% Standard (Premium 2%, Private 3%; caps and conditions apply). Non-USD FX 0.5–1.75%. Standard annual fee $0."
      ],
      "badgeKr": [
        "한국 발급 확인 · 원화 FX 0.5~1.75%",
        "Confirmed in Korea · KRW FX 0.5–1.75%"
      ],
      "badgeOs": [
        "✈️ USD 결제 0% + 달러 캐시백 1.5%",
        "✈️ 0% USD spending + 1.5% dollar cashback"
      ],
      "domesticHow": [
        [
          "오프라인 — 국내 Visa 가맹점에서 IC·컨택리스 결제가 가능해요(Standard 포함). 단 KAST는 국가 목록을 공개하지 않아 가입·KYC 화면에서 South Korea가 보이는지 먼저 확인해야 하고, 최종 발급은 KYC·심사 결과에 따라요(VPN 우회 금지).",
          "Offline — chip and contactless work at Visa merchants in Korea (including Standard). KAST publishes no country list, so check that South Korea appears in the sign-up/KYC screen first; final issuance depends on KYC and review (no VPN)."
        ],
        [
          "온라인 — 해외 사이트는 가능. 국내 쇼핑몰·배달앱은 해외 카드 차단이 흔하고, 네이버페이·카카오페이·삼성페이에는 등록할 수 없어요(국내 발급 카드 전용).",
          "Online — overseas sites work. Many Korean shopping malls and delivery apps block foreign cards, and Naver Pay, Kakao Pay and Samsung Pay cannot register it (Korean-issued cards only)."
        ],
        [
          "모바일 — Apple Pay·Google Pay 수수료 0%(공식 수수료표). 국내 컨택리스 단말에서 태그 결제.",
          "Mobile — 0% Apple Pay and Google Pay fee (official fee table). Tap at contactless terminals in Korea."
        ],
        [
          "체감 비용 — ₩100,000(≈$75) 결제 시 FX 0.5~1.75%(₩500~1,750) − 캐시백 1.5%(₩1,500) = 순 +₩1,000 ~ −₩250(약 +1% ~ −0.25%). 적용 FX는 거주 국가·결제 국가·프로그램별로 달라요.",
          "Net cost — on a ₩100,000 purchase (≈$75): FX 0.5–1.75% (₩500–1,750) minus 1.5% cashback (₩1,500) = about +₩1,000 to −₩250 (+1% to −0.25%). The FX rate varies by country of residence, merchant country and programme."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — USDT·USDC·PYUSD·RLUSD 입금 → 1:1 USD로 0% 스프레드 전환해 보관(Level 3 KYC 후 USD·EUR 계정) → Visa 가맹점 결제. 잔액은 수탁형.",
          "Top-up → spend — deposit USDT, USDC, PYUSD or RLUSD → convert 1:1 to USD at 0% spread (USD/EUR accounts after Level 3 KYC) → pay at any Visa merchant. Balance is custodial."
        ],
        [
          "유리한 통화·국가 — USD 결제 0%. 달러로 청구되는 미국·달러 구독에서 사실상 무료에 캐시백 1.5%가 더해져요.",
          "Best currencies — 0% on USD purchases; effectively free at US and dollar-billed merchants, plus 1.5% cashback."
        ],
        [
          "체감 비용 — $100 USD 결제 시 수수료 $0, 캐시백 $1.50 → 순 +$1.50. 유로 결제는 FX 0.5~1.75% − 1.5% 캐시백 → 순 +1% ~ −0.25%.",
          "Net cost — on a $100 USD purchase: $0 fee, $1.50 cashback → about +$1.50. Euro purchases: FX 0.5–1.75% minus 1.5% cashback → +1% to −0.25%."
        ],
        [
          "ATM·실물 — ATM $3 + 2%(1회 $500·24시간 $1,500 한도). 실물 카드 $0 + 배송비 $50. Premium $1,000/년·Private $10,000/년.",
          "ATM and physical — ATM $3 + 2% ($500 per withdrawal, $1,500 per 24h). Physical card $0 + $50 delivery. Premium $1,000/yr, Private $10,000/yr."
        ]
      ],
      "status": "verified",
      "statusLine": [
        "한국 가입·KYC·가상카드 발급 확인(2026-09-07) · 공식 지원국 목록은 미공개",
        "Korean sign-up, KYC and virtual card confirmed (2026-09-07) · official country list not published"
      ],
      "winCondition": [
        "USD 결제를 월 $2,000 안에서, 토큰 가격 리스크 없이 달러 캐시백으로 받고 싶을 때.",
        "When you want USD spending within $2,000 a month with cashback paid in dollars, not a token."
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
            "지급",
            "Payout"
          ],
          "v": [
            "USD 캐시백 (스테이블코인 아님)",
            "USD cashback (not a token)"
          ]
        },
        {
          "k": [
            "Premium 손익분기",
            "Premium break-even"
          ],
          "v": [
            "Standard 대비 월 약 $5,700 이상 써야 캐시백만으로 연회비 회수",
            "Needs ~$5,700+/mo spend for cashback alone to cover the fee vs Standard"
          ]
        },
        {
          "k": [
            "Private 손익분기",
            "Private break-even"
          ],
          "v": [
            "Standard 대비 월 약 $28,800 이상",
            "~$28,800+/mo vs Standard"
          ]
        },
        {
          "k": [
            "Reserve 계좌 프로모",
            "Reserve account promo"
          ],
          "v": [
            "8~12% (2026-12-31 또는 총 $100M까지 · 상품 아님)",
            "8–12% (until 2026-12-31 or $100M total · not a product)"
          ]
        }
      ],
      "changeNote": [
        "Premium·Private 유료 멤버십은 고액 소비자용 — 손익분기 월 $5,700 / $28,800 이상.",
        "Paid Premium/Private tiers are for heavy spenders — break-even ~$5,700 / $28,800 a month."
      ]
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
        "기본 2% · 월 $200 이상 3% Booster · USD 결제 전환 0.05~0.2%",
        "Base 2% · 3% Booster from $200/mo · USD conversion 0.05–0.2%"
      ],
      "headline2": [
        "원화 FX 1.7% · 연회비 $0 · 실물 $25(2026-12-31까지)",
        "KRW FX 1.7% · $0 annual · $25 physical (until 2026-12-31)"
      ],
      "annual": [
        "$0 (월·연회비 없음)",
        "$0 (no monthly or annual fee)"
      ],
      "issueFee": [
        "가상 카드 무료 · 실물 카드 $25 (국제배송 포함, 2026-12-31까지 · 정상가 $49)",
        "Virtual card free · physical card $25 incl. international shipping until 2026-12-31 (regular $49)"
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
        "기본 2% · 한국 월 적격지출 $200 이상이면 3% Booster(당월+다음 달) · BTC·금·미국주식·USDC 중 월 1회 선택 · 정산 후 8일 뒤 클레임",
        "Base 2% · 3% Booster for Korea when monthly eligible spend ≥ $200 (this and next month) · pick BTC, gold, US stocks or USDC once a month · claim 8 days after settlement"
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
          "USD 결제는 전환 0.05~0.2%만 — 해외 달러 결제 비용이 사실상 0에 가까워요.",
          "USD purchases cost only 0.05–0.2% conversion — effectively near-zero for dollar spending abroad."
        ],
        [
          "assetback 2~3%를 BTC·금·미국주식·USDC 중 골라 적립.",
          "2–3% assetback paid in your choice of BTC, gold, US stocks or USDC."
        ],
        [
          "연회비·충전 수수료 0, Apple Pay·Google Pay·WeChat Pay·Alipay 지원.",
          "$0 annual and top-up fees; Apple Pay, Google Pay, WeChat Pay and Alipay supported."
        ],
        [
          "한국 거주자도 실물 카드 발급 가능($25 프로모션).",
          "Korean residents can order the physical card ($25 promotion)."
        ]
      ],
      "domestic": [
        [
          "원화 결제는 전환 0.05~0.2% + FX 1.7% → 캐시백 2~3%가 대부분 상쇄하고, 한도 초과분은 비용이 남아요.",
          "KRW purchases add 0.05–0.2% conversion plus 1.7% FX — the 2–3% assetback mostly offsets it, and spending above the cap costs you."
        ],
        [
          "실물 카드 $25는 2026-12-31까지 프로모션 — 이후 정상가 $49.",
          "The $25 physical card is a promotion until 2026-12-31; regular price $49 after."
        ],
        [
          "수탁 카드 잔액 — Bitget Wallet 앱에 충전해 두는 구조, 국내 신고 VASP가 아니에요.",
          "Custodial card balance topped up inside Bitget Wallet — not a Korean-licensed VASP."
        ]
      ],
      "cautions": [
        [
          "assetback은 적격 결제·월 한도 내에서만 지급, 심사로 조정·취소될 수 있어요.",
          "Assetback applies only to eligible purchases within the monthly cap and can be adjusted or reversed after review."
        ],
        [
          "보상은 결제 8일 후 클레임 — USDC 외 자산은 Rewards 계정에 적립.",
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
        "assetback 2% 기본, 월 $200 이상 쓰면 3%(한국 기준 · BTC·금·미국주식·USDC 중 선택). USD 결제 전환 0.05~0.2%·FX 0%, 원화 등 비USD FX 1.7%. 연회비 $0, 가상 카드 무료, 실물 $25(2026-12-31까지 · 정상가 $49).",
        "Assetback 2% base, 3% once monthly spend reaches $200 (Korea; paid in BTC, gold, US stocks or USDC). USD spend: 0.05–0.2% conversion, 0% FX; non-USD incl. KRW FX 1.7%. $0 annual, virtual free, physical $25 until 2026-12-31 (regular $49)."
      ],
      "badgeKr": [
        "한국 발급 확인 · 원화 FX 1.7% − 캐시백 2~3%",
        "Confirmed in Korea · KRW FX 1.7% − 2–3% cashback"
      ],
      "badgeOs": [
        "✈️ 해외 USD 결제 0.05~0.2% · 다국 월렛",
        "✈️ USD abroad 0.05–0.2% · multi-wallet"
      ],
      "domesticHow": [
        [
          "오프라인 — 한국 거주자도 신청 가능(APAC·실물 카드 발급 국가에 South Korea 포함). 국내 Visa 가맹점에서 IC·컨택리스 결제. 실물 카드 $25는 2026-12-31까지 프로모션.",
          "Offline — Korean residents can apply (South Korea is on the APAC and physical-card country lists). Chip and contactless work at Visa merchants in Korea. The $25 physical card is a promotion until 2026-12-31."
        ],
        [
          "온라인 — 해외 사이트 결제 가능. 국내 쇼핑몰·배달앱은 해외 카드 차단이 흔하고, 네이버페이·카카오페이·삼성페이 등록은 안 돼요. WeChat Pay·Alipay 연결은 중국 결제용이에요.",
          "Online — overseas sites work. Many Korean shopping malls and delivery apps block foreign cards, and Naver Pay, Kakao Pay and Samsung Pay cannot register it. WeChat Pay and Alipay are for payments in China."
        ],
        [
          "모바일 — Apple Pay·Google Pay 지원. 아시아태평양 카드는 Apple Pay가 일시 중지된 기간이 있었으니 앱 안내를 확인하세요.",
          "Mobile — Apple Pay and Google Pay supported. Apple Pay was paused for Asia-Pacific cards for a period, so check the in-app notice."
        ],
        [
          "체감 비용 — ₩100,000(≈$75) 결제 시 전환 0.05~0.2% + FX 1.7% = 약 ₩1,800~1,900 비용, assetback 2~3%(₩2,000~3,000) → 순 +₩100~1,200(약 +0.1~1.25%). 월 $200 미만이면 2% 기준이라 플러스 폭이 작아요.",
          "Net cost — on a ₩100,000 purchase (≈$75): 0.05–0.2% conversion + 1.7% FX = about ₩1,800–1,900, assetback 2–3% (₩2,000–3,000) → about +₩100–1,200 (+0.1–1.25%). Below $200/month the 2% base makes the gain small."
        ]
      ],
      "overseasHow": [
        [
          "충전→결제 동선 — USDT·USDC·ETH·SOL·BTC를 카드 잔액으로 충전 → 결제 시 법정화폐 전환(0.05~0.2%) → Visa/Mastercard 가맹점 결제.",
          "Top-up → spend — top up the card with USDT, USDC, ETH, SOL or BTC → fiat conversion at payment (0.05–0.2%) → pay at Visa/Mastercard merchants."
        ],
        [
          "유리한 통화·국가 — USD 결제는 전환 0.05~0.2%만으로 사실상 0에 가까워요. 유럽·중남미는 Immersve Mastercard, 아시아는 DCS Visa로 네트워크가 달라 출국 전에 확인하세요.",
          "Best currencies — USD spend costs only 0.05–0.2% conversion, near zero. Europe/LatAm use Immersve Mastercard and Asia uses DCS Visa, so check before you travel."
        ],
        [
          "체감 비용 — $100 USD 결제 시 수수료 $0.05~0.2, assetback 2~3%($2~3) → 순 +$1.8~2.95. 3%는 월 $200 이상 사용 시.",
          "Net cost — on a $100 USD purchase: $0.05–0.2 fee, assetback 2–3% ($2–3) → about +$1.8–2.95. The 3% rate applies once monthly spend reaches $200."
        ],
        [
          "모바일·실물 — Apple Pay·Google Pay·WeChat Pay·Alipay 지원. 실물 카드 배송 중 관세·부가세가 따로 붙을 수 있어요.",
          "Mobile and physical — Apple Pay, Google Pay, WeChat Pay and Alipay supported. Customs or VAT may be charged separately on physical-card delivery."
        ]
      ],
      "status": "verified",
      "statusLine": [
        "공식 지원국·실물 발급국 목록에 한국 명시",
        "South Korea listed on official supported-country and physical-card lists"
      ],
      "winCondition": [
        "월 $200 이상 USD로 결제하거나, 캐시백을 BTC·금·미국주식으로 받고 싶을 때.",
        "When you spend $200+ a month in USD, or want cashback in BTC, gold or US stocks."
      ],
      "changeNote": [
        "0-fee 프로모는 2026-07-31 종료 → Assetback(2~3%)으로 전환.",
        "The 0-fee promo ended 2026-07-31 → switched to Assetback (2–3%)."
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
            "3% — 월 적격지출 $200 이상이면 당월+다음 달",
            "3% — when monthly eligible spend is $200+ (this and next month)"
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
        },
        {
          "k": [
            "제외 업종",
            "Excluded"
          ],
          "v": [
            "임대·금융·도박·현금성 거래",
            "Rent, financial, gambling, cash-equivalent transactions"
          ]
        },
        {
          "k": [
            "발급비",
            "Issuance"
          ],
          "v": [
            "가상 무료 · 실물 $25 (2026-12-31까지 · 정상가 $49)",
            "Virtual free · physical $25 (until 2026-12-31 · list $49)"
          ]
        }
      ]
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
        "비수탁 Visa · 캐시백 1~8%(COCA 락 티어) · 잔액 5% APY",
        "Non-custodial Visa · 1–8% cashback (COCA lock tiers) · 5% APY on balance"
      ],
      "headline2": [
        "Starter 1%(락 없음·월 청구 $15) · 실물 카드 첫 충전 €50",
        "Starter 1% (no lock · $15/mo claim) · physical card needs a €50 first top-up"
      ],
      "annual": [
        "연회비 — 공식 문서에서 확인되지 않음(미확인)",
        "Annual fee — not stated in the official docs (unverified)"
      ],
      "issueFee": [
        "가상 카드 무료(즉시 발급) · 실물 카드는 첫 충전 €50 필요(배송·발급비 포함)",
        "Virtual card free (issued instantly) · physical card requires a €50 first top-up (covers delivery and issuance)"
      ],
      "spendFee": [
        "USD·EUR 계좌에서 결제 · Base USDC·EURC 무료 1:1 입금(로드맵 표기)",
        "Spends from your USD/EUR account · free 1:1 Base USDC/EURC deposits (roadmap)"
      ],
      "fxFee": [
        "미확인 — 통화별 FX 요율이 공식 문서에 공개되지 않았어요",
        "Unverified — no per-currency FX rate published in the official docs"
      ],
      "cashback": [
        "락한 COCA 수량에 따른 6단계: Starter 1%(락 없음) → Standard 3%(300) → Standard+ 4%(1,000) → Premium 5%(3,000) → Premium+ 6%(10,000) → Elite 8%(30,000) · USDC·EURC 지급 · 14일 대기 후 24시간마다 청구(최소 $1) · 월 청구 한도 $15~$350",
        "Six tiers by COCA locked: Starter 1% (no lock) → Standard 3% (300) → Standard+ 4% (1,000) → Premium 5% (3,000) → Premium+ 6% (10,000) → Elite 8% (30,000) · paid in USDC/EURC · 14-day hold, claim every 24h (min $1) · monthly claim limit $15–$350"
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
        "비수탁 Visa 카드. 캐시백은 COCA 락 티어에 따라 1~8%(Starter 1%·월 청구 $15), USDC/EURC 지급, 14일 대기. 잔액 5% APY. 가상 카드 즉시 발급, 실물은 첫 충전 €50.",
        "Non-custodial Visa card. Cashback 1–8% by COCA lock tier (Starter 1%, $15 monthly claim), paid in USDC/EURC after 14 days. 5% APY on balance. Instant virtual card, €50 first top-up for physical."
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
        "COCA를 락해 티어를 올릴 의향이 있고, 달러·유로 결제를 한 카드로 쓸 때 — Starter(1%)만으로는 월 $15 한도가 먼저 걸려요.",
        "When you are willing to lock COCA to raise your tier and want one card for USD/EUR spending — Starter (1%) hits its $15 monthly claim limit first."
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
      ]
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
        "Lite $20/년 · Pro $109/년 · Max $250/년 · Max 6% 캐시백(월 캡)",
        "Lite $20/yr · Pro $109/yr · Max $250/yr · Max 6% cashback (monthly cap)"
      ],
      "headline2": [
        "원화 결제 약 1.5% FX(0.5% Tria + Visa 1%) · 멤버십 선결제 후 KYC",
        "KRW spending ~1.5% FX (0.5% Tria + 1% Visa) · pay membership before KYC"
      ],
      "annual": [
        "Lite $20/년 (가상) · Pro $109/년 (실물+가상) · Max $250/년 (메탈+가상)",
        "Lite $20/yr (virtual) · Pro $109/yr (physical + virtual) · Max $250/yr (metal + virtual)"
      ],
      "issueFee": [
        "멤버십에 포함 — 연회비 형태의 선결제($20/$109/$250)",
        "Included in the membership — prepaid annual fee ($20/$109/$250)"
      ],
      "spendFee": [
        "결제마다 Tria 수수료 0.5%(원화 기준) — 공식 페이지 확인 필요",
        "0.5% Tria fee per purchase (KRW basis) — confirm on the official page"
      ],
      "fxFee": [
        "원화 결제 약 1.5% (0.5% Tria + Visa 1%) · 그 외 통화는 앱 확인",
        "KRW spending ~1.5% (0.5% Tria + 1% Visa) · other currencies check in-app"
      ],
      "cashback": [
        "Max 6%(월 한도 있음) · Pro·Lite는 더 낮음 — 등급별 요율은 멤버십 표 확인. Max 월 $2,000 캡은 단일 출처 표기(출처 상충)",
        "Max 6% (monthly cap) · lower on Pro/Lite — see the membership table. The $2,000 monthly Max cap comes from a single source (sources conflict)"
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
        "멤버십형 Visa 카드 — Lite $20/년·Pro $109/년·Max $250/년. Max 6% 캐시백(월 캡), 원화 결제 약 1.5% FX. 공식 KYC 안내에 한국이 포함돼 있지만 실발급 사례는 아직 미확인.",
        "Membership Visa card — Lite $20/yr, Pro $109/yr, Max $250/yr. Max 6% cashback (monthly cap), KRW spending ~1.5% FX. Korea is named in the official KYC guide; first-hand issuance not yet confirmed."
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
        "멤버십 연회비를 내고서라도 높은 캐시백(Max 6%)을 쓰고 싶고, 한국 발급이 실제로 되는지 앱에서 먼저 확인할 의향이 있을 때.",
        "When you would pay a membership fee for a higher cashback rate (Max 6%) and will first confirm in the app that Korea actually issues."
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
      ]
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
        "비수탁 Visa · Core 3%(월 첫 $500) · FX 1.5%(Core)",
        "Non-custodial Visa · Core 3% (first $500/mo) · FX 1.5% (Core)"
      ],
      "headline2": [
        "Prime $299/년 4% · Ultra $1,199/년 5% · USD 결제 0% FX",
        "Prime $299/yr 4% · Ultra $1,199/yr 5% · 0% FX on USD"
      ],
      "annual": [
        "Core $0 · Prime $299/년(또는 FUSE 250K 락 · Earn $15,000) · Ultra $1,199/년(또는 FUSE 1M 락 · Earn $75,000)",
        "Core $0 · Prime $299/yr (or lock 250K FUSE · $15,000 in Earn) · Ultra $1,199/yr (or lock 1M FUSE · $75,000 in Earn)"
      ],
      "issueFee": [
        "무료 — 가상 카드 발급비·월 수수료 없음",
        "Free — no virtual card issuance or monthly fee"
      ],
      "spendFee": [
        "USD 결제 수수료 없음 · Credit 모드(보유 Earn을 담보로 하는 소액 대출)는 별도 조건",
        "No fee on USD purchases · Credit mode (small loan against your Earn) has its own terms"
      ],
      "fxFee": [
        "USD 결제 0% · 달러 잔액에서 다른 통화로 전환 시 Core 1.5% / Prime 0.75% / Ultra 0%",
        "0% on USD · converting from a dollar balance: Core 1.5% / Prime 0.75% / Ultra 0%"
      ],
      "cashback": [
        "Core 3% (월 첫 $500, 이후 1%) · Prime 4%(월 첫 $2,000) · Ultra 5%(월 첫 $4,000) · Earn에 soUSD·soEURC로 적립(구매 14일 후) · 2026-12-26부터 결제 1건당 첫 $500까지만 적용",
        "Core 3% (first $500/mo, then 1%) · Prime 4% (first $2,000) · Ultra 5% (first $4,000) · paid into Earn as soUSD/soEURC (14 days after purchase) · from 2026-12-26 cashback applies to the first $500 of each purchase"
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
        "비수탁 Visa 카드. Core 무료 3%(월 첫 $500, 이후 1%), Prime $299/년 4%, Ultra $1,199/년 5%. USD 0% FX, 현지 통화 FX 1.5%/0.75%/0%. 캐시백은 Earn에 soUSD·soEURC로 적립(14일 후).",
        "Non-custodial Visa card. Core free 3% (first $500/mo, then 1%), Prime $299/yr 4%, Ultra $1,199/yr 5%. 0% USD FX; local FX 1.5%/0.75%/0%. Cashback goes to Earn as soUSD/soEURC (14 days later)."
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
        "USD 결제를 월 $500 넘게 하면서 캐시백을 Earn 이자로 굴리고 싶을 때 — Core는 첫 $500/월만 3%예요.",
        "When you spend over $500 a month in USD and want cashback compounding in Earn — Core pays 3% only on the first $500."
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
      ]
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
        "2~10% 티어 캐시백 · 비VIP Tier1 2%·월 캡 $5",
        "2–10% tiered rewards · non-VIP Tier 1: 2%, $5/mo cap"
      ],
      "headline2": [
        "EEA FX 0.5% + 전환 0.9% · 2026-10-05부터 크립토 충전 결제만 적립",
        "EEA FX 0.5% + 0.9% conversion · crypto-funded spend only since 2026-10-05"
      ],
      "annual": [
        "$0 (연회비·휴면 수수료 없음)",
        "$0 (no annual or dormancy fee)"
      ],
      "issueFee": [
        "가상 카드 무료 (지역별 상이 · 실물 발급비는 지역별)",
        "Virtual card free (varies by region; physical issuance fee varies)"
      ],
      "spendFee": [
        "암호화폐 결제 티어 캐시백 2~10% (VIP·월 사용량) · EEA 비VIP 1% 정액",
        "2–10% tier cashback on crypto-funded spend (VIP/spend tiers) · EEA non-VIP flat 1%"
      ],
      "fxFee": [
        "EEA 기준 FX 0.5% + 크립토 전환 0.9% · ATM 2%(월 €100 이후)",
        "EEA: 0.5% FX + 0.9% crypto conversion · ATM 2% (after €100/mo)"
      ],
      "cashback": [
        "2~10% Rewards Points(등급·VIP) · 2026-10-05부터 크립토 충전 결제만 적립 · 비VIP Tier1 2%·월 캡 $5 상당, Tier2(월 $500 지출)부터 $50",
        "2–10% Rewards Points (tier/VIP) · crypto-funded purchases only since 2026-10-05 · non-VIP Tier 1: 2% with a ~$5/mo cap; Tier 2 ($500/mo spend) $50"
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
        "티어별 캐시백 2~10%(EEA 비VIP 1%), 암호화폐 결제 전용(법정화폐 결제 제외), 연회비 $0. 한국은 발급 미지원.",
        "Tier cashback 2–10% (EEA non-VIP 1%), crypto-funded spending only (no fiat-funded cashback), $0 annual. Not available in Korea."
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
        "한국 발급 가능 여부 자체가 출처마다 갈려요 — 비VIP 혜택도 월 $5 캡이라 실효가 작아요.",
        "Even Korea eligibility conflicts by source, and non-VIP rewards are capped at about $5 a month."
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
      ]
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
        "한국 신규 중단 보도 · USD 결제 0% · 전환 1% · 캐시백 없음",
        "Reported Korea halt · 0% USD FX · 1% conversion · no cashback"
      ],
      "headline2": [
        "가상 $10 · 실물 $100 · Pro $12.90/월에 Apple/Google Pay 3%",
        "Virtual $10 · physical $100 · Pro $12.90/mo for 3% on Apple/Google Pay"
      ],
      "annual": [
        "$0 (월·연 관리비 없음)",
        "$0 (no monthly or annual management fee)"
      ],
      "issueFee": [
        "가상 카드 $10 · 실물 카드 $100 (1회)",
        "Virtual card $10 · physical card $100 (one-time)"
      ],
      "spendFee": [
        "결제마다 암호화폐→법정화폐 전환 수수료 약 1% · 소액·일부 가맹점 추가 수수료 있음",
        "About 1% crypto-to-fiat conversion fee on every purchase · extra fees for tiny payments and some merchants"
      ],
      "fxFee": [
        "비USD 결제 1.2% · USD 결제 0% · ATM 2% (월 $10,000까지), 초과분 3%",
        "1.2% on non-USD purchases · 0% on USD · ATM 2% (up to $10,000/month), then 3%"
      ],
      "cashback": [
        "기본 0% · Pro $12.90/월 ($129/년)에서 Apple/Google Pay 결제 3% · 월 $18 상한 · USDs 포인트 30일 만료 · 손익분기 약 $430/월",
        "Base 0% · 3% on Apple/Google Pay with Pro $12.90/mo ($129/yr) · $18 monthly cap · USDs points expire in 30 days · break-even ~$430/mo"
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
        "달러 결제 FX 0% · 암호화폐→법정화폐 전환 약 1% · 캐시백 없음. 가상 카드 $10·실물 $100, 연회비 $0. 선택형 RedotPay Credit(담보 기반 신용한도, 일 0.05% 이자).",
        "0% FX on USD purchases · about 1% crypto-to-fiat conversion · no cashback. Virtual card $10, physical $100, $0 annual. Optional RedotPay Credit (collateral-backed credit line, 0.05%/day interest)."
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
        "한국에서는 지금 신규 발급이 어렵고, 캐시백도 Pro 구독에서만 월 $18 한도예요 — 한국 거주자에게는 승산이 낮아요.",
        "New issuance is closed for Korea now, and cashback exists only on Pro with an $18 monthly cap."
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
      ]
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
        "1% mUSD 캐시백 · 비수탁 Mastercard · 가상 무료",
        "1% mUSD cashback · non-custodial Mastercard · free virtual card"
      ],
      "headline2": [
        "한국 미지원 · 해외 가맹점 1% · Metal $199/년 신규 중단",
        "Not in Korea · 1% on cross-border merchants · Metal $199/yr closed to new"
      ],
      "annual": [
        "$0 (가상 카드 · 연회비 없음)",
        "$0 (virtual card, no annual fee)"
      ],
      "issueFee": [
        "무료 (가상 카드 전용)",
        "Free (virtual card only)"
      ],
      "spendFee": [
        "자국·가맹점 통화 스테이블코인 0% · 기타 스테이블코인 0.5% · wETH 등 0.875% · 네트워크 가스 ~$0.01~0.02",
        "0% for stablecoins in your or the merchant’s currency · 0.5% other stablecoins · 0.875% other crypto (e.g. wETH) · network gas ~$0.01–0.02"
      ],
      "fxFee": [
        "발행사 FX 마크업 0% · 해외 가맹점(국가 밖) 1% · 통화 불일치 스테이블코인 0.5% · 비스테이블 0.875%",
        "0% issuer FX markup · 1% on cross-border merchants · 0.5% when the stablecoin currency differs · 0.875% for non-stablecoins"
      ],
      "cashback": [
        "가상 카드 1% mUSD · 기존 Metal 3%는 신규 중단",
        "Virtual card 1% mUSD · existing Metal 3% closed to new customers"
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
        "1% mUSD 캐시백, 가상 카드 무료·연회비 $0, 비수탁(지갑에 보관). 가맹점 통화 스테이블코인 결제 0%, 기타 스테이블코인 0.5%, wETH 등 0.875%. 한국 가입 불가(대기자 명단).",
        "1% mUSD cashback, free virtual card, $0 annual, non-custodial (assets stay in your wallet). 0% for stablecoins in your or the merchant’s currency, 0.5% other stablecoins, 0.875% other crypto (e.g. wETH). No Korea sign-up (waitlist only)."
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
        "한국에서는 발급할 수 없어요 — 이미 MetaMask 지갑을 쓰는 미국·EEA 사용자용이에요.",
        "Not available in Korea — it is for MetaMask wallet users in the US and EEA."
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
      ]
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
        "결제·해외 수수료 0% · 가변 코인 리워드(미국 한정)",
        "0% spend and FX fees · variable crypto rewards (US only)"
      ],
      "headline2": [
        "미국 전용(하와이 제외) · 스프레드 비공개 · 한국 불가",
        "US only (except Hawaii) · undisclosed spread · not in Korea"
      ],
      "annual": [
        "$0 · 발급비 $0",
        "$0 annual · $0 issuance"
      ],
      "issueFee": [
        "무료 (신용조회 없음)",
        "Free (no credit check)"
      ],
      "spendFee": [
        "USD·USDC·지원 코인 결제 수수료 0% (코인 전환 스프레드 별도)",
        "0% transaction fee on USD, USDC and supported crypto (a conversion spread applies)"
      ],
      "fxFee": [
        "USD·USDC 결제 스프레드 0% · 그 외 코인은 비공개 스프레드",
        "0% spread on USD/USDC · undisclosed spread for other coins"
      ],
      "cashback": [
        "직불: 앱 표시 변동·월 로테이팅 리워드 · ‘최대 4%’는 Amex 신용(One Card) 별도",
        "Debit: variable, rotating monthly rewards shown in-app · the “up to 4%” is the separate Amex One Card"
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
        "결제·해외 수수료 0%, ATM 수수료 0%(자사), 연회비·발급비 $0. 리워드는 미국 카드 사용자 한정 가변 암호화폐(앱에서 월별 선택). 미국 거주자(하와이 제외) 전용.",
        "0% spend and overseas fees, $0 Coinbase ATM fee, $0 annual and issuance. Rewards are variable crypto chosen monthly in the app for US cardholders only. US residents only (excluding Hawaii)."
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
        "한국에서는 발급할 수 없어요 — 미국 Coinbase 계좌 사용자용이에요.",
        "Not available in Korea — it is for US Coinbase account holders."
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
      ]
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
        "비수탁 Visa · Standard FX 2% · Premium $600/년은 월 $3,000까지 FX 0%",
        "Non-custodial Visa · Standard FX 2% · Premium $600/yr: 0% FX up to $3,000/mo"
      ],
      "headline2": [
        "캐시백 1~3% XPL 지급(주간) · Standard 첫 $500 1%",
        "1–3% cashback paid weekly in XPL · Standard 1% on the first $500"
      ],
      "annual": [
        "Standard $0 · Premium $600/년(또는 XPL 40,000 락) · Platinum $2,500/년(XPL 200,000 락)",
        "Standard $0 · Premium $600/yr (or lock 40,000 XPL) · Platinum $2,500/yr (lock 200,000 XPL)"
      ],
      "issueFee": [
        "미확인 — 앱·약관 확인 필요",
        "Unverified — check the app and terms"
      ],
      "spendFee": [
        "USD 잔액 결제 · 통화별 FX는 아래 참고",
        "Spends a USD balance · FX by tier below"
      ],
      "fxFee": [
        "Standard 2% (Plasma 1% + Visa 약 1%) · Premium 월 $3,000까지 0% 이후 1.5% · Platinum 0%",
        "Standard 2% (Plasma 1% + Visa ~1%) · Premium 0% up to $3,000/mo then 1.5% · Platinum 0%"
      ],
      "cashback": [
        "Standard 첫 $500 1% 이후 0.1% · Premium 첫 $1,000 2%·다음 $1,000 1%·이후 0.25% · Platinum 첫 $3,000 3%·다음 $7,000 2%·이후 1% · XPL 지급(주간)",
        "Standard 1% on first $500 then 0.1% · Premium 2% first $1,000, 1% next $1,000, then 0.25% · Platinum 3% first $3,000, 2% next $7,000, then 1% · paid in XPL weekly"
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
        "비수탁 Visa. Standard 무료(FX 2%·첫 $500 1%), Premium $600/년(월 $3,000까지 FX 0%·2%), Platinum $2,500/년(XPL 락·3%). 캐시백은 XPL 주간 지급. 한국 미지원.",
        "Non-custodial Visa. Standard free (2% FX, 1% first $500), Premium $600/yr (0% FX to $3,000/mo, 2%), Platinum $2,500/yr (XPL lock, 3%). Cashback paid weekly in XPL. Not available in Korea."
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
        "한국에서는 지원하지 않아요 — 미국·영국·EEA 거주자용이에요.",
        "Not supported in Korea — it is for US, UK and EEA residents."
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
      ]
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
        "USDG 결제 캐시백 2%~10%(티어) · Classic 2%·월 $50 캡",
        "2–10% cashback on USDG spending (tiers) · Classic 2%, $50/mo cap"
      ],
      "headline2": [
        "미국 가상 charge 카드 · EEA Non-VIP 2%·월 €50 캡",
        "US virtual charge card · EEA non-VIP 2%, €50/mo cap"
      ],
      "annual": [
        "$0 (연회비 없음)",
        "$0 (no annual fee)"
      ],
      "issueFee": [
        "미확인 — 미국은 2026-11-02 출시된 가상 charge 카드",
        "Unverified — a virtual charge card live in the US since 2026-11-02"
      ],
      "spendFee": [
        "OKX 자체 FX 수수료 없음 · 법정화폐 전환 시 0.1% 시장 스프레드(EEA)",
        "No OKX FX fee · 0.1% market spread on fiat conversion (EEA)"
      ],
      "fxFee": [
        "USDG 결제만 캐시백 대상 · EUR 결제는 캐시백 없음(EEA)",
        "Cashback only on USDG purchases · EUR spending earns no cashback (EEA)"
      ],
      "cashback": [
        "미국: Classic 2%·월 $50 → Plus 4%·$400 → Premium 4.5%·$900 → Signature 5%·$1,500 → Infinite 10%·$1,500 · USDG 결제·Autopay만 · EEA: Non-VIP 2%·월 €50 (2026-09-01~)",
        "US: Classic 2% ($50/mo) → Plus 4% ($400) → Premium 4.5% ($900) → Signature 5% ($1,500) → Infinite 10% ($1,500) · USDG + Autopay only · EEA: non-VIP 2%, €50/mo (from 2026-09-01)"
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
        "미국·EEA 전용 OKX Mastercard. USDG 결제·Autopay에 캐시백 2~10%(티어별·월 캡), OKX FX 수수료 0%(전환 스프레드 0.1%), 연회비 $0. 한국 미지원.",
        "OKX Mastercard for the US and EEA. 2–10% cashback on USDG with Autopay (tiered, monthly caps), no OKX FX fee (0.1% conversion spread), $0 annual. Not available in Korea."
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
        "미국·EEA 거주자이고 OKX Pay에 USDG를 두고 Autopay로 쓸 때.",
        "When you live in the US or EEA and keep USDG in OKX Pay with Autopay on."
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
      ]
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
        "2026-11 커뮤니티 카드(가상 Visa Platinum) 재출시 · USD 0%",
        "Relaunched Nov 2026 as a community card (virtual Visa Platinum) · 0% USD"
      ],
      "headline2": [
        "통화 변환 2% · 기존 Metal $120/년 폐지 · ATM 불가",
        "2% currency conversion · old $120/yr Metal dropped · no ATM"
      ],
      "annual": [
        "없음 (구 Metal $120/년 → 없음)",
        "None (old Metal $120/yr → dropped)"
      ],
      "issueFee": [
        "미확인",
        "Unverified"
      ],
      "spendFee": [
        "USD 결제 0% · 통화 변환 2% · 분쟁 패소 시 $15",
        "0% on USD · 2% currency conversion · $15 dispute fee if lost"
      ],
      "fxFee": [
        "USD 결제 0% · 통화 변환 2%",
        "0% on USD · 2% currency conversion"
      ],
      "cashback": [
        "커뮤니티 포인트(현금성 없음) · 과거 3% STRK 캐시백은 2026-05-01 종료",
        "Community points (no cash value) · the old 3% STRK cashback ended 2026-05-01"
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
        "2026-11 재출시한 셀프커스터디 USDC(Base) 커뮤니티 카드(가상 Visa Platinum). USD 결제 0%·통화 변환 2%, 연회비 없음. 캐시백은 커뮤니티 포인트(현금성 없음). 한국 발급 불가.",
        "Self-custodial USDC (Base) community card relaunched Nov 2026 (virtual Visa Platinum). 0% USD, 2% conversion, no annual fee. Rewards are community points with no cash value. Not available in Korea."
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
        "한국에서는 발급할 수 없어요 — 제한 국가 목록도 공개돼 있지 않아요.",
        "Not available in Korea — and the restricted list is not even published."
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
      "nameEn": "Ready (ex-Argent)"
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
        "2027-01 롤아웃 예정 · USDC·USDT·PYUSD · Solana·EVM",
        "Rolling out Jan 2027 · USDC/USDT/PYUSD · Solana and EVM"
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
        "2027-01 출시 예정인 B2B 스테이블코인 Visa 카드 프로그램. USDC·USDT·PYUSD, Solana·EVM, 가상·실물·Apple/Google Pay. Lead Bank 발급, MoonPay가 인터체인지 일부 수취. 소비자 직접 신청 아님 · 한국 포함 미확인.",
        "A B2B stablecoin Visa card programme rolling out Jan 2027. USDC/USDT/PYUSD, Solana/EVM, virtual and physical with Apple/Google Pay. Issued by Lead Bank; MoonPay takes an interchange share. Not direct-to-consumer · Korea unconfirmed."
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
        "아직 소비자용 카드가 아니에요 — 지갑·핀테크가 2027년 카드 프로그램을 붙일 때 참고하는 B2B 상품이에요.",
        "Not a consumer card yet — a B2B product wallets and fintechs can attach in 2027."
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
      ]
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
        "2026-12-20 소비자 카드 종료 → B2B 전환",
        "Consumer card ended 2026-12-20 → B2B pivot"
      ],
      "headline2": [
        "GNO 캐시백 2026-09-30 종료 · EEA·영국 한정 · 한국 미포함",
        "GNO cashback ended 2026-09-30 · EEA/UK only · never in Korea"
      ],
      "annual": [
        "$0 (종료 전 기준)",
        "$0 (before shutdown)"
      ],
      "issueFee": [
        "무료 (종료 전 기준)",
        "Free (before shutdown)"
      ],
      "spendFee": [
        "종료 — 거래 불가",
        "Ended — no transactions"
      ],
      "fxFee": [
        "종료 전: 발행사 FX 추가 0% (Visa 환율)",
        "Before shutdown: 0% provider FX markup (Visa rate)"
      ],
      "cashback": [
        "2026-09-30 종료 (이전 GNO 보유 연동 1~4% · 주간 $250~$1,250 캡)",
        "Ended 2026-09-30 (previously 1–4% linked to GNO holdings · weekly $250–$1,250 cap)"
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
        "2026-12-20 23:59 UTC 카드 결제·ATM 종료(2026-09-30 신규 가입 종료). 종료 전에는 GNO 보유 기반 1~5% 캐시백·발행사 FX 0%·EURe/GBPe 1:1 결제.",
        "Card payments and ATM ended at 23:59 UTC on 2026-12-20 (new sign-ups closed 2026-09-30). Before the shutdown: 1–5% GNO-based cashback, 0% provider FX and 1:1 EURe/GBPe settlement."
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
        "이미 종료된 카드예요 — 캐시백이 토큰·프로모에만 의존했던 카드의 사례예요.",
        "The card is already closed — a case of cashback resting only on a token and promos."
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
      ]
    }
  ]
}/*__CARDS_END__*/;

  var LS_PREFIX = 'stablecheck:v1:';
  var FETCH_TIMEOUT_MS = 9000;
  var TOKEN_MINT_SOL_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  var CHAIN_CFG = {
    base: { label: 'Base', type: 'evm', rpc: 'https://base-rpc.publicnode.com' },
    sol: { label: 'Solana', type: 'sol', rpc: 'https://solana-rpc.publicnode.com' },
    arb: { label: 'Arbitrum', type: 'evm', rpc: 'https://arbitrum-one-rpc.publicnode.com' },
    eth: { label: 'Ethereum L1', type: 'evm', rpc: 'https://ethereum-rpc.publicnode.com' }
  };
  var STABLE_RAILS = [
    { id: 'usdc-sol', token: 'usdc', chain: 'sol' },
    { id: 'usdc-base', token: 'usdc', chain: 'base' },
    { id: 'usdc-arb', token: 'usdc', chain: 'arb' },
    { id: 'usdt-eth', token: 'usdt', chain: 'eth' }
  ];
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
  /* Public OFAC SDN examples (Garantex Europe OU; OFAC actions 2022-04-05 / 2025-08-14).
     Lists change often — reference only, NOT a real-time sanctions screen. */
  var OFAC_EXAMPLES = [
    { network: 'eth', addr: '0x7FF9cFad3877F21d41Da833E2F775dB0569eE3D9', who: { ko: 'Garantex Europe OU (2022-04-05 제재)', en: 'Garantex Europe OU (designated 2022-04-05)' } },
    { network: 'eth', addr: '0x8Dce2aAC0dE82bdCAf6b4373B79f94331b8e4995', who: { ko: 'Garantex Europe OU (2025-08-14 추가)', en: 'Garantex Europe OU (added 2025-08-14)' } },
    { network: 'tron', addr: 'TFwjPScaJRCbSWVAywE1S1WgaUgSnyYUbD', who: { ko: 'Garantex Europe OU (2025-08-14 추가)', en: 'Garantex Europe OU (added 2025-08-14)' } },
    { network: 'tron', addr: 'TJkBr9TZ1xBeJoF7RNWqyEMbYqVJ6fXXHR', who: { ko: 'Garantex Europe OU (2025-08-14 추가)', en: 'Garantex Europe OU (added 2025-08-14)' } },
    { network: 'tron', addr: 'TNDjh6WGLYyWmkh8vfu42bXVHUqFNQ3rDq', who: { ko: 'Garantex Europe OU (2025-08-14 추가)', en: 'Garantex Europe OU (added 2025-08-14)' } }
  ];

  /* ------------------------------------------------------------------
     1b. ☕ 오늘의 3분 한 입 · 데일리 마이크로러닝
         3 tracks × 4 lessons (12) · 24 questions (OX + 4-choice) · 6 confusing pairs.
         Facts align with this app's verified 2026-12-26 data (GENIUS Act, Travel Rule, card list).
         Progress is saved in localStorage under sp_learn_* keys.
     ------------------------------------------------------------------ */
  var LEARN_TRACKS = [
    {
      id: 'stable', badge: 'A', title: ['스테이블코인 기초', 'Stablecoin basics'], short: ['A · 스테이블코인 기초', 'A · Stablecoin basics'],
      lessons: [
        {
          id: 'stable-1',
          title: ['법정화폐 담보 (USDC·USDT)', 'Fiat-backed reserves (USDC · USDT)'],
          hook: ['은행에 맡긴 달러와 뭐가 다를까요?', 'How is it different from a dollar in the bank?'],
          analogy: ['게임방의 ‘1,000원짜리 대용 칩’처럼, 뒤에서 진짜 1달러를 금고에 1:1로 쌓아 둔 디지털 달러예요.', 'Like an arcade chip backed one-for-one by real cash in the vault — a digital dollar.'],
          nums: [
            ['USDC는 서클, USDT는 테더가 발행해요. 둘 다 1개 ≈ 1달러를 목표로 해요.', 'Circle issues USDC; Tether issues USDT. Both target about $1 per coin.'],
            ['미국 GENIUS Act(2027-01-18 시행): 허가된 발행사만 발행, 1:1 이상 준비자산, 월별 공시, 2영업일 내 상환.', 'US GENIUS Act (effective 2027-01-18): permitted issuers only, ≥1:1 reserves, monthly disclosure, T+2 redemption.'],
            ['이 앱은 1달러와의 차이가 0.20% 미만이면 ‘안정’ 신호등을 켜요.', 'This app shows “stable” when the gap from $1 is under 0.20%.'],
          ],
          key: ['스테이블코인은 ‘준비금이 받쳐 주는 디지털 달러’예요. 누가 준비금을 보관하는지가 핵심이에요.', 'A stablecoin is a digital dollar backed by reserves — who holds the reserves is the whole story.'],
          link: { label: ['안전 신호등 보기 →', 'See the safety lights →'], go: 'compare', seg: 'timing', scroll: 'pegSec' },
          quiz: [
            { t: 'ox', q: ['USDC는 테더가, USDT는 서클이 발행한다.', 'Tether issues USDC and Circle issues USDT.'], a: false, ex: ['거짓 — USDC는 서클(Circle), USDT는 테더(Tether)가 발행해요.', 'False — Circle issues USDC and Tether issues USDT.'] },
            { t: 'mc', q: ['1:1 이상 준비자산·월별 공시·2영업일 내 상환을 요구하는 규제는?', 'Which rule requires ≥1:1 reserves, monthly disclosure and T+2 redemption?'], o: [['미국 GENIUS Act (2027-01-18 시행)', 'US GENIUS Act (effective 2027-01-18)'], ['한국 전자금융거래법', 'Korea Electronic Financial Transactions Act'], ['ISO 20022', 'ISO 20022'], ['WTO 관세협정', 'WTO tariff agreement']], a: 0, ex: ['GENIUS Act가 허가 발행사에 요구하는 핵심 요건이에요.', 'These are the core requirements the GENIUS Act places on permitted issuers.'] },
          ],
        },
        {
          id: 'stable-2',
          title: ['디페깅과 준비금', 'Depegging and reserves'],
          hook: ['‘1달러 고정’이 깨지는 순간이 있을까요?', 'Can a $1 peg ever break?'],
          analogy: ['이벤트 매장의 ‘1만 원 교환권’이 소문에 휩싸이면 9천 원에 거래되기도 해요. 준비금에 대한 믿음이 흔들리면 가격도 1달러에서 멀어지죠.', 'Like a store voucher selling for less when rumours spread — if trust in the reserves shakes, the price drifts from $1.'],
          nums: [
            ['디페깅 = 가격이 1달러에서 벗어나는 것. 이 앱 기준: 0.20% 미만 안정 · 0.50% 미만 주의 · 그 이상 불안.', 'Depegging = the price drifting from $1. This app: under 0.20% stable · under 0.50% caution · beyond that alert.'],
            ['준비금 구성(현금·국채 등)과 공시 주기가 신뢰도를 갈라요.', 'Reserve mix (cash, T-bills) and disclosure cadence decide trust.'],
            ['상환 요청이 몰려도 1:1로 돌려줄 수 있어야 ‘펙’이 유지돼요.', 'The peg holds only if 1:1 redemptions are met even in a rush.'],
          ],
          key: ['디페깅은 ‘코인의 가격’이 아니라 ‘준비금을 믿을 수 있나’의 문제예요. 신호등을 보고, 큰 금액은 나눠 쓰는 게 안전해요.', 'Depegging is a question of trust in reserves, not just price. Watch the lights and spread large amounts.'],
          link: { label: ['안전 신호등 보기 →', 'See the safety lights →'], go: 'compare', seg: 'timing', scroll: 'pegSec' },
          quiz: [
            { t: 'ox', q: ['스테이블코인은 법적으로 항상 정확히 1달러 가격이 유지된다.', 'A stablecoin’s market price is always exactly $1 by law.'], a: false, ex: ['거짓 — 시장 가격은 수요·공급과 준비금 신뢰에 따라 1달러에서 벗어날 수 있어요.', 'False — the market price can drift from $1 with supply, demand and reserve confidence.'] },
            { t: 'mc', q: ['이 앱이 1달러 고정 ‘안정’으로 표시하는 기준은?', 'What gap from $1 does this app mark as “stable”?'], o: [['1달러와 차이 0.20% 미만', 'Less than 0.20% from $1'], ['0.50% 미만', 'Less than 0.50%'], ['1% 미만', 'Less than 1%'], ['5% 미만', 'Less than 5%']], a: 0, ex: ['0.20% 미만 안정, 0.50% 미만 주의, 그 이상 불안이에요.', 'Under 0.20% stable, under 0.50% caution, otherwise alert.'] },
          ],
        },
        {
          id: 'stable-3',
          title: ['김프·역프가 생기는 이유', 'Why the kimchi premium appears'],
          hook: ['같은 USDC가 국내에선 1,352원, 해외 환산은 1,335원인 이유는?', 'Why does the same USDC cost ₩1,352 here but ₩1,335 at the global rate?'],
          analogy: ['같은 사과라도 동네 마트마다 값이 달라요. 국내 거래소에서 달러를 사려는 사람이 몰리면 국내 가격이 해외보다 비싸지죠.', 'Same apple, different price per shop — when everyone in Korea wants dollars at once, the local price jumps.'],
          nums: [
            ['김프(%) = Upbit 원화 가격 ÷ (코인 달러 가격 × USD/KRW) − 1', 'Kimchi gap (%) = Upbit KRW price ÷ (coin USD price × USD/KRW) − 1'],
            ['국내 가격이 해외보다 비싸면 + (김프), 싸면 − (역프)예요.', 'Positive when Korea is pricier, negative when cheaper.'],
            ['기준선(≈ +1.80%) 아래면 스테이블코인 경로가, 위면 신용카드가 유리해요.', 'Below the threshold (≈ +1.80%) the stablecoin route wins; above it the credit card.'],
          ],
          key: ['김프·역프는 환율과 국내 수요가 만든 ‘국내 가격표 차이’예요. 오늘 내 결제 금액 기준으로 비교 탭에서 확인하세요.', 'The gap is just the local price tag. Check it for your amount in Compare.'],
          link: { label: ['김프·타이밍 보기 →', 'Kimchi gap · timing →'], go: 'compare', seg: 'timing', scroll: 'kimchiSection' },
          quiz: [
            { t: 'ox', q: ['국내 가격이 해외 시세보다 싸면 ‘역프(−)’ 구간이다.', 'When the Korean price is below the global reference, it is a negative gap.'], a: true, ex: ['맞아요 — 0% 아래는 역프 구간이라 ‘국내가 더 싸요’.', 'Correct — below 0% is a negative gap, where Korea is cheaper.'] },
            { t: 'mc', q: ['김프 +2.5%가 기준선 +1.80%를 넘었을 때 이 앱의 판정은?', 'Kimchi gap +2.5% is above the +1.80% threshold — what does the app say?'], o: [['신용카드가 더 쌀 수 있어요', 'A credit card may be cheaper'], ['스테이블코인이 가장 싸요', 'Stablecoins are the cheapest'], ['무조건 트래블카드', 'Always use a travel card'], ['판정 불가', 'Cannot tell']], a: 0, ex: ['기준선을 넘으면 신용카드가 더 쌀 수 있어요.', 'Above the threshold, the credit card can be cheaper.'] },
          ],
        },
        {
          id: 'stable-4',
          title: ['스테이블코인 카드 결제·T+0 정산', 'Stablecoin card payment & T+0 settlement'],
          hook: ['카드 승인과 정산, 스테이블코인은 어디가 다를까요?', 'Card approval vs settlement — where do stablecoins differ?'],
          analogy: ['카드 결제는 ‘외상 장부’에 적고 2~3일 뒤 돈이 오가요. 스테이블코인 정산은 그 자리에서 계좌이체가 끝나는 것처럼 빠르죠.', 'Card settlement is a ledger paid 2–3 days later; on-chain settlement is like an instant bank transfer.'],
          nums: [
            ['온체인 확정은 수초~수분 → T+0~T+1 정산이 가능해요.', 'On-chain finality takes seconds to minutes → T+0–T+1 settlement.'],
            ['기존 카드 정산은 T+2~T+3 영업일이에요.', 'Card settlement is T+2–T+3 business days.'],
            ['승인은 Visa·Mastercard 카드망, 정산은 스테이블코인 레일 — 역할이 나뉘어요.', 'Approval on Visa/Mastercard rails, settlement on the stablecoin rail.'],
          ],
          key: ['스테이블코인 카드는 ‘카드망 승인 + 코인 잔액 차감 + 빠른 온체인 정산’의 조합이에요.', 'A stablecoin card = card-network approval + coin balance debit + fast on-chain settlement.'],
          link: { label: ['4단계 결제 흐름 보기 →', 'See the 4-step flow →'], go: 'cards', open: 'ccFlow' },
          quiz: [
            { t: 'ox', q: ['기존 카드 정산(T+2~T+3 영업일)보다 온체인 정산이 빠른 편이다.', 'On-chain settlement is faster than card settlement (T+2–T+3 business days).'], a: true, ex: ['맞아요 — 온체인 확정은 수초~수분이라 T+0~T+1 정산이 가능해요.', 'Correct — on-chain finality takes seconds to minutes, enabling T+0–T+1.'] },
            { t: 'mc', q: ['스테이블코인 카드 결제에서 ‘승인’을 담당하는 것은?', 'Who approves a stablecoin card payment?'], o: [['Visa·Mastercard 글로벌 카드망', 'The Visa/Mastercard global card network'], ['업비트 거래소', 'Upbit exchange'], ['USDC 발행사 서클', 'Circle, the USDC issuer'], ['OFAC', 'OFAC']], a: 0, ex: ['승인은 카드망이, 정산은 스테이블코인 레일이 맡아요.', 'The card network approves; the stablecoin rail settles.'] },
          ],
        },
      ],
    },
    {
      id: 'crypto', badge: 'B', title: ['크립토·규제 실전', 'Crypto & regulation in practice'], short: ['B · 크립토·규제 실전', 'B · Crypto & regulation'],
      lessons: [
        {
          id: 'crypto-1',
          title: ['수탁형 vs 비수탁형 지갑', 'Custodial vs non-custodial wallets'],
          hook: ['코인을 ‘은행에 맡기는 것’과 ‘내 금고에 두는 것’의 차이는?', '“Bank-held” vs “own vault” — what’s the difference?'],
          analogy: ['수탁형은 호텔 금고(직원이 보관), 비수탁형은 내 집 금고(열쇠도 내가 가짐)예요. 편한 대신 책임도 다르게 따라와요.', 'Custodial is a hotel safe (staff hold it); non-custodial is your home safe (you hold the key).'],
          nums: [
            ['수탁형: 사업자가 잔액을 보관 — 복구는 쉽지만 사업자 리스크를 안아요.', 'Custodial: the provider holds the balance — easier recovery, but you take provider risk.'],
            ['비수탁형: 내 지갑의 코인을 내가 관리 — 키를 잃으면 복구가 어려워요.', 'Non-custodial: you control the keys — lose them and recovery is hard.'],
            ['카드 8종 중 ether.fi·MetaMask·Gnosis Pay가 비수탁형이에요.', 'Of the 8 cards, ether.fi, MetaMask and Gnosis Pay are non-custodial.'],
          ],
          key: ['편함(수탁)과 통제권(비수탁) 중 무엇을 고르느냐의 문제예요. 둘 다 키·계정 관리가 곧 자산 보호예요.', 'It is comfort (custodial) vs control (non-custodial) — either way, key and account hygiene protects your assets.'],
          link: { label: ['카드 8종 비교 보기 →', 'Compare the 8 cards →'], go: 'cards' },
          quiz: [
            { t: 'ox', q: ['비수탁형 지갑은 사업자가 잔액을 대신 보관해 준다.', 'On a non-custodial wallet, the provider holds your balance for you.'], a: false, ex: ['거짓 — 비수탁형은 내 지갑의 코인을 내가 직접 관리해요.', 'False — you hold and control the coins in your own wallet.'] },
            { t: 'mc', q: ['카드 목록에서 ‘비수탁’으로 표시된 카드는?', 'Which card is marked non-custodial in the card list?'], o: [['ether.fi Cash Card', 'ether.fi Cash Card'], ['RedotPay', 'RedotPay'], ['KAST', 'KAST'], ['Bybit Card', 'Bybit Card']], a: 0, ex: ['ether.fi Cash Card는 비수탁형이에요. RedotPay·KAST·Bybit은 수탁형이에요.', 'ether.fi Cash Card is non-custodial; RedotPay, KAST and Bybit are custodial.'] },
          ],
        },
        {
          id: 'crypto-2',
          title: ['체인·가스비 (Base·Arbitrum·Solana·ETH)', 'Chains & gas fees (Base · Arbitrum · Solana · ETH)'],
          hook: ['같은 USDC를 보내도 수수료가 몇 원 vs 몇백 원인 이유는?', 'Why can sending the same USDC cost a few won or a few hundred?'],
          analogy: ['고속도로 통행료처럼, 어느 도로(체인)로 가느냐에 따라 통행료가 달라요. 붐비는 도로(ETH L1)는 비싸고, 보조 도로(Base·Solana)는 싸죠.', 'Like toll roads: the busy highway (ETH L1) costs more; side roads (Base, Solana) are cheap.'],
          nums: [
            ['Base·Arbitrum·Solana는 USDC 이동 수수료가 1센트 미만인 경우가 많아요.', 'On Base, Arbitrum and Solana, USDC transfer fees are often under a cent.'],
            ['Ethereum L1은 가스비가 급등하면 $10 결제에서 수수료 비중이 커져요.', 'On Ethereum L1, a gas spike can make fees a big share of a $10 payment.'],
            ['이 앱은 실시간 가스비로 ×1·×50·×500 스트레스 테스트를 보여줘요.', 'This app stress-tests live gas at ×1, ×50 and ×500.'],
          ],
          key: ['체인 선택은 ‘같은 코인, 다른 도로’예요. 받는 곳이 지원하는 체인인지 먼저 확인하세요.', 'Choosing a chain is choosing a road for the same coin — first confirm the receiver supports it.'],
          link: { label: ['가스 스트레스 테스트 →', 'Gas stress test →'], go: 'compare', seg: 'cost', pm: true },
          quiz: [
            { t: 'ox', q: ['USDT를 보낼 때 체인과 상관없이 수수료가 항상 같다.', 'USDT transfer fees are always the same regardless of chain.'], a: false, ex: ['거짓 — 체인마다 가스비가 달라요. 이 앱의 가스 스트레스 테스트에서 비교해요.', 'False — each chain has its own fee; compare them in the gas stress test.'] },
            { t: 'mc', q: ['보통 USDC 전송 수수료가 가장 낮은 편인 체인 조합은?', 'Which chain pair usually has the lowest USDC transfer fees?'], o: [['Base · Solana', 'Base · Solana'], ['Ethereum L1', 'Ethereum L1'], ['Ethereum L1 · Arbitrum', 'Ethereum L1 · Arbitrum'], ['모두 동일해요', 'All the same']], a: 0, ex: ['Base·Solana·Arbitrum이 보통 L1보다 훨씬 저렴해요.', 'Base, Solana and Arbitrum are usually far cheaper than L1.'] },
          ],
        },
        {
          id: 'crypto-3',
          title: ['트래블룰 (2027-02-19 전건 확대)', 'The Travel Rule (all transfers from 2027-02-19)'],
          hook: ['‘누가 누구에게 얼마를’ 보냈는지 거래소가 서로 알려 줘야 하면?', 'What if exchanges must pass sender and recipient details to each other?'],
          analogy: ['은행 송금할 때 적는 받는 사람 이름·계좌번호를, 코인 거래소끼리도 주고받는 규칙이에요.', 'The sender/recipient details you fill in for a bank transfer — exchanged between crypto exchanges too.'],
          nums: [
            ['현행: 가상자산 100만 원 이상 이전 시 송수신인 정보 전달.', 'Now: originator/beneficiary data is transmitted for transfers of ₩1,000,000 or more.'],
            ['2027-02-19부터는 금액과 관계없이 VASP 간 모든 이전에 적용돼요.', 'From 2027-02-19 it applies to every VASP-to-VASP transfer regardless of amount.'],
            ['개인 지갑으로 보낼 때는 거래소가 소유 증명을 요청할 수 있어요.', 'To a personal wallet, an exchange may ask you to prove ownership.'],
          ],
          key: ['트래블룰은 ‘코인의 은행 실명 확인’이에요. 보내기 전에 안전 탭에서 3초 점검을 해요.', 'The Travel Rule is the real-name check of crypto. Run the 3-second check in Safety before sending.'],
          link: { label: ['송금 전 3초 점검 →', '3-second pre-send check →'], go: 'safety' },
          quiz: [
            { t: 'ox', q: ['2027-02-19부터는 100만 원 미만 이전에도 트래블룰 정보 제공이 적용된다.', 'From 2027-02-19, Travel Rule data applies to transfers under ₩1,000,000 as well.'], a: true, ex: ['맞아요 — 시행령으로 금액 기준이 폐지돼 전건 적용돼요.', 'Correct — the decree drops the amount threshold and applies it to every transfer.'] },
            { t: 'mc', q: ['현행 트래블룰이 적용되는 기준 금액은?', 'What is the current threshold for the Travel Rule?'], o: [['100만 원 이상', '₩1,000,000 or more'], ['50만 원 이상', '₩500,000 or more'], ['1,000만 원 이상', '₩10,000,000 or more'], ['금액과 무관하게 전건', 'Every transfer, any amount']], a: 0, ex: ['현행은 100만 원 이상, 2027-02-19부터는 금액과 무관하게 전건이에요.', 'Now ₩1,000,000+; from 2027-02-19 every transfer regardless of amount.'] },
          ],
        },
        {
          id: 'crypto-4',
          title: ['AML·OFAC 제재와 동결 리스크', 'AML, OFAC sanctions & freezing risk'],
          hook: ['왜 어느 날 갑자기 지갑이 ‘동결’될 수 있을까요?', 'Why can a wallet suddenly be frozen?'],
          analogy: ['공항 출입국 심사처럼, 제재 명단에 오른 주소와 거래하면 자금이 ‘잠깐 멈춤’ 상태가 될 수 있어요.', 'Like a border check: trading with a sanctioned address can put funds on hold.'],
          nums: [
            ['OFAC SDN: 미국 재무부 제재 명단 — 여기 오른 주소와 거래하면 위험해요.', 'OFAC SDN: the US Treasury sanctions list — trading with listed addresses is risky.'],
            ['거래소·지갑은 AML 시스템으로 의심 거래를 모니터링하고 동결할 수 있어요.', 'Exchanges and wallets monitor suspicious flows under AML and can freeze funds.'],
            ['이 앱의 주소 점검은 실시간 AML 스캔이 아니라 ‘형식 + 공개 제재 예시’ 체크예요.', 'This app’s address check is format + a public sanctions sample, not a live AML scan.'],
          ],
          key: ['모르는 주소와의 거래는 피하고, 해외 VASP는 분쟁 구제가 약할 수 있다는 점을 기억하세요.', 'Avoid unknown addresses, and remember overseas VASPs may offer weaker dispute protection.'],
          link: { label: ['주소 점검 해보기 →', 'Try the address check →'], go: 'safety' },
          quiz: [
            { t: 'ox', q: ['이 앱의 주소 점검은 실시간 체인 상 AML 스캔이다.', 'The address check in this app is a live on-chain AML scan.'], a: false, ex: ['거짓 — 형식 검증과 내장 공개 제재 예시 대조만 해요 (참고용).', 'False — it only checks the format and a built-in sanctions sample (for reference).'] },
            { t: 'mc', q: ['제재 대상 주소와 거래할 때 생길 수 있는 대표 위험은?', 'What is the main risk of trading with a sanctioned address?'], o: [['자금 동결·거래 차단', 'Funds frozen or transactions blocked'], ['수수료가 0원이 됨', 'Fees become zero'], ['앱이 자동으로 환불해 줌', 'The app refunds you automatically'], ['달러 가치가 2달러가 됨', 'The dollar doubles in value']], a: 0, ex: ['제재·AML 리스크로 자금이 묶일 수 있어요.', 'Sanctions and AML risk can freeze your funds.'] },
          ],
        },
      ],
    },
    {
      id: 'defi', badge: 'C', title: ['DeFi 입문', 'DeFi 101'], short: ['C · DeFi 입문', 'C · DeFi 101'],
      lessons: [
        {
          id: 'defi-1',
          title: ['AMM·유동성 풀 한눈에', 'AMMs & liquidity pools at a glance'],
          hook: ['주문 없이 ‘자동 판매기’로 코인을 바꾼다면?', 'What if coins were swapped by a vending machine, with no order book?'],
          analogy: ['자판기에 두 통화를 같은 가치 비율로 넣어 두면, 손님은 한쪽을 넣고 다른 쪽을 꺼내요.', 'A vending machine stocked with equal-value halves of two tokens — put one in, take the other out.'],
          nums: [
            ['AMM = 자동화 시장 조성자. 주문장 대신 유동성 풀의 비율로 가격이 정해져요.', 'AMM = automated market maker. The pool ratio sets the price instead of an order book.'],
            ['거래할수록 풀 비율이 바뀌어 큰 주문은 슬리피지(가격 미끄러짐)가 커요.', 'Each trade shifts the ratio, so bigger orders face more slippage.'],
            ['유동성 공급자는 거래 수수료를 나눠 받는 대신 ‘비영구적 손실’을 안아요.', 'Liquidity providers share fees but face impermanent loss.'],
          ],
          key: ['AMM 가격은 ‘풀 안의 비율’이에요. 슬리피지와 풀 규모를 항상 함께 봐요.', 'AMM price = the pool ratio. Always check slippage and pool size together.'],
          link: { label: ['실효 비용 비교 보기 →', 'Compare effective cost →'], go: 'compare', seg: 'cost' },
          quiz: [
            { t: 'ox', q: ['AMM은 주문장 없이 유동성 풀의 비율로 가격을 정한다.', 'An AMM sets prices from the pool ratio without an order book.'], a: true, ex: ['맞아요 — 풀 안 비율이 곧 가격이에요.', 'Correct — the ratio inside the pool is the price.'] },
            { t: 'mc', q: ['한 번에 아주 큰 주문을 넣을 때 커지는 위험은?', 'What grows when you place a very large order at once?'], o: [['슬리피지(가격 미끄러짐) 증가', 'Slippage (price slip) increases'], ['수수료가 0원이 됨', 'Fees drop to zero'], ['달러 고정이 자동 해제', 'The dollar peg ends'], ['트래블룰 면제', 'Travel Rule exemption']], a: 0, ex: ['큰 주문일수록 풀 비율을 많이 바꿔 슬리피지가 커져요.', 'Bigger orders move the pool ratio more, so slippage grows.'] },
          ],
        },
        {
          id: 'defi-2',
          title: ['담보 대출·LTV·청산', 'Collateral loans, LTV & liquidation'],
          hook: ['코인을 담보로 달러를 빌리면, 가격이 떨어질 때 무슨 일이?', 'Borrow dollars against coins — what happens when prices drop?'],
          analogy: ['집값이 빌린 돈보다 더 떨어지면 은행이 집을 팔아 갚는 것처럼, 담보 가치가 한도를 넘으면 ‘청산’이 일어나요.', 'If collateral falls below the loan threshold, the lender sells it — that is liquidation.'],
          nums: [
            ['LTV(담보가치 대비 대출 비율)가 높을수록 버퍼가 작아요. 예: LTV 80%면 가격 20% 하락에서도 위험해질 수 있어요.', 'Higher LTV (loan-to-value) means a thinner buffer. E.g. at 80% LTV, a 20% price drop can get risky.'],
            ['가격이 한도 아래로 가면 담보가 자동 매도되는 ‘청산’이 일어나요.', 'Below the limit, collateral is auto-sold: liquidation.'],
            ['가격이 급락하면 청산이 연쇄적으로 몰릴 수 있어요.', 'A sharp price drop can trigger cascading liquidations.'],
          ],
          key: ['빌린 돈은 ‘내 돈’이 아니라서, 담보 가격이 흔들리면 청산된다는 점이 가장 큰 리스크예요.', 'Borrowed money is not yours — a wobble in collateral can liquidate it.'],
          link: { label: ['실효 비용 비교 보기 →', 'Compare effective cost →'], go: 'compare', seg: 'cost' },
          quiz: [
            { t: 'ox', q: ['LTV가 높을수록 가격 하락 시 청산 위험이 커진다.', 'The higher the LTV, the greater the liquidation risk in a price drop.'], a: true, ex: ['맞아요 — LTV가 높으면 버퍼가 얇아요.', 'Correct — higher LTV leaves a thinner buffer.'] },
            { t: 'mc', q: ['담보 가치가 한도 아래로 떨어질 때 자동으로 일어나는 일은?', 'What happens automatically when collateral drops below the limit?'], o: [['청산(담보 매도)', 'Liquidation (collateral sold)'], ['트래블룰 확대', 'The Travel Rule expands'], ['스테이블코인 발행', 'Stablecoins are issued'], ['환율 고정', 'The FX rate is fixed']], a: 0, ex: ['담보가 자동 매도되는 청산이 일어나요.', 'Collateral is auto-sold — liquidation.'] },
          ],
        },
        {
          id: 'defi-3',
          title: ['수익률(APY)의 출처와 착시', 'Where APY comes from & its illusions'],
          hook: ['‘연 20% 수익’은 어디서 나오는 돈일까요?', 'Where does “20% APY” money actually come from?'],
          analogy: ['친구가 ‘이자 20% 줄게’ 하면 어디서 돈을 버는지 물어봐야 하죠. DeFi 수익도 수수료·이자·보조금에서 나와요.', 'If a friend promises 20% interest, ask where the money comes from — DeFi yields come from fees, interest and subsidies.'],
          nums: [
            ['APR = 단리 연이율, APY = 복리 포함 연수익률 — 같은 숫자라도 APY가 커 보여요.', 'APR is simple yearly interest; APY includes compounding — the same rate looks bigger as APY.'],
            ['수익 재원: 거래 수수료, 대출 이자, 유동성 채굴 보조금(토큰 보상).', 'Yield sources: trading fees, loan interest, liquidity-mining subsidies (token rewards).'],
            ['보조금이 줄거나 토큰 가격이 떨어지면 수익률이 급락할 수 있어요.', 'When subsidies drop or the token price falls, the yield can collapse.'],
          ],
          key: ['높은 APY일수록 ‘지속 가능한 재원인지’와 ‘원금 위험’을 먼저 확인하세요.', 'The higher the APY, the more you must check whether the source lasts — and the risk to principal.'],
          link: { label: ['실효 비용 비교 보기 →', 'Compare effective cost →'], go: 'compare', seg: 'cost' },
          quiz: [
            { t: 'ox', q: ['APR과 APY가 같아 보여도 APY는 복리를 포함해 더 크게 표시된다.', 'Even when they look alike, APY includes compounding and shows larger.'], a: true, ex: ['맞아요 — 복리가 들어가면 APY가 더 커 보여요.', 'Correct — compounding makes APY look larger.'] },
            { t: 'mc', q: ['DeFi 수익률이 갑자기 떨어지는 흔한 이유는?', 'A common reason DeFi yields suddenly drop?'], o: [['보조금(토큰 보상) 축소·토큰 가격 하락', 'Subsidies cut or token price falls'], ['체인 이름이 바뀜', 'A chain is renamed'], ['카드 정산이 T+2로 바뀜', 'Card settlement becomes T+2'], ['환율이 오르면 무조건 0%', 'FX up means zero']], a: 0, ex: ['보조금과 토큰 가격이 수익률의 큰 부분이에요.', 'Subsidies and token prices are a large part of the yield.'] },
          ],
        },
        {
          id: 'defi-4',
          title: ['스마트컨트랙트·브릿지 리스크', 'Smart contract & bridge risk'],
          hook: ['코드를 잘못 쓰면 ‘은행 창구가 없는 금고’에서 돈이 나올 수 있을까요?', 'If a vault has no clerk, can a bug drain it?'],
          analogy: ['자동 판매기 프로그램에 오류가 있으면 누구나 공짜로 음료를 뽑을 수 있어요. 브릿지는 ‘서로 다른 체인 사이 송금 창구’라 사고가 나면 한 번에 큰 피해가 나요.', 'A bug in the vending machine lets anyone grab drinks; a bridge is a crossing vault between chains — one accident hurts many at once.'],
          nums: [
            ['스마트컨트랙트 리스크: 코드 버그·감사 부족·권한(관리자 키) 오용.', 'Smart contract risk: bugs, missing audits, admin-key abuse.'],
            ['브릿지 리스크: 잠금·발행 구조에 자금이 몰려 있어 해킹·유동성 고갈에 취약해요.', 'Bridge risk: locked or minted funds concentrate in one place, vulnerable to hacks or liquidity runs.'],
            ['이 앱은 비수탁·외부 링크만 다뤄요 — 직접 접속·서명·자산 예치 기능이 없어요.', 'This app stays non-custodial with external links only — no connect, sign or deposit.'],
          ],
          key: ['감사(Audit)와 권한 구조를 확인하고, 한 곳에 다 넣지 말고 나눠 두세요.', 'Check audits and admin permissions, and don’t put everything in one place.'],
          link: { label: ['카드 8종 비교 보기 →', 'Compare the 8 cards →'], go: 'cards' },
          quiz: [
            { t: 'ox', q: ['브릿지는 자금이 한곳에 잠겨 있어 사고가 나면 피해가 클 수 있다.', 'Bridges concentrate funds in one place, so an accident can be costly.'], a: true, ex: ['맞아요 — 그래서 브릿지 사고는 한 번에 규모가 커요.', 'Correct — that is why bridge accidents are large at once.'] },
            { t: 'mc', q: ['스마트컨트랙트 리스크를 줄이는 가장 흔한 방법은?', 'The most common way to reduce smart contract risk?'], o: [['독립 감사(Audit) 확인과 권한 구조 점검', 'Check independent audits and admin permissions'], ['수수료를 더 내기', 'Pay higher fees'], ['계정 이름 바꾸기', 'Rename the account'], ['앱을 더 자주 설치하기', 'Reinstall the app more often']], a: 0, ex: ['감사 결과와 누가 권한을 갖는지 확인하는 것이 기본이에요.', 'Checking audits and who holds admin rights is the basics.'] },
          ],
        },
      ],
    },
  ];

  var LEARN_PAIRS = [
    { id: 'usdc-usdt', title: ['USDC vs USDT', 'USDC vs USDT'],
      aTitle: ['USDC', 'USDC'], a: ['서클(Circle)이 발행해요. 1달러 고정을 목표로 하고, 준비자산 구성·공시를 공개해요.', 'Issued by Circle. Targets $1 and publishes its reserve composition.'],
      bTitle: ['USDT', 'USDT'], b: ['테더(Tether)가 발행해요. 유통 규모가 가장 큰 스테이블코인이에요.', 'Issued by Tether. The largest stablecoin by circulation.'],
      tip: ['둘 다 1달러 고정을 목표로 하지만 발행사·준비금·유통 규모가 달라요. 이 앱 ‘안전 신호등’에서 가격 이탈을 따로 봐요.', 'Both target $1, but issuer, reserves and scale differ — watch each one’s drift in the safety lights.'] },
    { id: 'custody-card', title: ['수탁형 카드 vs 비수탁형 카드', 'Custodial vs non-custodial card'],
      aTitle: ['수탁형 카드', 'Custodial card'], a: ['앱에 충전한 잔액을 사업자가 보관해요. 예: RedotPay·KAST·Bitget·Bybit·Coinbase.', 'The provider holds the topped-up balance. E.g. RedotPay, KAST, Bitget, Bybit, Coinbase.'],
      bTitle: ['비수탁형 카드', 'Non-custodial card'], b: ['카드 결제 시 내 지갑(Vault)의 자산을 써요. 예: ether.fi·MetaMask·Gnosis Pay.', 'Spends from your own wallet/Vault. E.g. ether.fi, MetaMask, Gnosis Pay.'],
      tip: ['편함(수탁) vs 통제권(비수탁) — 키 관리 책임이 어디에 있나요?', 'Comfort (custodial) vs control (non-custodial) — where does key responsibility sit?'] },
    { id: 'travel-aml', title: ['트래블룰 vs AML', 'Travel Rule vs AML'],
      aTitle: ['트래블룰', 'Travel Rule'], a: ['VASP(거래소) 간 ‘송수신인 정보’를 전달하는 의무. 현행 100만 원 이상 → 2027-02-19 전건 확대.', 'Duty to pass originator/beneficiary data between VASPs. Now ₩1,000,000+ → all transfers from 2027-02-19.'],
      bTitle: ['AML', 'AML'], b: ['자금세탁 의심 거래를 감시·보고·차단해요. 의심되면 지갑·거래가 동결될 수 있어요.', 'Monitors, reports and blocks suspected money laundering — funds can be frozen.'],
      tip: ['트래블룰은 ‘누가 누구에게’를 전달, AML은 ‘위험한 거래인가’를 감시해요.', 'The Travel Rule passes who-to-whom; AML watches whether the trade is risky.'] },
    { id: 'settle', title: ['T+0 온체인 정산 vs 기존 카드 D+2~3 정산', 'T+0 on-chain vs card T+2–3 settlement'],
      aTitle: ['T+0 온체인 정산', 'T+0 on-chain settlement'], a: ['온체인 확정은 수초~수분 → T+0~T+1 정산이 가능해요.', 'On-chain finality in seconds to minutes → T+0–T+1 settlement.'],
      bTitle: ['기존 카드 정산', 'Card settlement'], b: ['카드사·매입사 정산은 T+2~T+3 영업일이에요.', 'Issuer/acquirer settlement takes T+2–T+3 business days.'],
      tip: ['돈이 ‘그 자리에서’ vs ‘며칠 뒤에’ — 가맹점 현금흐름이 달라져요.', 'Money now vs days later — merchant cash flow changes.'] },
    { id: 'apy-apr', title: ['APY vs APR', 'APY vs APR'],
      aTitle: ['APR', 'APR'], a: ['단리 연이율 — 복리를 포함하지 않아요.', 'Simple yearly rate — no compounding.'],
      bTitle: ['APY', 'APY'], b: ['복리를 포함한 연수익률 — 같은 이자율이면 APY가 더 커 보여요.', 'Yearly yield with compounding — the same rate looks larger as APY.'],
      tip: ['비교할 땐 같은 기준으로 — 복리가 들어가면 APY, 안 들어가면 APR이에요.', 'Compare like with like — APY with compounding, APR without.'] },
    { id: 'l1-l2', title: ['L1 vs L2', 'L1 vs L2'],
      aTitle: ['L1 (Ethereum·Solana)', 'L1 (Ethereum · Solana)'], a: ['자체 합의·보안을 가진 기본 체인이에요.', 'Base chains with their own consensus and security.'],
      bTitle: ['L2 (Base·Arbitrum)', 'L2 (Base · Arbitrum)'], b: ['L1 위에서 처리해 수수료를 낮춘 레이어예요. 보안은 L1에 기대요.', 'Layers that process on top of L1 to cut fees — security leans on L1.'],
      tip: ['L2는 L1의 보안을 빌려 쓰는 대신 값이 싸요 — 정산은 결국 L1에 남아요.', 'L2 borrows L1’s security and costs less — settlement still lands on L1.'] },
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

    'home.key': 'USDC · USDT · offshore dollars',
    'home.identity': 'Cash out or <b class="id-hl">pay by card?</b>',
    'home.qk1': 'Kimchi gap now',
    'home.qk2': '3-second pre-send check',
    'home.qk2Val': 'Travel Rule · wrong deposit',
    'home.qk2Sub': '5-point checklist · all transfers from 2027-02-19',
    'home.qk3Title': 'New here? Stablecoin card in 4 steps',
    'home.qk3Sub': 'Get & move coins → card approval → instant conversion & settlement → cashback, tax & reporting',
    'flow.s1': 'Get &amp; move<br>coins',
    'flow.s2': 'Card spend<br>· approval',
    'flow.s3': 'Instant convert<br>· settlement',
    'flow.s4': 'Cashback<br>· tax · report',
    'home.flowCta': 'See the full flow & FAQ',
    'home.pegTitle': 'Stablecoin safety traffic lights',
    'home.pegSub': 'See how close each coin is to $1, live',

    'compare.title': 'Payment vs cash-out',
    'compare.sub': 'The same amount gives a different answer when billed in USD vs KRW. Try the currency toggle.',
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

    'target.title': 'My target alert',
    'target.saved': 'Saved',
    'target.desc': 'Turns green when the domestic price gap (kimchi) drops to this level or below.',
    'target.below': 'or below',
    'target.endLeft': '−1.0% (negative)',
    'target.endRight': '+3.0%',
    'target.note': 'This app runs no push server. Your target is saved in this browser only, and every time you open the app it checks the condition and turns green.',
    'timing.methodSummary': 'How is this number calculated?',
    'timing.cardCta': 'Cards verified for Korea',
    'chart.title': 'Domestic price gap trend',
    'chart.sub': 'Real hourly snapshots collected from public APIs',
    'chart.all': 'All',
    'chart.recent': 'Recent',
    'thr.label': 'Threshold',

    'cards.title': 'Cards that actually work in Korea',
    'cards.sub': 'Korea eligibility in a 6-level status badge with the date checked',
    'cards.disclaim': 'Links to official issuers (we do not issue, broker or take referral fees · comparison only)',
    'cards.filterAria': 'Card status filter',
    'cards.fAll': 'All',
    'cards.fVerified': 'Verified',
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
    'cards.why.d1': 'Overseas fee 1–2%',
    'cards.why.d2': 'FX 0–1% · cashback',
    'cards.why.d3': 'USD 0% FX · 0–3% back',
    'cards.why.rLimit': 'Limits · watch-outs',
    'cards.why.e1': 'Fee & point conditions',
    'cards.why.e2': 'Top-up cap · rate',
    'cards.why.e3': 'Caps · token lock · KRW FX',
    'cards.cost.l1k': 'Regular overseas credit card',
    'cards.cost.l1v': '~2% (brand 1% + overseas service 0.2% + FX spread)',
    'cards.cost.l2k': 'Travel card',
    'cards.cost.l2v': '0% baseline on new KRW top-up · cashback 0–0.5%',
    'cards.cost.l3k': 'Stablecoin card',
    'cards.cost.l3v': 'USD billing 0% FX + cashback · KRW billing FX 1.5–1.7%',
    'cards.why.more': 'See details ▾',
    'cards.why.when1': '<b>When a travel card wins</b> — if you fund fresh KRW only, need 0% FX or ATM withdrawals, or want to avoid crypto price swings and overseas-VASP regulatory risk.',
    'cards.why.when2': '<b>When a stablecoin card wins</b> — if you already hold USDC/USDT, bill mostly in dollars, and will actually use the card’s own perks such as 1–3% cashback or a non-custodial structure.',
    'cards.why.when3': '<b>When both lose</b> — above the cashback cap, or when KRW spending carries 1.5–1.7% FX, a regular or travel card can be cheaper. Switch currency to KRW in the Compare tab first.',
    'cards.why.note': 'This app recommends no card. Figures are from public sources as of 2026-12-26; each issuer’s final notice prevails.',

    'cards.flow.pmTag': 'Check point',
    'cards.flow.title': 'Stablecoin card payment flow (4 steps)',
    'cards.flow.sub': 'Get & move coins → card spend & approval → instant conversion & merchant settlement → cashback, tax & reporting',
    'cards.flow.t1': 'Get & move coins',
    'cards.flow.d1': 'Move USDC/USDT you hold to the card provider or wallet, or buy with KRW on an exchange and send it. On a non-custodial card your own wallet coins pay the merchant. Exchange withdrawal fees and the kimchi gap land here.',
    'cards.flow.p1': 'This step changes the answer — check the tether premium (+0.73% example) and exchange withdrawal fees (USDC Solana 0.7, USDT Tron 0 etc., Oct 2026 survey) in the Compare tab.',
    'cards.flow.t2': 'Card spend & approval',
    'cards.flow.d2': 'Paying at a Visa/Mastercard merchant deducts the amount from your coin or card balance. Billed in USD, many cards charge 0% FX; billed in KRW, 0.5–1.7% FX applies.',
    'cards.flow.p2': 'On the same $100, USD billing keeps the cashback and KRW billing lets FX eat it. Use the USD | KRW toggle in Compare to see it.',
    'cards.flow.t3': 'Instant conversion & merchant settlement',
    'cards.flow.d3': 'At approval the coins are converted to fiat and the merchant is settled in local currency. On-chain finality in seconds to minutes allows T+0–T+1 settlement, unlike card settlement at T+2–T+3 business days.',
    'cards.flow.p3': 'Interchange rates are not public (unverified). Interchange alone cannot fund 2–3% cashback for long: cards recover the cost from FX spreads, Borrow interest and paid memberships.',
    'cards.flow.t4': 'Cashback, tax & reporting',
    'cards.flow.d4': 'Cashback is paid in tokens (ETHFI, XPL and others) or stablecoins/Earn with locks, holds, monthly caps and excluded categories. Overseas card use above $10,000 a year is notified to the NTS and Customs; the first CARF exchange in 2027 and the Travel Rule expansion on 2027-02-19 apply.',
    'cards.flow.p4': 'Do not read “3%” alone: check the cap, payout asset and cut-off date — ether.fi’s cut on 2027-01-08 and Gnosis Pay ending 2026-12-20 show how terms can erase the effective gain.',
    'cards.flow.note': 'Step descriptions summarise public sources as of 2026-12-26 and may differ from each issuer/card company/custodian’s actual process. Not legal or investment advice.',

    'cards.faq.title': 'Frequently asked questions (5)',
    'cards.faq.sub': 'Cards issued in Korea · what the 3% depends on · KRW billing · tax & reporting · travel card compared',
    'cards.faq.q1': 'Which cards can be issued in Korea?',
    'cards.faq.a1': '<p>As of 2026-12-26, <b>three cards have confirmed first-hand issuance for Korean accounts: ether.fi Cash, KAST and Bitget Wallet Card</b>. Three more list Korea on their official country pages but have no first-hand Korean issuance yet — <b>COCA, Tria and Solid (conditional)</b>. <b>Bybit</b> conflicts by source.</p><p>RedotPay has a report of new Korean issuance stopping (2026-09-15); MetaMask, Coinbase, Plasma One, OKX and Ready are not available in Korea; Gnosis Pay ended on 2026-12-20. MoonPay Cards is a business programme rolling out in Jan 2027. <b>Check the status badge and checked date in the Cards tab.</b></p>',
    'cards.faq.q2': 'Is the 3% cashback real?',
    'cards.faq.a2': '<p><b>It is conditional.</b> ether.fi Core 3% applies to the first $2,000 a month, is paid in ETHFI, carries a 7-day lock and manual claim, and drops to 3% on designated categories and 2% elsewhere for new Core members from 2027-01-08. Bitget base 2% (3% Booster from $200 monthly eligible spend, cap unverified); KAST 1.5% up to $30 a month.</p><p>Do not read “3%” without the cap, payout asset, excluded categories and cut-off date. In Compare, use <b>With cashback | Fees only</b> to see the ranking without cashback.</p>',
    'cards.faq.q3': 'What happens when I pay in KRW?',
    'cards.faq.a3': '<p>The card balance is in dollars, so <b>FX applies</b>: ether.fi ~1.5%, Bitget 1.7% + 0.05–0.2% conversion, KAST 0.5–1.75%. On KRW billing the 3% cashback shrinks to about +1.5% (ether.fi), Bitget about +0.2% and KAST around 0%.</p><p>If you will pay in KRW, switch the billing currency to <b>KRW</b> in Compare — the ranking flips on the same amount.</p>',
    'cards.faq.q4': 'What about tax and FX reporting?',
    'cards.faq.a4': '<p>Overseas card use <b>above $10,000 a year is notified to the NTS and Customs</b>. Since 2026-12-03, 26 virtual-asset transfer providers report cross-border transfers to the Bank of Korea, shared with the NTS, Customs and FIU. The first CARF exchange in 2027 can bring crypto-card records into tax checks.</p><p><b>From 2027-02-19 the Travel Rule (originator/beneficiary data) applies to every VASP-to-VASP transfer regardless of amount.</b> Use the pre-send checklist in Safety — this app is not tax or legal advice.</p>',
    'cards.faq.q5': 'I have a travel card — why bother?',
    'cards.faq.a5': '<p>If you top up fresh KRW and start from KRW, <b>a travel card is still the 0% baseline</b>. This app compares only <b>whether people who already hold USDC/USDT should cash out to KRW or pay by card</b>.</p><p>On USD billing a stablecoin card leads by +1.5–3% headline (a durable +1–2pp after caps, tokens and the 2027 cut); on KRW billing FX eats the cashback. This app recommends no card.</p>',

    'safety.title': 'Safety',
    'safety.sub': 'Pre-send 3-second check, regulation radar and check history in one place.',
    'safety.bannerTitle': '1-minute safety check before getting a card',
    'safety.bannerSub': 'Once you tick all five wrong-deposit checks below, the pre-card check is done. Then review the 3 cards verified for Korea and the 3 conditional ones.',
    'safety.bannerBtn': 'See cards that work in Korea',
    'safety.radarTitle': 'Regulation radar',
    'safety.radarSub': 'Rules and dates that hit card payment and settlement directly',
    'safety.histTitle': 'Check history',
    'safety.histClear': 'Clear',
    'safety.histSub': 'Each time you copy the check summary, the latest 5 are saved in this browser (localStorage).',

    'check.title': '3-second pre-send check',
    'check.sub': 'Pick where and how much you are sending, and we check the Travel Rule, a wrong-deposit checklist and the address format right away.',
    'field.from': 'From',
    'field.to': 'To',
    'field.coin': 'Coin',
    'field.network': 'Network',
    'field.amount': 'How much?',
    'cur.krw': 'KRW',
    'cur.usd': 'USD',
    'addr.title': 'Basic wallet address check',
    'addr.placeholder': 'Paste the receiving address',
    'addr.ofacSummary': 'View public OFAC example list',
    'addr.ofacNote': 'These addresses are examples published on the US OFAC SDN list. The list changes often, and unlisted addresses can also be sanctioned.',
    'addr.caveat': 'This is NOT a live on-chain AML scan — it only checks the address format and a public sanctions reference (for reference only). Actual risk is screened separately by the exchange or wallet’s AML system.',
    'copy.text': 'Copy check summary',
    'copy.hint': 'Paste it into KakaoTalk or any messenger to share · each copy is saved to check history',

    'alert.title': 'Get change alerts (optional)',

    'foot.thin': 'Non-custodial live comparison service · no issuance, custody or referrals · sources: open.er-api / Kraken / Upbit / PublicNode RPC',
    'foot.srcTitle': 'Data sources · updates',
    'foot.disclaimer': '<strong>Disclaimer</strong> — StablePass is a free information tool built on public data. It has no wallet connection, transfer, exchange, buy-recommendation or payment-processing functions. It is not affiliated with or sponsored by any card issuer, exchange or token issuer, and recommends no product. The card tab summarises issuer-published sources for comparison only and does not issue, broker or intermediate cards. Results vary with assumptions and live prices; actual billing and withdrawal amounts follow each provider’s final notice. Regulatory notes reflect public sources as of 2026-12-26 and are not legal or investment advice.',
    'foot.sources': 'View sources',
    'foot.built': 'Independent personal project · free information tool (Beta)'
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
  var prevHomeSave = null;
  var prevHomeKimchi = null;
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
    var map = { live: ['live', L('실시간', 'Live')], cache: ['cache', L('캐시', 'Cache')], fallback: ['fallback', L('기준치', 'Fallback')], fixed: ['fixed', L('고정 가정', 'Fixed')] };
    var m = map[status] || map.fallback;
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
  function cacheGet(name, maxAgeMs) {
    try {
      var raw = localStorage.getItem(LS_PREFIX + name);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || typeof o.t !== 'number') return null;
      if (maxAgeMs && (Date.now() - o.t) > maxAgeMs) return null;
      return o;
    } catch (e) { return null; }
  }
  function cacheSet(name, d) {
    try { localStorage.setItem(LS_PREFIX + name, JSON.stringify({ t: Date.now(), data: d })); } catch (e) { /* quota / private mode */ }
  }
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
     5. Live data loaders (each never throws; falls back: API → cache → benchmark)
     ------------------------------------------------------------------ */
  function loadFx() {
    var primary = 'https://open.er-api.com/v6/latest/USD';
    return fetchJSON(primary).then(function (j) {
      if (!j || j.result !== 'success' || !j.rates || !j.rates.KRW || !j.rates.EUR || !j.rates.JPY || !j.rates.GBP) throw new Error('bad payload');
      var obj = {
        krwPerUsd: +j.rates.KRW,
        perUsd: { EUR: +j.rates.EUR, JPY: +j.rates.JPY, GBP: +j.rates.GBP },
        asOf: j.time_last_update_unix ? j.time_last_update_unix * 1000 : Date.now(),
        source: 'open.er-api.com'
      };
      cacheSet('fx', obj);
      data.fx = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
    }).catch(function () {
      return fetchJSON('https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW,EUR,JPY,GBP').then(function (j) {
        if (!j || !j.rates || !j.rates.KRW) throw new Error('bad payload');
        var obj = {
          krwPerUsd: +j.rates.KRW,
          perUsd: { EUR: +j.rates.EUR, JPY: +j.rates.JPY, GBP: +j.rates.GBP },
          asOf: Date.parse(j.date + 'T16:00:00Z'),
          source: 'api.frankfurter.dev'
        };
        cacheSet('fx', obj);
        data.fx = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
      });
    }).catch(function () {
      return fetchJSON('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json').then(function (j) {
        if (!j || !j.usd || !j.usd.krw) throw new Error('bad payload');
        var obj = {
          krwPerUsd: +j.usd.krw,
          perUsd: { EUR: +j.usd.eur, JPY: +j.usd.jpy, GBP: +j.usd.gbp },
          asOf: Date.parse(j.date + 'T00:00:00Z'),
          source: 'currency-api (jsDelivr)'
        };
        cacheSet('fx', obj);
        data.fx = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
      });
    }).catch(function () {
      var c = cacheGet('fx', 0);
      if (c) { data.fx = Object.assign({}, c.data, { status: 'cache', fetchedAt: c.t }); return; }
      data.fx = {
        krwPerUsd: bench.fx.krwPerUsd, perUsd: bench.fx.perUsd, asOf: Date.parse(bench.fx.asOf),
        source: 'benchmarks.json', status: 'fallback', fetchedAt: null
      };
    });
  }

  function loadPricesFromKraken() {
    var url = 'https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD';
    return fetchJSON(url).then(function (j) {
      var r = j && j.result;
      if (!r) throw new Error('bad kraken');
      var keys = Object.keys(r);
      function pick(cands) {
        var i, k, c;
        for (i = 0; i < cands.length; i++) {
          for (k = 0; k < keys.length; k++) {
            if (keys[k].toUpperCase() === cands[i]) { c = +(r[keys[k]].c && r[keys[k]].c[0]); if (c > 0) return c; }
          }
        }
        for (i = 0; i < cands.length; i++) {
          for (k = 0; k < keys.length; k++) {
            if (keys[k].toUpperCase().slice(-cands[i].length) === cands[i]) { c = +(r[keys[k]].c && r[keys[k]].c[0]); if (c > 0) return c; }
          }
        }
        return NaN;
      }
      var obj = {
        usdcUsd: pick(['USDCUSD']),
        usdtUsd: pick(['USDTZUSD', 'USDTUSD']),
        ethUsd: pick(['XETHZUSD', 'ETHUSD']),
        solUsd: pick(['SOLUSD']),
        asOf: Date.now(), source: 'Kraken'
      };
      if (!(obj.usdcUsd > 0 && obj.usdtUsd > 0 && obj.ethUsd > 0 && obj.solUsd > 0)) throw new Error('kraken missing pair');
      obj.usdcKrw = obj.usdcUsd * data.fx.krwPerUsd;
      obj.usdtKrw = obj.usdtUsd * data.fx.krwPerUsd;
      cacheSet('prices', obj);
      data.prices = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
    });
  }

  function setPricesFromCoinPaprika() {
    var ids = { usdcUsd: 'usdc-usd-coin', usdtUsd: 'usdt-tether', ethUsd: 'eth-ethereum', solUsd: 'sol-solana' };
    var keys = Object.keys(ids);
    return Promise.all(keys.map(function (k) {
      return fetchJSON('https://api.coinpaprika.com/v1/tickers/' + ids[k] + '?quotes=USD', null, 7000).then(function (j) {
        var p = j && j.quotes && j.quotes.USD && j.quotes.USD.price;
        if (!(p > 0)) throw new Error('bad paprika');
        return { k: k, p: +p, at: Date.parse(j.last_updated || '') || Date.now() };
      });
    })).then(function (rows) {
      var obj = { asOf: rows[0].at, source: 'CoinPaprika' };
      rows.forEach(function (r) { obj[r.k] = r.p; });
      obj.usdcKrw = obj.usdcUsd * data.fx.krwPerUsd;
      obj.usdtKrw = obj.usdtUsd * data.fx.krwPerUsd;
      cacheSet('prices', obj);
      data.prices = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
    });
  }

  function loadPricesFromCoinGecko() {
    var cgUrl = 'https://api.coingecko.com/api/v3/simple/price?ids=usd-coin,tether,ethereum,solana&vs_currencies=usd,krw&include_last_updated_at=true';
    return fetchJSON(cgUrl).then(function (j) {
      if (!j || !j['usd-coin'] || !j['tether'] || !j['ethereum'] || !j['solana']) throw new Error('bad payload');
      var obj = {
        usdcUsd: +j['usd-coin'].usd, usdtUsd: +j['tether'].usd,
        usdcKrw: +j['usd-coin'].krw, usdtKrw: +j['tether'].krw,
        ethUsd: +j['ethereum'].usd, solUsd: +j['solana'].usd,
        asOf: (j['usd-coin'].last_updated_at || Math.floor(Date.now() / 1000)) * 1000,
        source: 'CoinGecko'
      };
      cacheSet('prices', obj);
      data.prices = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
    });
  }

  function loadPrices() {
    var fresh = cacheGet('prices', 60000);
    if (fresh && fresh.data && fresh.data.usdcUsd) {
      data.prices = Object.assign({}, fresh.data, { status: 'live', fetchedAt: fresh.t });
      return Promise.resolve();
    }
    return loadPricesFromKraken().catch(setPricesFromCoinPaprika).catch(loadPricesFromCoinGecko).catch(function () {
      var c = cacheGet('prices', 0);
      if (c) { data.prices = Object.assign({}, c.data, { status: 'cache', fetchedAt: c.t }); return; }
      data.prices = {
        usdcUsd: bench.stable.usdcUsd, usdtUsd: bench.stable.usdtUsd, usdcKrw: bench.stable.usdcKrw, usdtKrw: bench.stable.usdtKrw,
        ethUsd: bench.stable.ethUsd, solUsd: bench.stable.solUsd, asOf: bench.stable.asOf * 1000,
        source: 'benchmarks.json', status: 'fallback', fetchedAt: null
      };
    });
  }

  function loadUpbit() {
    var url = 'https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC';
    return fetchJSON(url).then(function (j) {
      if (!Array.isArray(j)) throw new Error('bad payload');
      var usdt = j.filter(function (x) { return x.market === 'KRW-USDT'; })[0];
      var usdc = j.filter(function (x) { return x.market === 'KRW-USDC'; })[0];
      if (!usdt || !usdc) throw new Error('bad payload');
      var obj = { usdtKrw: +usdt.trade_price, usdcKrw: +usdc.trade_price, asOf: +usdc.trade_timestamp, source: 'Upbit' };
      cacheSet('upbit', obj);
      data.upbit = Object.assign({}, obj, { status: 'live', fetchedAt: Date.now() });
    }).catch(function () {
      var c = cacheGet('upbit', 0);
      if (c) { data.upbit = Object.assign({}, c.data, { status: 'cache', fetchedAt: c.t }); return; }
      data.upbit = { usdtKrw: bench.upbit.usdtKrw, usdcKrw: bench.upbit.usdcKrw, asOf: bench.upbit.asOf, source: 'benchmarks.json', status: 'fallback', fetchedAt: null };
    });
  }

  function rpcCall(url, method, params) {
    return fetchJSON(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params })
    }).then(function (j) {
      if (!j || j.error) throw new Error((j && j.error && j.error.message) || 'rpc error');
      return j.result;
    });
  }

  function loadGas() {
    var tasks = ['base', 'arb', 'eth'].map(function (k) {
      return rpcCall(CHAIN_CFG[k].rpc, 'eth_gasPrice', []).then(function (hex) {
        var gwei = parseInt(hex, 16) / 1e9;
        if (!(gwei > 0 && isFinite(gwei))) throw new Error('bad gas');
        cacheSet('gas_' + k, { gwei: gwei });
        data.gas[k] = { gwei: gwei, status: 'live', at: Date.now() };
      }).catch(function () {
        var c = cacheGet('gas_' + k, 0);
        if (c && c.data && c.data.gwei > 0) { data.gas[k] = { gwei: c.data.gwei, status: 'cache', at: c.t }; }
        else { data.gas[k] = { gwei: bench.gas[k].gwei, status: 'fallback', at: null }; }
      });
    });
    tasks.push(rpcCall(CHAIN_CFG.sol.rpc, 'getRecentPrioritizationFees', [[TOKEN_MINT_SOL_USDC]]).then(function (r) {
      var fees = (r || []).map(function (x) { return +x.prioritizationFee; }).filter(function (n) { return isFinite(n) && n >= 0; }).sort(function (a, b) { return a - b; });
      if (!fees.length) throw new Error('empty fees');
      var med = fees[Math.floor(fees.length / 2)];
      cacheSet('gas_sol', { prioMedian: med, samples: fees.length });
      data.gas.sol = { prioMedian: med, samples: fees.length, status: 'live', at: Date.now() };
    }).catch(function () {
      var c = cacheGet('gas_sol', 0);
      if (c && c.data) { data.gas.sol = { prioMedian: c.data.prioMedian, samples: c.data.samples || 0, status: 'cache', at: c.t }; }
      else { data.gas.sol = { prioMedian: bench.gas.sol.prioMedianMicroLamportsPerCu, samples: 0, status: 'fallback', at: null }; }
    }));
    return Promise.all(tasks);
  }

  function overallGasStatus() {
    var st = ['base', 'arb', 'eth', 'sol'].map(function (k) { return data.gas[k] ? data.gas[k].status : 'fallback'; });
    if (st.indexOf('fallback') !== -1) return 'fallback';
    if (st.indexOf('cache') !== -1) return 'cache';
    return 'live';
  }
  function overallStatus() {
    var st = [data.fx.status, data.prices.status, data.upbit.status, overallGasStatus()];
    if (st.indexOf('fallback') !== -1) return 'fallback';
    if (st.indexOf('cache') !== -1) return 'cache';
    return 'live';
  }

  /* ------------------------------------------------------------------
     6. Benchmarks & state init / URL sync
     ------------------------------------------------------------------ */
  function initDataFromBench() {
    data = {
      fx: { krwPerUsd: bench.fx.krwPerUsd, perUsd: bench.fx.perUsd, asOf: Date.parse(bench.fx.asOf), source: 'benchmarks.json', status: 'fallback', fetchedAt: null },
      prices: {
        usdcUsd: bench.stable.usdcUsd, usdtUsd: bench.stable.usdtUsd, usdcKrw: bench.stable.usdcKrw, usdtKrw: bench.stable.usdtKrw,
        ethUsd: bench.stable.ethUsd, solUsd: bench.stable.solUsd, asOf: bench.stable.asOf * 1000, source: 'benchmarks.json', status: 'fallback', fetchedAt: null
      },
      upbit: { usdtKrw: bench.upbit.usdtKrw, usdcKrw: bench.upbit.usdcKrw, asOf: bench.upbit.asOf, source: 'benchmarks.json', status: 'fallback', fetchedAt: null },
      gas: {
        base: { gwei: bench.gas.base.gwei, status: 'fallback', at: null },
        arb: { gwei: bench.gas.arb.gwei, status: 'fallback', at: null },
        eth: { gwei: bench.gas.eth.gwei, status: 'fallback', at: null },
        sol: { prioMedian: bench.gas.sol.prioMedianMicroLamportsPerCu, samples: 0, status: 'fallback', at: null }
      }
    };
  }

  function computeCardVar() {
    var a = bench.assumptions;
    var fx = a.card.fxSpreadPct / 100, brand = a.card.brandPct / 100, svc = a.card.servicePct / 100, reward = a.card.rewardPct / 100;
    var mult = (1 + fx) * (1 + brand + svc);
    return mult - 1 - reward * mult;
  }
  function computeThresholdForCard(cardVar) {
    var a = bench.assumptions;
    var f = a.stable.tradeFeePct / 100, off = a.stable.offrampPct / 100;
    return ((1 + cardVar - off) / (1 + f) - 1) * 100;
  }

  function buildDefaults() {
    var a = bench.assumptions;
    var pStar = computeThresholdForCard(computeCardVar());
    DEFAULT_THRESHOLD = Math.round(pStar * 20) / 20;   // nearest 0.05%  (≈ +1.80%)
    DEFAULTS = {
      lang: 'ko', tab: 'home', cseg: 'cost',
      amount: 100, gasMult: 1, cardFilter: 'all', cardOpen: null,
      fx: a.card.fxSpreadPct, brand: a.card.brandPct, svc: a.card.servicePct, reward: a.card.rewardPct,
      trSpread: a.travel.spreadPct, trExtra: a.travel.extraPct, off: a.stable.offrampPct,
      threshold: DEFAULT_THRESHOLD,
      kimchiTarget: 0,
      range: 'all',
      exitCur: 'USD', exitCb: 'inc', coinSel: 'usdc',
      from: 'upbit', to: 'personal', coin: 'usdc', network: 'base',
      checkAmt: 500000, checkCur: 'KRW', checkMemo: { KRW: 500000, USD: null }, checks: [false, false, false, false, false], address: ''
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
    if (tab === 'timing') { state.tab = 'compare'; state.cseg = 'timing'; }      /* legacy v2 links */
    else if (tab === 'check') { state.tab = 'safety'; }
    else if (TABS.indexOf(tab) !== -1) state.tab = tab;
    var seg = (p.get('seg') || '').toLowerCase();
    if (seg === 'timing' || seg === 'cost') state.cseg = seg;
    state.lang = (p.get('lang') || '').toLowerCase() === 'en' ? 'en' : 'ko';
    state.amount = numParam(p, 'amount', 0, 1e9, state.amount);
    var exCur = (p.get('cur') || '').toUpperCase();
    if (exCur === 'USD' || exCur === 'KRW') state.exitCur = exCur;
    if (p.get('cb') === 'fee' || p.get('cb') === 'inc') state.exitCb = p.get('cb');
    if (p.get('coin') === 'usdt') state.coinSel = 'usdt';
    if (p.has('gas')) {
      var g = parseFloat(p.get('gas'));
      var opts = bench.assumptions.gasMultipliers;
      if (isFinite(g) && g > 0) {
        var best = opts[0], bd = Math.abs(Math.log(g / opts[0]));
        opts.forEach(function (o) { var dd = Math.abs(Math.log(g / o)); if (dd < bd) { bd = dd; best = o; } });
        state.gasMult = best;
      }
    }
    /* saved preferences (local only) */
    var savedTarget = prefGet('target');
    if (typeof savedTarget === 'number' && isFinite(savedTarget)) state.kimchiTarget = Math.min(3, Math.max(-1, savedTarget));
    var savedThr = prefGet('threshold');
    if (typeof savedThr === 'number' && isFinite(savedThr)) state.threshold = Math.min(3, Math.max(-0.5, savedThr));
  }

  function trimNum(n) { return String(Number(Number(n).toFixed(4))); }

  function writeURL() {
    try {
      var p = new URLSearchParams();
      if (state.tab !== DEFAULTS.tab) p.set('tab', state.tab);
      if (state.lang === 'en') p.set('lang', 'en');
      if (state.amount !== DEFAULTS.amount) p.set('amount', trimNum(state.amount));
      if (state.gasMult !== DEFAULTS.gasMult) p.set('gas', trimNum(state.gasMult));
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
     7. Rates & compare engine (same verified formulas as PayCompare KR)
     ------------------------------------------------------------------ */
  function tokenPriceUsd(token) { return token === 'usdt' ? data.prices.usdtUsd : data.prices.usdcUsd; }
  function tokenUpbitKrw(token) { return token === 'usdt' ? data.upbit.usdtKrw : data.upbit.usdcKrw; }

  function kimchiInfo(token) {
    var p = tokenPriceUsd(token);
    var u = tokenUpbitKrw(token);
    var R0 = data.fx.krwPerUsd;
    var fairGlobalKrw = p * R0;
    return {
      p: p, u: u, fairGlobalKrw: fairGlobalKrw,
      kimchi: fairGlobalKrw > 0 ? u / fairGlobalKrw - 1 : 0,
      depegBp: (p - 1) * 10000
    };
  }

  function gasFeeUsd(chain, mult) {
    var g = data.gas[chain];
    mult = mult || 1;
    if (chain === 'sol') {
      var lamports = bench.gas.sol.baseLamports + (g.prioMedian || 0) * bench.gas.sol.cu / 1e6;
      return lamports / 1e9 * mult * data.prices.solUsd;
    }
    var gwei = (g.gwei || 0) * mult;
    var eth = gwei * 1e-9 * bench.gas.evmGasUnits;
    return eth * data.prices.ethUsd;
  }

  function gasDetail(chain, mult) {
    var g = data.gas[chain];
    mult = mult || 1;
    if (chain === 'sol') {
      var lamports = bench.gas.sol.baseLamports + (g.prioMedian || 0) * bench.gas.sol.cu / 1e6;
      return {
        ko: '기본 5,000 lamports + 우선순위 중위 ' + fmtInt(g.prioMedian || 0) + ' µlamports/CU × ' + fmtInt(bench.gas.sol.cu) + ' CU = ' + fmtInt(lamports) + ' lamports × SOL ' + fmtUsdCents(data.prices.solUsd) + (mult !== 1 ? ' (×' + mult + ')' : ''),
        en: 'base 5,000 lamports + median priority ' + fmtInt(g.prioMedian || 0) + ' µlamports/CU × ' + fmtInt(bench.gas.sol.cu) + ' CU = ' + fmtInt(lamports) + ' lamports × SOL ' + fmtUsdCents(data.prices.solUsd) + (mult !== 1 ? ' (×' + mult + ')' : '')
      };
    }
    var gwei = (g.gwei || 0) * mult;
    var txt = (gwei < 0.01 ? gwei.toFixed(4) : gwei.toFixed(3)) + ' gwei × ' + fmtInt(bench.gas.evmGasUnits) + ' gas × ETH ' + fmtUsdCents(data.prices.ethUsd) + (mult !== 1 ? ' (×' + mult + ')' : '');
    return { ko: txt, en: txt };
  }

  function computeAll(amountOverride) {
    var R0 = data.fx.krwPerUsd;
    var amount = (amountOverride != null ? amountOverride : state.amount);
    var V = amount * R0;
    var D = amount;
    var rails = [];
    var tradeFee = bench.assumptions.stable.tradeFeePct / 100;

    /* 1) Credit card */
    (function () {
      var fx = state.fx / 100, brand = state.brand / 100, svc = state.svc / 100, reward = state.reward / 100;
      var mult = (1 + fx) * (1 + brand + svc);
      var fxK = V * fx, brandK = V * (1 + fx) * brand, svcK = V * (1 + fx) * svc;
      var gross = fxK + brandK + svcK;
      var rewardK = V * mult * reward;
      var total = gross - rewardK;
      rails.push({
        id: 'card', kind: 'card', segments: [
          { cat: 'fx', key: 'seg.fx', krw: fxK },
          { cat: 'brand', key: 'seg.brand', krw: brandK },
          { cat: 'issuer', key: 'seg.service', krw: svcK }
        ],
        gross: gross, rewardKrw: rewardK, total: total,
        variableRate: mult - 1 - reward * mult, fixedKrw: 0
      });
    })();

    /* 2) Travel prepaid card */
    (function () {
      var sp = state.trSpread / 100, ex = state.trExtra / 100;
      var mult = (1 + sp) * (1 + ex);
      var spK = V * sp, exK = V * (1 + sp) * ex;
      var total = spK + exK;
      rails.push({
        id: 'travel', kind: 'travel', segments: [
          { cat: 'fx', key: 'seg.travelSpread', krw: spK },
          { cat: 'fx', key: 'seg.travelExtra', krw: exK }
        ],
        gross: total, rewardKrw: 0, total: total,
        variableRate: mult - 1, fixedKrw: 0
      });
    })();

    /* 3) Stablecoin rails (Upbit KRW on-ramp, live kimchi premium + 0.05% fee) */
    STABLE_RAILS.forEach(function (cfg) {
      var k = kimchiInfo(cfg.token);
      var N = k.p > 0 ? D / k.p : 0;
      var unitKrw = k.u;
      var premKrw = N * unitKrw - V;
      var feeKrw = N * unitKrw * tradeFee;
      var gasUsd = gasFeeUsd(cfg.chain, state.gasMult);
      var gasKrw = gasUsd * R0;
      var offKrw = V * (state.off / 100);
      var gross = premKrw + feeKrw + gasKrw + offKrw;
      rails.push({
        id: cfg.id, kind: 'stable', token: cfg.token, chain: cfg.chain,
        segments: [
          { cat: 'fx', key: 'seg.onramp', krw: premKrw },
          { cat: 'fx', key: 'seg.tradeFee', krw: feeKrw },
          { cat: 'gas', key: 'seg.gas', krw: gasKrw },
          { cat: 'issuer', key: 'seg.offramp', krw: offKrw }
        ],
        gross: gross, rewardKrw: 0, total: gross,
        variableRate: V > 0 ? (premKrw + feeKrw + offKrw) / V : 0, fixedKrw: gasKrw,
        meta: {
          tokensNeeded: N, tokenUsd: k.p, tokenUpbitKrw: k.u, fairGlobalKrw: k.fairGlobalKrw,
          kimchiPct: k.kimchi * 100, depegBp: k.depegBp,
          gasUsd: gasUsd, gasGwei: cfg.chain === 'sol' ? null : (data.gas[cfg.chain].gwei * state.gasMult)
        }
      });
    });

    var min = Math.min.apply(null, rails.map(function (r) { return r.total; }));
    var winners = rails.filter(function (r) { return Math.abs(r.total - min) < 0.01; });
    var sorted = rails.slice().sort(function (a, b) { return a.total - b.total; });
    rails.forEach(function (r) { r.isWinner = winners.indexOf(r) !== -1; r.pct = V > 0 ? r.total / V * 100 : 0; });
    return { R0: R0, amount: amount, V: V, D: D, rails: rails, min: min, winners: winners, sorted: sorted, card: rails[0], travel: rails[1], stables: rails.slice(2) };
  }

  /* ------------------------------------------------------------------
     8. Travel Rule & address checks (pure, testable)
     ------------------------------------------------------------------ */
  function travelRuleVerdict(amountKrw, from, to, isoDate) {
    var cfg = bench.compliance;
    var today = isoDate || kstTodayStr();
    var expanded = today >= cfg.travelRuleExpandDate;
    var threshold = cfg.travelRuleKrw;
    var over = amountKrw >= threshold;
    var personal = from === 'personal' || to === 'personal';
    var applies = expanded || over;
    var dday = ddayText(cfg.travelRuleExpandDate, today);
    var out = { today: today, expanded: expanded, over: over, personal: personal, dday: dday, expandDate: cfg.travelRuleExpandDate };
    if (!applies) {
      out.level = 'safe';
      out.badge = L('통과', 'Pass');
      out.title = L('지금은 의무 없음 — 100만 원 미만', 'No obligation now — under ₩1,000,000');
      out.desc = L('현행 Travel Rule은 100만 원 이상 이전에만 적용돼요. 다만 2027-02-19부터는 금액과 상관없이 모든 이전에 송수신인 정보가 전달돼요.',
        'Currently the Travel Rule applies only to transfers of ₩1,000,000 or more. From 2027-02-19 it applies to every transfer regardless of amount.');
    } else if (personal) {
      out.level = 'check';
      out.badge = L('확인 필요', 'Check needed');
      out.title = L('개인 지갑 이전 — 거래소가 소유 증명을 요청할 수 있어요', 'Personal wallet — the exchange may ask you to prove ownership');
      out.desc = L('100만 원 이상이거나 2027-02-19 이후에는 개인 지갑으로 보낼 때도 거래소가 받는 사람 이름·지갑 주소를 확인하고, 지갑 소유 증명을 요구할 수 있어요.',
        'For transfers of ₩1,000,000+ (or any transfer from 2027-02-19) to a personal wallet, the exchange may verify the recipient’s name and address and ask you to prove you own the wallet.');
    } else {
      out.level = 'warn';
      out.badge = L('적용 대상', 'In scope');
      out.title = expanded
        ? L('금액과 상관없이 송수신인 정보가 전달돼요', 'Originator/beneficiary data is transmitted at any amount')
        : L('송수신인 정보 제공이 필요해요 — 100만 원 이상', 'Originator/beneficiary data required — ₩1,000,000 or more');
      out.desc = L('거래소(가상자산사업자) 사이 이전이면 보내는 사람·받는 사람 이름과 지갑 주소가 거래소 간에 전달돼요.',
        'Between exchanges (VASPs), the sender and recipient names and wallet addresses are transmitted between the exchanges.');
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
  function maskAddr(a) { return a.slice(0, 6) + '…' + a.slice(-4); }

  function checkAddress(addr, network) {
    var a = (addr || '').trim();
    if (!a) return { state: 'empty' };
    var net = netByKey(network);
    var valid = false, reason = '';
    if (net.type === 'evm') {
      valid = /^0x[0-9a-fA-F]{40}$/.test(a);
      reason = L('Base·Arbitrum·Ethereum 주소는 0x로 시작하는 42자리(0x + 영문/숫자 40자리)예요.', 'Base/Arbitrum/Ethereum addresses are 42 characters starting with 0x (0x + 40 hex characters).');
    } else if (net.type === 'sol') {
      valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
      reason = L('Solana 주소는 32~44자리 Base58 문자열이에요 (0·O·I·l 없음).', 'Solana addresses are 32–44 characters of Base58 (no 0, O, I or l).');
    } else if (net.type === 'tron') {
      valid = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(a);
      reason = L('Tron 주소는 T로 시작하는 34자리 Base58 문자열이에요.', 'Tron addresses are 34 Base58 characters starting with T.');
    }
    if (!valid) return { state: 'invalid', reason: reason, network: net.key };
    for (var i = 0; i < OFAC_EXAMPLES.length; i++) {
      var ex = OFAC_EXAMPLES[i];
      var exNet = netByKey(ex.network);
      if (exNet.type !== net.type) continue;
      var hit = net.type === 'evm' ? ex.addr.toLowerCase() === a.toLowerCase() : ex.addr === a;
      if (hit) return { state: 'sanction', hit: ex, network: net.key };
    }
    return { state: 'ok', masked: maskAddr(a), network: net.key };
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
    state.tab = tab;
    TABS.forEach(function (t) {
      var pnl = $('panel-' + t), btn = $('tab-' + t);
      if (pnl) pnl.hidden = (t !== tab);
      if (btn) { btn.classList.toggle('active', t === tab); btn.setAttribute('aria-selected', t === tab ? 'true' : 'false'); }
    });
    if (doUrl !== false) scheduleURL();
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
    if (doUrl !== false) scheduleURL();
  }

  /* Cross-tab funnel links: [data-go] + optional data-seg / data-scroll / data-filter / data-open / data-pmopen */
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

  /* Home hero: today's #1 payment rail (1 card) driven by live FX · USDC gap · gas */
  function pegCard(token, info) {
    var p = info.p;
    var devPct = (p - 1) * 100;
    var absDev = Math.abs(devPct);
    var level = absDev < PEG_SAFE_PCT ? 'safe' : absDev < PEG_CAUTION_PCT ? 'caution' : 'danger';
    var pillCls = level === 'safe' ? 'safe' : level === 'caution' ? 'caution' : 'danger';
    var label = level === 'safe' ? L('안정', 'Stable') : level === 'caution' ? L('주의', 'Caution') : L('불안', 'Alert');
    var tlCls = level === 'safe' ? 'safe' : level === 'caution' ? 'caution' : 'danger';
    var tl = '<span class="tl ' + tlCls + '" aria-hidden="true"><i' + (level === 'safe' ? ' class="on"' : '') + '></i><i' + (level === 'caution' ? ' class="on"' : '') + '></i><i' + (level === 'danger' ? ' class="on"' : '') + '></i></span>';
    var tone = level === 'safe' ? 'green' : level === 'caution' ? 'amber' : 'red';
    var tk = token.toUpperCase();
    var issuer = token === 'usdc' ? L('Circle 발행', 'issued by Circle') : L('Tether 발행', 'issued by Tether');
    var genius = '<p><b>' + L('시행 ', 'Effective ') + bench.compliance.geniusDate + ' (' + ddayText(bench.compliance.geniusDate) + ')</b> — ' +
      L('허가받은 발행사만 1달러 고정 스테이블코인을 발행할 수 있고, 발행사는 <b>1:1 이상 준비자산</b>을 두고 <b>매달 준비자산 구성</b>을 공시하며, 요청이 있으면 <b>2영업일 안에 1:1로 상환</b>해야 해요.',
        'Only permitted issuers may issue payment stablecoins, and they must hold <b>reserves of at least 1:1</b>, disclose <b>monthly reserve composition</b> and redeem <b>1:1 within two business days</b> on request.') + '</p>' +
      '<p>' + L('최종규칙: OCC 2026-10-21 · FDIC 2026-12-10 · 재무부 2026-12-23. USDC·USDT 발행사가 이 요건을 충족하는지는 감독당국·최종규칙의 판단 사항이라, 이 화면은 가격이 1달러에 얼마나 가까운지만 보여줘요 — 투자·법률 자문이 아니에요.',
        'Final rules: OCC 2026-10-21 · FDIC 2026-12-10 · Treasury 2026-12-23. Whether the USDC/USDT issuers meet these requirements is for regulators to determine; this card only shows how close the price is to $1 — not investment or legal advice.') + '</p>';
    return '<div class="peg-card" data-coin="' + token + '">' +
      '<div class="peg-top"><div class="peg-name"><span class="peg-logo ' + token + '">' + tk + '</span><div><strong>' + tk + '</strong><small>' + L('1달러 고정 · ', 'Pegged to $1 · ') + issuer + '</small></div></div>' +
      '<span class="pill ' + pillCls + '">' + tl + ' ' + label + '</span></div>' +
      '<div class="peg-price" data-peg-price>' + fmtUsdCents(p) + '</div>' +
      '<div class="peg-delta tone-' + tone + '" data-peg-delta>' + L('1달러 대비 ', 'vs $1 ') + fmtPctSigned(devPct) + '</div>' +
      '<div class="peg-meta">' + L('국내 가격(Upbit) ', 'Korean price (Upbit) ') + fmtKrwShort(info.u) + '<br>' + L('1달러 고정 안정성: ', 'Peg stability: ') + absDev.toFixed(2) + '% ' + L('이탈', 'off $1') + '</div>' +
      '<details class="more"><summary>' + L('미국 GENIUS Act · 준비금 요약 보기', 'US GENIUS Act · reserves summary') + '</summary><div class="more-body">' + genius + '</div></details>' +
      '</div>';
  }

  function targetStr() { return fmtPct1Signed(state.kimchiTarget); }

  function renderTarget() {
    var range = $('targetRange');
    if (range) range.value = state.kimchiTarget;
    $('targetVal').textContent = targetStr();
    var kPct = kimchiInfo('usdc').kimchi * 100;
    var hit = kPct <= state.kimchiTarget + 1e-9;
    var box = $('targetStatus');
    if (hit) {
      box.innerHTML = '<div class="status-line hit" id="targetHit"><span class="dot"></span><div><strong>' + L('목표 도달!', 'Target reached!') + '</strong> ' +
        L('지금 국내 가격 차이 ' + fmtPctSigned(kPct) + ' — 목표 ' + targetStr() + ' 이하예요. 앱을 열 때마다 이 초록 표시로 알려드려요.',
          'The domestic gap is ' + fmtPctSigned(kPct) + ' — at or below your target of ' + targetStr() + '. Every time you open the app this turns green to tell you.') + '</div></div>';
    } else {
      box.innerHTML = '<div class="status-line wait" id="targetWait"><span class="dot"></span><div><strong>' + L('아직 목표보다 높아요', 'Still above your target') + '</strong> — ' +
        L('지금 ' + fmtPctSigned(kPct) + ' vs 목표 ' + targetStr() + '. 이 값 이하로 내려오면 여기가 초록색으로 바뀌어요.',
          'Now ' + fmtPctSigned(kPct) + ' vs target ' + targetStr() + '. When it drops to or below the target, this turns green.') + '</div></div>';
    }
  }

  /* ------------------------------------------------------------------
     11. TAB 2 · TIMING rendering
     ------------------------------------------------------------------ */
  function chartPoints() {
    var pts = (historyData && Array.isArray(historyData.points)) ? historyData.points.filter(function (p) { return p && p.ts && isFinite(Date.parse(p.ts)); }) : [];
    if (state.range === 'recent' && pts.length > 24) pts = pts.slice(-24);
    return pts;
  }

  function renderChart() {
    var wrap = $('chartWrap'), note = $('chartNote');
    if (!wrap || !note) return;
    els('#rangeSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-range') === state.range); });
    if (!historyLoaded && !historyData) { note.className = ''; note.textContent = L('불러오는 중…', 'Loading…'); wrap.innerHTML = ''; return; }
    var pts = chartPoints();
    if (historyError && !pts.length) {
      note.className = ''; note.textContent = L('시계열 데이터를 불러오지 못했어요 — data/history.json을 확인해 주세요.', 'Could not load the time series — check data/history.json.');
      wrap.innerHTML = ''; return;
    }
    if (!pts.length) {
      note.className = ''; note.textContent = L('아직 수집된 스냅샷이 없어요.', 'No snapshot collected yet.');
      wrap.innerHTML = '<div class="hist-empty">' + L('데이터 없음', 'No data') + '</div>'; return;
    }
    var n = pts.length;
    var last = pts[n - 1], first = pts[0];
    var lastMs = Date.parse(last.ts), firstMs = Date.parse(first.ts);

    if (n <= 2) {
      note.className = 'seed';
      note.textContent = L('실측 수집 중 (현재 ' + n + '건) — 공개 배포 후 매시간 자동 누적됩니다. 가짜 과거 데이터는 넣지 않아요.',
        'Collecting real measurements (' + n + ' point' + (n === 1 ? '' : 's') + ' so far) — a new point is added hourly after public deployment. No fake history is backfilled.');
    } else {
      note.className = '';
      note.textContent = L('누적 ' + fmtInt(n) + '건 · 최신 ' + fmtKst(lastMs) + ' KST · 매시간 자동 수집 (GitHub Actions)',
        fmtInt(n) + ' points · latest ' + fmtKst(lastMs) + ' KST · collected hourly by GitHub Actions');
    }

    var T = state.threshold;
    var usdc = [], usdt = [];
    pts.forEach(function (p) {
      var t = Date.parse(p.ts);
      if (p.kimchi_usdc_pct !== null && p.kimchi_usdc_pct !== undefined && p.kimchi_usdc_pct !== '') usdc.push({ t: t, v: +p.kimchi_usdc_pct });
      if (p.kimchi_usdt_pct !== null && p.kimchi_usdt_pct !== undefined && p.kimchi_usdt_pct !== '') usdt.push({ t: t, v: +p.kimchi_usdt_pct });
    });
    var vals = usdc.concat(usdt).map(function (p) { return p.v; });
    if (!vals.length) { wrap.innerHTML = '<div class="hist-empty">' + L('김프 데이터가 없어요', 'No price gap data') + '</div>'; return; }
    vals.push(0, T);
    var W = 340, H = 176, PL = 40, PR = 14, PT = 14, PB = 24;
    var rawMin = Math.min.apply(null, vals), rawMax = Math.max.apply(null, vals);
    var pad = Math.max(0.08, (rawMax - rawMin) * 0.16);
    var min = rawMin - pad, max = rawMax + pad;
    var allT = usdc.concat(usdt).map(function (p) { return p.t; });
    var t0 = Math.min.apply(null, allT), t1 = Math.max.apply(null, allT);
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
        s += '<text x="' + (x + 9).toFixed(1) + '" y="' + (y + labelDy).toFixed(1) + '" font-size="11" font-weight="700" fill="' + color + '">' + fmtPctSigned(ptsF[0].v) + '</text>';
      } else {
        var d = ptsF.map(function (p, i) { return (i ? 'L' : 'M') + X(p.t).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
        s += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
        ptsF.forEach(function (p, i) {
          var lastOne = i === ptsF.length - 1;
          s += '<circle' + (lastOne ? ' class="hist-dot" data-series="' + name + '"' : '') + ' cx="' + X(p.t).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (lastOne ? 3.6 : 2) + '" fill="' + color + '"/>';
        });
        var lp = ptsF[ptsF.length - 1];
        s += '<text x="' + (X(lp.t) - 6).toFixed(1) + '" y="' + (Y(lp.v) + labelDy).toFixed(1) + '" font-size="11" font-weight="700" fill="' + color + '" text-anchor="end">' + fmtPctSigned(lp.v) + '</text>';
      }
      return s;
    }
    out += series(usdt, '#8B95A1', 14, 'usdt');
    out += series(usdc, '#3182F6', -7, 'usdc');
    /* x labels */
    out += '<text x="' + PL + '" y="' + (H - 6) + '" font-size="9" fill="#8B95A1">' + fmtKst(firstMs) + '</text>';
    out += '<text x="' + (W - PR) + '" y="' + (H - 6) + '" font-size="9" fill="#8B95A1" text-anchor="end">' + fmtKst(lastMs) + '</text>';

    var kUsdc = usdc.length ? usdc[usdc.length - 1].v : null;
    var kUsdt = usdt.length ? usdt[usdt.length - 1].v : null;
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
    var R0 = data.fx.krwPerUsd;
    return state.checkCur === 'KRW' ? state.checkAmt : state.checkAmt * R0;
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
    $('netChips').innerHTML = chips('network', NETWORKS.map(function (x) { return x.key; }), function (k) { return netByKey(k).label; });
    els('#checkCurSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-cur') === state.checkCur); });
    renderCheckAmountUI();
  }

  function renderCheckAmountUI() {
    var R0 = data.fx.krwPerUsd;
    var inp = $('checkAmtInput');
    if (document.activeElement !== inp) inp.value = fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2);
    var krw = amountKrw();
    $('checkAmtHint').innerHTML = state.checkCur === 'KRW'
      ? L('약 <strong>' + fmtUsd(krw / R0) + '</strong> · USD/KRW ' + fmtNum(R0, 2) + ' 기준', '≈ <strong>' + fmtUsd(krw / R0) + '</strong> · at USD/KRW ' + fmtNum(R0, 2))
      : L('약 <strong>' + fmtKrw(krw) + '</strong> · USD/KRW ' + fmtNum(R0, 2) + ' 기준', '≈ <strong>' + fmtKrw(krw) + '</strong> · at USD/KRW ' + fmtNum(R0, 2));
    var presets = [100000, 1000000, 5000000];
    var curKrw = krw;
    $('checkPresets').innerHTML = presets.map(function (k) {
      var active = Math.abs(curKrw - k) / k < 0.01;
      var lab = k === 100000 ? L('10만 원', '₩100K') : k === 1000000 ? L('100만 원', '₩1M') : L('500만 원', '₩5M');
      return '<button type="button" class="chip' + (active ? ' active' : '') + '" data-preset-krw="' + k + '">' + lab + '</button>';
    }).join('');
  }

  function checklistItems() {
    var net = netByKey(state.network).label;
    var toPersonal = state.to === 'personal';
    var memoTitle, memoSub;
    if (state.network === 'tron') {
      memoTitle = L('Tron은 메모(태그)가 필요한 경우가 많아요 — 받는 곳 안내를 확인했어요', 'Tron often needs a memo/tag — I checked the receiving side’s instructions');
      memoSub = L('거래소마다 메모·태그 필수 여부가 달라요. 입금 화면에 메모 칸이 있으면 꼭 같은 값을 적어요.', 'Exchanges differ; if a memo field appears, enter exactly the same value.');
    } else if (toPersonal) {
      memoTitle = L('개인 지갑은 보통 메모(태그) 없이 주소만 입력해요 — 주소만 넣었는지 확인했어요', 'Personal wallets usually take only the address — I checked there is no memo/tag');
      memoSub = L(net + ' 주소만 복사해 붙여넣었는지 확인하세요.', 'Make sure you pasted only the ' + net + ' address.');
    } else {
      memoTitle = L('받는 곳 화면에 메모(태그) 칸이 있으면 함께 입력했어요', 'If the receiving screen shows a memo/tag field, I entered it too');
      memoSub = L(net + '은 보통 주소만으로 입금되지만, 거래소마다 메모가 필요할 수 있어요.', net + ' usually needs only the address, but some exchanges require a memo.');
    }
    return [
      { t: L('보내는 곳과 받는 곳의 네트워크가 같아요', 'Sender and receiver use the same network'), s: L('지금 선택한 네트워크: ' + net + ' — 받는 곳도 ' + net + '인지 확인했어요.', 'Selected network: ' + net + ' — I checked the receiving side is also ' + net + '.') },
      { t: L('받는 주소를 복사해 붙여넣고, 앞·뒤 4자리를 대조했어요', 'I pasted the address and compared its first/last 4 characters'), s: L('주소는 가운데가 아니라 양 끝을 대조하세요.', 'Compare the ends, not the middle.') },
      { t: memoTitle, s: memoSub },
      { t: L('처음 보내는 주소라면 소액(1~5달러)부터 테스트로 보내요', 'For a new address, I send a small test amount ($1–5) first'), s: L('전액을 보내기 전에 소액이 정상 입금되는지 확인하면 실수를 크게 줄일 수 있어요.', 'Confirming a small test transfer before the full amount greatly reduces mistakes.') },
      { t: L('자주 쓰는 주소는 화이트리스트에 등록해 두고, 맞는지 확인했어요', 'My regular address is on the exchange whitelist and I confirmed it'), s: L('출금 주소를 새로 등록하거나 바꾼 직후에는 일정 시간 출금이 제한될 수 있어요.', 'Withdrawals may be limited for a while after adding or changing an address.') }
    ];
  }

  function checkGasLine() {
    var net = netByKey(state.network);
    if (!net.chain) {
      return '<div class="gas-line">' + L('지금 ' + net.label + ' 네트워크 수수료는 실시간 조회 대상이 아니에요 — 거래소 출금 화면에 표시된 수수료를 확인하세요.',
        'Live ' + net.label + ' network fees are not polled here — check the fee shown on the exchange withdrawal screen.') + '</div>';
    }
    var usd = gasFeeUsd(net.chain, 1);
    var krw = usd * data.fx.krwPerUsd;
    var st = data.gas[net.chain].status;
    return '<div class="gas-line"><span>' + L('지금 ' + net.label + ' 네트워크 수수료', 'Current ' + net.label + ' network fee') + ' ' + badgeHTML(st) + '</span><strong>' + fmtKrw(krw) + '</strong><span>(' + fmtUsdFine(usd) + ' · ' + L('토큰 1개 보낼 때 기준', 'per token transfer') + ')</span></div>';
  }

  function renderCheckVerdict() {
    var krw = amountKrw();
    var tr = travelRuleVerdict(krw, state.from, state.to, kstTodayStr());
    var pillCls = tr.level === 'safe' ? 'safe' : tr.level === 'check' ? 'caution' : 'danger';
    var toneCls = tr.level === 'safe' ? 'tone-green' : tr.level === 'check' ? 'tone-amber' : 'tone-red';
    var ddayChip = L('2027-02-19 전건 확대 · ', 'All transfers from 2027-02-19 · ') + ddayText(bench.compliance.travelRuleExpandDate);
    var travelDesc = L('현행: 가상자산 100만 원 이상 이전 시 송수신인 정보 제공 의무. 2026-08-18 공포된 시행령으로 <b>2027-02-19</b>부터 금액 기준이 폐지되어 가상자산사업자(VASP) 간 모든 이전에 정보 제공이 적용돼요.',
      'Now: originator/beneficiary information is required for transfers of ₩1,000,000 or more. A decree promulgated 2026-08-18 drops the amount threshold from <b>2027-02-19</b>, applying it to every VASP-to-VASP transfer.');
    var travelCard =
      '<div class="vcard ' + tr.level + '" id="travelCard" data-level="' + tr.level + '">' +
      '<div class="vcard-top"><span class="vcard-title"><span class="num">1</span>' + L('특금법 Travel Rule', 'FATF Travel Rule (Korea)') + '</span><span class="dday-chip">' + ddayChip + '</span></div>' +
      '<div style="margin-top:12px"><span class="pill ' + pillCls + '">' + tlHTML(tr.level) + ' ' + tr.badge + '</span></div>' +
      '<div class="vcard-verdict ' + toneCls + '" id="travelTitle">' + tr.title + '</div>' +
      '<div class="vcard-desc" id="travelDesc">' + tr.desc + '</div>' +
      '<details class="more"><summary>' + L('자세히 보기', 'See details') + '</summary><div class="more-body">' +
      '<p>' + travelDesc + '</p>' +
      '<p>' + L('판정 기준: 보내는 곳 ' + placeLabel(state.from) + ' → 받는 곳 ' + placeLabel(state.to) + ' · 원화 환산 ' + fmtKrw(krw) + ' · 현행 기준 100만 원 · 오늘 ' + kstTodayStr() + ' (KST)',
        'Assessment: ' + placeLabel(state.from) + ' → ' + placeLabel(state.to) + ' · KRW value ' + fmtKrw(krw) + ' · current threshold ₩1,000,000 · today ' + kstTodayStr() + ' (KST)') + '</p>' +
      '<p>' + L('공개 자료 요약이며 법률 자문이 아니에요.', 'Summary of public sources; not legal advice.') + '</p>' +
      '</div></details>' +
      '</div>';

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
        '<div><strong>' + L('준비 완료! 이제 안전하게 보낼 수 있어요', 'All set! You can send safely now') + '</strong><small>' + L('그래도 처음 보내는 주소는 소액부터 — 문제없으면 나머지를 보내세요.', 'Still, send a small test first to a new address.') + '</small></div></div>'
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

  function renderAddrResult() {
    var res = checkAddress(state.address, state.network);
    var box = $('addrResult');
    if (res.state === 'empty') {
      box.innerHTML = '<div class="addr-res empty">' + L('주소를 입력하면 형식과 공개 제재 목록을 바로 확인해 드려요.', 'Type an address to check its format and the public sanctions list right away.') + '</div>';
    } else if (res.state === 'invalid') {
      box.innerHTML = '<div class="addr-res invalid" id="addrInvalid"><strong>' + L('주소 형식이 맞지 않아요', 'That address format is not valid') + '</strong>' + res.reason + '</div>';
    } else if (res.state === 'sanction') {
      box.innerHTML = '<div class="addr-res sanction"><strong>' + L('공개 제재 목록에 있는 주소와 같아요 — 보내지 마세요', 'This matches a public sanctions-list address — do not send') + '</strong>' +
        L('OFAC SDN 목록에 공개된 ' + res.hit.who.ko + ' 관련 주소와 일치해요. 실제 제재 여부는 사업자·법률 검토로 확인해야 해요.', 'It matches an address published on the US OFAC SDN list in connection with ' + res.hit.who.en + '. Confirm actual sanctions status with a compliance or legal review.') +
        '<small>' + res.hit.addr + '</small></div>';
    } else {
      box.innerHTML = '<div class="addr-res ok" id="addrOk"><strong>' + L('주소 형식은 정상이에요', 'Address format looks valid') + '</strong>' +
        L(netByKey(state.network).label + ' 형식에 맞고, 내장된 공개 제재 예시 목록에서도 일치하는 주소를 찾지 못했어요.', 'It matches the ' + netByKey(state.network).label + ' format, and no match was found in the built-in public sanctions examples.') +
        '<small>' + L('확인한 주소: ', 'Checked: ') + res.masked + '</small></div>';
    }
  }

  function renderOfacList() {
    $('ofacList').innerHTML = OFAC_EXAMPLES.map(function (e) {
      return '<li><b>' + netByKey(e.network).label + ' · ' + (state.lang === 'en' ? e.who.en : e.who.ko) + '</b><code>' + e.addr + '</code></li>';
    }).join('');
  }

  /* ---------- Safety extras · banner, regulation radar, check history (localStorage) ---------- */
  var CHECK_HIST_KEY = 'checkHistory';
  function getCheckHistory() {
    try {
      var raw = localStorage.getItem(LS_PREFIX + CHECK_HIST_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveCheckHistory() {
    var krw = amountKrw();
    var tr = travelRuleVerdict(krw, state.from, state.to, kstTodayStr());
    var entry = {
      t: Date.now(), from: state.from, to: state.to, coin: state.coin, network: state.network,
      amountKrw: Math.round(krw), level: tr.level, checks: state.checks.filter(Boolean).length
    };
    var arr = getCheckHistory();
    arr.unshift(entry);
    arr = arr.slice(0, 5);
    try { localStorage.setItem(LS_PREFIX + CHECK_HIST_KEY, JSON.stringify(arr)); } catch (e) { /* quota */ }
    renderCheckHistory();
  }
  function levelLabel(level) {
    if (level === 'safe') return L('통과', 'Pass');
    if (level === 'check') return L('확인 필요', 'Check needed');
    return L('적용 대상', 'In scope');
  }
  function renderCheckHistory() {
    var box = $('checkHistoryList');
    if (!box) return;
    var arr = getCheckHistory();
    if (!arr.length) {
      box.innerHTML = '<div class="hist-empty">' + L('아직 저장된 점검이 없어요 — ‘확인 요약 복사’를 누르면 이 브라우저에 기록돼요.', 'No saved checks yet — tap “Copy check summary” and it is saved in this browser.') + '</div>';
      return;
    }
    box.innerHTML = arr.map(function (e) {
      var lv = (e.level === 'safe' || e.level === 'check') ? e.level : 'warn';
      return '<div class="hist-item">' +
        '<div class="hist-main"><strong>' + placeLabel(e.from) + ' → ' + placeLabel(e.to) + ' · ' + String(e.coin || '').toUpperCase() + ' · ' + netByKey(e.network).label + '</strong>' +
        '<span class="hist-badge ' + lv + '">' + levelLabel(e.level) + '</span></div>' +
        '<div class="hist-meta">' + fmtKrw(e.amountKrw) + ' · ' + L('체크', 'checklist') + ' ' + (e.checks || 0) + '/5 · ' + fmtKst(e.t) + ' KST</div>' +
        '</div>';
    }).join('');
  }
  function renderCheck() {
    renderCheckOptions();
    renderCheckVerdict();
    renderAddrResult();
  }

  function buildSummary() {
    var R0 = data.fx.krwPerUsd;
    var krw = amountKrw();
    var tr = travelRuleVerdict(krw, state.from, state.to, kstTodayStr());
    var items = checklistItems();
    var n = state.checks.filter(Boolean).length;
    var res = checkAddress(state.address, state.network);
    var addrTxt = res.state === 'ok' ? L('형식 정상 (' + res.masked + ')', 'format OK (' + res.masked + ')')
      : res.state === 'invalid' ? L('형식 오류', 'invalid format')
        : res.state === 'sanction' ? L('공개 제재 목록과 일치 — 보내지 마세요', 'matches public sanctions list — do not send')
          : L('미입력', 'not entered');
    return [
      L('[스테이블패스 — 보내기 전 확인 요약]', '[StablePass — pre-send check summary]'),
      L('보내는 곳 → 받는 곳: ' + placeLabel(state.from) + ' → ' + placeLabel(state.to), 'From → To: ' + placeLabel(state.from) + ' → ' + placeLabel(state.to)),
      L('코인 · 네트워크: ' + state.coin.toUpperCase() + ' · ' + netByKey(state.network).label, 'Coin · network: ' + state.coin.toUpperCase() + ' · ' + netByKey(state.network).label),
      L('보낼 금액: ' + fmtKrw(krw) + ' (약 ' + fmtUsd(krw / R0) + ')', 'Amount: ' + fmtKrw(krw) + ' (≈ ' + fmtUsd(krw / R0) + ')'),
      L('Travel Rule: ' + tr.badge + ' — ' + tr.title, 'Travel Rule: ' + tr.badge + ' — ' + tr.title),
      L('확장 일정: 2027-02-19부터 금액 무관 전건 적용 (' + ddayText(bench.compliance.travelRuleExpandDate) + ')', 'Expansion: every transfer regardless of amount from 2027-02-19 (' + ddayText(bench.compliance.travelRuleExpandDate) + ')'),
      L('체크리스트: ' + n + '/' + items.length + ' 완료', 'Checklist: ' + n + '/' + items.length + ' done'),
      L('받는 주소: ' + addrTxt, 'Receiving address: ' + addrTxt),
      L('※ 참고용 요약이에요. 실제 입출금은 거래소·지갑 안내를 확인하세요.', '※ Reference summary only. Follow the exchange/wallet instructions for the actual transfer.')
    ].join('\n');
  }

  /* ------------------------------------------------------------------
     13. TAB 4 · COMPARE rendering
     ------------------------------------------------------------------ */
  function railShort(rail) {
    if (rail.kind === 'card') return L('신용카드', 'Credit card');
    if (rail.kind === 'travel') return L('트래블카드', 'Travel card');
    return rail.token.toUpperCase() + '·' + (rail.chain === 'base' ? 'Base' : rail.chain === 'sol' ? 'Solana' : rail.chain === 'arb' ? 'Arbitrum' : 'ETH L1');
  }
  function railTitle(rail) {
    if (rail.kind === 'card') return L('신용카드 (VISA·Master)', 'Credit card (VISA·Master)');
    if (rail.kind === 'travel') return L('트래블 체크카드', 'Travel prepaid card');
    return L('스테이블코인 ', 'Stablecoin ') + rail.token.toUpperCase() + ' · ' + (rail.chain === 'base' ? 'Base' : rail.chain === 'sol' ? 'Solana' : rail.chain === 'arb' ? 'Arbitrum' : 'ETH L1');
  }
  function railSub(rail) {
    if (rail.kind === 'card') return L('환율 스프레드 +<br>국제브랜드·해외서비스 수수료', 'FX spread +<br>international brand & service fees');
    if (rail.kind === 'travel') return L('트래블로그·트래블월렛 일반형 · 선불 충전', 'Travelog / Travel Wallet type · prepaid');
    if (rail.chain === 'eth') return L('국내 가격 차이 + 수수료 + ETH L1 가스비<br>가장 비쌀 수 있어요', 'Domestic gap + fees + ETH L1 gas<br>can be the priciest network');
    return L('국내 가격 차이 + 거래수수료 + 네트워크 수수료 + 달러 전환 수수료', 'Domestic gap + trading fee + network fee + off-ramp');
  }
  function segLabel(key) {
    var m = {
      'seg.fx': L('환율 스프레드', 'FX spread'),
      'seg.brand': L('국제브랜드 수수료', 'International brand fee'),
      'seg.service': L('카드사 해외서비스 수수료', 'Issuer overseas service fee'),
      'seg.travelSpread': L('환전 스프레드', 'FX spread'),
      'seg.travelExtra': L('추가 수수료', 'Extra fee'),
      'seg.onramp': L('국내 가격 차이 (김프)', 'Domestic price gap (kimchi)'),
      'seg.tradeFee': L('거래소 수수료', 'Exchange trading fee'),
      'seg.gas': L('네트워크 수수료 (가스)', 'Network fee (gas)'),
      'seg.offramp': L('달러로 바꿀 때 수수료 (오프램프)', 'Off-ramp · acquirer margin')
    };
    return m[key] || key;
  }
  function segDetailLabel(rail, seg) {
    if (rail.kind === 'card') {
      if (seg.key === 'seg.fx') return L('환율 스프레드 — 전신환매도율 +' + fmtPct(state.fx), 'FX spread — TT selling rate +' + fmtPct(state.fx));
      if (seg.key === 'seg.brand') return L('국제브랜드 수수료 (' + fmtPct(state.brand) + ')', 'International brand fee (' + fmtPct(state.brand) + ')');
      if (seg.key === 'seg.service') return L('카드사 해외서비스 수수료 (' + fmtPct(state.svc) + ')', 'Issuer overseas service fee (' + fmtPct(state.svc) + ')');
    }
    if (rail.kind === 'travel') {
      if (seg.key === 'seg.travelSpread') return L('환전 스프레드 (' + fmtPct(state.trSpread) + ')', 'FX spread (' + fmtPct(state.trSpread) + ')');
      if (seg.key === 'seg.travelExtra') return L('추가 수수료 (' + fmtPct(state.trExtra) + ')', 'Extra fee (' + fmtPct(state.trExtra) + ')');
    }
    if (rail.kind === 'stable') {
      var m = rail.meta;
      if (seg.key === 'seg.onramp') {
        return L('국내 가격 차이 — Upbit ' + rail.token.toUpperCase() + '/KRW ' + fmtInt(m.tokenUpbitKrw) + '원 vs 해외 시세 환산 ' + fmtUsdCents(m.tokenUsd) + '×' + fmtNum(data.fx.krwPerUsd, 2) + ' = ' + fmtInt(m.fairGlobalKrw) + '원 (' + fmtPctSigned(m.kimchiPct) + ')',
          'Domestic gap — Upbit ' + rail.token.toUpperCase() + '/KRW ' + fmtInt(m.tokenUpbitKrw) + ' vs global ' + fmtUsdCents(m.tokenUsd) + '×' + fmtNum(data.fx.krwPerUsd, 2) + ' = ' + fmtInt(m.fairGlobalKrw) + ' (' + fmtPctSigned(m.kimchiPct) + ')');
      }
      if (seg.key === 'seg.tradeFee') return L('거래소 수수료 (Upbit KRW 일반주문 ' + fmtPct(bench.assumptions.stable.tradeFeePct) + ')', 'Exchange trading fee (Upbit KRW regular order ' + fmtPct(bench.assumptions.stable.tradeFeePct) + ')');
      if (seg.key === 'seg.gas') return L('네트워크 수수료 — ' + gasDetail(rail.chain, state.gasMult).ko, 'Network fee — ' + gasDetail(rail.chain, state.gasMult).en);
      if (seg.key === 'seg.offramp') return L('달러로 바꿀 때 수수료 (' + fmtPct(state.off) + ')', 'Off-ramp · acquirer margin (' + fmtPct(state.off) + ')');
    }
    return segLabel(seg.key);
  }

  /* ------------------------------------------------------------------
     13b. TAB 5 · CARDS (stablecoin cards · official links only)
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

  function openCardSheet(id, trigger) {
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
      '<section class="ls-block analogy"><div class="ls-block-k">' + L('일상 비유', 'Everyday analogy') + '</div><p>' + pairT(lesson.analogy) + '</p></section>' +
      '<section class="ls-block nums"><div class="ls-block-k">' + L('숫자로 보면', 'By the numbers') + '</div><ul>' + lesson.nums.map(function (n) { return '<li>' + pairT(n) + '</li>'; }).join('') + '</ul></section>' +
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

  /* =====================================================================
     v4 · 스테이블패스 — 홈 · 결제·환전 비교 · 카드 · 알림 (v5 카피 정리)
     ===================================================================== */

  /* ------------------------------------------------------------------
     v4-1. 수단별 손익 엔진 가정 (2026-12-26 조사 · 기준 환율 1 USD = 1,340.2원 예시)
     ------------------------------------------------------------------ */
  var EXIT_CARD_CFG = [
    {
      id: 'etherfi', name: 'ether.fi Cash', planKo: 'ether.fi Core', planEn: 'ether.fi Core',
      usdFx: 0, krwFx: 1.5, conv: 0,
      cb: function (usd) {
        var c = Math.min(usd, 2000) * 0.03;
        if (usd > 2000) c += Math.min(usd - 2000, 3000) * 0.01;
        if (usd > 5000) c += (usd - 5000) * 0.005;
        return c;
      },
      cbPctTxt: '3%', cbShortKo: '월 첫 $2,000 · ETHFI·7일 락', cbShortEn: 'first $2,000/mo · ETHFI, 7-day lock',
      capKo: '월 첫 $2,000까지 3% → $5,000까지 1% → 이후 0.5%', capEn: '3% to $2,000/mo → 1% to $5,000 → 0.5% after',
      fxTxtKo: '원화 1.5%', fxTxtEn: 'KRW 1.5%',
      condKo: '캐시백은 ETHFI 토큰 지급·7일 락·수동 클레임, 월 첫 $2,000 한도 내. 2027-01-08 신규 Core부터 지정 카테고리 3%·그 외 2% 인하 예고.',
      condEn: 'Cashback paid in ETHFI, 7-day lock, manual claim, within the first $2,000/mo. From 2027-01-08 new Core: 3% on designated categories, 2% elsewhere.'
    },
    {
      id: 'bitget', name: 'Bitget Wallet Card', planKo: 'Bitget Wallet 기본 2%', planEn: 'Bitget Wallet base 2%',
      usdFx: 0, krwFx: 1.7, conv: 0.1,
      cb: function (usd) { return usd * 0.02; },
      cbPctTxt: '2%', cbShortKo: '월 $200 이상 3% Booster · 캡 미확인', cbShortEn: '$200+/mo → 3% Booster · cap unverified',
      capKo: '월 캡 미확인(공식 문서 “monthly caps apply”) · Booster 3%는 월 적격지출 $200 이상', capEn: 'Monthly cap unverified (docs say “monthly caps apply”) · 3% Booster from $200/mo eligible spend',
      fxTxtKo: '원화 1.7% + 전환 0.1%', fxTxtEn: 'KRW 1.7% + 0.1% conversion',
      condKo: '기본 2%. 한국 월 적격지출 $200 이상이면 3% Booster(당월+다음 달). 보상은 BTC·금·미국주식·USDC 중 월 1회 선택(8일 후 클레임). 월 캡은 미확인.',
      condEn: 'Base 2%. With $200+ monthly eligible spend in Korea, 3% Booster (this and next month). Rewards in BTC, gold, US stocks or USDC, picked monthly (claim after 8 days). Monthly cap unverified.'
    },
    {
      id: 'kast', name: 'KAST', planKo: 'KAST Standard 1.5%', planEn: 'KAST Standard 1.5%',
      usdFx: 0, krwFx: 1.5, conv: 0,
      cb: function (usd) { return Math.min(usd, 2000) * 0.015; },
      cbPctTxt: '1.5%', cbShortKo: '월 첫 $2,000 · 최대 $30 · USD 지급', cbShortEn: 'first $2,000/mo · max $30 · paid in USD',
      capKo: '월 첫 $2,000 · 최대 $30/월 · Premium 2%·$10,000 / Private 3%·$40,000', capEn: 'first $2,000/mo · max $30/mo · Premium 2% up to $10,000 / Private 3% up to $40,000',
      fxTxtKo: '원화 0.5~1.75%(1.5% 가정)', fxTxtEn: 'KRW 0.5–1.75% (1.5% assumed)',
      condKo: 'Standard 1.5% USD 캐시백, 월 첫 $2,000·최대 $30. 원화 결제 FX는 0.5~1.75%(거주·결제 국가별, 1.5% 가정).',
      condEn: 'Standard 1.5% USD cashback on the first $2,000/mo, max $30. KRW FX 0.5–1.75% by country (1.5% assumed here).'
    }
  ];
  var EXIT_GEN_CARD_PCT = 2.2;   /* 일반 해외 신용카드 가정: 브랜드 1% + 해외서비스 0.2% + 환율 스프레드 약 1.0% */

  /* 오늘 바뀐 것 — 약관 변경 · 규제 D-day (모두 확인일 표기) */
  var TODAY_FEED = [
    {
      date: '2027-01-18', dday: true, tone: 'blue', tag: ['규제 D-day', 'Reg D-day'],
      title: ['미국 GENIUS Act 시행', 'US GENIUS Act takes effect'],
      desc: ['허가된 발행사만 스테이블코인을 발행하고, 1:1 이상 준비자산·월별 구성 공시·2영업일 내 상환을 요구해요.', 'Only permitted issuers may issue stablecoins, with ≥1:1 reserves, monthly disclosure and redemption within two business days.'],
      impact: ['오늘 계산 변화 없음 — USDC·USDT 발행사 충족 여부는 감독당국 판단이에요.', 'No change to today’s numbers — regulator judgement decides whether USDC/USDT issuers comply.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2027-02-19', dday: true, tone: 'amber', tag: ['특금법 D-day', 'FATF Rule D-day'],
      title: ['트래블룰 전건 확대', 'Travel Rule applies to every transfer'],
      desc: ['100만 원 이상 → 금액과 관계없이 가상자산사업자(VASP) 간 모든 이전에 송수신인 정보를 전달해요.', 'From ₩1,000,000+ to every VASP-to-VASP transfer, regardless of amount, with originator/beneficiary data.'],
      impact: ['업비트 매도와 외부 카드·지갑 이체에 직접 걸려요 — ‘안전’ 탭에서 3초 체크.', 'Applies directly to selling on Upbit and transfers to an outside card or wallet — 3-second check in Safety.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2027-01-08', dday: true, tone: 'amber', tag: ['약관 변경', 'Terms change'],
      title: ['ether.fi Core 캐시백 인하 예고', 'ether.fi Core cashback cut announced'],
      desc: ['신규 Core: 지정 카테고리 3%·그 외 2% (기존 회원은 2027-02-08 적용). 지정 카테고리 목록은 미공개.', 'New Core: 3% on designated categories, 2% elsewhere (existing members from 2027-02-08). The category list is not published.'],
      impact: ['$100 USD 결제 기준 +4,021원 → +2,681원 (−1,340원).', 'On a $100 USD payment: +4,021 → +2,681 KRW (−1,340).'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2026-12-26', dday: false, tone: 'gray', tag: ['약관 변경', 'Terms change'],
      title: ['Solid 캐시백 규정 변경', 'Solid cashback rule change'],
      desc: ['2026-12-26부터 결제 1건당 첫 $500까지만 캐시백이 적립돼요.', 'From 2026-12-26 cashback accrues only on the first $500 of each purchase.'],
      impact: ['큰 결제의 실효 요율이 낮아져요 — Solid는 공식 지원국 목록에 한국 포함(조건부).', 'Lowers the effective rate on large purchases — Solid lists Korea on its official country list (conditional).'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2026-12-20', dday: false, tone: 'red', tag: ['카드 종료', 'Card ended'],
      title: ['Gnosis Pay 소비자 카드 종료', 'Gnosis Pay consumer card ended'],
      desc: ['EEA·영국 소비자 카드 서비스 종료(2026-12-20) → B2B 카드 프로그램으로 전환.', 'EEA/UK consumer card service ended 2026-12-20 → pivoted to a B2B card programme.'],
      impact: ['캐시백이 토큰·프로모에만 의존하면 오래 못 간다는 사례예요.', 'A case of cashback resting only on a token and promos.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2026-09-15', dday: false, tone: 'red', tag: ['한국 중단', 'Korea halt'],
      title: ['RedotPay 한국 신규 발급 중단 보도', 'RedotPay Korea new issuance reported halted'],
      desc: ['서울경제 보도 — 앱에 지역 미지원 안내. 공식 공지는 미확인.', 'Seoul Economic Daily report — app shows the region unsupported. No official notice.'],
      impact: ['카드 탭에서 ‘제한’으로 분류했어요. 15종 중 한국 발급 확인은 3종뿐이에요.', 'Classed as “restricted” in Cards. Only 3 of 15 cards are confirmed for Korea.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2026-12-03', dday: false, tone: 'gray', tag: ['규제 시행', 'Rule in force'],
      title: ['외국환거래법 시행', 'Foreign Exchange Transactions Act in force'],
      desc: ['26개 가상자산이전업자의 국경 간 이전 내역을 한국은행에 보고 → 국세청·관세청·FIU가 공유해요.', '26 virtual-asset transfer providers report cross-border transfers to the Bank of Korea → shared with the NTS, Customs and FIU.'],
      impact: ['해외 카드 사용 연 $10,000 초과는 국세청·관세청에 통보돼요.', 'Overseas card use above $10,000 a year is notified to the NTS and Customs.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    },
    {
      date: '2027-01', dday: false, tone: 'gray', tag: ['출시 예정', 'Coming'],
      title: ['MoonPay Cards 출시 예정', 'MoonPay Cards rolling out'],
      desc: ['2027-01 미국 Lead Bank 발급으로 롤아웃 — 법인 파트너용 스테이블코인 Visa 카드 프로그램.', 'Rolling out Jan 2027, issued by Lead Bank (US) — a stablecoin Visa card programme for business partners.'],
      impact: ['소비자 직접 신청 카드가 아니고, 한국 포함 여부는 미확인.', 'Not a direct-to-consumer card, and Korea is not confirmed.'],
      checked: ['확인 2026-12-26', 'Checked 2026-12-26']
    }
  ];

  /* Opt-in 알림 채널 (데모 · localStorage 저장만 · 실제 전송 없음) */
  var ALERT_CHANNELS = [
    { id: 'email', label: ['이메일', 'Email'], desc: ['정식 출시 때 김프·약관·D-day 변동을 이메일로 받아요.', 'At launch, get kimchi, terms and D-day changes by email.'] },
    { id: 'telegram', label: ['텔레그램', 'Telegram'], desc: ['텔레그램 봇 알림이 열리면 연결 링크를 보내드려요.', 'When the Telegram bot opens, we send a link to connect.'] },
    { id: 'webpush', label: ['웹 푸시', 'Web push'], desc: ['브라우저 푸시 — 지금은 오픈 알림 사전 신청만 받아요.', 'Browser push — for now this is a pre-registration for the open notice.'] },
    { id: 'kakao', label: ['카카오 알림톡 (오픈 알림 사전 신청)', 'Kakao Alimtalk (pre-register)'], desc: ['알림톡 발송 채널이 열리면 오픈 알림을 보내드려요.', 'When the Alimtalk channel opens, we notify you.'] }
  ];
  var ALERT_TOPICS = [
    { id: 'kimchi', label: ['김프 변동', 'Kimchi gap moves'] },
    { id: 'terms', label: ['카드 약관·캐시백 변경', 'Card terms & cashback changes'] },
    { id: 'dday', label: ['규제 D-day', 'Regulation D-days'] }
  ];

  /* ------------------------------------------------------------------
     v4-2. 손익 엔진 — ① 업비트 매도→원화 ② 스테이블코인 카드 직결 ③ 트래블카드 0% ④ 일반 해외 신용카드
     ------------------------------------------------------------------ */
  function fmtExitKrw(n) {
    if (Math.abs(n) < 0.5) return L('0원', '₩0');
    return (n > 0 ? '+' : '−') + fmtKrw(Math.abs(n));
  }
  function fmtExitPct(p) {
    if (!isFinite(p) || Math.abs(p) < 0.005) return '0.00%';
    return (p > 0 ? '+' : '−') + Math.abs(p).toFixed(2) + '%';
  }
  function exitCardPlan(cfg) { return state && state.lang === 'en' ? cfg.planEn : cfg.planKo; }

  function computeExits(usdAmt, cur, cbMode, token) {
    var R0 = data.fx.krwPerUsd;
    var D = Math.max(0, usdAmt);
    var V = D * R0;
    var tf = bench.assumptions.stable.tradeFeePct / 100;   /* 업비트 KRW 일반주문 0.05% */
    var WF = 1000;                                          /* 업비트 원화 출금 1,000원/건 */
    var isUsd = cur !== 'KRW';
    var tk = token === 'usdt' ? 'usdt' : 'usdc';
    var k = kimchiInfo(tk);
    var kPct = k.kimchi * 100;

    /* ① 업비트 매도 → 원화 */
    var grossKrw = D * k.u;
    var tradeFeeKrw = grossKrw * tf;
    var wdFee = D > 0 ? WF : 0;
    var proceeds = grossKrw - tradeFeeKrw - wdFee;
    var upCost = V - proceeds;
    var kimchiKrw = D * (k.u - k.p * R0);

    /* ② 스테이블코인 카드 직결 — 한국 발급 확인 3종(ether.fi·Bitget·KAST) 중 이 금액에서 가장 남는 카드 */
    var cards = EXIT_CARD_CFG.map(function (cc) {
      var fxPct = isUsd ? cc.usdFx : cc.krwFx;
      var feeUsd = D * (fxPct + cc.conv) / 100;
      var cbUsd = (cbMode === 'fee') ? 0 : cc.cb(D);
      var netUsd = feeUsd - cbUsd;
      var costKrw = netUsd * R0;
      return {
        cfg: cc, fxPct: fxPct, convPct: cc.conv, feeUsd: feeUsd, cbUsd: cbUsd, netUsd: netUsd,
        feeKrw: feeUsd * R0, cbKrw: cbUsd * R0, costKrw: costKrw, savingKrw: -costKrw
      };
    });
    cards.sort(function (a, b) { return a.costKrw - b.costKrw || (a.cfg.id < b.cfg.id ? -1 : 1); });
    var best = cards[0];

    /* ③ 트래블카드 0% 기준선 · ④ 일반 해외 신용카드 */
    var genPct = isUsd ? EXIT_GEN_CARD_PCT : 0;
    var genCost = V * genPct / 100;

    var exits = [
      { id: 'upbit', order: 1, cost: upCost, saving: -upCost, grossKrw: grossKrw, tradeFeeKrw: tradeFeeKrw, wdFee: wdFee, proceeds: proceeds, kimchiKrw: kimchiKrw, token: tk },
      { id: 'stable', order: 2, cost: best.costKrw, saving: -best.costKrw, best: best, cards: cards },
      { id: 'travel', order: 3, cost: 0, saving: 0 },
      { id: 'general', order: 4, cost: genCost, saving: -genCost, genPct: genPct }
    ];
    exits.sort(function (a, b) { return (a.cost - b.cost) || (a.order - b.order); });
    var prev = null;
    exits.forEach(function (e, i) {
      if (prev !== null && Math.abs(e.cost - prev) < 0.5) { e.rank = exits[i - 1].rank; e.tie = true; }
      else { e.rank = i + 1; }
      e.pct = V > 0 ? e.saving / V * 100 : 0;
      prev = e.cost;
    });
    return {
      R0: R0, D: D, V: V, cur: isUsd ? 'USD' : 'KRW', isUsd: isUsd, cbMode: cbMode, token: tk,
      kimchi: k, kimchiPct: kPct, tfPct: tf * 100, wf: WF, exits: exits, winner: exits[0],
      cards: cards, best: best, genPct: genPct
    };
  }

  function exitName(e) {
    if (e.id === 'upbit') return L('업비트 매도 → 원화', 'Sell on Upbit → KRW');
    if (e.id === 'stable') return L('스테이블코인 카드 직결', 'Stablecoin card direct');
    if (e.id === 'travel') return L('트래블카드 0% 기준선', 'Travel card 0% baseline');
    return L('일반 해외 신용카드', 'Regular overseas credit card');
  }
  function exitHeadlineName(e) {
    if (e.id === 'stable') return exitName(e) + ' · ' + exitCardPlan(e.best.cfg);
    return exitName(e);
  }
  function exitSub(e, c) {
    var kp = fmtPctSigned(c.kimchiPct);
    if (e.id === 'upbit') {
      return L((c.token === 'usdt' ? 'USDT' : 'USDC') + ' 김프 ' + kp + ' 반영 · 거래수수료 0.05% · 원화 출금 1,000원', (c.token === 'usdt' ? 'USDT' : 'USDC') + ' gap ' + kp + ' · 0.05% trading fee · ₩1,000 withdrawal');
    }
    if (e.id === 'stable') {
      var b = e.best, cfg = b.cfg;
      var feeTxt = c.isUsd
        ? L('USD 결제 FX 0%', 'USD billing FX 0%')
        : L('KRW 결제 FX ' + fmtPct(b.fxPct) + (b.convPct ? ' + 전환 ' + fmtPct(b.convPct) : ''), 'KRW billing FX ' + fmtPct(b.fxPct) + (b.convPct ? ' + ' + fmtPct(b.convPct) + ' conversion' : ''));
      var cbTxt = (c.cbMode === 'fee')
        ? L('캐시백 제외(수수료만)', 'cashback excluded (fees only)')
        : L('캐시백 ' + cfg.cbPctTxt + ' · ' + cfg.cbShortKo, 'cashback ' + cfg.cbPctTxt + ' · ' + cfg.cbShortEn);
      return exitCardPlan(cfg) + ' · ' + feeTxt + ' · ' + cbTxt;
    }
    if (e.id === 'travel') {
      return L('원화 신규 충전 기준선 · USD·JPY·EUR·GBP 0% · 적이 아닌 기준선', 'New KRW top-up baseline · 0% on USD/JPY/EUR/GBP · a baseline, not a rival');
    }
    if (c.isUsd) return L('가정 2.2% (브랜드 1% + 해외서비스 0.2% + 환율 스프레드 약 1.0%)', 'Assumes 2.2% (brand 1% + service 0.2% + FX spread ~1.0%)');
    return L('국내 원화 결제 0% (해외 가맹점 원화결제·DCC는 2~3%)', 'Domestic KRW billing 0% (DCC at overseas merchants 2–3%)');
  }
  function exitCond(e, c) {
    if (e.id === 'upbit') {
      return L('업비트 ' + c.token.toUpperCase() + '/KRW 시세 · 거래수수료 ' + fmtPct(c.tfPct) + ' · 원화 출금 1,000원(1회) 반영. 시세·김프는 실시간이에요.',
        'Upbit ' + c.token.toUpperCase() + '/KRW price · ' + fmtPct(c.tfPct) + ' trading fee · ₩1,000 withdrawal (one-off). Prices and the gap are live.');
    }
    if (e.id === 'stable') return state.lang === 'en' ? e.best.cfg.condEn : e.best.cfg.condKo;
    if (e.id === 'travel') {
      return L('원화를 새로 충전해 우대 통화(USD·JPY·EUR·GBP)로 쓸 때의 0% 기준선. 동남아·대만 등 비우대 통화는 0.5~2.5%, ATM·잔액 한도·실적 조건이 있어요.',
        '0% baseline when topping up fresh KRW for preferred currencies (USD/JPY/EUR/GBP). Non-preferred currencies 0.5–2.5%; ATM, balance caps and spend conditions apply.');
    }
    if (c.isUsd) return L('카드사·환율 스프레드에 따라 2~2.5% 범위예요. 브랜드 1% + 해외서비스 0.2% + 전신환매도율 스프레드 가정.', 'Ranges 2–2.5% by issuer and FX spread. Assumes brand 1% + service 0.2% + TT selling-rate spread.');
    return L('국내 가맹점 원화 결제는 해외 수수료가 없어요. 해외 가맹점에서 원화로 결제(DCC)하면 2~3%가 붙어요.', 'No fee on KRW billing at domestic merchants. Paying in KRW at overseas merchants (DCC) adds 2–3%.');
  }
  /* 이 조건이면 순위가 뒤집힘 — 1줄 */
  function exitFlip(e, c) {
    if (e.id === 'upbit') {
      return L('김프가 ' + fmtPctSigned(c.breakevenKimchi) + ' 아래로 내려가면 트래블카드 0% 기준선에 밀려요.', 'If the gap drops below ' + fmtPctSigned(c.breakevenKimchi) + ', it falls behind the travel-card 0% baseline.');
    }
    if (e.id === 'stable') {
      if (c.isUsd) return L('월 캡을 넘거나 ETHFI·토큰 가격이 떨어지면 실효 캐시백이 1~2%p로 줄어요.', 'Past the monthly cap or if the ETHFI/token price falls, the effective cashback drops by 1–2pp.');
      return L('원화 결제 FX가 캐시백보다 커지면(KAST FX 1.75% 등) 0% 기준선 아래로 떨어져요.', 'If KRW FX exceeds cashback (e.g. KAST FX 1.75%), it falls below the 0% baseline.');
    }
    if (e.id === 'travel') return L('원화를 새로 충전하는 게 아니라 이미 보유한 코인이라면, 다른 방법이 이 기준선보다 앞설 수 있어요.', 'For coins you already hold rather than fresh KRW, another method can beat this baseline.');
    return L('USD 결제가 아닌 원화 결제라면 이 가정(2.2%)이 0%가 돼요.', 'On KRW billing rather than USD, this 2.2% assumption becomes 0%.');
  }
  function exitCta(e) {
    if (e.id === 'stable') {
      return '<button type="button" class="rail-cta primary" data-open-card="' + e.best.cfg.id + '">' + L(exitCardPlan(e.best.cfg) + ' 카드 상세 보기 →', 'Open ' + exitCardPlan(e.best.cfg) + ' card details →') + '</button>';
    }
    if (e.id === 'upbit') {
      return '<button type="button" class="rail-cta primary" data-go="safety">' + L('보내기 전 3초 안전 체크 →', '3-second pre-send safety check →') + '</button>';
    }
    return '<button type="button" class="rail-cta primary" data-go="cards" data-filter="verified">' + L('한국 발급 확인 카드 보기 →', 'Cards verified for Korea →') + '</button>';
  }

  /* 손익분기 김프: 업비트 매도 수령액이 기준선 V와 같아지는 김프 (%) */
  function breakevenKimchiPct(c) {
    if (!(c.V > 0)) return NaN;
    return ((1 + c.wf / c.V) / (1 - c.tfPct / 100) - 1) * 100;
  }
  function exitContext() {
    var c = computeExits(state.amount, state.exitCur, state.exitCb, state.coinSel);
    c.breakevenKimchi = breakevenKimchiPct(c);
    return c;
  }

  /* ------------------------------------------------------------------
     v4-3. 홈 — 수단별 비교 카드 (Conclusion First)
     ------------------------------------------------------------------ */
  function heroAmtTxt() {
    var a = state.amount;
    return '$' + fmtNum(a, a % 1 === 0 ? 0 : 2);
  }
  function exitCurWord(cur) {
    return cur === 'KRW' ? L('원화(KRW)로 청구되는 결제', 'billed in KRW') : L('달러(USD)로 청구되는 결제', 'billed in USD');
  }
  function segBtns(items, activeVal, attr, cls) {
    return items.map(function (it) {
      return '<button type="button" class="seg-btn' + (it.v === activeVal ? ' active' : '') + '" ' + attr + '="' + it.v + '" aria-pressed="' + (it.v === activeVal ? 'true' : 'false') + '">' + it.t + '</button>';
    }).join('');
  }
  function exitToggleHTML(sfx) {
    var curBtns = segBtns([{ v: 'USD', t: L('USD 결제', 'USD billing') }, { v: 'KRW', t: L('KRW 결제', 'KRW billing') }], state.exitCur, 'data-exit-cur');
    var cbBtns = segBtns([{ v: 'inc', t: L('캐시백 포함', 'With cashback') }, { v: 'fee', t: L('수수료만', 'Fees only') }], state.exitCb, 'data-cb');
    return '<div class="exit-toggles">' +
      '<div class="seg small exit-seg" id="' + sfx + 'CurSeg" role="group" aria-label="' + L('청구 통화', 'Billing currency') + '">' + curBtns + '</div>' +
      '<div class="seg small exit-seg" id="' + sfx + 'CbSeg" role="group" aria-label="' + L('캐시백 반영', 'Cashback') + '">' + cbBtns + '</div>' +
      '</div>';
  }
  function exitRankRowHTML(e, c, idx) {
    var win = idx === 0;
    var save = e.saving;
    var tone = save > 0.5 ? 'good' : (save < -0.5 ? 'bad' : 'zero');
    var rankTxt = e.tie ? L(e.rank + '위 공동', 'Tied #' + e.rank) : L(e.rank + '위', '#' + e.rank);
    return '<li class="exit-item' + (win ? ' win' : '') + '" data-exit="' + e.id + '">' +
      '<span class="exit-rank">' + e.rank + '</span>' +
      '<span class="exit-body"><span class="exit-name">' + exitName(e) + (win ? '<span class="rail-badge">' + L('제일 남아요', 'Best') + '</span>' : '') + '</span>' +
      '<small class="exit-sub-txt">' + exitSub(e, c) + '</small></span>' +
      '<span class="exit-val ' + tone + '">' + fmtExitKrw(save) + '<small>' + fmtExitPct(e.pct) + ' · ' + (win ? rankTxt : rankTxt) + '</small></span>' +
      '</li>';
  }
  function homeExitHTML() {
    var c = exitContext();
    var w = c.winner;
    var wTone = w.saving > 0.5 ? 'good' : (w.saving < -0.5 ? 'bad' : 'zero');
    var condLine = exitCond(w, c);
    var amtChips = [10, 100, 1000, 5000].map(function (a) {
      var act = Math.abs(state.amount - a) / a < 0.005;
      return '<button type="button" class="chip preset' + (act ? ' active' : '') + '" data-usd="' + a + '">$' + fmtInt(a) + '</button>';
    }).join('');
    var condBits = 'USD/KRW ' + fmtNum(c.R0, 2) + L(' · ', ' · ') + c.token.toUpperCase() + L(' 김프 ', ' gap ') + fmtPctSigned(c.kimchiPct) + ' · ' + (lastUpdated ? fmtKst(lastUpdated) : fmtKst(data.upbit.asOf)) + ' KST';
    var rows = c.exits.map(function (e, i) { return exitRankRowHTML(e, c, i); }).join('');
    var kicker = L('지금 ' + heroAmtTxt() + ' · ' + exitCurWord(c.cur), 'Now ' + heroAmtTxt() + ' · ' + exitCurWord(c.cur));
    var tieNote = w.tie ? L(' · 1위 공동', ' · tied for 1st') : '';
    return '<div class="hero-rec exit-hero" id="heroRec">' +
      '<div class="hero-top"><span class="hero-date">' + heroDateLabel() + ' · ' + (lastUpdated ? fmtClock(lastUpdated) : '—') + '</span>' + badgeHTML(overallStatus()) + '</div>' +
      exitToggleHTML('home') +
      '<div class="rec-kicker-row"><span class="rec-kicker">' + kicker + '</span></div>' +
      '<div class="exit-winner" id="homeWinner"><span class="exit-rank win">1</span><span class="exit-winner-name">' + exitHeadlineName(w) + '</span>' + (w.tie ? '<span class="exit-tie">' + L('공동 1위', 'Tied 1st') + '</span>' : '') + '</div>' +
      '<div class="exit-winner-save ' + wTone + '" id="homeSave"><span id="homeSaveNum">' + fmtExitKrw(w.saving) + '</span> <small>' + L('기준선 대비 ', 'vs baseline ') + fmtExitPct(w.pct) + '</small></div>' +
      '<div class="rec-note exit-cond">' + L('조건: ', 'Condition: ') + condLine + '</div>' +
      '<div class="exit-amt-row"><span class="exit-amt-label">' + L('금액', 'Amount') + '</span><div class="chips presets" id="homePresetRow">' + amtChips + '</div></div>' +
      '<ol class="exit-rank-list" id="homeExitList">' + rows + '</ol>' +
      '<div class="rec-cond">' + condBits + ' · ' + L('기준선 = 환율 기준 공정가치 · 가정은 비교 탭의 ‘계산 투명성’에', 'Baseline = fair value at the FX rate · assumptions in Compare → Transparency') + '</div>' +
      '<div class="rec-cta">' +
        '<button type="button" class="btn-hero secondary" id="homeCtaCompare" data-go="compare" data-seg="cost">' + L('결제·환전 비교 →', 'Compare payment & cash-out →') + '</button>' +
        '<button type="button" class="btn-hero primary" id="homeCtaCards" data-go="cards" data-filter="verified">' + L('한국 발급 확인 카드 →', 'Cards verified for Korea →') + '</button>' +
      '</div>' +
      '<div class="rec-foot">' + L('비수탁 정보 비교 — 직접 발급·환전·송금하지 않아요', 'Non-custodial comparison — no issuance, exchange or transfer') + '</div>' +
      '</div>';
  }

  /* 오늘 바뀐 것 피드 */
  function renderTodayFeed() {
    var box = $('homeFeed');
    if (!box) return;
    var html = '<div class="card-head feed-head"><div><h2 class="feed-title">' + L('오늘 바뀐 것', 'What changed today') + '</h2>' +
      '<p class="card-sub">' + L('약관 변경 · 규제 D-day — 모두 확인일을 표기했어요', 'Terms changes · regulation D-days — each with the checked date') + '</p></div>' +
      '<span class="feed-updated">' + L('기준 2026-12-26', 'As of 2026-12-26') + '</span></div>';
    html += '<div class="feed-list">';
    TODAY_FEED.forEach(function (f) {
      var dateChip = f.date.length === 7 ? f.date : (f.date + (f.dday ? ' · ' + ddayText(f.date) : ''));
      html += '<div class="feed-item tone-' + f.tone + '">' +
        '<div class="feed-top"><span class="feed-date">' + dateChip + '</span><span class="feed-tag">' + L(f.tag[0], f.tag[1]) + '</span></div>' +
        '<strong class="feed-t">' + L(f.title[0], f.title[1]) + '</strong>' +
        '<p class="feed-d">' + L(f.desc[0], f.desc[1]) + '</p>' +
        '<p class="feed-impact"><b>' + L('내 결과', 'Impact') + '</b> ' + L(f.impact[0], f.impact[1]) + '</p>' +
        '<span class="feed-checked">' + L(f.checked[0], f.checked[1]) + '</span>' +
        '</div>';
    });
    html += '</div>';
    box.innerHTML = html;
  }

  /* ------------------------------------------------------------------
     v4-4. Opt-in 알림 (데모 · localStorage만 · 실제 서버 전송 없음)
     ------------------------------------------------------------------ */
  function getAlertPrefs() {
    try {
      var raw = localStorage.getItem(LS_PREFIX + 'pref:alert');
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object') ? o : null;
    } catch (e) { return null; }
  }
  function alertChannelById(id) {
    for (var i = 0; i < ALERT_CHANNELS.length; i++) if (ALERT_CHANNELS[i].id === id) return ALERT_CHANNELS[i];
    return null;
  }
  function alertTopicText(p) {
    if (!p || !Array.isArray(p.topics)) return '';
    return p.topics.map(function (tid) {
      for (var i = 0; i < ALERT_TOPICS.length; i++) if (ALERT_TOPICS[i].id === tid) return L(ALERT_TOPICS[i].label[0], ALERT_TOPICS[i].label[1]);
      return tid;
    }).join(' · ');
  }
  function renderAlertCard() {
    var box = $('homeAlertCard');
    if (!box) return;
    var p = getAlertPrefs();
    if (p && p.channel) {
      var ch = alertChannelById(p.channel);
      box.innerHTML = '<div class="alert-kicker">' + L('선택(Opt-in) 알림 · 데모', 'Opt-in alerts · demo') + '</span></div>' +
        '<h3 class="alert-title">' + L('알림 설정이 저장돼 있어요', 'Your alert setting is saved') + '</h3>' +
        '<p class="alert-desc"><b>' + (ch ? L(ch.label[0], ch.label[1]) : p.channel) + '</b>' + (p.email ? ' · ' + escHtml(p.email) : '') +
        '<br>' + L('주제: ', 'Topics: ') + escHtml(alertTopicText(p)) + '</p>' +
        '<p class="alert-note">' + L('이 브라우저(localStorage)에만 저장돼요 — 실제 서버 전송·발송은 없어요. 정식 출시 때 선택한 채널로 보내드려요.', 'Stored only in this browser (localStorage) — nothing is sent to a server. At launch we will use the channel you picked.') + '</p>' +
        '<div class="alert-cta-row">' +
          '<button type="button" class="btn-hero secondary" id="alertOpenBtn">' + L('알림 설정 바꾸기', 'Change alert setting') + '</button>' +
          '<button type="button" class="btn-hero ghost" id="alertClearBtn">' + L('알림 끄기', 'Turn off') + '</button>' +
        '</div>';
      return;
    }
    box.innerHTML = '<div class="alert-kicker">' + L('선택(Opt-in) 알림 · 로그인 없이 100% 무료', 'Opt-in alerts · 100% free, no login') + '</div>' +
      '<h3 class="alert-title">' + L('김프 · 카드 약관 · 규제 D-day 변동 알림 받기', 'Get kimchi · card terms · regulation D-day alerts') + '</h3>' +
      '<p class="alert-desc">' + L('김프가 뒤집히거나 카드 캐시백·약관이 바뀌거나 규제 D-day가 다가오면 알려드려요. 알림은 선택이에요 — 받지 않아도 모든 기능을 무료로 쓸 수 있어요.', 'We tell you when the kimchi gap flips, a card’s cashback or terms change, or a regulation D-day nears. Alerts are optional — every feature stays free without them.') + '</p>' +
      '<button type="button" class="alert-btn" id="alertOpenBtn">' + L('김프 · 카드 약관 · 규제 D-day 변동 알림 받기', 'Get kimchi · card terms · regulation D-day alerts') + ' <span aria-hidden="true">→</span></button>' +
      '<p class="alert-note">' + L('이메일 · 텔레그램 · 웹 푸시 · 카카오 알림톡(오픈 알림 사전 신청) 중 선택 — 지금은 데모라 이 브라우저에만 저장되고 실제 전송은 없어요.', 'Choose email · Telegram · web push · Kakao Alimtalk (pre-register). It is a demo for now: saved only in this browser, nothing is sent.') + '</p>';
  }
  var alertDraft = { channel: 'email', email: '', topics: ['kimchi', 'terms', 'dday'] };
  function renderAlertSheet(fromSaved) {
    var body = $('alertSheetBody'), foot = $('alertSheetFoot');
    if (!body || !foot) return;
    var p = getAlertPrefs();
    if (fromSaved && p && p.channel) {
      alertDraft.channel = p.channel;
      alertDraft.email = p.email || '';
      alertDraft.topics = Array.isArray(p.topics) ? p.topics.slice() : alertDraft.topics;
    }
    var chHtml = ALERT_CHANNELS.map(function (ch) {
      var on = alertDraft.channel === ch.id;
      return '<button type="button" class="alert-ch' + (on ? ' active' : '') + '" data-alert-ch="' + ch.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="alert-ch-name">' + L(ch.label[0], ch.label[1]) + '</span>' +
        '<span class="alert-ch-desc">' + L(ch.desc[0], ch.desc[1]) + '</span>' +
        '</button>';
    }).join('');
    var emailHtml = '<label class="alert-email-label" for="alertEmailInput">' + L('이메일 (선택 · 이 브라우저에만 저장)', 'Email (optional · stored only in this browser)') + '</label>' +
      '<input type="email" id="alertEmailInput" class="alert-email-input" inputmode="email" autocomplete="off" placeholder="you@example.com" value="' + escHtml(alertDraft.email) + '">';
    var topicHtml = ALERT_TOPICS.map(function (t) {
      var on = alertDraft.topics.indexOf(t.id) !== -1;
      return '<button type="button" class="alert-topic' + (on ? ' active' : '') + '" data-alert-topic="' + t.id + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="alert-tick" aria-hidden="true">' + (on ? '✓' : '') + '</span>' + L(t.label[0], t.label[1]) + '</button>';
    }).join('');
    body.innerHTML =
      '<section class="sheet-block alert-demo-block">' +
      '<div class="sheet-label">' + L('지금은 데모예요 — 정직하게 말씀드려요', 'This is a demo — to be upfront') + '</div>' +
      '<p class="alert-sheet-note">' + L('아래에서 받고 싶은 방법을 고르면 이 브라우저(localStorage)에만 저장돼요. 개인정보는 어디로도 전송되지 않고, 실제 알림 발송도 아직 없어요. 정식 출시 때 ‘오픈 알림’으로 선택한 채널에 안내드려요.', 'Pick how you would like to hear from us — it is stored only in this browser (localStorage). Nothing is sent anywhere, and no alerts go out yet. At launch we will notify you through the channel you chose.') + '</p>' +
      '</section>' +
      '<section class="sheet-block"><div class="sheet-label">' + L('받을 방법 (하나 선택)', 'Channel (pick one)') + '</div><div class="alert-ch-list">' + chHtml + '</div></section>' +
      '<section class="sheet-block">' + emailHtml + '</section>' +
      '<section class="sheet-block"><div class="sheet-label">' + L('받을 내용', 'Topics') + '</div><div class="alert-topic-list">' + topicHtml + '</div></section>';
    foot.innerHTML = '<button type="button" class="btn-primary sheet-cta" id="alertSaveBtn">' + L('데모 알림 설정 저장 (이 브라우저에만)', 'Save demo alert setting (this browser only)') + '</button>' +
      '<p class="sheet-cta-note">' + L('로그인·가입 없음 · 실제 서버 전송 없음 · 언제든 ‘알림 끄기’로 지울 수 있어요', 'No login or sign-up · nothing sent to a server · turn it off any time') + '</p>';
  }
  function openAlertSheet() {
    if (!$('alertSheet')) return;
    renderAlertSheet(true);
    var sh = $('alertSheet'), bd = $('alertSheetBackdrop');
    if (!sh || !bd) return;
    bd.hidden = false; sh.hidden = false;
    document.body.classList.add('sheet-open');
    try { $('alertSheetBody').scrollTop = 0; } catch (e) { /* noop */ }
    try { $('alertSheetClose').focus(); } catch (e) { /* noop */ }
  }
  function closeAlertSheet() {
    var sh = $('alertSheet'), bd = $('alertSheetBackdrop');
    if (!sh || sh.hidden) return;
    sh.hidden = true; bd.hidden = true;
    document.body.classList.remove('sheet-open');
  }
  function saveAlertPrefs() {
    var emailEl = $('alertEmailInput');
    if (emailEl) alertDraft.email = String(emailEl.value || '').trim().slice(0, 120);
    if (alertDraft.channel === 'email' && alertDraft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alertDraft.email)) {
      showToast(L('이메일 형식을 확인해 주세요 (선택 입력)', 'Check the email format (optional field)'));
      return;
    }
    prefSet('alert', { channel: alertDraft.channel, email: alertDraft.email || '', topics: alertDraft.topics.slice(), savedAt: Date.now(), demo: true });
    renderAlertCard();
    closeAlertSheet();
    showToast(L('데모 알림 설정을 이 브라우저에 저장했어요 — 실제 전송 없음', 'Demo alert setting saved in this browser — nothing sent'));
  }
  function clearAlertPrefs() {
    try { localStorage.removeItem(LS_PREFIX + 'pref:alert'); } catch (e) { /* ignore */ }
    renderAlertCard();
    showToast(L('알림 설정을 껐어요 (이 브라우저에서 삭제)', 'Alerts turned off (removed from this browser)'));
  }

  /* ------------------------------------------------------------------
     v4-5. 홈 렌더
     ------------------------------------------------------------------ */
  function renderHome() {
    var box = $('homeHero');
    if (!box) return;
    box.innerHTML = homeExitHTML();
    var c = exitContext();
    var w = c.winner;
    if (prevHomeSave !== w.saving) {
      animateCount($('homeSaveNum'), prevHomeSave, w.saving, function (v) { return fmtExitKrw(v); }, 300);
    }
    prevHomeSave = w.saving;

    var kc = kimchiInfo(state.coinSel || 'usdc');
    var kPct = kc.kimchi * 100;
    var tone = kimchiTone(kPct);
    var chipVal = $('homeKimchiChipVal');
    if (chipVal) chipVal.className = 'qk-val tone-' + tone;
    animateCount($('homeKimchiChipNum'), prevHomeKimchi, kPct, function (v) { return fmtPctSigned(v); });
    prevHomeKimchi = kPct;
    var chipSub = $('homeKimchiChipSub');
    if (chipSub) {
      if (kPct <= 0) chipSub.textContent = L('역프 구간 — 국내가 더 싸요 (사기 유리·팔기 불리)', 'Negative gap — cheaper in Korea (good to buy, bad to sell)');
      else chipSub.textContent = L('+면 업비트에서 파는 게 유리해요', 'Positive → selling on Upbit gains');
    }
    var tl = $('homeKimchiChipTl');
    if (tl) {
      tl.className = 'tl ' + (tone === 'green' ? 'safe' : tone === 'amber' ? 'caution' : 'danger');
      var dots = tl.querySelectorAll('i');
      for (var i = 0; i < dots.length; i++) dots[i].className = '';
      var onIdx = tone === 'green' ? 0 : tone === 'amber' ? 1 : 2;
      if (dots[onIdx]) dots[onIdx].className = 'on';
    }
    renderTodayFeed();
    renderAlertCard();
  }

  /* ------------------------------------------------------------------
     v4-6. 비교 탭 — 결제·환전 비교
     ------------------------------------------------------------------ */
  function exitDetailRows(e, c) {
    var rows = '';
    function line(k, v, cls) {
      rows += '<div class="detail-line' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><span class="dv">' + v + '</span></div>';
    }
    if (e.id === 'upbit') {
      line(L('업비트 ' + e.token.toUpperCase() + '/KRW 시세 × ' + fmtNum(c.D, c.D % 1 === 0 ? 0 : 2), 'Upbit ' + e.token.toUpperCase() + '/KRW price × ' + fmtNum(c.D, c.D % 1 === 0 ? 0 : 2)), fmtKrw(e.grossKrw));
      line(L('국내 가격 차이(김프) 반영', 'Domestic gap (kimchi)'), fmtExitKrw(e.kimchiKrw).replace('+', '+'));
      line(L('거래수수료 ' + fmtPct(c.tfPct), 'Trading fee ' + fmtPct(c.tfPct)), '−' + fmtKrw(e.tradeFeeKrw));
      line(L('원화 출금 수수료 (1회)', 'KRW withdrawal (one-off)'), '−' + fmtKrw(e.wdFee));
      line(L('합계 — 기준선(환율 공정가치 ' + fmtKrw(c.V) + ') 대비', 'Total — vs baseline (FX fair value ' + fmtKrw(c.V) + ')'), fmtExitKrw(e.saving), 'total');
    } else if (e.id === 'stable') {
      var b = e.best;
      line(L('FX (' + (c.isUsd ? 'USD 결제 0%' : 'KRW 결제 ' + fmtPct(b.fxPct)) + ')', 'FX (' + (c.isUsd ? 'USD billing 0%' : 'KRW billing ' + fmtPct(b.fxPct)) + ')'), '−' + fmtKrw(b.feeKrw));
      if (b.convPct) line(L('스테이블코인 전환 (' + fmtPct(b.convPct) + ')', 'Stablecoin conversion (' + fmtPct(b.convPct) + ')'), '−' + fmtKrw(c.D * b.convPct / 100 * c.R0));
      line(c.cbMode === 'fee' ? L('캐시백 (제외)', 'Cashback (excluded)') : L('캐시백 ' + b.cfg.cbPctTxt + ' (' + b.cfg.name + ')', 'Cashback ' + b.cfg.cbPctTxt + ' (' + b.cfg.name + ')'), c.cbMode === 'fee' ? L('0원', '₩0') : '+' + fmtKrw(b.cbKrw));
      line(L('합계 — 기준선 대비', 'Total — vs baseline'), fmtExitKrw(e.saving), 'total');
    } else if (e.id === 'travel') {
      line(L('환전 스프레드 (우대 통화 USD·JPY·EUR·GBP)', 'FX spread (preferred USD/JPY/EUR/GBP)'), L('0원', '₩0'));
      line(L('해외 결제 수수료 (원화 신규 충전 기준)', 'Overseas fee (new KRW top-up basis)'), L('0원', '₩0'));
      line(L('합계 — 기준선', 'Total — baseline'), L('0원', '₩0'), 'total');
    } else {
      if (c.isUsd) {
        line(L('국제브랜드 수수료', 'International brand fee'), '−' + fmtKrw(c.V * 0.01));
        line(L('해외서비스 수수료', 'Overseas service fee'), '−' + fmtKrw(c.V * 0.002));
        line(L('환율 스프레드 (가정)', 'FX spread (assumed)'), '−' + fmtKrw(c.V * 0.01));
        line(L('합계 — 기준선 대비 (가정 ' + c.genPct + '%)', 'Total — vs baseline (assumed ' + c.genPct + '%)'), fmtExitKrw(e.saving), 'total');
      } else {
        line(L('국내 원화 결제 수수료', 'Domestic KRW billing fee'), L('0원', '₩0'));
        line(L('합계 — 기준선 (해외 가맹점 DCC 제외)', 'Total — baseline (excl. DCC abroad)'), L('0원', '₩0'), 'total');
      }
    }
    return rows;
  }
  function exitCardsTableHTML(c) {
    var rows = c.cards.map(function (x) {
      var isBest = x.cfg.id === c.best.cfg.id;
      return '<div class="xcard-row' + (isBest ? ' best' : '') + '" data-xcard="' + x.cfg.id + '">' +
        '<div class="xcard-main"><strong>' + x.cfg.name + '</strong><small>' + (c.isUsd ? L('USD 결제 FX 0%', 'USD billing FX 0%') : L('KRW 결제 FX ' + fmtPct(x.fxPct) + (x.convPct ? ' + 전환 ' + fmtPct(x.convPct) : ''), 'KRW billing FX ' + fmtPct(x.fxPct) + (x.convPct ? ' + ' + fmtPct(x.convPct) : ''))) + '</small>' +
        '<small>' + L('캐시백 ' + x.cfg.cbPctTxt + ' · ' + x.cfg.cbShortKo, 'Cashback ' + x.cfg.cbPctTxt + ' · ' + x.cfg.cbShortEn) + '</small></div>' +
        '<div class="xcard-val"><strong class="' + (x.savingKrw > 0.5 ? 'good' : (x.savingKrw < -0.5 ? 'bad' : 'zero')) + '">' + fmtExitKrw(x.savingKrw) + '</strong>' +
        '<button type="button" class="xcard-open" data-open-card="' + x.cfg.id + '">' + L('상세', 'Details') + ' ›</button></div>' +
        '</div>';
    }).join('');
    return '<section class="card xcards-card" id="exitCards">' +
      '<div class="card-head"><div><h3>' + L('스테이블코인 카드 3종 — 이 금액 기준', 'Three verified cards — for this amount') + '</h3>' +
      '<p class="card-sub">' + L('한국 발급 확인 3종만 계산에 넣었어요 · 조건부 3종(COCA·Tria·Solid)은 캐시백 조건(FX·락)이 달라 제외', 'Only the 3 cards verified for Korea are in the maths · COCA, Tria and Solid (conditional) are left out because their FX/lock terms differ') + '</p></div></div>' +
      '<div class="xcard-list">' + rows + '</div>' +
      '<p class="caveat">' + L('캐시백은 캡·제외 업종·지급 자산 조건이 붙은 명목값이에요. 토큰 가격이 떨어지거나 락·클레임을 놓치면 줄어들어요.', 'Cashback is a headline figure with caps, exclusions and token conditions. It shrinks if the token falls or a lock/claim is missed.') + '</p>' +
      '</section>';
  }
  function exitTransparencyHTML(c) {
    var f = bench.assumptions;
    var gas = {
      base: gasFeeUsd('base', 1) * c.R0,
      sol: gasFeeUsd('sol', 1) * c.R0,
      arb: gasFeeUsd('arb', 1) * c.R0,
      eth: gasFeeUsd('eth', 1) * c.R0
    };
    var small = 10 * c.R0;
    var ethPct = small > 0 ? gas.eth / small * 100 : 0;
    var be = c.breakevenKimchi;
    var beTxt = isFinite(be) ? fmtPctSigned(be) : '—';
    var upGain = L('지금 김프 ' + fmtPctSigned(c.kimchiPct) + ' → 업비트 매도 시 기준선 대비 ' + fmtExitKrw(c.exits.filter(function (x) { return x.id === 'upbit'; })[0].saving), 'Now ' + fmtPctSigned(c.kimchiPct) + ' → selling on Upbit vs baseline ' + fmtExitKrw(c.exits.filter(function (x) { return x.id === 'upbit'; })[0].saving));
    var krwRows = EXIT_CARD_CFG.map(function (cc) {
      var net = cc.cb(c.D) * c.R0 / (c.V || 1) * 100 - cc.krwFx - cc.conv;
      return L(cc.name + ' : 캐시백 − FX·전환 = ' + fmtPctSigned(net) + ' (' + cc.fxTxtKo + ')', cc.name + ': cashback − FX/conv = ' + fmtPctSigned(net) + ' (' + cc.fxTxtEn + ')');
    }).join('<br>');
    return '<section class="card trans-card" id="exitTrans">' +
      '<div class="card-head"><div><h3>' + L('계산 투명성 — 숫자가 어떻게 나왔나', 'Transparency — how the numbers are built') + '</h3>' +
      '<p class="card-sub">' + L('모든 가정은 바꿀 수 없더라도, 무엇을 가정했는지는 그대로 보여드려요', 'You cannot change every assumption — but you can see exactly what we assumed') + '</p></div></div>' +
      '<dl class="trans-list">' +
      '<div class="trans-row"><dt>' + L('환율', 'FX rate') + '</dt><dd>1 USD = ' + fmtRateKrw(c.R0) + ' · ' + fxSrcLabel(data.fx) + ' ' + badgeHTML(data.fx.status) + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('김프(국내 가격 차이)', 'Kimchi gap') + '</dt><dd>' + c.token.toUpperCase() + ' ' + fmtPctSigned(c.kimchiPct) + ' · Upbit ' + fmtKrwShort(c.kimchi.u) + L(' vs 해외 시세 환산 ', ' vs global ref ') + fmtKrwShort(c.kimchi.fairGlobalKrw) + ' ' + badgeHTML(data.upbit.status) + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('업비트 수수료', 'Upbit fees') + '</dt><dd>' + L('거래수수료 ' + fmtPct(c.tfPct) + ' · 원화 출금 1,000원/건(1회)', f.stable.tradeFeePct + '% trading fee · ₩1,000 per KRW withdrawal (one-off)') + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('스테이블코인 카드', 'Stablecoin cards') + '</dt><dd>' + L('USD 결제 FX 0% · 원화 결제 FX: ether.fi 1.5% · Bitget 1.7%+전환 0.1% · KAST 0.5~1.75%(1.5% 가정)', 'USD billing FX 0% · KRW billing FX: ether.fi 1.5% · Bitget 1.7%+0.1% · KAST 0.5–1.75% (1.5% assumed)') + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('캐시백', 'Cashback') + '</dt><dd>' + L('ether.fi 3%(월 첫 $2,000·ETHFI·7일 락) · Bitget 2%(월 $200+ 3% Booster·캡 미확인) · KAST 1.5%(월 첫 $2,000·최대 $30) — 명목값', 'ether.fi 3% (first $2,000/mo · ETHFI · 7-day lock) · Bitget 2% (3% Booster from $200/mo · cap unverified) · KAST 1.5% (first $2,000/mo · max $30) — headline figures') + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('트래블카드', 'Travel card') + '</dt><dd>' + L('원화 신규 충전 기준선 0% (우대 통화 USD·JPY·EUR·GBP · 한도 내) — 적이 아닌 기준선', 'Fresh KRW top-up baseline 0% (preferred USD/JPY/EUR/GBP within limits) — a baseline, not a rival') + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('일반 해외 신용카드', 'Regular overseas card') + '</dt><dd>' + L('가정 ' + EXIT_GEN_CARD_PCT + '% = 브랜드 1% + 해외서비스 0.2% + 환율 스프레드 약 1.0% (실제 2~2.5%)', 'Assumed ' + EXIT_GEN_CARD_PCT + '% = brand 1% + service 0.2% + FX spread ~1.0% (actual 2–2.5%)') + '</dd></div>' +
      '<div class="trans-row"><dt>' + L('제외한 비용', 'Left out') + '</dt><dd>' + L('거래소→카드사·지갑 이전 출금 수수료(예: USDC Solana 0.7 · USDT Tron 0 — 2026-10 조사)는 결과에서 뺐어요. 소액일수록 차이가 커요.', 'Exchange-to-card/wallet withdrawal fees (e.g. USDC Solana 0.7 · USDT Tron 0 — Oct 2026 survey) are not in the totals. On small amounts they matter more.') + '</dd></div>' +
      '</dl>' +
      '<div class="trans-be">' +
      '<h4>' + L('손익분기 한눈에', 'Break-even at a glance') + '</h4>' +
      '<div class="be-row"><span class="be-k">' + L('① 업비트 매도 = 트래블카드 0%가 되는 김프', 'Kimchi gap where ① Upbit sell = travel card 0%') + '</span><span class="be-v">' + beTxt + '</span><small>' + upGain + '</small></div>' +
      '<div class="be-row"><span class="be-k">' + L('KRW 결제: 캐시백이 FX·전환을 넘는가', 'KRW billing: does cashback beat FX + conversion?') + '</span><span class="be-v">' + L('카드별', 'By card') + '</span><small>' + krwRows + '</small></div>' +
      '<div class="be-row"><span class="be-k">' + L('캡 소진 시', 'Once the cap is used up') + '</span><span class="be-v">' + L('순위가 바뀜', 'Order changes') + '</span><small>' + L('ether.fi: $2,000 초과 1% · $5,000 초과 0.5% / KAST: $2,000 초과 0% → 이때는 Bitget 2%가 가장 앞서요(캡 미확인). 2027-01-08부터 ether.fi 신규 Core는 2%.', 'ether.fi: 1% above $2,000, 0.5% above $5,000 / KAST: 0% above $2,000 → then Bitget 2% leads (cap unverified). From 2027-01-08 new ether.fi Core pays 2%.') + '</small></div>' +
      '<div class="be-row"><span class="be-k">' + L('이전(가스) 비용', 'Transfer (gas) cost') + '</span><span class="be-v">' + fmtKrw(gas.base) + ' · ' + fmtKrw(gas.sol) + '</span><small>' + L('Base ' + fmtKrw(gas.base) + ' · Solana ' + fmtKrw(gas.sol) + ' · Arbitrum ' + fmtKrw(gas.arb) + ' · Ethereum L1 ' + fmtKrw(gas.eth) + ' (실시간, ×1) — $10 결제에서 ETH L1은 ' + fmtNum(ethPct, 1) + '%, Base는 ' + fmtNum(gas.base / small * 100, 3) + '%.', 'Base ' + fmtKrw(gas.base) + ' · Solana ' + fmtKrw(gas.sol) + ' · Arbitrum ' + fmtKrw(gas.arb) + ' · Ethereum L1 ' + fmtKrw(gas.eth) + ' (live, ×1) — on a $10 payment ETH L1 is ' + fmtNum(ethPct, 1) + '%, Base ' + fmtNum(gas.base / small * 100, 3) + '%.') + ' ' + badgeHTML(overallGasStatus()) + '</small></div>' +
      '</div>' +
      '</section>';
  }
  function exitCaveatsHTML() {
    var items = [
      L('캡 소진 — 월 한도를 넘으면 캐시백이 1%·0.5%로 떨어져요(KAST는 0%).', 'Cap used up — above the monthly limit cashback drops to 1% or 0.5% (KAST to 0%).'),
      L('제외 카테고리 — 임대·금융·도박·현금성 거래 등은 캐시백이 빠져요(카드별).', 'Excluded categories — rent, financial, gambling and cash-equivalent transactions earn no cashback (by card).'),
      L('토큰·지급 시점 — ETHFI 등 토큰 가격이 떨어지거나 7일 락·8일 대기 중 클레임을 놓치면 줄어요.', 'Token and timing — ETHFI or other tokens can fall, and cashback shrinks if a 7-day lock or 8-day hold claim is missed.'),
      L('환율·김프 변동 — 환율·김프·테더 프리미엄이 바뀌면 순위가 뒤집힐 수 있어요.', 'FX and kimchi moves — a shift in the rate, the gap or the tether premium can flip the ranking.'),
      L('약관 변경(확인일 2026-12-26) — ether.fi 2027-01-08 인하, 2027-02-19 트래블룰 전건 확대, 카드별 FX·캡 변경.', 'Terms change (checked 2026-12-26) — ether.fi cut on 2027-01-08, Travel Rule to all transfers on 2027-02-19, per-card FX and caps.')
    ];
    return '<section class="card caveat-card" id="exitCaveat">' +
      '<div class="card-head"><h3>' + L('이 결과가 틀릴 수 있는 조건 5가지', 'Five ways this result can be wrong') + '</h3></div>' +
      '<ol class="caveat-list">' + items.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol>' +
      '<p class="caveat">' + L('투자·발급 권유가 아니며 세무·법률 자문이 아니에요. 실제 청구·출금 금액은 각 사업자의 최종 안내를 따릅니다.', 'Not investment or issuance advice, and not tax or legal advice. Actual billing and withdrawal amounts follow each provider’s final notice.') + '</p>' +
      '</section>';
  }
  function renderCompare() {
    var c = exitContext();
    var amtInput = $('amountInput');
    if (amtInput && document.activeElement !== amtInput) amtInput.value = fmtInput(state.amount, 2);
    els('#presetRow .chip').forEach(function (b) {
      var a = parseFloat(b.getAttribute('data-usd'));
      b.classList.toggle('active', Math.abs(state.amount - a) / a < 0.005);
    });
    els('#exitCurSeg .seg-btn').forEach(function (b) { var on = b.getAttribute('data-exit-cur') === state.exitCur; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    els('#cbSeg .seg-btn').forEach(function (b) { var on = b.getAttribute('data-cb') === state.exitCb; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    els('#coinSeg .seg-btn').forEach(function (b) { var on = b.getAttribute('data-coin') === state.coinSel; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });

    var hint = $('compareValueHint');
    if (hint) {
      hint.innerHTML = c.isUsd
        ? L('$' + fmtNum(c.D, 2).replace(/\.00$/, '') + ' ≈ <strong>' + fmtKrw(c.V) + '</strong> · 달러(USD) 청구 결제 기준', '$' + fmtNum(c.D, 2).replace(/\.00$/, '') + ' ≈ <strong>' + fmtKrw(c.V) + '</strong> · USD billing')
        : L('$' + fmtNum(c.D, 2).replace(/\.00$/, '') + ' ≈ <strong>' + fmtKrw(c.V) + '</strong>을 원화(KRW)로 결제하는 기준 · 같은 금액', '$' + fmtNum(c.D, 2).replace(/\.00$/, '') + ' ≈ <strong>' + fmtKrw(c.V) + '</strong> paid in KRW · same amount');
    }

    var w = c.winner;
    var wTone = w.saving > 0.5 ? 'good' : (w.saving < -0.5 ? 'bad' : 'zero');
    var kicker = L('오늘의 정답 · ' + heroAmtTxt() + ' · ' + exitCurWord(c.cur) + (c.cbMode === 'fee' ? ' · 수수료만' : ' · 캐시백 포함'), 'Today’s best option · ' + heroAmtTxt() + ' · ' + exitCurWord(c.cur) + (c.cbMode === 'fee' ? ' · fees only' : ' · with cashback'));
    $('exitAnswer').innerHTML = '<div class="answer-card" id="exitAnswerCard">' +
      '<div class="answer-kicker">' + kicker + '</div>' +
      '<div class="answer-line" id="compareLine"><span class="win">' + exitHeadlineName(w) + '</span>' + (w.tie ? ' ' + L('(공동 1위)', '(tied 1st)') : '') + L('이 제일 남아요', ' leaves the most') + '</div>' +
      '<div class="answer-save ' + wTone + '" id="compareSave">' + L('기준선 대비 ', 'vs baseline ') + fmtExitKrw(w.saving) + ' · ' + fmtExitPct(w.pct) + '</div>' +
      '<div class="answer-note" id="compareCond">' + L('조건: ', 'Condition: ') + exitCond(w, c) + '</div>' +
      '<div class="answer-note">' + L('이 조건이면 순위가 뒤집힘: ', 'Flip condition: ') + exitFlip(w, c) + '</div>' +
      '<div class="answer-foot">' + badgeHTML(overallStatus()) + '<span>' + L('환율·코인 시세·국내 시세·네트워크 수수료 실시간 반영', 'FX · coin prices · Korean price · network fees live') + '</span><span>·</span><span>' + (lastUpdated ? fmtClock(lastUpdated) : '—') + '</span><span>·</span><span>' + L('확인일 2026-12-26', 'checked 2026-12-26') + '</span></div>' +
      '</div>';

    var listHtml = '';
    c.exits.forEach(function (e, idx) {
      var win = idx === 0;
      var tone = e.saving > 0.5 ? 'good' : (e.saving < -0.5 ? 'bad' : 'zero');
      listHtml += '<div class="rail exit-row' + (win ? ' win' : '') + '" data-exit="' + e.id + '">' +
        '<button type="button" class="rail-head" aria-expanded="false" aria-controls="rdetail-' + e.id + '">' +
        '<span class="rail-rank">' + e.rank + '</span>' +
        '<span class="rail-main"><span class="rail-name">' + exitName(e) + (win ? '<span class="rail-badge">' + L('제일 남아요', 'Best') + '</span>' : '') + (e.tie ? '<span class="rail-badge tie">' + L('공동', 'Tied') + '</span>' : '') + '</span><small class="rail-sub">' + exitSub(e, c) + '</small></span>' +
        '<span class="rail-cost"><strong class="' + tone + '">' + fmtExitKrw(e.saving) + '</strong><small>' + fmtExitPct(e.pct) + '</small></span>' +
        '<span class="rail-chev" aria-hidden="true">▾</span>' +
        '</button>' +
        '<div class="rail-detail" id="rdetail-' + e.id + '">' + exitDetailRows(e, c) +
        '<div class="detail-note">' + exitCond(e, c) + '</div>' +
        '<div class="detail-note">' + L('이 조건이면 순위가 뒤집힘: ', 'Flip condition: ') + exitFlip(e, c) + '</div>' +
        '<div class="rail-cta-row">' + exitCta(e) + '</div>' +
        '</div></div>';
    });
    $('exitList').innerHTML = listHtml;
    $('exitCardsWrap').innerHTML = exitCardsTableHTML(c);
    $('exitTransparency').innerHTML = exitTransparencyHTML(c);
    $('exitCaveats').innerHTML = exitCaveatsHTML();
  }

  /* ------------------------------------------------------------------
     v4-7. 김프 · 타이밍 (매수 관점 임계값 — 보유 코인 관점 문구 보강)
     ------------------------------------------------------------------ */
  function renderTiming() {
    var kc = kimchiInfo('usdc'), ku = kimchiInfo('usdt');
    var R0 = data.fx.krwPerUsd;
    var kPct = kc.kimchi * 100, uPct = ku.kimchi * 100;
    var T = state.threshold, tone, verdict, sub;
    if (kPct <= 0) {
      tone = 'safe';
      verdict = L('역프 구간이에요 — 국내 가격이 해외보다 싸요', 'Negative gap — the Korean price is below the global reference');
      sub = L('원화로 새로 사기엔 유리, 이미 가진 코인을 업비트에서 팔기엔 불리해요. 지금 USDC ' + fmtPctSigned(kPct) + '.', 'Good to buy with fresh KRW, bad to sell held coins on Upbit. USDC ' + fmtPctSigned(kPct) + '.');
    } else if (kPct <= T) {
      tone = 'good';
      verdict = L('기준선 이하 — 원화로 새로 사서 쓰기엔 신용카드보다 유리', 'Below the threshold — buying with KRW beats a credit card');
      sub = L('지금 USDC ' + fmtPctSigned(kPct) + '. 기준선을 넘으면 신용카드가 더 쌀 수 있어요. 김프가 +면 ‘업비트 매도 → 원화’에도 유리해요.', 'USDC ' + fmtPctSigned(kPct) + ' now. Above the threshold a credit card can win. A positive gap also favours selling on Upbit.');
    } else {
      tone = 'danger';
      verdict = L('기준선을 넘었어요 — 원화로 새로 살 땐 신용카드가 더 쌀 수 있어요', 'Above the threshold — a credit card may be cheaper for fresh KRW');
      sub = L('지금 USDC ' + fmtPctSigned(kPct) + ' vs 기준선 ' + fmtPctSigned(T) + '. 이미 가진 코인을 판다면 김프가 +인 지금이 유리해요.', 'USDC ' + fmtPctSigned(kPct) + ' vs threshold ' + fmtPctSigned(T) + '. If you are selling held coins, a positive gap helps.');
    }

    function tile(tk, pct, info) {
      var tn = pct <= 0 ? 'green' : pct <= T ? 'amber' : 'red';
      return '<div class="tile" data-tile="' + tk.toLowerCase() + '">' +
        '<div class="tile-k">' + tk + ' ' + L('국내 가격 차이', 'domestic gap') + (pct <= 0 ? L(' (역프)', ' (negative)') : '') + '</div>' +
        '<div class="tile-v tone-' + tn + '">' + fmtPctSigned(pct) + '</div>' +
        '<div class="tile-s">' + L('국내 ', 'KR ') + fmtKrwShort(info.u) + '<br>' + L('해외 시세 환산 ', 'global ref ') + fmtKrwShort(info.fairGlobalKrw) + '</div>' +
        '</div>';
    }

    $('timingHero').innerHTML = '<div class="timing-hero">' +
      '<div class="hero-top"><span class="hero-date">' + L('USD / KRW 환율', 'USD / KRW rate') + '</span>' + badgeHTML(data.fx.status) + '</div>' +
      '<div class="rate-num" id="timingRate">' + fmtRateKrw(R0) + '</div>' +
      '<div class="rate-sub">' + L('1달러 = ', '1 USD = ') + fmtNum(R0, 2) + L('원', ' KRW') + ' · ' + fmtKst(data.fx.asOf) + ' KST</div>' +
      '<div class="tiles">' + tile('USDC', kPct, kc) + tile('USDT', uPct, ku) + '</div>' +
      '<div class="verdict-bar ' + tone + '" id="timingVerdict">' + verdict + '<small>' + sub + '</small></div>' +
      '</div>';

    var thr = $('thrRange');
    if (thr && Math.abs(parseFloat(thr.value) - T) > 1e-9) thr.value = T;
    $('thrVal').textContent = fmtPctSigned(T);
    $('thrLegend').innerHTML =
      '<div class="row"><span class="sw" style="background:#3182F6"></span>' + L('기준선 ' + fmtPctSigned(T) + ' 이하 → 원화로 새로 살 때 신용카드보다 유리', 'At or below ' + fmtPctSigned(T) + ' → fresh-KRW buying beats a credit card') + '</div>' +
      '<div class="row"><span class="sw" style="background:#03B26C"></span>' + L('0% 이하 → 역프 구간 (국내가 더 싸요)', 'At or below 0% → negative gap (cheaper in Korea)') + '</div>' +
      '<div class="row"><span class="sw" style="background:#F04452"></span>' + L('기준선 초과 → 신용카드가 유리', 'Above ' + fmtPctSigned(T) + ' → credit card wins') + '</div>';

    $('pegCards').innerHTML = pegCard('usdc', kc) + pegCard('usdt', ku);
    renderTarget();
    renderChart();
    renderTimingMethod();
  }

  function renderTimingMethod() {
    var kc = kimchiInfo('usdc');
    var R0 = data.fx.krwPerUsd;
    var pStar = computeThresholdForCard(computeCardVar());
    var usdGap = kc.u - kc.fairGlobalKrw;
    $('timingMethod').innerHTML =
      '<p><b>' + L('국내 가격 차이(김프)', 'Domestic price gap (kimchi premium)') + '</b> = <code>' + L('Upbit KRW ÷ (토큰 USD 가격 × USD/KRW) − 1', 'Upbit KRW ÷ (token USD price × USD/KRW) − 1') + '</code></p>' +
      '<p>' + L('예: USDC ' + fmtUsdCents(kc.p) + ' × USD/KRW ' + fmtNum(R0, 2) + ' = ' + fmtNum(kc.fairGlobalKrw, 1) + '원인데, 국내 Upbit 시세는 ' + fmtKrwShort(kc.u) + ' → ' + fmtPctSigned(kc.kimchi * 100) + ' (' + fmtKrw(usdGap) + ' 차이). 역프면 음수가 돼요. 김프가 +면 업비트에서 파는 쪽이 해외 시세보다 비싸게 팔려요.',
        'Example: USDC ' + fmtUsdCents(kc.p) + ' × USD/KRW ' + fmtNum(R0, 2) + ' = ' + fmtNum(kc.fairGlobalKrw, 1) + ' KRW, while Upbit trades at ' + fmtKrwShort(kc.u) + ' → ' + fmtPctSigned(kc.kimchi * 100) + ' (' + fmtKrw(usdGap) + ' difference). A negative gap means the Korean price is cheaper. A positive gap means selling on Upbit clears more than the global reference.') + '</p>' +
      '<p><b>' + L('기준선(임계값)', 'Threshold') + '</b> = <code>' + L('((1 + 신용카드 변동수수료 − 오프램프) ÷ (1 + 거래수수료) − 1) × 100', '((1 + credit-card variable fee − off-ramp) ÷ (1 + trading fee) − 1) × 100') + '</code> → ' + fmtPctSigned(pStar) + '</p>' +
      '<p>' + L('신용카드 변동수수료 = 전신환 스프레드 ' + fmtPct(state.fx) + ' + 국제브랜드 ' + fmtPct(state.brand) + ' + 해외서비스 ' + fmtPct(state.svc) + ' (합산 약 ' + fmtNum(computeCardVar() * 100, 2) + '%). 오프램프 ' + fmtPct(state.off) + ' · 거래수수료 ' + fmtPct(bench.assumptions.stable.tradeFeePct) + '. 이 기준선은 ‘원화로 새로 사서 쓰는’ 경우의 손익분기예요 — 이미 보유한 코인의 수단별 순위는 ‘결제·환전 비교’ 탭에서 통화를 바꿔 확인하세요.',
        'Credit-card variable fee = TT spread ' + fmtPct(state.fx) + ' + brand ' + fmtPct(state.brand) + ' + overseas service ' + fmtPct(state.svc) + ' (about ' + fmtNum(computeCardVar() * 100, 2) + '%). Off-ramp ' + fmtPct(state.off) + ' · trading fee ' + fmtPct(bench.assumptions.stable.tradeFeePct) + '. This threshold is the break-even for buying with fresh KRW — for how your existing coins rank, switch currency in the “Payment vs cash-out” tab.') + '</p>' +
      '<p>' + L('시세·환율은 실시간 공개 API, 기준선은 기본 가정값 기준이에요. 투자·법률 자문이 아니에요.', 'Prices and FX come from live public APIs; the threshold uses default assumptions. Not investment or legal advice.') + '</p>';
  }

  /* ------------------------------------------------------------------
     v4-8. 규제 레이더 (4행: 외환거래법 · 특금법 · GENIUS Act · 디지털자산기본법)
     ------------------------------------------------------------------ */
  function renderRegRadar() {
    var box = $('regRadar');
    if (!box) return;
    var c = bench.compliance;
    var dTr = ddayText(c.travelRuleExpandDate);
    var dGen = ddayText(c.geniusDate);
    function statusCls(iso) { return daysUntil(iso) <= 7 ? 'now' : 'soon'; }
    var rows = [
      { title: L('외국환거래법', 'Foreign Exchange Transactions Act'), tag: L('시행 2026-12-03', 'In force 2026-12-03'), cls: 'now',
        text: L('26개 가상자산이전업자의 국경 간 이전 내역을 한국은행에 보고 → 국세청·관세청·FIU 공유. 해외 카드 사용 연 $10,000 초과·해외예치(연 5만 달러 초과 등)는 국세청·관세청 통보·신고 대상이 될 수 있고, 2027년 CARF 첫 정보교환으로 해외 크립토카드 결제내역이 과세 검증에 쓰일 수 있어요.',
                '26 virtual-asset transfer providers report cross-border transfers to the Bank of Korea → shared with the NTS, Customs and FIU. Overseas card use above $10,000 a year and overseas deposits (e.g. above $50,000) can be notified or reportable, and the first CARF exchange in 2027 can bring crypto-card records into tax checks.') },
      { title: L('특금법 Travel Rule', 'FATF Travel Rule (Korea)'), tag: L('전건 확대 ', 'All transfers ') + c.travelRuleExpandDate + ' (' + dTr + ')', cls: statusCls(c.travelRuleExpandDate),
        text: L('현행 100만 원 이상 → 2027-02-19부터 금액과 관계없이 VASP 간 모든 이전에 송수신인 정보 전달. 해외 거래소·개인지갑은 위험도별 차등(저위험 허용·그 외 동일인만·고위험 금지), 1,000만 원 이상 자체 의심거래 관리.', 'Now ₩1,000,000+ → from 2027-02-19 originator/beneficiary data for every VASP-to-VASP transfer regardless of amount. Overseas exchanges and personal wallets by risk (low allowed, else same-person only, high prohibited); own suspicious-transaction monitoring from ₩10m.') },
      { title: L('미국 GENIUS Act', 'US GENIUS Act'), tag: L('시행 ', 'Effective ') + c.geniusDate + ' (' + dGen + ')', cls: statusCls(c.geniusDate),
        text: L('허가된 발행사만 발행 · 1:1 이상 준비자산 · 월별 구성 공시 · 2영업일 내 상환. 최종규칙 OCC 2026-10-21 · FDIC 2026-12-10 · 재무부 2026-12-23. USDC·USDT 발행사가 요건을 충족하는지는 감독당국 판단.', 'Permitted issuers only · ≥1:1 reserves · monthly disclosure · redemption within 2 business days. Final rules OCC 2026-10-21 · FDIC 2026-12-10 · Treasury 2026-12-23. Regulators decide whether USDC/USDT issuers comply.') },
      { title: L('한국 디지털자산기본법', 'Korea Digital Asset Framework Act'), tag: L('입법 진행 중', 'In legislature'), cls: 'pending',
        text: L('정부안 2026-11-26 대표발의 · 국회 정무위 계류 — 원화 스테이블코인 발행(은행 과반 컨소시엄)·ICO가 쟁점, 공포 후 1년 유예 → 빠르면 2028년. 지급결제(유통) 규율은 법안에 미포함 → 전자금융거래법 개정으로 논의 중.', 'Government bill introduced 2026-11-26 · pending in committee — KRW stablecoin issuance (bank-majority consortium) and ICOs at issue; one-year grace after promulgation → 2028 at the earliest. Payment/transfer rules are not in the bill and are discussed under the Electronic Financial Transactions Act.') }
    ];
    box.innerHTML = rows.map(function (r) {
      return '<div class="radar-row"><div class="radar-top"><strong>' + r.title + '</strong><span class="radar-dday ' + r.cls + '">' + r.tag + '</span></div>' +
        '<p class="radar-concl">' + r.text + '</p></div>';
    }).join('');
  }
  function renderSafetyBanner() {
    var n = state.checks.filter(Boolean).length, total = 5;
    var ready = n === total;
    var prog = $('safetyBannerProg');
    if (prog) prog.textContent = n + ' / ' + total;
    var banner = $('safetyBanner');
    if (banner) banner.classList.toggle('ready', ready);
    var note = $('safetyBannerNote');
    if (note) note.textContent = ready
      ? L('점검 완료! 이제 한국 발급 확인 카드 3종과 조건부 3종을 확인해 보세요.', 'Check complete! Now review the 3 verified and 3 conditional cards.')
      : L('체크리스트 ' + n + '/5 확인 — 5가지를 모두 확인하면 카드 발급 전 점검이 끝나요.', 'Checklist ' + n + '/5 — check all five to finish the pre-card safety check.');
  }

  /* ------------------------------------------------------------------
     v4-9. 카드 탭 — 15종 · 6단계 상태 배지
     ------------------------------------------------------------------ */
  var CARD_STATUS = {
    verified: { ko: '확인 가능', en: 'Verified' },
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
    if (c.winCondition) {
      h += '<section class="sheet-block sheet-win"><div class="sheet-label">' + L('이 카드가 이기는 조건', 'When this card wins') + '</div><p class="sheet-benefit-text">' + badgePair(c.winCondition) + '</p></section>';
    }
    h += '<section class="sheet-block sheet-benefit-box" id="sheetBenefits">' +
      '<div class="sheet-label">' + L('핵심 혜택 요약', 'Key rewards at a glance') + '</div>' +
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
      '<h3 class="sheet-how-title">' + L('국내에서 이렇게 써요', 'How to use it in Korea') + '</h3>' +
      pairList(c.domesticHow) +
    '</section>';
    h += '<section class="sheet-block sheet-how os" id="sheetOverseas">' +
      '<h3 class="sheet-how-title">✈️ ' + L('해외에서 이렇게 써요', 'How to use it abroad') + '</h3>' +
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
      '<li>' + L('<b>미신고 해외 VASP 주의</b> — 이 카드들은 모두 해외에서 발급·운영되며, 국내 특금법상 신고된 가상자산사업자(VASP)인지 이 화면에서 확인되지 않아요. 코인으로 충전하면 국내 신고 거래소를 거치지 않는 경우가 많아 실명계좌 보호·분쟁 구제에서 취약할 수 있어요.', '<b>Unregistered overseas VASP</b> — these cards are issued and operated abroad and are not confirmed as VASPs registered under Korea’s FATF Act. Crypto top-ups often bypass Korean licensed exchanges, so real-name account protection and dispute remedies may not apply.') + '</li>' +
      '<li>' + L('<b>외국환거래법</b> — 2026-12-03 시행으로 26개 가상자산이전업자의 국경 간 이전 내역이 한국은행에 보고돼요. 해외 카드 사용 연 $10,000 초과·해외예치(연 5만 달러 초과 등)는 국세청·관세청 통보·신고 대상이 될 수 있어요.', '<b>Foreign Exchange Transactions Act</b> — since 2026-12-03, 26 virtual-asset transfer providers report cross-border transfers to the Bank of Korea. Overseas card use above $10,000 a year or deposits above $50,000 a year may be notified or reportable.') + '</li>' +
      '<li>' + L('<b>세금</b> — 2027년 CARF 첫 정보교환으로 해외 크립토카드 결제내역이 과세 검증에 쓰일 수 있어요. 이 화면은 법률·세무 자문이 아니에요.', '<b>Tax</b> — with the first CARF exchange in 2027, crypto-card records abroad can be used in tax checks. This page is not legal or tax advice.') + '</li>' +
      '</ul></section>';
    $('cardSheetBody').innerHTML = h;
    $('cardSheetFoot').innerHTML = '<div class="sheet-url-row"><span class="sheet-url-label">' + L('공식 주소', 'Official URL') + '</span>' +
        '<a class="sheet-url-text" id="cardOfficialUrl" href="' + escHtml(c.officialUrl) + '" target="_blank" rel="noopener noreferrer">' + escHtml(c.officialUrl) + '</a></div>' +
      '<a class="btn-primary sheet-cta" id="cardOfficialLink" href="' + escHtml(c.officialUrl) + '" target="_blank" rel="noopener noreferrer">' + L('공식 사이트에서 확인 ↗', 'Check on the official site ↗') + '</a>' +
      '<p class="sheet-cta-note">' + L('외부 공식 페이지로 이동합니다. 스테이블패스는 발급·중개·대행하지 않으며 레퍼럴 수수료를 받지 않아요.', 'Opens an external official page. StablePass does not issue, broker or earn referral fees.') + '</p>';
  }


  /* ------------------------------------------------------------------
     14. Footer: data sources status, links
     ------------------------------------------------------------------ */
  var SOURCES = [
    ['업비트 수수료 안내 요약 (KRW 마켓 0.05%, 입출금)', 'Upbit fee summary (KRW market 0.05%, deposits/withdrawals)', 'https://echeveau.net/upbit-fees/'],
    ['시그비트 — 김치 프리미엄·테더 프리미엄 (2026-12-26 14:26 기준)', 'SigBTC — kimchi & tether premium (2026-12-26 14:26)', 'https://sigbtc.pro/ko/kimchi-premium'],
    ['트래블카드 4종 수수료 비교 (2026-11~12 공개 안내 정리)', 'Four travel cards compared (public terms, Nov–Dec 2026)', 'https://trip7.tistory.com/15'],
    ['ExchangeRate-API — open.er-api.com/v6/latest/USD', 'ExchangeRate-API — open.er-api.com/v6/latest/USD', 'https://open.er-api.com/v6/latest/USD'],
    ['Frankfurter (ECB) — api.frankfurter.dev/v1/latest', 'Frankfurter (ECB) — api.frankfurter.dev/v1/latest', 'https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW,EUR,JPY,GBP'],
    ['Upbit ticker — KRW-USDT, KRW-USDC', 'Upbit ticker — KRW-USDT, KRW-USDC', 'https://api.upbit.com/v1/ticker?markets=KRW-USDT,KRW-USDC'],
    ['Kraken Ticker — USDCUSD · USDTUSD · ETHUSD · SOLUSD (1차 가격 소스)', 'Kraken Ticker — USDCUSD · USDTUSD · ETHUSD · SOLUSD (primary price source)', 'https://api.kraken.com/0/public/Ticker?pair=USDCUSD,USDTUSD,ETHUSD,SOLUSD'],
    ['CoinPaprika · CoinGecko — 보조 가격 소스', 'CoinPaprika · CoinGecko — secondary price sources', 'https://api.coinpaprika.com/v1/tickers/usdc-usd-coin?quotes=USD'],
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
    ['Card Map — OKX Card 국가·요율 (2026-12-06) · TxSpend 한국 순위 (2026-12-11)', 'Card Map — OKX Card countries & rates (2026-12-06) · TxSpend Korea ranking (2026-12-11)', 'https://cardmap.org/card?id=okx'],
    ['GENIUS Act (Pub. L. 119-27) · OCC/FDIC/Treasury final rules', 'GENIUS Act (Pub. L. 119-27) · OCC/FDIC/Treasury final rules', 'https://www.congress.gov/bill/119th-congress/senate-bill/1582'],
    ['금융위원회 — 특금법 시행령 개정 보도자료 (2026-08-11) · FIU 실태조사 (2026-10-01)', 'FSC — FATF decree amendment release (2026-08-11) · FIU survey (2026-10-01)', 'https://www.fsc.go.kr/'],
    ['외국환거래법 시행 (연합뉴스 2026-12-03) · 국세청 CARF·해외 크립토카드 (헤럴드경제 2026-11-28)', 'FX Transactions Act in force (Yonhap 2026-12-03) · NTS CARF & crypto cards (Herald 2026-11-28)', 'https://www.yna.co.kr/'],
    ['OFAC Recent Actions — digital currency designations (2022-04-05 · 2025-08-14)', 'OFAC Recent Actions — digital currency designations (2022-04-05 · 2025-08-14)', 'https://ofac.treasury.gov/recent-actions'],
    ['국가법령정보센터 — 특금법 시행령 · 가상자산이용자보호법', 'Korean Law Information Center — FATF rule decree & Virtual Asset User Protection Act', 'https://www.law.go.kr/'],
    ['국회 의안정보 — 디지털자산기본법 정부안 (2026-11-26)', 'National Assembly bill tracker — Digital Asset Framework Act (2026-11-26)', 'https://likms.assembly.go.kr/']
  ];
  function renderSources() {
    $('sourceLinks').innerHTML = SOURCES.map(function (s) {
      var label = state.lang === 'en' ? s[1] : s[0];
      return '<li><a href="' + s[2] + '" target="_blank" rel="noopener noreferrer">' + label + '</a></li>';
    }).join('');
  }

  function fxSrcLabel(fx) {
    var s = fx && fx.source;
    if (s === 'open.er-api.com') return L('ExchangeRate-API (일간 갱신)', 'ExchangeRate-API (daily)');
    if (s === 'api.frankfurter.dev') return L('ECB 기준환율 (프랑크푸르트, 일간)', 'ECB reference rate via Frankfurter (daily)');
    if (s === 'currency-api (jsDelivr)') return L('currency-api (fawazahmed0, 일간)', 'currency-api via jsDelivr (daily)');
    if (s === 'benchmarks.json') return L('기준치 스냅샷', 'Fallback snapshot');
    return s || '';
  }

  function renderFooterStatus() {
    var fx = data.fx, pr = data.prices, up = data.upbit;
    var ku = kimchiInfo('usdt'), kc = kimchiInfo('usdc');
    function row(id, title, status, meta) {
      return '<div class="src-row"><div class="src-top"><strong>' + title + '</strong><span id="' + id + '" class="badge ' + (status === 'live' ? 'live' : status === 'cache' ? 'cache' : 'fallback') + '">' + (status === 'live' ? L('실시간', 'Live') : status === 'cache' ? L('캐시', 'Cache') : L('기준치', 'Fallback')) + '</span></div><div class="src-meta">' + meta + '</div></div>';
    }
    var html = '';
    html += row('srcFxBadge', L('환율 (USD/KRW)', 'FX rate (USD/KRW)'), fx.status,
      fxSrcLabel(fx) + ' · 1 USD = ' + fmtRateKrw(fx.krwPerUsd) + ' · ' + (fx.fetchedAt ? L('수신 ', 'received ') + fmtClock(fx.fetchedAt) : L('기준 ', 'as of ') + fmtKst(fx.asOf) + ' KST'));
    html += row('srcPriceBadge', L('코인 시세 · 1달러 고정', 'Coin prices · peg'), pr.status,
      pr.source + ' · USDC ' + fmtUsdCents(pr.usdcUsd) + ' (' + fmtPctSigned((pr.usdcUsd - 1) * 100) + ') · USDT ' + fmtUsdCents(pr.usdtUsd) + ' (' + fmtPctSigned((pr.usdtUsd - 1) * 100) + ') · ETH ' + fmtUsdCents(pr.ethUsd) + ' · SOL ' + fmtUsdCents(pr.solUsd) + (pr.fetchedAt ? ' · ' + fmtClock(pr.fetchedAt) : ''));
    html += row('srcUpbitBadge', L('국내 시세 (Upbit)', 'Korean price (Upbit)'), up.status,
      'KRW-USDT ' + fmtInt(up.usdtKrw) + L('원', '') + ' (' + fmtPctSigned(ku.kimchi * 100) + ') · KRW-USDC ' + fmtInt(up.usdcKrw) + L('원', '') + ' (' + fmtPctSigned(kc.kimchi * 100) + ') · ' + fmtClock(up.asOf));
    html += row('srcGasBadge', L('네트워크 수수료 (가스)', 'Network fees (gas)'), overallGasStatus(),
      'Base ' + fmtNum(data.gas.base.gwei, 4) + ' · Arb ' + fmtNum(data.gas.arb.gwei, 4) + ' · ETH ' + fmtNum(data.gas.eth.gwei, 4) + ' gwei · SOL ' + L('우선순위 중위 ', 'priority median ') + fmtInt(data.gas.sol.prioMedian || 0) + ' µl/CU' + (lastUpdated ? ' · ' + fmtClock(lastUpdated) : ''));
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
    $('addrInput').value = state.address || '';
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
    try {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.top = '-1000px';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    } catch (e) { /* noop */ }
  }

  function copySummary() {
    var text = buildSummary();
    var done = function () { saveCheckHistory(); showToast(L('확인 요약을 복사해 점검 이력에 저장했어요', 'Check summary copied and saved to history')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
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

    /* exit controls */
    function setExitCur(cur) {
      cur = cur === 'KRW' ? 'KRW' : 'USD';
      if (state.exitCur === cur) return;
      state.exitCur = cur; scheduleURL(); renderHome(); renderCompare();
    }
    function setExitCb(cb) {
      cb = cb === 'fee' ? 'fee' : 'inc';
      if (state.exitCb === cb) return;
      state.exitCb = cb; scheduleURL(); renderHome(); renderCompare();
    }
    function setCoinSel(coin) {
      coin = coin === 'usdt' ? 'usdt' : 'usdc';
      if (state.coinSel === coin) return;
      state.coinSel = coin; scheduleURL(); renderHome(); renderCompare();
    }
    function setAmount(a) {
      if (!isFinite(a) || a < 0) return;
      state.amount = Math.min(a, 1e9);
      var inp = $('amountInput');
      if (inp && document.activeElement !== inp) inp.value = fmtInput(state.amount, 2);
      scheduleURL(); renderHome(); renderCompare();
    }

    /* delegated: toggles · presets · cross-tab funnel links · card open · alert */
    $('main').addEventListener('click', function (ev) {
      var t = ev.target.closest('[data-exit-cur]');
      if (t) { setExitCur(t.getAttribute('data-exit-cur')); return; }
      var cb = ev.target.closest('[data-cb]');
      if (cb) { setExitCb(cb.getAttribute('data-cb')); return; }
      var coin = ev.target.closest('[data-coin]');
      if (coin && !coin.closest('#checkFormCard')) { setCoinSel(coin.getAttribute('data-coin')); return; }
      var preset = ev.target.closest('.chip.preset[data-usd]');
      if (preset) { setAmount(parseFloat(preset.getAttribute('data-usd'))); return; }
      var op = ev.target.closest('[data-open-card]');
      if (op) { openCardSheet(op.getAttribute('data-open-card'), op); return; }
      var ab = ev.target.closest('#alertOpenBtn');
      if (ab) { openAlertSheet(); return; }
      var ac = ev.target.closest('#alertClearBtn');
      if (ac) { clearAlertPrefs(); return; }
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

    /* exit detail rows · expand */
    $('exitList').addEventListener('click', function (ev) {
      var head = ev.target.closest('.rail-head');
      if (!head) return;
      var row = head.closest('.rail');
      var open = row.classList.toggle('open');
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    /* check history clear */
    $('historyClearBtn').addEventListener('click', function () {
      try { localStorage.removeItem(LS_PREFIX + CHECK_HIST_KEY); } catch (e) { /* ignore */ }
      renderCheckHistory();
      showToast(L('점검 이력을 지웠어요', 'Check history cleared'));
    });

    /* target alert */
    $('targetRange').addEventListener('input', function () {
      state.kimchiTarget = Math.round(parseFloat(this.value) * 10) / 10;
      prefSet('target', state.kimchiTarget);
      renderTarget();
    });
    $('targetRange').addEventListener('change', function () {
      var pill = $('targetSaved'); if (pill) pill.classList.remove('flash');
      showToast(L('목표를 저장했어요', 'Target saved'));
    });
    function stepTarget(delta) {
      state.kimchiTarget = Math.min(3, Math.max(-1, Math.round((state.kimchiTarget + delta) * 10) / 10));
      prefSet('target', state.kimchiTarget);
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
      if (b.hasAttribute('data-from')) state.from = b.getAttribute('data-from');
      else if (b.hasAttribute('data-to')) state.to = b.getAttribute('data-to');
      else if (b.hasAttribute('data-coin')) state.coin = b.getAttribute('data-coin');
      else if (b.hasAttribute('data-network')) state.network = b.getAttribute('data-network');
      renderCheckOptions();
      renderCheckVerdict();
      renderAddrResult();
    });
    $('checkAmtInput').addEventListener('input', function () {
      var v = formatLiveInput(this, state.checkCur === 'KRW' ? 0 : 2);
      if (isFinite(v) && v >= 0) {
        state.checkAmt = Math.min(v, 1e12);
        state.checkMemo[state.checkCur] = state.checkAmt;
        state.checkMemo[state.checkCur === 'KRW' ? 'USD' : 'KRW'] = null;
        renderCheckAmountUI(); renderCheckVerdict();
      }
      else { renderCheckVerdict(); }
    });
    $('checkAmtInput').addEventListener('change', function () {
      var v = parseNumStr(this.value);
      if (!isFinite(v) || v < 0) { this.value = fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2); return; }
      v = Math.min(v, 1e12);
      var changed = Math.abs(v - state.checkAmt) > 1e-9;
      state.checkAmt = v;
      state.checkMemo[state.checkCur] = v;
      state.checkMemo[state.checkCur === 'KRW' ? 'USD' : 'KRW'] = null;
      this.value = fmtInput(state.checkAmt, state.checkCur === 'KRW' ? 0 : 2);
      if (changed) { renderCheckAmountUI(); renderCheckVerdict(); }
    });
    $('checkCurSeg').addEventListener('click', function (ev) {
      var b = ev.target.closest('.seg-btn');
      if (!b) return;
      var cur = b.getAttribute('data-cur');
      if (cur === state.checkCur) return;
      state.checkMemo[state.checkCur] = state.checkAmt;
      var target = state.checkMemo[cur];
      if (target == null) {
        var R0 = data.fx.krwPerUsd;
        target = cur === 'USD' ? Math.round(state.checkAmt / R0 * 100) / 100 : Math.round(state.checkAmt * R0);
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
      if (state.checkCur === 'KRW') {
        state.checkAmt = krw; state.checkMemo.KRW = krw; state.checkMemo.USD = null;
      } else {
        state.checkAmt = Math.round(krw / R0 * 100) / 100; state.checkMemo.USD = state.checkAmt; state.checkMemo.KRW = krw;
      }
      renderCheckAmountUI();
      renderCheckVerdict();
    });
    $('verdictWrap').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-chk]');
      if (!b) return;
      var i = +b.getAttribute('data-chk');
      state.checks[i] = !state.checks[i];
      renderCheckVerdict();
    });
    $('addrInput').addEventListener('input', function () {
      state.address = this.value;
      renderAddrResult();
    });
    $('copySummaryBtn').addEventListener('click', copySummary);

    /* compare · amount input */
    $('amountInput').addEventListener('input', function () {
      var v = formatLiveInput(this, 2);
      if (isFinite(v) && v >= 0) { state.amount = Math.min(v, 1e9); scheduleURL(); renderHome(); renderCompare(); }
      else { renderCompare(); }
    });
    $('amountInput').addEventListener('change', function () {
      var v = parseNumStr(this.value);
      if (!isFinite(v) || v < 0) { this.value = fmtInput(state.amount, 2); return; }
      v = Math.min(v, 1e9);
      var changed = Math.abs(v - state.amount) > 1e-9;
      state.amount = v;
      this.value = fmtInput(state.amount, 2);
      if (changed) { scheduleURL(); renderHome(); renderCompare(); }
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
      openCardSheet(b.getAttribute('data-card'), b.closest('.cc-card') || b);
    });
    $('cardSheetClose').addEventListener('click', closeCardSheet);
    $('cardSheetBackdrop').addEventListener('click', closeCardSheet);

    /* opt-in alert sheet */
    $('alertSheetClose').addEventListener('click', closeAlertSheet);
    $('alertSheetBackdrop').addEventListener('click', closeAlertSheet);
    $('alertSheetBody').addEventListener('click', function (ev) {
      var ch = ev.target.closest('[data-alert-ch]');
      if (ch) { alertDraft.channel = ch.getAttribute('data-alert-ch'); renderAlertSheet(); return; }
      var tp = ev.target.closest('[data-alert-topic]');
      if (tp) {
        var id = tp.getAttribute('data-alert-topic');
        var i = alertDraft.topics.indexOf(id);
        if (i === -1) alertDraft.topics.push(id); else alertDraft.topics.splice(i, 1);
        renderAlertSheet();
        return;
      }
    });
    $('alertSheetBody').addEventListener('input', function (ev) {
      if (ev.target && ev.target.id === 'alertEmailInput') alertDraft.email = ev.target.value;
    });
    $('alertSheetFoot').addEventListener('click', function (ev) {
      if (ev.target.closest('#alertSaveBtn')) saveAlertPrefs();
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && state.cardOpen) closeCardSheet();
      if (ev.key === 'Escape' && learnState.open) closeLearnSheet();
      if (ev.key === 'Escape') closeAlertSheet();
    });

    window.addEventListener('popstate', function () {
      closeCardSheet(); closeAlertSheet();
      readURL(); syncAllInputs(); applyStaticLang(); renderSources(); renderOfacList(); renderAll(); switchTab(state.tab, false); setCompareSeg(state.cseg, false);
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && Date.now() - lastUpdated > 60000) refreshAll();
    });
    window.addEventListener('online', function () { refreshAll(); });
  }

  function setLang(lang) {
    if (state.lang === lang) return;
    state.lang = lang;
    applyStaticLang();
    renderSources();
    renderOfacList();
    renderAll();
    scheduleURL();
  }

  /* ------------------------------------------------------------------
     17. Refresh loop & boot
     ------------------------------------------------------------------ */
  function refreshAll() {
    if (loading) return Promise.resolve();
    loading = true;
    var b = $('refreshBtn');
    if (b) b.disabled = true;
    return Promise.all([loadFx(), loadPrices(), loadUpbit(), loadGas(), loadHistory()]).then(function () {
      lastUpdated = Date.now();
      loading = false;
      if (b) b.disabled = false;
      renderAll();
    }).catch(function () {
      lastUpdated = Date.now();
      loading = false;
      if (b) b.disabled = false;
      renderAll();
    });
  }

  function loadHistory() {
    return fetchJSON('data/history.json', { cache: 'no-store' }, 6000).then(function (j) {
      if (!j || !Array.isArray(j.points)) throw new Error('bad history');
      historyData = j; historyError = false; historyLoaded = true;
    }).catch(function () {
      historyError = true; historyLoaded = true;
    });
  }

  function loadBench() {
    return fetchJSON('data/benchmarks.json', { cache: 'no-cache' }, 6000).then(function (j) {
      if (!j || !j.meta || !j.assumptions || !j.fx) throw new Error('bad bench');
      return j;
    }).catch(function () {
      if (EMBEDDED_BENCH && EMBEDDED_BENCH.assumptions) return EMBEDDED_BENCH;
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
      renderOfacList();
      bindEvents();
      switchTab(state.tab, false);
      setCompareSeg(state.cseg, false);
      renderAll();                  // first paint with benchmark values (labelled 기준치)
      loadCards().then(function () { renderCards(); if (state.cardOpen) renderCardSheet(); });
      loadHistory().then(function () { renderChart(); });
      refreshAll();                 // then live data
      clearInterval(refreshTimer);
      refreshTimer = setInterval(function () {
        if (document.hidden) return;
        refreshAll();
      }, 90000);
    }).catch(function (err) {
      if (window.console && console.error) console.error('boot failed', err);
      var box = $('homeHero');
      if (box) box.innerHTML = '<div class="card"><p class="hint">기준 데이터(benchmarks.json)를 불러오지 못했어요. 페이지를 새로고침해 주세요.</p></div>';
    });
    registerSW();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* Read-only test hook (no side effects except the explicit helpers) */
  window.__stablecheck = {
    getState: function () { return state ? JSON.parse(JSON.stringify(state)) : null; },
    compute: function () { return (bench && state) ? computeExits(state.amount, state.exitCur, state.exitCb, state.coinSel) : null; },
    computeExits: function (usd, cur, cb, token) { return (bench && state) ? computeExits(usd, cur, cb, token) : null; },
    getData: function () { return data; },
    getHistory: function () { return historyData; },
    travelRule: function (amountKrw, from, to, isoDate) { return bench ? travelRuleVerdict(amountKrw, from, to, isoDate) : null; },
    checkAddress: function (addr, network) { return checkAddress(addr, network); },
    defaultThreshold: function () { return DEFAULT_THRESHOLD; },
    getCards: function () { return JSON.parse(JSON.stringify(cardsList())); },
    openCard: function (id) { openCardSheet(id, null); },
    closeCard: closeCardSheet,
    openAlert: openAlertSheet,
    closeAlert: closeAlertSheet,
    getAlertPrefs: getAlertPrefs,
    switchTab: function (t) { switchTab(t, true); },
    setCompareSeg: function (s) { setCompareSeg(s); },
    setExit: function (cur, cb, coin) { if (cur) state.exitCur = cur; if (cb) state.exitCb = cb; if (coin) state.coinSel = coin; renderHome(); renderCompare(); },
    setAmount: function (a) { state.amount = a; syncAllInputs(); renderHome(); renderCompare(); },
    getCheckHistory: getCheckHistory,
    getLearn: function () { return { done: learnDoneIds(), streak: learnStreakValue(), wrong: learnWrongList(), today: learnTodayLesson() ? learnTodayLesson().id : null, lessons: learnAllLessons().length, pairs: LEARN_PAIRS.length }; },
    openLearn: function (id) { openLearnSheet(id || null); },
    closeLearn: closeLearnSheet
  };
})();
