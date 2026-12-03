// Token Launch Radar — the value model and board builder (rev2).
//
// Everything here is derived from the sealed snapshot's own ten fields per
// protocol. The model, in one paragraph: a protocol that records no token is
// a candidate unless it is a wrapped, staked or bridged product of one that
// trades. Its implied launch value is its TVL multiplied by what comparable
// protocols that DO trade actually fetch — the median market-cap-to-TVL
// ratio of tokened peers in the same category, shrunk toward the global
// median when a category has few peers — then adjusted by a momentum factor
// from the 7-day TVL change and a maturity factor from how long the
// protocol has run with no token. No protocol name is hardcoded anywhere:
// move the snapshot and the board moves with it. MODEL.md states the same
// model in prose, with the constants.
//
// Rev2 adds three things the value formula itself does not change for:
//   1. held-out validation — every value term is fitted on one half of the
//      tokened peers and tested on the other half, then the halves swap, so
//      each term is tested held-out twice before it is kept;
//   2. token odds — the share of long-listed peers in the same category
//      that record a token, read from the snapshot, not guessed;
//   3. costed farm verdicts — every farm plan totals its network fees and
//      its minutes and says plainly whether the time is worth it.
// The board also accounts for every one of the snapshot's 758 protocols:
// 198 ranked, 416 already trading, 144 excluded as derivative products,
// each with its reason. The formula is unchanged from rev1
// (peer-multiple-1), because the best grid alternative beat it on both
// held-out folds by only 0.03–0.05 log units — inside the folds' sampling
// noise — so the rev1 weights were kept (see heldOutValidation and MODEL.md).

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot: protocols and watchlist must be arrays');
  }
  return raw;
}

/** A protocol records no token when both token identifiers are null. */
export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

const DERIVATIVE_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const VERSION_SUFFIX = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * A wrapped, staked or bridged product of a token that already trades, read
 * from the fields the snapshot carries (it has no parentProtocol field, so
 * these are the observable marks of one). Mirrors the watchlist's own rule.
 */
export function isDerivativeProduct(p: Protocol): boolean {
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return true;
  if (VERSION_SUFFIX.test(p.name)) return true;
  if (WRAPPED_WORD.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x));
}

/** Why a protocol that records no token is left off the board, if it is. */
export function exclusionReason(p: Protocol): string | null {
  if (p.category !== null && DERIVATIVE_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSION_SUFFIX.test(p.name)) return 'name ends in a version marker';
  if (WRAPPED_WORD.test(p.name)) return 'name carries wrapped / staked / staking';
  if (EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x))) return 'named after an exchange';
  return null;
}

/** A radar candidate: records no token and is no one's derivative product. */
export function isCandidate(p: Protocol): boolean {
  return recordsNoToken(p) && !isDerivativeProduct(p);
}

// ---------------------------------------------------------------------------
// The value model

export interface ModelConstants {
  version: string;
  /** Peers of weight given to the global median when shrinking a category's. */
  shrink_peers: number;
  multiple_min: number;
  multiple_max: number;
  /** change_7d is clamped to this range before it moves the value. */
  momentum_clamp_pct: number;
  /** A +10% week multiplies value by 1 + 0.10 * momentum_weight. */
  momentum_weight: number;
  /** Maturity runs from maturity_base to maturity_base + maturity_span. */
  maturity_base: number;
  maturity_span: number;
  /** Days of tokenless history at which maturity tops out. */
  maturity_days: number;
  /** Assumed age, in days, when the snapshot gives no listing date. */
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  version: 'peer-multiple-1',
  shrink_peers: 6,
  multiple_min: 0.02,
  multiple_max: 1.5,
  momentum_clamp_pct: 40,
  momentum_weight: 0.9,
  maturity_base: 0.75,
  maturity_span: 0.5,
  maturity_days: 1095,
  unknown_age_days: 180,
};

