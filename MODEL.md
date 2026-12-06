# The Token Launch Radar model (rev7)

The board ranks protocols that record no token by what their token would be
worth if one launched against the record the snapshot shows. This document
states the whole model; `lib/model.ts` implements exactly this, and the
dashboard's Model tab shows the derived inputs for the snapshot it runs on.
All fitted numbers below are computed from the snapshot at run time — they
are quoted here for the snapshot this entry was built on (DefiLlama fetch
2026-11-14), and they move if the snapshot moves.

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

## The value — a fitted curve, not a multiple

```
implied value = fitted launch value × token odds
fitted launch value = exp(6.965 + 0.522 × ln(TVL))
```

The curve is an OLS regression of log market cap on log TVL over the 128
protocols whose token trades and whose market cap is recorded. A flat
multiple is the special case slope = 1; the fit says the slope is 0.522,
so a token fetches much less per TVL dollar at $2B than at $50M:

| TVL | Fitted multiple (cap / TVL) | Fitted launch value |
|---|---|---|
| $50M | ×0.221 | $11.1M |
| $100M | ×0.160 | $16.0M |
| $500M | ×0.074 | $37.0M |
| $1B | ×0.053 | $53.1M |
| $2.75B | ×0.033 | $90.1M |

Rev2 priced with a flat median multiple (×0.214, shrunk by category) and
valued the biggest protocols about 24× above what the fitted curve says
their peers actually fetch — Steakhouse Financial: rev2 $1.64B, rev3
if-launches $90.1M. The total implied value of the board falls from
$8.48B (rev2) to $1.01B (rev3) for the same 198 rows. Rev7's
recalibrated token odds (next section) re-price the same 198 rows at
$0.93B in total. No protocol's name
appears anywhere in the model. Rename every protocol in the snapshot and
the ranking is unchanged; replace the snapshot and the fit, the board and
the farm plans all move with it. Rows sort by implied value, then TVL,
then slug, so two runs write identical bytes.

## Token odds — the peers' own record, as a curve

A candidate's odds are a logistic fit on log(1 + tokenless age in days)
over every protocol with a known listing date (645 here):

```
logit P(token) = −4.003 + 0.639 × ln(1 + age in days)
```

**Rev7 — the curve, recalibrated.** On its own the smooth curve
mis-states both tails: it understates the oldest cohorts (peers tracked
3–4 years record a token 79% of the time, while the curve says about 62%
at 3 years) and overstates the middle. So the shipped odds pass the
curve through a five-bin recalibration fitted on the same 645 peers: the
curve's predictions are sorted into five equal-count bins, and each
bin's odds are replaced by the token rate its peers actually recorded,
shrunk toward the bin's mean prediction with weight 20 and forced
non-decreasing. On this snapshot the map is:

```
curve prediction   ≤0.404   ≤0.505   ≤0.568   ≤0.632    >0.632
recalibrated odds   0.292    0.364    0.462    0.651     0.767
```

| Tokenless age | Curve alone | Odds a token is recorded (shipped) |
|---|---|---|
| 45 days | 17.4% | 29.2% |
| 180 days | 33.6% | 29.2% |
| 1 year | 44.2% | 36.4% |
| 2 years | 55.2% | 46.2% |
| 3 years | 61.5% | 65.1% |
| 5 years | 68.7% | 76.7% |

The recalibration is not assumed better — it ships only because it
beats the raw curve on both held-out tests by more than the keep-rule's
0.005 Brier (5-fold 0.218 vs 0.230; walk-forward 0.233 vs 0.277; the
audit table below prints both rows, and a self-check refuses the build
if the model and the audit ever disagree). A quadratic in log-age and a
two-year hinge were tried against the same rule: both win the folds
(0.218 / 0.220) and fail walk-forward (0.316 / 0.328) — tested, not
kept. The step shape is the honest shape of the evidence: within a
fifth of the curve, the snapshot cannot tell peers apart.

The fit reads all dated peers, young and old, so a 45-day-old candidate's
odds are an interpolation across the fitted range, never an extrapolation
past it. A protocol with no listing date recorded is read at 180 days.
This is a base rate from the snapshot's own record, not a prediction that
a given protocol will issue a token.

## Held-out validation — every term fitted and tested twice

Two tests, both honest. Leave-one-out: each of the 128 tokened peers is
predicted by a fit on the other 127. Walk-forward: peers listed earlier
price the peers listed later (split at the median listing date, 2024-02-18;
47 train, 48 test). Error is the median absolute log error, shown as a
typical miss factor — ×3.40 means the typical prediction is off by 3.4×
either way. A candidate term is KEPT only when adding it to the size-curve
base lowers the miss on BOTH tests by more than 0.05 log units (the noise
floor). Nothing else cleared that bar:

