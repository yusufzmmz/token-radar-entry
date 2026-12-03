# The Token Launch Radar model

The board ranks protocols that record no token by what their token would be
worth if one launched against the record the snapshot shows. This document
states the whole model; `lib/model.ts` implements exactly this, and the
dashboard's Model tab shows the derived inputs for the snapshot it runs on.

## Who is on the board

A protocol is a candidate when both of these hold, read from the snapshot's
own fields:

1. It records no token: `gecko_id` and `symbol` are both null (in this
   snapshot `mcap_usd` is then null too — a protocol that "records no
   token", never proof it has none).
2. It is not a wrapped, staked or bridged product of a token that trades:
   its category is not Bridge, Canonical Bridge, Liquid Staking, Liquid
   Restaking, Restaked BTC or CEX; its name ends in no version marker
   (` V2`, ` v3`, ` 2.0` and the like); its name carries no whole word
   `wrapped`, `staked` or `staking`; and it does not begin with an
   exchange's name (Binance, Coinbase, Bybit, Kraken, Bitget, OKX,
   Bitfinex, Gemini).

The snapshot carries no `parentProtocol` field, so rule 2 is the observable
form of the same line the house's watchlist draws. Every watchlist protocol
passes it, and the board then ranks **every** qualifier — in this snapshot
198 of 758 protocols, 158 of them below the $50,000,000 watchlist floor.
The floor is where the house stopped reading, not where a radar should.

## Who is not on the board — and where they are

The other 560 protocols are accounted for, not missing. The dashboard's
Coverage tab lists all 758 with one row each:

- **416 record a token** (gecko_id or symbol set): they appear on the
  Already trading tab — all 416, with the model's own value beside their
  real market cap where one is recorded (144 of them), so the reader can
  check the model against reality.
- **144 record no token but are derivative products**: 128 excluded by
  category (Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking,
  Restaked BTC, CEX), 11 by a version marker in the name, 5 by a whole
  word wrapped / staked / staking. Each ledger row names its reason.

198 ranked + 416 trading + 144 excluded = 758.

## The value

```
implied value = TVL × peer multiple × momentum × maturity
```

- **Peer multiple** — what a token actually fetches per dollar of TVL,
  learned from the snapshot itself. For each protocol whose token trades
  (128 with a recorded market cap and positive TVL), take
  `mcap_usd / tvl_usd`, group by category, and use the median. A
  category's working multiple shrinks its median toward the global median
  (0.214 here) with 6 phantom peers —
  `(n × category median + 6 × global) / (n + 6)` — so a category with two
  wild peers cannot dominate the board, and the result is held inside
  [0.02, 1.5]. Examples from this snapshot: Dexs peers fetch a median
  0.342 of TVL, Lending 0.132, Liquid Staking 0.034.
- **Momentum** — `1 + (change_7d clamped to ±40%) × 0.9`, so a protocol
  growing 10% in the week is worth 9% more than its static record, and a
  collapsing one is marked down, never below ×0.64 or above ×1.36. An
  unreported change counts as 0.
- **Maturity** — `0.75 + 0.5 × min(age, 1095 days) / 1095`, where age is
  the days from `listed_at` to the snapshot's `as_of`. A protocol that has
  run three years with no token has proved the harder thing; a launch
  against that record is worth more than the same TVL at three weeks.
  With no listing date recorded, 180 days is assumed.

No protocol's name appears anywhere in the model. Rename every protocol in
the snapshot and the ranking is unchanged; replace the snapshot and the
multiples, the board and the farm plans all move with it. Rows sort by
implied value, then TVL, then slug, so two runs write identical bytes.

## Held-out validation — every term fitted and tested twice

The 128 peers with a recorded market cap are split in two by the parity of
their slug's character-code sum (a rule that reads nothing but the slug).
The multiples are fitted on one half and used to predict the other half's
recorded market cap, then the halves swap. Error is the median absolute log
error of predicted ÷ actual, so 1.0 means the typical prediction is off by
a factor of about 2.7×. Results on this snapshot:

| Fold | Full formula | Multiple only | Within 2×, full | Within 2×, multiple only |
|---|---|---|---|---|
| 69 fit → 59 tested | 1.730 | 1.733 | 15% | 15% |
| 59 fit → 69 tested | 1.336 | 1.426 | 23% | 22% |
| **Two-fold mean** | **1.533** | **1.580** | — | — |

Read plainly: the model ranks, it does not price. The full formula beats
the multiple alone on both folds (1.730 vs 1.733 and 1.336 vs 1.426 — by a
hair on the first) and on the two-fold mean (1.533 vs 1.580), but only
about a fifth of predictions land within 2× of the real cap, and the
within-2× rate is essentially tied (15% vs 15% and 23% vs 22%). Candidate
changes were tried and not adopted: momentum weights 0.3–1.2, maturity
spans 0.25–0.75, and shrink weights 6–100 (including a global-only
multiple). The best grid point (momentum 0.5, maturity 0.5) beats the
incumbent on both folds by only 0.03–0.05 log units — inside the folds'
sampling noise, with each fold testing only about 60 protocols and no
point in the region standing out — so the rev1 weights are kept and the
formula is unchanged. The terms stay because the
bounty asks the value to follow TVL, seven-day growth and tokenless tenure,
and because they help on average — not because they predict prices. The
dashboard's Model tab prints this table, including the losing fold.

## Token odds — the peers' own record

Among protocols DefiLlama has tracked for at least two years (302 in this
snapshot), 67.9% record a token (205 of 302). A candidate's odds are its
category's share among those long-listed peers when the category has at
least ten of them, else the global 67.9%. Only three board categories
clear that bar — Lending 88.2% (30 of 34), Dexs 77.5% (31 of 40), RWA
61.5% (8 of 13) — so 145 of the 198 rows carry the global share; the rest
carry their category's. Derivative categories (Liquid Staking, Bridge,
CEX) never appear on the board, so their shares do not apply to any row.
Smaller categories fall back to the global share rather than trust a
handful of peers. This is a base
rate from the snapshot's own record, not a prediction that a given protocol
will issue a token.

## The farm plans

Each row carries five steps, generated from the protocol's category
family (lending, dex, yield, derivatives, RWA, other), its first chain and
its size tier — never from its name. Every step states its own network-fee
cost and its minutes, and the plan ends in a verdict that totals both:

- **Cost**: 10 transactions across the plan (1 to set up, 2 for the core
  action, 7 weekly visits) at the chain's fee per transaction — Ethereum
  $5–25, Solana under $0.05, L2s under $1, other chains $1–3. Capital is
  not a cost: only network fees are.
- **Time**: about 260 minutes spread over 6–8 weeks (20 to set up, 30 for
  the core action, 15 a week for 7 weeks, 5 a week on records, 10 a week
  watching for the launch window).
- **Verdict**: the total fee range, the total minutes, the fees per hour of
  the reader's time, and a plain call — the top 20 ranks are "the strongest
  farm on this board per hour spent", ranks 21–100 "a solid weekly slot if
  you already farm on that chain", the rest "only worth it if you already
  use that chain".

## What the model does not claim

An implied value is the model's own claim about a launch that may never
happen, priced off today's record. It is not a prediction, not a price
target, and not advice; the dashboard says so on its face. The held-out
test above is the reason the dashboard says it that plainly.