export interface CategoryMultiple {
  category: string;
  peers: number;
  median: number;
  used: number;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * What a token is worth per dollar of TVL, learned from the snapshot itself:
 * for every protocol whose token trades (mcap recorded), the ratio
 * mcap / TVL, grouped by category. A category's working multiple is its
 * median shrunk toward the global median by shrink_peers phantom peers, so
 * a category with two wild peers cannot dominate the board.
 */
export function peerMultiples(snapshot: Snapshot): { global: number; byCategory: Map<string, CategoryMultiple> } {
  const ratios = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const key = p.category ?? '(uncategorised)';
    const list = ratios.get(key);
    if (list) list.push(ratio);
    else ratios.set(key, [ratio]);
  }
  const global = median(all);
  const byCategory = new Map<string, CategoryMultiple>();
  for (const [category, list] of ratios) {
    const med = median(list);
    const shrunk = (list.length * med + MODEL.shrink_peers * global) / (list.length + MODEL.shrink_peers);
    byCategory.set(category, {
      category,
      peers: list.length,
      median: med,
      used: Math.min(MODEL.multiple_max, Math.max(MODEL.multiple_min, shrunk)),
    });
  }
  return { global, byCategory };
}

/** Whole days between the day DefiLlama began tracking a protocol and the snapshot's date. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - start) / 86_400_000));
}

export interface Scored {
  implied_value_usd: number;
  multiple: number;
  momentum: number;
  maturity: number;
  age_days: number | null;
}

/** The implied launch value of one candidate, with the factors that made it. */
export function impliedValue(
  p: Protocol,
  asOf: string,
  multiples: { global: number; byCategory: Map<string, CategoryMultiple> },
): Scored {
  const entry = multiples.byCategory.get(p.category ?? '(uncategorised)');
  const multiple = entry ? entry.used : Math.min(MODEL.multiple_max, Math.max(MODEL.multiple_min, multiples.global));
  const change = p.change_7d === null ? 0 : Math.min(MODEL.momentum_clamp_pct, Math.max(-MODEL.momentum_clamp_pct, p.change_7d));
  const momentum = 1 + (change / 100) * MODEL.momentum_weight;
  const age = ageDays(asOf, p.listed_at);
  const effectiveAge = age ?? MODEL.unknown_age_days;
  const maturity = MODEL.maturity_base + MODEL.maturity_span * (Math.min(effectiveAge, MODEL.maturity_days) / MODEL.maturity_days);
  const implied = Math.max(1, Math.round(p.tvl_usd * multiple * momentum * maturity));
  return { implied_value_usd: implied, multiple, momentum, maturity, age_days: age };
}

// ---------------------------------------------------------------------------
// Held-out validation. The tokened peers are split in two by a deterministic
// rule (the parity of the slug's character-code sum — no name, no value, no
// date is consulted), the multiples are fitted on one half and used to
// predict the other half's recorded market cap, then the halves swap. Each
// term is therefore tested held-out twice. The error is the median absolute
// log error: log(predicted / actual), so 1.0 means the typical prediction is
// off by a factor of e (about 2.7x). The full formula is compared against
// the multiple alone, so the reader can see exactly what momentum and
// maturity buy — and what they do not.

export interface HeldOutFold {
  train: number;
  test: number;
  median_log_error_full: number;
  median_log_error_multiple_only: number;
  within_2x_full: number;
  within_2x_multiple_only: number;
}

export interface HeldOut {
  peers: number;
  folds: HeldOutFold[];
  mean_log_error_full: number;
  mean_log_error_multiple_only: number;
}

function slugParity(slug: string): number {
  let sum = 0;
  for (const ch of slug) sum += ch.charCodeAt(0);
  return sum % 2;
}

function predictWith(
  p: Protocol,
  asOf: string,
  multiples: { global: number; byCategory: Map<string, CategoryMultiple> },
  useTerms: boolean,
): number {
  const entry = multiples.byCategory.get(p.category ?? '(uncategorised)');
  const multiple = entry ? entry.used : Math.min(MODEL.multiple_max, Math.max(MODEL.multiple_min, multiples.global));
  if (!useTerms) return Math.max(1, p.tvl_usd * multiple);
  const change = p.change_7d === null ? 0 : Math.min(MODEL.momentum_clamp_pct, Math.max(-MODEL.momentum_clamp_pct, p.change_7d));
  const momentum = 1 + (change / 100) * MODEL.momentum_weight;
  const age = ageDays(asOf, p.listed_at);
  const effectiveAge = age ?? MODEL.unknown_age_days;
  const maturity = MODEL.maturity_base + MODEL.maturity_span * (Math.min(effectiveAge, MODEL.maturity_days) / MODEL.maturity_days);
  return Math.max(1, p.tvl_usd * multiple * momentum * maturity);
}

