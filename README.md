# yusufzmmz/token-radar-entry

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/yusufzmmz/token-radar-entry/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar. It reads the sealed DefiLlama snapshot, finds every protocol that records no token and is not a wrapped, staked or bridged product of one that trades, and ranks them by an implied launch value: TVL multiplied by the median market-cap-to-TVL multiple of tokened peers in the same category (derived from the snapshot itself, shrunk toward the global median), adjusted for 7-day momentum and for how long the protocol has run with no token. It writes board.json (198 rows, the whole qualifying watchlist and beyond) and a static, no-network dashboard with a sortable, filterable board, a detail view per protocol showing the model's own arithmetic, and a concrete farm plan with costs and times for every row. The model is stated in full in MODEL.md.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=bnx8bqjv&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
