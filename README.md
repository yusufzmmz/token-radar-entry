# yusufzmmz/token-radar-entry

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar. It reads the sealed DefiLlama snapshot, finds every protocol that records no token and is not a wrapped, staked or bridged product of one that trades, and ranks them by an implied launch value: a fitted log-log curve of market cap on TVL over the 128 tokened peers — `ln(mcap) = 6.965 + 0.522 ln(TVL)` — multiplied by token odds from a logit on tokenless age over 645 dated peers. Every term is fitted and tested held-out twice (leave-one-out and walk-forward): the curve misses by ×3.40 / ×3.01 against ×5.07 / ×5.29 for a flat median multiple, and the terms that fail both tests stay on the table with their misses printed, not in the model. Every one of the snapshot's 758 protocols is accounted for: 198 ranked pre-token, 416 already trading, 144 excluded as derivative products with the reason named. Every detail view plots its protocol on the fitted size curve beside its held-out peers (128 dots, the curve, its P25–P75 band, the 8 nearest priced peers ringed, the protocol starred), and the 10 biggest protocols that already record a token are named and priced — $4.79B of market cap set aside, never ranked, because their tokens already trade. It writes board.json (198 rows, the whole watchlist covered) and a static, no-network dashboard with a sortable, filterable board (tier tabs, deposit/share/horizon sliders that re-price every verdict live, CSV/JSON export), a detail view per protocol showing the model's own arithmetic, its nearest priced peers and the held-out misses, and a 10-step farm plan with a costed verdict (fees + minutes + net per hour, benchmarked against a 4% T-bill) for every row. Rev5 adds the layer the verdicts were missing: a Plan tab that composes all 198 verdicts into one weekly farm plan — the reader sets the hours a week they have, the plan takes the board's most efficient rows under two diversification caps (no category family over 40% of the plan's weekly minutes, no chain over 50%), prices the basket against the same T-bill benchmark (12 protocols, $2,299 expected net vs $1,108 at the default scenario), and names every candidate it leaves out with the constraint that bound it; two of the 15 self-checks recompute the plan from its rows. The model is stated in full in MODEL.md.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=bnx8bqjv&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
