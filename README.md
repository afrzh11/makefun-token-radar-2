# makefun-token-radar-2

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/afrzh11/makefun-token-radar-2/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/afrzh11/makefun-token-radar-2/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Which pre-token protocol is worth farming next — and what to do about it. A third, rebuilt entry for the [make.fun](https://make.fun) bounty **token-radar-01** ("Build the best token launch radar"). It reads a sealed snapshot of every protocol DefiLlama tracks, works out which ones still record no token and are not a wrapped or staked product of one that trades, ranks them by what their launch would be worth, and hands in a web dashboard with the board, a detail view for every protocol, and the steps to farm it.

## What is different here

The model is `radar-peer-3`, a peer-multiple model with four stated improvements over a plain peer board — and every term in it was kept or dropped on two blind tests run from the snapshot itself:

- **Peer multiple, winsorized and shrunk.** Each peer ratio is capped at the 90th percentile of all ratios, then the category median is blended with the global median by peer count — a category with few peers is mostly the global median, one with many is mostly its own. A lone peer worth 400× its TVL cannot set its whole category.
- **Size factor, fitted.** The log-log slope of market-cap/TVL against TVL is fitted from the snapshot's own token-bearing protocols (about −0.48 here) and applied as (TVL ÷ median peer TVL) ^ slope, clamped to 0.25–2.00. Big protocols' tokens trade at a smaller multiple of TVL than small ones'; the factor is fitted, not asserted.
- **Growth weight, fitted and negative.** 1 − 0.50 × the 7-day TVL change (clamped −60%…+120%). On this snapshot fast TVL growth predicts a *lower* multiple, because arrivals are often mercenary — the held-out grid from +0.35 down to −1.00 shows the error falling as the weight goes negative and flattening past −0.50, so −0.50 is kept and the previous entry's +0.35 weight is dropped.
- **Launch odds, fitted from the peers' record.** The launch hazard by age, read off the snapshot's own cohorts, log-linear in log-age, shrunk halfway toward flat and normalised so the median-age protocol gets 1.00, clamped to 0.60–1.40. Young protocols launch at a higher yearly rate than old ones that still record no token, so the odds fall with age: 1.40× at a month, 1.08× at a year, 0.85× at two years, 0.80× at three. This replaces the previous entry's hand-shaped age hump, which the held-out tests did not support.

The tests are printed on the dashboard: 5-fold cross-validation log RMSE 2.137 (Spearman 0.410) against 2.155 (0.379) for the previous model and 2.145 (0.392) for peer × size alone; walk-forward 2.315 against 2.357; and a noise control — a seeded random multiplier tested the same way — that does *not* help (2.140), so the tests are shown to discriminate. Every one of the snapshot's 758 protocols is accounted for in five lanes (ranked 196, live 133, records-a-token-but-no-market-cap 269, exchanges 56, pre-token-set-aside 104). Every farm plan has ten steps — a second position, a costed verdict against the board's implied value, and an exit plan — each naming the protocol, its chain and its category, with a cost and a time, and each detail view adds up the estimated cost. No protocol name is ever special-cased.

On the 2026-11-14 snapshot the board has 196 rows (40 watchlist + 156 early finds), total implied value ≈ $4.44B.

## Run it

Node.js 22.18 or later, standard library only — nothing to install.

```sh
# the grader mounts the sealed snapshot at /input
node main.ts

# outside the grader's container:
MAKEFUN_OUTPUT_DIR=out node main.ts --input path/to/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=00whd2w5&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
