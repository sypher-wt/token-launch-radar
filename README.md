# Token Launch Radar

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/sypher-wt/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/sypher-wt/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

A radar for pre-token DeFi protocols: which ones are most likely to launch a token next, and what that token might be worth — ranked from one sealed DefiLlama snapshot (2026-11-14).

## What it does

- Covers **all 40 watchlist protocols** (TVL ≥ $50M, no token on record) plus **160 early pre-token protocols** below the floor, by TVL — 200 rows in total.
- Scores every row with one transparent model (`radar-2`), derived only from the snapshot's own figures:

  `implied = round( tvl_usd × 0.25 × (1 + clamp(change_7d, −60, 120) / 100 × 0.5) × (0.6 + min(age_days, 1095) / 1095 × 0.4) × (1 + min(chains − 1, 3) × 0.05) )`

  TVL is the base, 7-day growth tilts it, age with no token matures it, and each extra chain adds 5% (up to 3 chains). No protocol name is special-cased.
- Every row carries a **6-step farm plan** with cost and time, derived from the protocol's category, chains, TVL and age.
- The 24 live-token protocols are set aside with their market caps shown — the market's own values, never mixed into the ranking.
- The dashboard (`dashboard/`) is a static page with no network: sortable, searchable, filterable by category, with a detail view per protocol that recomputes the model live.

## Results (sealed snapshot, 2026-11-14)

| Rank | Protocol | TVL | Implied value |
| --- | --- | --- | --- |
| 1 | Steakhouse Financial | $2.75B | $625.2M |
| 2 | Gauntlet | $1.58B | $372.3M |
| 3 | Veda | $1.56B | $358.0M |
| 4 | USDD | $1.06B | $235.7M |
| 5 | Upshift | $499.1M | $128.4M |

Implied value is a model, not a promise.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22+, standard library only. Reads the sealed snapshot, writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the output directory. Two runs write identical bytes.

## Data

Source: DefiLlama `https://api.llama.fi/protocols`, fetched 2026-11-14. The entry reads only the sealed snapshot shipped with the competition kit; it makes no network calls.