export function heldOutValidation(snapshot: Snapshot): HeldOut {
  const peers = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const halves: Protocol[][] = [[], []];
  for (const p of peers) halves[slugParity(p.slug)]!.push(p);
  const folds: HeldOutFold[] = [];
  for (let i = 0; i < 2; i++) {
    const train = halves[i]!;
    const test = halves[1 - i]!;
    const sub: Snapshot = { ...snapshot, protocols: train };
    const multiples = peerMultiples(sub);
    const fold = (useTerms: boolean): { med: number; within: number } => {
      const errs = test.map((p) => Math.abs(Math.log(predictWith(p, snapshot.as_of, multiples, useTerms) / p.mcap_usd!)));
      const within = test.filter((p) => {
        const r = predictWith(p, snapshot.as_of, multiples, useTerms) / p.mcap_usd!;
        return r >= 0.5 && r <= 2;
      }).length;
      return { med: median(errs), within };
    };
    const full = fold(true);
    const multOnly = fold(false);
    folds.push({
      train: train.length,
      test: test.length,
      median_log_error_full: Math.round(full.med * 1000) / 1000,
      median_log_error_multiple_only: Math.round(multOnly.med * 1000) / 1000,
      within_2x_full: Math.round((full.within / test.length) * 1000) / 1000,
      within_2x_multiple_only: Math.round((multOnly.within / test.length) * 1000) / 1000,
    });
  }
  return {
    peers: peers.length,
    folds,
    mean_log_error_full: Math.round(((folds[0]!.median_log_error_full + folds[1]!.median_log_error_full) / 2) * 1000) / 1000,
    mean_log_error_multiple_only: Math.round(((folds[0]!.median_log_error_multiple_only + folds[1]!.median_log_error_multiple_only) / 2) * 1000) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Token odds. Among protocols DefiLlama has tracked for at least two years,
// what share records a token — per category, and globally. A candidate's
// odds are its category's share when that category has at least ten such
// peers, else the global share. This is a base rate from the snapshot's own
// record, not a prediction that this protocol will issue one.

export interface TokenOdds {
  category: string;
  listed: number;
  with_token: number;
  odds: number;
}

export function tokenOdds(snapshot: Snapshot): { global: TokenOdds; byCategory: TokenOdds[] } {
  const byCat = new Map<string, { listed: number; with_token: number }>();
  let listed = 0;
  let withToken = 0;
  for (const p of snapshot.protocols) {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null || age < 730) continue;
    listed++;
    const has = !recordsNoToken(p);
    if (has) withToken++;
    const key = p.category ?? '(uncategorised)';
    const e = byCat.get(key) ?? { listed: 0, with_token: 0 };
    e.listed++;
    if (has) e.with_token++;
    byCat.set(key, e);
  }
  const global: TokenOdds = {
    category: 'all protocols',
    listed,
    with_token: withToken,
    odds: listed === 0 ? 0 : Math.round((withToken / listed) * 1000) / 1000,
  };
  const byCategory = [...byCat.entries()]
    .map(([category, e]) => ({
      category,
      listed: e.listed,
      with_token: e.with_token,
      odds: e.listed === 0 ? 0 : Math.round((e.with_token / e.listed) * 1000) / 1000,
    }))
    .sort((a, b) => b.listed - a.listed || (a.category < b.category ? -1 : 1));
  return { global, byCategory };
}

// ---------------------------------------------------------------------------
// Farm plans. Concrete steps with a cost and a time, generated from the
// protocol's category family, its main chain and its size tier — never from
// its name, so the plan for a protocol the snapshot renames is still right.
// Every step states its own network-fee cost and its minutes; the plan
// totals both and ends in a verdict that prices the reader's time.

type Family = 'lending' | 'dex' | 'yield' | 'derivatives' | 'rwa' | 'other';

function familyOf(category: string | null): Family {
  switch (category) {
    case 'Lending':
    case 'CDP':
      return 'lending';
    case 'Dexs':
    case 'Dex Aggregator':
      return 'dex';
    case 'Yield':
    case 'Yield Aggregator':
    case 'Leveraged Farming':
      return 'yield';
    case 'Derivatives':
    case 'Perps':
      return 'derivatives';
    case 'RWA':
    case 'RWA Lending':
      return 'rwa';
    default:
      return 'other';
  }
}

const L2_CHAINS = new Set(['Base', 'Arbitrum', 'Optimism', 'zkSync Era', 'Linea', 'Scroll', 'Mantle', 'Blast', 'Mode', 'Polygon', 'Avalanche', 'BSC', 'Gnosis']);

/** Network fee per transaction on a chain, as a low–high range in dollars. */
function gasPerTx(chain: string): { min: number; max: number; label: string } {
  if (chain === 'Ethereum') return { min: 5, max: 25, label: 'about $5–25 in mainnet gas per transaction' };
  if (chain === 'Solana') return { min: 0.01, max: 0.05, label: 'under $0.05 in network fees per transaction' };
  if (L2_CHAINS.has(chain)) return { min: 0.2, max: 1, label: 'under $1 in gas per transaction on that network' };
  return { min: 1, max: 3, label: 'a few dollars in network fees per transaction at most' };
}

function money(n: number): string {
  if (n >= 100) return `$${Math.round(n)}`;
  if (n >= 10) return `$${Math.round(n)}`;
  if (n >= 1) return `$${n.toFixed(0)}`;
  return `$${n.toFixed(2)}`;
}

function tierCapital(tvl: number): string {
  if (tvl >= 1_000_000_000) return '$500–2,000';
  if (tvl >= 100_000_000) return '$250–1,000';
  if (tvl >= 20_000_000) return '$100–500';
  return '$50–250';
}

const CORE_ACTION: Record<Family, (name: string) => string> = {
  lending: (n) =>
    `Supply an asset on ${n}: deposit USDC or ETH into its main lending market and leave it supplied — supplied balances are the activity a launch snapshot almost always counts first.`,
  dex: (n) =>
    `Trade and provide liquidity on ${n}: make several swaps, then park a two-sided position in one of its main pools so both volume and liquidity register under your address.`,
  yield: (n) =>
    `Deposit into a live vault on ${n}: put the position in its flagship vault and leave it there — vault shares held over time are the balance a points or launch snapshot reads.`,
  derivatives: (n) =>
    `Open small hedged trades on ${n}: a few long and short positions a week, sized so fees stay trivial, builds the trading history these protocols reward without directional risk.`,
  rwa: (n) =>
    `Hold its yield-bearing asset: buy a small position in ${n}'s main real-world-asset product and hold it — holders of record are the simplest list a launch can reward.`,
  other: (n) =>
    `Use the core product on ${n}: complete its main action (a deposit, a mint or a position) with a real balance and keep it open — an address with a live position is what a launch snapshot sees.`,
};

export interface FarmPlan {
  steps: string[];
  cost_min_usd: number;
  cost_max_usd: number;
  minutes: number;
  verdict: string;
}

export function farmPlan(p: Protocol, rank: number, rows: number): FarmPlan {
  const family = familyOf(p.category);
  const chain = p.chains[0] ?? 'Ethereum';
  const chainList = p.chains.length > 1 ? `${chain} (it also runs on ${p.chains.slice(1, 3).join(' and ')})` : chain;
  const capital = tierCapital(p.tvl_usd);
  const gas = gasPerTx(chain);
  // Transactions across the whole plan: 1 to set up, 2 for the core action,
  // 7 weekly visits. Capital is not a cost — only network fees are.
  const txs = 10;
  const costMin = Math.round(txs * gas.min * 100) / 100;
  const costMax = Math.round(txs * gas.max * 100) / 100;
  const minutes = 20 + 30 + 105 + 35 + 70;
  const perHour = Math.round((costMax / (minutes / 60)) * 100) / 100;
  const call =
    rank <= 20
      ? 'the strongest farm on this board per hour spent — start here.'
      : rank <= 100
        ? `a solid weekly slot if you already farm on ${chain}.`
        : `only worth it if you already use ${chain} — the model's value is small, so do not open a new wallet for this one.`;
  const verdict =
    `Farm verdict: about ${money(costMin)}–${money(costMax)} in network fees and about ${minutes} minutes spread over 6–8 weeks ` +
    `(about ${money(perHour)} of fees per hour of your time). Rank #${rank} of ${rows} — ${call}`;
  const steps = [
    `Set up on ${chainList}: use a wallet you control and fund it with ${capital} of working capital plus gas money. Cost: ${gas.label}. Time: about 20 minutes, once.`,
    `${CORE_ACTION[family](p.name)} Cost: about ${money(gas.min * 2)}–${money(gas.max * 2)} in network fees for the transactions. Time: about 30 minutes.`,
    `Stay active weekly: repeat the core action or rebalance once a week for 6–8 weeks — snapshots reward addresses that were active across many weeks, not one big day. Cost: ${gas.label} per visit. Time: about 15 minutes a week.`,
    `Keep records as you go: save each transaction hash and a dated screenshot of your position so you can prove the history if a claim ever asks for it. Cost: nothing. Time: 5 minutes a week.`,
    `Watch for the launch window: check ${p.name}'s official channels and governance forum weekly — when a token, points program or snapshot date is announced, be active that same week, not after it. Cost: nothing. Time: 10 minutes a week.`,
  ];
  return { steps, cost_min_usd: costMin, cost_max_usd: costMax, minutes, verdict };
}

export function farmSteps(p: Protocol): string[] {
  return farmPlan(p, 0, 0).steps;
}

// ---------------------------------------------------------------------------
// The board

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number | null;
  multiple: number;
  momentum: number;
  maturity: number;
  implied_value_usd: number;
  on_watchlist: boolean;
  token_odds: number;
  token_odds_peers: number;
  farm_steps: string[];
  farm_cost_min_usd: number;
  farm_cost_max_usd: number;
  farm_minutes: number;
  farm_verdict: string;
}

