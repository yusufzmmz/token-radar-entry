# yusufzmmz/token-radar-entry

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar. It reads the sealed DefiLlama snapshot, finds every protocol that records no token and is not a wrapped, staked or bridged product of one that trades, and ranks them by an implied launch value: TVL multiplied by the median market-cap-to-TVL multiple of tokened peers in the same category (derived from the snapshot itself, shrunk toward the global median), adjusted for 7-day momentum and for how long the protocol has run with no token. Every value term is fitted and tested held-out twice on the 128 tokened peers (two-fold mean log error 1.533 vs 1.580 for the multiple alone — the Model tab prints both folds). Every one of the snapshot's 758 protocols is accounted for: 198 ranked pre-token, 416 already trading, 144 excluded as derivative products with the reason named. It writes board.json (198 rows, the whole watchlist covered) and a static, no-network dashboard with a sortable, filterable board, a detail view per protocol showing the model's own arithmetic, token odds from the peers' record, and a concrete farm plan with a costed verdict (fees + minutes + fees per hour) for every row. The model is stated in full in MODEL.md.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=bnx8bqjv&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
