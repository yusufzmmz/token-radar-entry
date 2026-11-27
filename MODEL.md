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

## The value

```
implied value = TVL × peer multiple × momentum × maturity
```

- **Peer multiple** — what a token actually fetches per dollar of TVL,
  learned from the snapshot itself. For each protocol whose token trades
  (144 with a recorded market cap), take `mcap_usd / tvl_usd`, group by
  category, and use the median. A category's working multiple shrinks its
  median toward the global median (0.214 here) with 6 phantom peers —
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

## The farm plans

Each row carries five steps, generated from the protocol's category
family (lending, dex, yield, derivatives, RWA, other), its first chain and
its size tier — never from its name. Every plan states what to do, what
capital tier fits the protocol's size ($50–250 under $20M of TVL up to
$500–2,000 above $1B), what the network fees roughly cost on that chain
(mainnet gas, sub-dollar L2 gas, Solana fees), and how long each step
takes, including the weekly cadence and record-keeping a launch snapshot
rewards.

## What the model does not claim

An implied value is the model's own claim about a launch that may never
happen, priced off today's record. It is not a prediction, not a price
target, and not advice; the dashboard says so on its face.