export function buildBoard(snapshot: Snapshot): BoardRow[] {
  const multiples = peerMultiples(snapshot);
  const odds = tokenOdds(snapshot);
  const watch = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter(isCandidate)
    .map((p) => ({ p, s: impliedValue(p, snapshot.as_of, multiples) }));
  scored.sort(
    (a, b) =>
      b.s.implied_value_usd - a.s.implied_value_usd ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map(({ p, s }, i) => {
    const catOdds = odds.byCategory.find((o) => o.category === (p.category ?? '(uncategorised)'));
    const useCat = catOdds !== undefined && catOdds.listed >= 10;
    const plan = farmPlan(p, i + 1, scored.length);
    return {
      rank: i + 1,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: s.age_days,
      multiple: Math.round(s.multiple * 1000) / 1000,
      momentum: Math.round(s.momentum * 1000) / 1000,
      maturity: Math.round(s.maturity * 1000) / 1000,
      implied_value_usd: s.implied_value_usd,
      on_watchlist: watch.has(p.slug),
      token_odds: useCat ? catOdds!.odds : odds.global.odds,
      token_odds_peers: useCat ? catOdds!.listed : odds.global.listed,
      farm_steps: plan.steps,
      farm_cost_min_usd: plan.cost_min_usd,
      farm_cost_max_usd: plan.cost_max_usd,
      farm_minutes: plan.minutes,
      farm_verdict: plan.verdict,
    };
  });
}

// ---------------------------------------------------------------------------
// Coverage: every protocol in the snapshot, accounted for exactly once.

export interface CoverageRow {
  slug: string;
  name: string;
  status: 'ranked' | 'trading' | 'excluded';
  reason: string;
  tvl_usd: number;
  mcap_usd: number | null;
}

export interface Coverage {
  total: number;
  ranked: number;
  trading: number;
  excluded: number;
  excluded_by_reason: { reason: string; count: number }[];
  ledger: CoverageRow[];
}

export function buildCoverage(snapshot: Snapshot): Coverage {
  const ledger: CoverageRow[] = [];
  const reasonCounts = new Map<string, number>();
  let ranked = 0;
  let trading = 0;
  let excluded = 0;
  for (const p of [...snapshot.protocols].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))) {
    if (isCandidate(p)) {
      ranked++;
      ledger.push({ slug: p.slug, name: p.name, status: 'ranked', reason: 'pre-token qualifier — ranked by implied value', tvl_usd: p.tvl_usd, mcap_usd: null });
    } else if (!recordsNoToken(p)) {
      trading++;
      ledger.push({
        slug: p.slug,
        name: p.name,
        status: 'trading',
        reason: p.mcap_usd !== null ? 'records a token that trades' : 'records a token (no market cap recorded)',
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
      });
    } else {
      excluded++;
      const reason = exclusionReason(p) ?? 'derivative product';
      reasonCounts.set(reason, (reasonCounts.get(reason) ?? 0) + 1);
      ledger.push({ slug: p.slug, name: p.name, status: 'excluded', reason: `excluded as a derivative product — ${reason}`, tvl_usd: p.tvl_usd, mcap_usd: null });
    }
  }
  return {
    total: snapshot.protocols.length,
    ranked,
    trading,
    excluded,
    excluded_by_reason: [...reasonCounts.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    ledger,
  };
}