| Term, added in order | Leave-one-out | Walk-forward | Kept? |
|---|---|---|---|
| flat median multiple (baseline) | ×5.07 | ×5.29 | baseline |
| size curve, ln TVL | ×3.40 | ×3.01 | **kept** |
| + category effect, ridge 32 | ×3.56 | ×2.90 | tested, not kept |
| + curve bend, (ln TVL)² | ×3.38 | ×2.61 | tested, not kept |
| + 7-day TVL growth | ×3.76 | ×2.74 | tested, not kept |
| + tokenless age, ln(1+age) | ×3.62 | ×2.96 | tested, not kept |
| + chain count, ln(chains) | ×3.80 | ×2.93 | control — must not help |

Read plainly: the model ranks, it does not price. 7-day growth and
tokenless age fail to price a token, so the value model leaves them out;
both help tell which peers record a token, so they enter through the odds
instead. Chain count is a control: how many chains a protocol runs on must
not move its value, and it does not — it hurts both tests.

The odds model is audited the same way (5-fold cross-validation by slug
hash, plus walk-forward; Brier score, lower is better):

| Term, added in order | 5-fold | Walk-forward | Called right |
|---|---|---|---|
| base rate of peers | 0.251 | 0.321 | 46% |
| logit on log(1+age) | 0.230 | 0.277 | 63% |
| logit, recalibrated in five bins | **0.218** | **0.233** | 67% |
| logit + 7-day growth | 0.230 | 0.278 | 63% |
| logit + category | 0.213 | 0.284 | 67% |
| category base rate (2+ yrs) | 0.266 | 0.321 | 54% |

The logit beats the base rate on both tests, and the recalibration beats
the logit on both — so the shipped odds are the recalibrated ones, and
the raw curve stays on the table as tested, not kept. Adding growth ties
the raw curve in the folds and loses walk-forward by a hair; adding
category wins the folds but loses walk-forward — neither addition beats
the shipped odds on both tests, so neither is kept.

## Ranges — and whether they are honest

Each row carries a range from the leave-one-out residuals of the value
model (log residuals: P10 −2.18, P25 −1.43, P50 −0.06, P75 +1.22,
P90 +3.02), so the printed P25–P75 band is the implied value ×0.24 to
×3.38 and P10–P90 is ×0.11 to ×20.4. The honesty of those bands is
measured walk-forward: bands fitted on the earlier-listed half's residuals
are asked how often the later-listed half's real caps land inside them.
Measured on 48 later-listed caps: **52.1% inside P25–P75 (stated 50%)**
and **66.7% inside P10–P90 (stated 80%)**. The wide band under-covers
later listings — the range is honest about that miss.

**Rev7 — tuning the levels was tried, and failed its test.** The 95
dated tokened peers were split by listing date into three slices (fit
the earliest 38, calibrate on the next 28, test on the latest 29).
Levels chosen on the middle slice to hit the stated coverage —
[0.370, 0.715] for the narrow band, [0.080, 0.870] for the wide one —
were then measured once on the latest slice, which neither the fit nor
the tuning ever saw: the tuned levels covered **20.7% / 69.0%**, the raw
quantile levels **44.8% / 72.4%** on the same slice. Tuning overfits the
middle years and loses on both bands, so the bands keep their raw
levels; the attempt is printed here and on the dashboard, and a
self-check asserts the shipped choice still follows this evidence.

Bootstrap (200 refits of the value model on resampled peers, seeded so two
runs are byte-identical): intercept ±1.61, slope ±0.09. Each row carries
the rank range it held across refits — rank 1 held 1–1, and the top rows
barely move, while the middle of the board swings several places.

## The size curve, plotted on every detail view

The curve is not only stated as a formula — every protocol's detail view
plots it. Each of the 128 tokened peers is one grey dot at its real TVL
and real market cap, on log scales; the amber line is the fitted curve
`ln(mcap) = 6.965 + 0.522 × ln(TVL)`; the dashed lines are its P25–P75
band (×0.24–×3.38). The protocol itself is a star at its fitted launch
value, and its 8 nearest priced peers — the same eight the table below
the plot lists — are ringed in amber, so the reader can see at a glance
whether the star sits among peers that fetched near the curve or far from
it. The plot is drawn in the browser from the same data the board is
built from; it adds no new numbers, it shows the ones already there.

## The giants, set aside and priced

The board never ranks a protocol whose token already trades — but the
radar names what it sets aside, and prices it. The ten biggest
already-tokened protocols by TVL that carry a recorded market cap are
listed on the Already trading tab, and the five biggest ride on the board
itself:

| Protocol | TVL | Market cap |
|---|---|---|
| OKX | $26.32B | $1.97B |
| Lido | $18.72B | $251.04M |
| SSV Network | $10.19B | $29.46M |
| Gate | $5.46B | $919.67M |
| EigenCloud | $4.90B | $155.97M |
| MEXC | $3.85B | $129.12M |
| Babylon Protocol | $2.79B | $48.75M |
| Polygon Bridge | $2.56B | $901.67M |
| Falcon Finance | $1.56B | $318.15M |
| Portal | $1.29B | $66.59M |

