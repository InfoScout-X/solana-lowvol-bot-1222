// Clean hourly Solana paper bot: inverse-volatility basket, regime-scaled.
//
// The equal-weight buy-and-hold baseline gives a wild memecoin the same
// dollars as SOL, so its drawdown is set by the wildest names. This bot
// keeps the whole universe but weights by inverse realised volatility
// (risk parity in one line): calm assets carry more dollars, wild ones
// less, so each name contributes roughly equal risk. On top of that,
// total exposure follows the volatility regime of the basket itself -
// when the median hourly volatility doubles versus its calm level, or the
// basket's 12h return is deeply negative, exposure is cut toward 25% and
// the rest sits in cash; in a calm tape it runs near fully invested.
//
// That is the whole edge sought over buy-and-hold: similar participation
// in orderly up moves, materially less of the disorderly down moves,
// without pretending to forecast direction asset by asset. Rebalancing
// is deliberately lazy - every 12 hours with a 7% band - because at
// 10bp fee + 5bp slippage a side, turnover is a certain cost against an
// uncertain gain. Bar 0 has no volatility estimate yet, so it opens a
// 55% equal basket and lets the first rebalance at bar 12 set the parity
// weights. A single-name circuit breaker sells any holding down 10% from
// cost between rebalances. Each weight stays inside the 25% cap, buys
// with over 150bp estimated pool impact are skipped, and everything is
// deterministic from past closes. Paper money only.

import { runBars, type BarsState, type OrderInput } from './vendor/makefun-bars.ts';

const REBALANCE_EVERY = 12;
const BAND = 0.07;
const SLIPPAGE_BPS = 300;
const CALM_VOL = 0.003; // 0.3% per hour: a calm tape for these assets

const history = new Map<string, number[]>();
let target = new Map<string, number>();
let lastRebalance = -10;

function realisedVol(values: number[]): number {
  const rets: number[] = [];
  for (let i = Math.max(1, values.length - 24); i < values.length; i++) {
    rets.push(Math.log(values[i] / values[i - 1]));
  }
  if (rets.length < 6) return CALM_VOL;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  return Math.max(0.0008, Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / rets.length));
}

function plan(state: BarsState): Map<string, number> {
  const symbols = state.hello.symbols.map((s) => s.symbol).filter((s) => (history.get(s)?.length ?? 0) >= 6);
  const vols = new Map(symbols.map((s) => [s, realisedVol(history.get(s)!)]));
  const sortedVols = [...vols.values()].sort((a, b) => a - b);
  const medianVol = sortedVols[Math.floor(sortedVols.length / 2)] ?? CALM_VOL;
  const basket12 = symbols.reduce((a, s) => {
    const v = history.get(s)!;
    return a + (v.length > 12 ? v[v.length - 1] / v[v.length - 13] - 1 : 0);
  }, 0) / Math.max(1, symbols.length);
  // Regime exposure: calm and not falling -> ~95%; stormy or sliding -> 25-50%.
  let exposure = 0.95 * Math.min(1, CALM_VOL / medianVol);
  if (basket12 < -0.03) exposure *= 0.55;
  if (basket12 < -0.07) exposure *= 0.55;
  exposure = Math.max(0.2, Math.min(0.95, exposure));
  const cap = state.hello.caps.max_weight_bps / 10000 - 0.01;
  const inv = symbols.map((s) => 1 / vols.get(s)!);
  const total = inv.reduce((a, b) => a + b, 0);
  const weights = new Map<string, number>();
  symbols.forEach((s, i) => weights.set(s, Math.min(cap, (exposure * inv[i]) / total)));
  return weights;
}

function execute(state: BarsState): OrderInput[] {
  const equity = Number(state.equity);
  const orders: OrderInput[] = [];
  const buys: Array<{ symbol: string; amount: bigint }> = [];
  for (const { symbol } of state.hello.symbols) {
    const pos = state.positions.get(symbol);
    const held = pos ? Number(state.value(symbol, pos.qty)) : 0;
    const diff = (target.get(symbol) ?? 0) * equity - held;
    if (Math.abs(diff) < BAND * equity) continue;
    if (diff < 0 && pos && pos.qty > 0n) {
      const qty = -diff >= held * 0.98 ? pos.qty : (pos.qty * BigInt(Math.floor(-diff))) / BigInt(Math.max(1, Math.floor(held)));
      if (qty > 0n) orders.push({ side: 'sell', symbol, qty, max_slippage_bps: SLIPPAGE_BPS });
    } else if (diff > 0) {
      buys.push({ symbol, amount: BigInt(Math.floor(diff)) });
    }
  }
  let cashLeft = state.cash;
  for (const buy of buys) {
    const amount = buy.amount < cashLeft ? buy.amount : cashLeft;
    if (amount < BigInt(state.hello.fees.min_notional_quote_units)) continue;
    const impact = state.impactBps(buy.symbol, amount);
    if (impact !== null && impact > 150n) continue;
    orders.push({ side: 'buy', symbol: buy.symbol, notional_quote_units: amount, max_slippage_bps: SLIPPAGE_BPS });
    cashLeft -= amount;
  }
  return orders.slice(0, state.hello.caps.max_orders_per_bar);
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const scale = state.symbols.get(bar.symbol)?.price_scale ?? 0;
      const list = history.get(bar.symbol) ?? [];
      list.push(Number(BigInt(bar.c)) / 10 ** scale);
      history.set(bar.symbol, list);
    }
    if (state.warmingUp) return [];
    const seq = state.seq - state.warmupBars;
    if (seq === 0) {
      const symbols = state.hello.symbols.map((s) => s.symbol).filter((s) => state.close(s) !== null);
      target = new Map(symbols.map((s) => [s, 0.55 / symbols.length]));
      lastRebalance = seq;
      return execute(state);
    }
    if (seq >= REBALANCE_EVERY && seq % REBALANCE_EVERY === 0) {
      target = plan(state);
      lastRebalance = seq;
      return execute(state);
    }
    const breakers: OrderInput[] = [];
    for (const [symbol, pos] of state.positions) {
      if (pos.cost > 0n && Number(state.value(symbol, pos.qty)) < 0.9 * Number(pos.cost)) {
        breakers.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: SLIPPAGE_BPS });
        target.delete(symbol);
      }
    }
    if (breakers.length > 0) return breakers;
    if (seq === lastRebalance + 1) return execute(state);
    return [];
  },
});