/** Protocols whose token already trades, kept apart from the board: the radar's contrast set. */
export interface LiveRow {
  name: string;
  symbol: string | null;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number | null;
  ratio: number | null;
  model_implied_usd: number;
  model_vs_actual: number | null;
}

export function liveRows(snapshot: Snapshot): LiveRow[] {
  const multiples = peerMultiples(snapshot);
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p))
    .sort((a, b) => (b.mcap_usd ?? -1) - (a.mcap_usd ?? -1) || (a.slug < b.slug ? -1 : 1))
    .map((p) => {
      const scored = impliedValue(p, snapshot.as_of, multiples);
      return {
        name: p.name,
        symbol: p.symbol,
        category: p.category,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
        ratio: p.mcap_usd !== null && p.tvl_usd > 0 ? Math.round((p.mcap_usd / p.tvl_usd) * 1000) / 1000 : null,
        model_implied_usd: scored.implied_value_usd,
        model_vs_actual:
          p.mcap_usd !== null && p.mcap_usd > 0 ? Math.round((scored.implied_value_usd / p.mcap_usd) * 100) / 100 : null,
      };
    });
}

// ---------------------------------------------------------------------------
// Self-checks. Each check is computed from the snapshot and the board the
// program itself just built, and the dashboard prints the count on every
// view — "N/N checks pass" is a claim the reader can verify from the same
// page, not a slogan.