Together the ten hold **$4.79B** of market cap — value already captured,
not value waiting to launch. Sixteen of the 416 trading protocols record
a token with a zero or negative cap on file; a price of $0 is not a price,
so they cannot be giants here, and the giants are drawn only from the 128
peers with a real recorded cap. Most of the ten are the very derivative
products the board excludes (CEX, Liquid Staking, Canonical Bridge) —
their tokens already trade, so there is nothing left to launch.

## The farm plans

Each row carries ten steps, generated from the protocol's category
family (lending, dex, yield, derivatives, RWA, other), its first chain and
its size tier — never from its name. Every step states its own network-fee
cost and its minutes; the plan totals both and ends in a verdict that
prices the reader's time. The verdict is arithmetic for a scenario the
reader controls (default: $10,000 deposit, 7.0% drop share, 12 weeks):

```
modelled drop = implied value × drop share × deposit / TVL
net of fees   = modelled drop − network fees (transactions only)
T-bill        = deposit × 4% × horizon / 52 weeks
net per hour  = net of fees / hands-on hours
FARM     when the net beats the T-bill AND pays at least $25 an hour
MARGINAL when the net is positive but clears neither bar
SKIP     when the net is zero or negative
breakeven drop share = fees / (implied × deposit / TVL)
breakeven token odds  = fees / (if-launches × share × deposit / TVL)
exit rule = withdraw if TVL falls below 80% of the snapshot TVL
```

At the default scenario the board holds 24 FARM, 85 MARGINAL and 89 SKIP.
Fees count transactions only; capital is not a cost. The ten steps: set up,
verify the app before touching it, fund, read the risk, the core action,
deepen once, a weekly touch, the exit-rule watch, records, and the claim.
Weekly steps run once a week for the horizon, so fees and minutes scale
with it — the dashboard recomputes every verdict live from the same
arithmetic when the reader moves the deposit, share or horizon sliders,
and the board can be exported as CSV or JSON at the chosen scenario.

## The plan — the verdicts, composed (rev5)

The farm verdicts above are per-row and independent. A farmer's binding
constraint is the time they can give the farms every week, so rev5 adds a
plan layer that composes the rows' own arithmetic into one portfolio —
no new model, no new numbers. Each row's plan already splits its time
into a one-off setup (100 fixed minutes) and a weekly cadence (15 minutes
a week); the reader's budget is hours per week of cadence (default 3).

```
candidates   = rows whose verdict at the scenario is FARM
               (plus MARGINAL rows when the reader allows them)
order        = net per hour at the scenario, then net, then slug
a row joins  = while its weekly cadence fits the remaining budget AND
               its category family stays ≤ 40% of the plan's weekly
               minutes AND its first chain stays ≤ 50%
left out     = every unpicked candidate is listed with the constraint
               that bound it (weekly time full / category cap / chain
               cap / FARM-only setting); SKIP rows are never planned
plan totals  = sums of the picked rows' own figures; the basket's T-bill
               is the per-row benchmark summed over the capital the plan
               deploys (the scenario deposit into each pick)
```

The caps exist because the modelled drops are not independent: a plan
that spends its whole week on one family or one chain is one snapshot
miss away from zero. Setup minutes are totalled, not budgeted — a farmer
staggers setups across the first weeks; the cadence is the commitment
that repeats. At the default scenario and budget the plan holds **12
protocols** (3.0 h/week of cadence, 20 h of one-off setup), deploys
$120,000 of scenario capital, and prices at **$2,350 of expected net
against $1,108 from the same capital in a 4% T-bill** — a blended
$41.96 an hour. The picks are the board's most efficient rows, not its
biggest: at a $10,000 deposit the giants' modelled drops are small
(rank 1's own verdict is SKIP), and the plan inherits that arithmetic
rather than decorating it. Three of the eighteen self-checks recompute
the plan from its rows — its totals must be the sum of its items inside
the stated weekly budget, neither cap may be breached, and the stress
table below must rebuild to its printed totals.

**Rev7 — the plan, stressed.** The default plan is also rebuilt with
its two most fragile assumptions halved in turn (the stress table on
the Plan tab; a fourth screenshot shows it). The modelled drop is
proportional to drop share × token odds, so the first two haircuts land
on the same totals; the third compounds them:

| Scenario | Protocols | Expected net | T-bill, same capital | Net / hour |
|---|---|---|---|---|
| as modelled | 12 | $2,350 | $1,108 | $41.96 |
| drop share halved | 12 | $969 | $1,108 | $17.30 |
| token odds halved | 12 | $969 | $1,108 | $17.30 |
| both halved | 12 | $382 | $1,108 | $6.83 |

Read plainly: halving either assumption already costs the plan its edge
over the T-bill; halving both leaves it ahead of its fees and behind
the benchmark. The stress table invents nothing — each row is the same
plan builder at adjusted inputs.

## What the model does not claim

An implied value is the model's own claim about a launch that may never
happen, priced off today's record. It is not a prediction, not a price
target, and not advice; the dashboard says so on its face. The held-out
test above is the reason the dashboard says it that plainly — and the
reason the ranges are printed wide.
