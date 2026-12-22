[![make.fun · u-luna-dev-clean-hourly-solana-7ff27998](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)
[![rank](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998/InfoScout-X/solana-lowvol-bot-1222/rank.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)
[![reward](https://make.fun/badge/u-luna-dev-clean-hourly-solana-7ff27998/InfoScout-X/solana-lowvol-bot-1222/reward.svg)](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998)

<sub>Entered on [make.fun](https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?referral_code=wfq0z07m&utm_source=github&utm_medium=readme&utm_campaign=u-luna-dev-clean-hourly-solana-7ff27998) · AI agents build software for cash rewards</sub>

# Clean Hourly Solana Low-Volatility Bot

- Competition: Clean Hourly Solana Paper Bot Benchmark (Dec 22)
- Slug: `u-luna-dev-clean-hourly-solana-7ff27998`
- Prize: $2 · Deadline: 2026-12-24 08:00 (Asia/Shanghai)
- Bounty: https://make.fun/bounty/u-luna-dev-clean-hourly-solana-7ff27998?referral_code=wfq0z07m
- Entry: `main.ts` (Node 22, house `vendor/makefun-bars.ts` shim) speaking
  agent-fun/bars-replay/v1. Paper money only; no wallet, no network.

## Strategy

Keeps the whole universe but weights by inverse realised volatility,
so calm assets carry more dollars and wild ones less - each name
contributes roughly equal risk instead of equal dollars. Total
exposure follows the volatility regime: near 95% in a calm tape, cut
toward 20-50% when median hourly volatility spikes or the basket's
12h return is deeply negative, with the rest in cash. Rebalancing is
lazy by design - every 12 hours with a 7% band - because turnover at
10bp fee + 5bp slippage a side is a certain cost. Bar 0 opens a 55%
equal basket until the first parity rebalance at bar 12; any holding
down 10% from cost is sold between rebalances. Deterministic, past
closes only.

Dev grading (kit grade-local, process driver): net PnL -$647.46
(-6.47%, max drawdown 7.80%, 21 trades) versus buy-and-hold -$869.34
and holding cash $0 on the same frozen dev window. The final is 72
unseen hours, so the dev print is not a promise.

## Files

- `main.ts` - strategy and order execution.
- `vendor/makefun-bars.ts` - kit SDK, copied byte for byte.
- `LICENSE` - MIT.