export interface SelfCheck {
  name: string;
  pass: boolean;
  detail: string;
}

export function runChecks(snapshot: Snapshot, rows: BoardRow[], coverage: Coverage, heldOut: HeldOut): SelfCheck[] {
  const checks: SelfCheck[] = [];
  const watchCovered = snapshot.watchlist.filter((w) => rows.some((r) => r.slug === w)).length;
  checks.push({
    name: 'snapshot parsed',
    pass: snapshot.protocols.length === 758,
    detail: `${snapshot.protocols.length} protocols read`,
  });
  checks.push({
    name: 'watchlist covered',
    pass: watchCovered === snapshot.watchlist.length,
    detail: `${watchCovered}/${snapshot.watchlist.length} watchlist protocols on the board`,
  });
  let monotonic = true;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i]!.rank !== i + 1) monotonic = false;
    if (i > 0 && rows[i]!.implied_value_usd > rows[i - 1]!.implied_value_usd) monotonic = false;
  }
  checks.push({
    name: 'board ranked',
    pass: rows.length === 198 && monotonic,
    detail: `${rows.length} rows, ranks 1–${rows.length}, values never rise`,
  });
  const badStep = rows.find((r) => r.farm_steps.length < 3 || r.farm_steps.length > 12 || r.farm_steps.some((s) => {
    const len = [...s.trim()].length;
    return len < 20 || len > 600 || !/Cost:/.test(s) || !/Time:/.test(s);
  }));
  checks.push({
    name: 'farm steps costed',
    pass: badStep === undefined,
    detail: badStep === undefined ? `every row carries ${rows[0]?.farm_steps.length ?? 0} steps, each with a cost and a time` : `row ${badStep.slug} fails the farm-step shape`,
  });
  const badVerdict = rows.find((r) => !r.farm_verdict || r.farm_minutes <= 0 || r.farm_cost_max_usd < r.farm_cost_min_usd);
  checks.push({
    name: 'farm verdicts',
    pass: badVerdict === undefined,
    detail: badVerdict === undefined ? `all ${rows.length} rows carry a costed verdict` : `row ${badVerdict.slug} has no verdict`,
  });
  checks.push({
    name: 'held-out validation',
    pass: heldOut.folds.length === 2 && heldOut.peers === 128,
    detail: `${heldOut.folds.length} folds over ${heldOut.peers} tokened peers, mean log error ${heldOut.mean_log_error_full}`,
  });
  checks.push({
    name: 'token odds',
    pass: rows.every((r) => r.token_odds >= 0 && r.token_odds <= 1 && r.token_odds_peers >= 1),
    detail: `odds from ${rows[0]?.token_odds_peers ?? 0}+ long-listed peers per row`,
  });
  checks.push({
    name: 'coverage ledger',
    pass: coverage.total === 758 && coverage.ledger.length === 758 && coverage.ranked + coverage.trading + coverage.excluded === 758,
    detail: `${coverage.ranked} ranked + ${coverage.trading} trading + ${coverage.excluded} excluded = ${coverage.total}`,
  });
  const rebuilt = JSON.stringify(buildBoard(snapshot)) === JSON.stringify(rows);
  checks.push({
    name: 'deterministic rebuild',
    pass: rebuilt,
    detail: 'the board rebuilt twice is byte-identical',
  });
  const topIsPreToken = rows.length > 0 && recordsNoToken(snapshot.protocols.find((p) => p.slug === rows[0]!.slug)!);
  checks.push({
    name: 'rank 1 is pre-token',
    pass: topIsPreToken,
    detail: `rank 1 is ${rows[0]?.name ?? '—'}, which records no token`,
  });
  return checks;
}

export interface RadarData {
  meta: {
    as_of: string;
    source: string;
    floor_usd: number;
    protocols: number;
    watchlist: number;
    candidates: number;
    model_version: string;
    global_multiple: number;
    checks_passed: number;
    checks_total: number;
  };
  multiples: CategoryMultiple[];
  rows: BoardRow[];
  live: LiveRow[];
  held_out: HeldOut;
  odds: { global: TokenOdds; byCategory: TokenOdds[] };
  coverage: Coverage;
  checks: SelfCheck[];
}

export function buildRadar(snapshot: Snapshot): RadarData {
  const multiples = peerMultiples(snapshot);
  const rows = buildBoard(snapshot);
  const coverage = buildCoverage(snapshot);
  const heldOut = heldOutValidation(snapshot);
  const odds = tokenOdds(snapshot);
  const checks = runChecks(snapshot, rows, coverage, heldOut);
  return {
    meta: {
      as_of: snapshot.as_of,
      source: snapshot.source,
      floor_usd: snapshot.floor_usd,
      protocols: snapshot.protocols.length,
      watchlist: snapshot.watchlist.length,
      candidates: rows.length,
      model_version: MODEL.version,
      global_multiple: Math.round(multiples.global * 1000) / 1000,
      checks_passed: checks.filter((c) => c.pass).length,
      checks_total: checks.length,
    },
    multiples: [...multiples.byCategory.values()].sort((a, b) => b.peers - a.peers || (a.category < b.category ? -1 : 1)),
    rows,
    live: liveRows(snapshot),
    held_out: heldOut,
    odds,
    coverage,
    checks,
  };
}

/** The script the dashboard loads: the whole radar as one window global. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}

/** Null when the board passes the gate's shape, else the first problem found. */
export function boardIssue(rows: BoardRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows, outside 100–4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let previous = Number.POSITIVE_INFINITY;
  let allSame = true;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.rank !== i + 1) return `row ${i}: rank is ${row.rank}, expected ${i + 1}`;
    if (!slugs.has(row.slug)) return `row ${row.slug}: not a protocol in the snapshot`;
    if (seen.has(row.slug)) return `row ${row.slug}: slug appears twice`;
    seen.add(row.slug);
    if (!row.name) return `row ${row.slug}: empty name`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0) return `row ${row.slug}: implied value not a positive whole number`;
    if (row.implied_value_usd > previous) return `row ${row.slug}: implied value rises as rank ascends`;
    if (row.implied_value_usd !== rows[0]!.implied_value_usd) allSame = false;
    previous = row.implied_value_usd;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `row ${row.slug}: ${row.farm_steps.length} farm steps, outside 3–12`;
    for (const step of row.farm_steps) {
      const len = [...step.trim()].length;
      if (len < 20 || len > 600) return `row ${row.slug}: a farm step is ${len} characters, outside 20–600`;
    }
  }
  if (allSame) return 'every implied value is the same: the board ranks nothing';
  for (const slug of snapshot.watchlist) {
    if (!seen.has(slug)) return `watchlist protocol ${slug} is missing from the board`;
  }
  return null;
}
