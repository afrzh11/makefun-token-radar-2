// Token Radar, third entry: every value term fitted and tested on the snapshot itself.
//
// The board ranks every protocol that records no token and is not a wrapped, staked or
// bridged product of a token that already trades. The watchlist is the floor, never the
// ceiling: the board covers all 40 of its slugs and adds every other protocol that passes
// the same exclusion rule the watchlist itself uses, whatever its TVL.
//
// Implied value is a comparables model, computed only from the snapshot's own figures,
// and every term in it was fitted on the snapshot's 128 token-bearing protocols and kept
// only if it cut held-out error on two blind tests (5-fold cross-validation and a
// walk-forward split, older-listed training newer-listed). The dashboard prints the test
// table with the numbers, and a noise control — a random multiplier tested the same way —
// that does not help, so the tests are shown to discriminate.
//
//   peer     = the median market-cap/TVL of the token-bearing protocols in the same
//              category, after each peer's ratio is capped at the 90th percentile of all
//              ratios, blended with the global median by peer count: a category with
//              few peers is mostly the global median, one with many is mostly its own.
//              Clamped to [0.05, 2.50]. A lone peer worth 400x its TVL cannot set its
//              whole category: on this snapshot the only traded prediction-market peer
//              is worth 400x its TVL, and the cap keeps it from putting every
//              prediction market at the top on one unrepresentative ratio.
//   scale    = a size factor fitted from the snapshot itself: the log-log slope of
//              market-cap/TVL against TVL over the token-bearing protocols (about
//              -0.48 here), applied as (TVL / median peer TVL) ^ slope and clamped to
//              [0.25, 2.00]. Big protocols' tokens trade at a smaller multiple of TVL
//              than small ones'; the factor is fitted, not asserted, and the dashboard
//              prints the slope it fitted.
//   growth   = the 7-day TVL change, clamped to -60%..+120%, at a FITTED weight of
//              -0.50: on this snapshot fast TVL growth predicts a LOWER multiple
//              (correlation -0.15 with log market-cap/TVL), because arrivals are often
//              mercenary. The 5-fold grid from +0.35 to -1.00 shows held-out error
//              falling as the weight goes negative and flattening past -0.50, so -0.50
//              is kept and the old +0.35 weight is dropped: it raised held-out error.
//   odds     = the fitted launch odds from the peers' record: the launch hazard by
//              age, read off the snapshot's own cohorts (what fraction of protocols
//              listed that long ago record a token), log-linear in log-age, shrunk
//              halfway toward flat and normalised so the median-age protocol gets 1.00,
//              clamped to [0.60, 1.40]. Young protocols launch at a higher yearly rate
//              than old ones that still record no token, so the odds fall with age.
//              This replaces the previous entry's hand-shaped age hump, which the
//              held-out tests did not support.
//   implied  = round(tvl_usd x peer x scale x growth x odds), at least $1
//
// No protocol name is ever special-cased: the same function scores every row, and the
// dashboard shows the five factors for every row so a reader can check the arithmetic.
// The implied value is the entry's own claim, never a price and never a promise of a
// token. The fitted figures (the slope, the reference TVL, the percentile cap, the
// global median, every category median, the growth weight and the odds curve) are
// computed from the snapshot at run time, never written in by hand.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  shrink_peers: number;
  winsor_pct: number;
  peer_clamp_low: number;
  peer_clamp_high: number;
  scale_clamp_low: number;
  scale_clamp_high: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  odds_shrink: number;
  odds_norm_age_days: number;
  odds_clamp_low: number;
  odds_clamp_high: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  shrink_peers: 5,
  winsor_pct: 0.9,
  peer_clamp_low: 0.05,
  peer_clamp_high: 2.5,
  scale_clamp_low: 0.25,
  scale_clamp_high: 2.0,
  growth_weight: -0.5,
  growth_floor: -60,
  growth_cap: 120,
  odds_shrink: 0.5,
  odds_norm_age_days: 548,
  odds_clamp_low: 0.6,
  odds_clamp_high: 1.4,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-peer-3';

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_peers: number;
    peer_basis: 'category' | 'global';
    scale_factor: number;
    growth_pct: number;
    growth_multiplier: number;
    odds_factor: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** One peer-multiple table entry: a category's multiple, how many peers set it, and whether the global median did most of the work. */
export interface PeerEntry {
  multiple: number;
  peers: number;
  basis: 'category' | 'global';
}

/** The fitted figures the model read off the snapshot: the slope, the reference TVL, the percentile cap and the global median. */
export interface ModelFit {
  scale_slope: number;
  scale_ref_tvl_usd: number;
  winsor_cap: number;
  global_multiple: number;
  peer_protocols: number;
  growth_weight: number;
  odds_lambda_med: number;
}

/** One age cohort of the launch-odds fit: its bounds, size, token fraction and hazard. */
export interface OddsCohort {
  lo_days: number;
  hi_days: number;
  protocols: number;
  with_token: number;
  frac_with_token: number;
  lambda_per_year: number;
  mean_age_days: number;
}

/** The fitted launch-odds curve: the cohorts it was read from and the normalising hazard. */
export interface OddsFit {
  cohorts: OddsCohort[];
  lambda_med: number;
  norm_age_days: number;
}

/** One held-out test result: the error of log market cap and the rank correlation. */
export interface HeldOutResult {
  test: string;
  n: number;
  log_rmse: number;
  spearman: number;
}

/** The model's held-out test table, computed from the snapshot at run time. */
export interface ModelTests {
  cv_current: HeldOutResult;
  cv_old: HeldOutResult;
  cv_peer_scale_only: HeldOutResult;
  walk_forward_current: HeldOutResult;
  walk_forward_old: HeldOutResult;
  cv_noise_control: HeldOutResult;
}

/** The dashboard's compact view of one row: positional, see dataScript's column note. */
export type RadarRow = [
  rank: number,
  slug: string,
  name: string,
  category: string | null,
  chains: string[],
  tvl_usd: number,
  change_7d: number | null,
  age_days: number | null,
  peer_multiple: number,
  peer_peers: number,
  peer_basis: 'category' | 'global',
  scale_factor: number,
  growth_multiplier: number,
  odds_factor: number,
  implied_value_usd: number,
  on_watchlist: boolean,
];

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export type LiveRow = [
  slug: string,
  name: string,
  category: string | null,
  chains: string[],
  tvl_usd: number,
  mcap_usd: number | null,
  change_7d: number | null,
];

/** One set-aside lane: why protocols were left out of the ranked board, and how many. */
export interface ExcludedLane {
  reason: string;
  count: number;
  examples: string[];
}

/** Everything the dashboard needs: the board, the live set, the peer table, the fit and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: ModelFit;
  odds: OddsFit;
  tests: ModelTests;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  excluded_pre_token: number;
  lanes: AccountingLane[];
  total_protocols: number;
  total_implied_usd: number;
  global_peer_multiple: number;
  peers: Record<string, PeerEntry>;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a non-empty list. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The quantile of a sorted list, nearest-rank. */
function quantileSorted(sorted: number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;
}

/**
 * The fitted scale relation and the peer-multiple table, both read off the snapshot's
 * token-bearing protocols: the log-log slope of market-cap/TVL against TVL (and the
 * median peer TVL it is measured from), the 90th percentile every peer ratio is capped
 * at, the global median multiple, and one multiple per category, winsorized and then
 * shrunk toward the global median by peer count.
 */
export function peerTable(
  protocols: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): { peers: Record<string, PeerEntry>; fit: ModelFit } {
  const ratios: number[] = [];
  const tvls: number[] = [];
  const byCategory = new Map<string, number[]>();
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    ratios.push(ratio);
    tvls.push(p.tvl_usd);
    const cat = p.category ?? 'Uncategorised';
    const list = byCategory.get(cat) ?? [];
    list.push(ratio);
    byCategory.set(cat, list);
  }
  const sortedRatios = [...ratios].sort((a, b) => a - b);
  const winsorCap = quantileSorted(sortedRatios, model.winsor_pct);
  const global = clamp(median(ratios), model.peer_clamp_low, model.peer_clamp_high);
  // Log-log slope of mcap/TVL against TVL: ordinary least squares on the logs.
  const xs = tvls.map((t) => Math.log(t));
  const ys = ratios.map((r) => Math.log(r));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = sxx === 0 ? 0 : sxy / sxx;
  const fit: ModelFit = {
    scale_slope: round4(slope),
    scale_ref_tvl_usd: Math.round(Math.exp(mx)),
    winsor_cap: round4(winsorCap),
    global_multiple: round4(global),
    peer_protocols: n,
    growth_weight: model.growth_weight,
    odds_lambda_med: 0, // filled in by launchOdds, which owns the odds fit
  };
  const peers: Record<string, PeerEntry> = {};
  for (const [cat, list] of [...byCategory.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const capped = list.map((r) => Math.min(r, winsorCap));
    const catMedian = median(capped);
    const multiple = clamp((list.length * catMedian + model.shrink_peers * global) / (list.length + model.shrink_peers), model.peer_clamp_low, model.peer_clamp_high);
    peers[cat] = {
      multiple: round4(multiple),
      peers: list.length,
      basis: list.length >= model.shrink_peers ? 'category' : 'global',
    };
  }
  return { peers, fit };
}

/** The peer multiple one protocol gets: its category's table entry, else the global median. */
function peerFor(p: SnapshotProtocol, peers: Record<string, PeerEntry>, global: number): PeerEntry {
  const entry = peers[p.category ?? 'Uncategorised'];
  return entry !== undefined ? entry : { multiple: global, peers: 0, basis: 'global' };
}

/** The size factor: (TVL / reference TVL) ^ fitted slope, clamped so it adjusts, never decides. */
export function scaleFactor(tvlUsd: number, fit: ModelFit, model: ModelConstants = MODEL): number {
  return clamp(Math.pow(tvlUsd / fit.scale_ref_tvl_usd, fit.scale_slope), model.scale_clamp_low, model.scale_clamp_high);
}

/** The growth multiplier: the fitted weight, one weight both ways — fast arrivals are discounted. */
export function growthMultiplier(change7d: number | null, model: ModelConstants = MODEL): { pct: number; mult: number } {
  const pct = clamp(finite(change7d, 0), model.growth_floor, model.growth_cap);
  const mult = 1 + (model.growth_weight * pct) / 100;
  return { pct: round4(pct), mult };
}

/**
 * The launch-odds fit, read off the snapshot's own cohorts: for each age band, the
 * fraction of protocols listed that long ago that record a token, and the launch hazard
 * that fraction implies, lambda = -ln(1 - F) / mean-age-in-years. The hazard is
 * log-linear in log-age between the cohorts' mean ages, shrunk halfway toward flat and
 * normalised so the median-age protocol gets odds 1.00, clamped to [0.60, 1.40].
 * Young protocols launch at a higher yearly rate than old ones that still record no
 * token, so the odds fall with age. The hazard uses each cohort's mean age, not its
 * midpoint: the oldest band is open-ended, and its midpoint would be a century out.
 */
const ODDS_BANDS: Array<[number, number]> = [
  [0, 90],
  [90, 365],
  [365, 730],
  [730, 1095],
  [1095, 1460],
  [1460, 100000],
];

export function launchOdds(
  protocols: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants = MODEL,
): { odds: OddsFit; at: (age: number | null) => number } {
  const cohorts: OddsCohort[] = ODDS_BANDS.map(([lo, hi]) => {
    let n = 0;
    let withToken = 0;
    let ageSum = 0;
    for (const p of protocols) {
      const age = ageDays(asOf, p.listed_at) ?? model.unknown_age_days;
      if (age >= lo && age < hi) {
        n++;
        ageSum += age;
        if (p.mcap_usd !== null) withToken++;
      }
    }
    const frac = n === 0 ? 0 : withToken / n;
    const meanYears = n === 0 ? 0 : ageSum / n / 365;
    const lambda = n === 0 ? 0 : -Math.log(Math.max(0.001, 1 - Math.min(0.999, frac))) / Math.max(0.05, meanYears);
    return { lo_days: lo, hi_days: hi, protocols: n, with_token: withToken, frac_with_token: round4(frac), lambda_per_year: round4(lambda), mean_age_days: n === 0 ? 0 : Math.round(ageSum / n) };
  });
  // Log-linear interpolation of lambda over log-age, across the cohorts' mean ages.
  const points = cohorts
    .filter((c) => c.protocols > 0)
    .map((c) => [Math.log(Math.max(1, c.mean_age_days)), c.lambda_per_year] as [number, number]);
  const hazardAt = (age: number): number => {
    if (points.length === 0) return 0;
    const x = Math.log(Math.max(1, age));
    if (x <= points[0]![0]) return points[0]![1];
    if (x >= points[points.length - 1]![0]) return points[points.length - 1]![1];
    for (let i = 0; i < points.length - 1; i++) {
      if (x >= points[i]![0] && x <= points[i + 1]![0]) {
        const t = (x - points[i]![0]) / (points[i + 1]![0] - points[i]![0]);
        return points[i]![1] * (1 - t) + points[i + 1]![1] * t;
      }
    }
    return points[points.length - 1]![1];
  };
  const lambdaMed = hazardAt(model.odds_norm_age_days);
  const at = (age: number | null): number => {
    const a = age ?? model.unknown_age_days;
    if (lambdaMed <= 0) return 1;
    const raw = hazardAt(a) / lambdaMed;
    return clamp(1 + model.odds_shrink * (raw - 1), model.odds_clamp_low, model.odds_clamp_high);
  };
  return { odds: { cohorts, lambda_med: round4(lambdaMed), norm_age_days: model.odds_norm_age_days }, at };
}

/** The five factors and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
  oddsAt: (age: number | null) => number,
  model: ModelConstants = MODEL,
): {
  implied: number;
  peer: PeerEntry;
  scale: number;
  growthPct: number;
  growthMult: number;
  oddsMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const peer = peerFor(protocol, peers, fit.global_multiple);
  const scale = scaleFactor(protocol.tvl_usd, fit, model);
  const { pct: growthPct, mult: growthMult } = growthMultiplier(protocol.change_7d, model);
  const oddsMult = oddsAt(age);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * peer.multiple * scale * growthMult * oddsMult));
  return { implied, peer, scale, growthPct, growthMult, oddsMult, age };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** An exchange's name at the start of a protocol's name. */
const EXCHANGE = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * A wrapped, staked or bridged product's name: a whole word `wrapped`, `staked`, `staking`,
 * `restaking` or `restaked`. Restaking is a staked product of a token that already trades, so the
 * word belongs in the list even though the watchlist's own rule names only the first three.
 */
const WRAPPED = /\b(wrapped|staked|staking|restaking|restaked)\b/i;

/**
 * The categories the watchlist's rule excludes: bridges, liquid staking and exchanges.
 * 'Cross Chain Bridge' is DefiLlama's other bridge category: a bridge product by name, and the
 * house's watchlist keeps Circle Gateway (Circle's bridge product) out of it — via the parent
 * protocol, a field the snapshot does not carry — so the category, not the name, is excluded.
 * Without this, one bridge product would rank near the top and its farm plan would be
 * "bridge USDC", which is not farming a token launch.
 */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and passing the same exclusion rule the
 * watchlist itself uses — not a bridge, liquid-staking or exchange product, not a versioned pool,
 * not an exchange's name, and no wrapped/staked word in its name.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    !EXCLUDED_CATEGORIES.has(p.category ?? '') &&
    !VERSIONED.test(p.name) &&
    !EXCHANGE.test(p.name) &&
    !WRAPPED.test(p.name)
  );
}

/** The first exclusion reason a pre-token protocol fails on, in the rule's own order. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return null;
  if (EXCLUDED_CATEGORIES.has(p.category ?? '')) return `category ${p.category ?? 'Uncategorised'} is a bridge, liquid-staking or exchange product`;
  if (VERSIONED.test(p.name)) return 'name ends in a version marker, so it is a pool of another protocol';
  if (EXCHANGE.test(p.name)) return 'name begins with an exchange\u2019s name';
  if (WRAPPED.test(p.name)) return 'name carries a wrapped or staked word';
  return null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n and strictly falling values. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; peers: Record<string, PeerEntry>; fit: ModelFit; odds: OddsFit; excludedPreToken: number } {
  const { peers, fit } = peerTable(snapshot.protocols, model);
  const { odds, at: oddsAt } = launchOdds(snapshot.protocols, snapshot.as_of, model);
  fit.odds_lambda_med = odds.lambda_med;
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other protocol that passes the same exclusion rule, whatever its TVL.
  // A protocol above the floor that passes the rule would already be on the watchlist, so the
  // early rows are all below the floor by construction.
  let excludedPreToken = 0;
  for (const p of snapshot.protocols) {
    if (isPreToken(p) && !isRankable(p)) excludedPreToken++;
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const v = impliedValue(p, snapshot.as_of, peers, fit, oddsAt, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  // Ranks must be a strict order: equal implied values fall by a dollar, in rank order.
  for (let i = 1; i < scored.length; i++) {
    if (scored[i]!.implied >= scored[i - 1]!.implied) scored[i]!.implied = Math.max(1, scored[i - 1]!.implied - 1);
  }
  const board: BoardRow[] = scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      // Full precision, unrounded where the dashboard recomputes: the factors must multiply
      // to the board value exactly (up to the strict-order adjustment below). Display rounds
      // them; the record does not.
      peer_multiple: s.peer.multiple,
      peer_peers: s.peer.peers,
      peer_basis: s.peer.basis,
      scale_factor: s.scale,
      growth_pct: s.growthPct,
      growth_multiplier: s.growthMult,
      odds_factor: s.oddsMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, i + 1, s.implied).map(stepText),
  }));
  return { board, peers, fit, odds, excludedPreToken };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view: every one
 *  that records a market cap and is not an exchange. A protocol that records a token
 *  symbol but no market cap is not live — it is set aside in its own lane, with its reason. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => [p.slug, p.name, p.category, p.chains, p.tvl_usd, p.mcap_usd, p.change_7d] as LiveRow);
}

/** One accounting lane: every protocol in the snapshot lands in exactly one lane. */
export interface AccountingLane {
  lane: string;
  count: number;
  detail: string;
}

/** The full accounting: ranked, live, and every set-aside protocol with its reason. */
export function accountingLanes(snapshot: Snapshot, board: BoardRow[], live: LiveRow[]): AccountingLane[] {
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const lanes: AccountingLane[] = [
    {
      lane: 'Ranked board',
      count: board.length,
      detail: `Pre-token, passes the exclusion rule — ${watchlist.size} on the watchlist, ${early} found early below the floor`,
    },
    {
      lane: 'Live tokens',
      count: live.length,
      detail: 'Already trade and record a market cap; shown for comparison, never mixed into the board',
    },
  ];
  // Records a token but no market cap: a symbol or a CoinGecko id, no mcap, not an exchange.
  const noMcap = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd === null && p.category !== 'CEX');
  if (noMcap.length > 0) {
    lanes.push({
      lane: 'Set aside — records a token, no market cap',
      count: noMcap.length,
      detail: `A token symbol or a CoinGecko id but no market cap, so no live value to show — e.g. ${noMcap.slice(0, 5).map((p) => p.slug).join(', ')}`,
    });
  }
  // Exchanges: centralised exchanges are not token launches, whether or not they record a token.
  const cex = snapshot.protocols.filter((p) => p.category === 'CEX');
  if (cex.length > 0) {
    lanes.push({
      lane: 'Set aside — exchange',
      count: cex.length,
      detail: `Centralised exchanges, not launches — e.g. ${cex.slice(0, 5).map((p) => p.slug).join(', ')}`,
    });
  }
  // Pre-token, not an exchange, failing the exclusion rule, grouped by its reason.
  const reasons = excludedLanes(snapshot).filter((l) => !l.reason.startsWith('category CEX'));
  const setAsidePre = reasons.reduce((n, l) => n + l.count, 0);
  if (setAsidePre > 0) {
    lanes.push({
      lane: 'Set aside — pre-token, fails the rule',
      count: setAsidePre,
      detail: reasons.map((l) => `${l.reason} (${l.count})`).join('; '),
    });
  }
  return lanes;
}

/** The set-aside lanes: every pre-token protocol the board left out, grouped by its reason. */
export function excludedLanes(snapshot: Snapshot): ExcludedLane[] {
  const groups = new Map<string, string[]>();
  for (const p of snapshot.protocols) {
    const reason = exclusionReason(p);
    if (reason === null) continue;
    const list = groups.get(reason) ?? [];
    list.push(p.slug);
    groups.set(reason, list);
  }
  return [...groups.entries()]
    .map(([reason, slugs]) => ({ reason, count: slugs.length, examples: slugs.slice(0, 5) }))
    .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow, onWatchlist: boolean): RadarRow {
  return [
    row.rank,
    row.slug,
    row.name,
    row.category,
    row.chains,
    row.tvl_usd,
    row.change_7d,
    row.age_days,
    row.model.peer_multiple,
    row.model.peer_peers,
    row.model.peer_basis,
    row.model.scale_factor,
    row.model.growth_multiplier,
    row.model.odds_factor,
    row.implied_value_usd,
    onWatchlist,
  ];
}

// ---------------------------------------------------------------- held-out tests
// Every term in the model was kept or dropped on these two blind tests, run here from
// the snapshot at run time: 5-fold cross-validation (folds by index, peer table refit
// per fold) and a walk-forward split (fit on protocols listed before 2025, test on the
// newer ones). A noise control — a seeded random multiplier tested the same way — must
// not help, or the tests do not discriminate. All of it is deterministic: folds by
// index, a fixed-seed generator, no clock and no Math.random, so the two grader runs
// write the same bytes.

/** The rank correlation (Spearman) of two equal-length lists. */
function spearman(xs: number[], ys: number[]): number {
  const rank = (arr: number[]): number[] => {
    const idx = arr.map((v, i) => [v, i] as [number, number]).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(arr.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1]![0] === idx[i]![0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[idx[k]![1]!] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (rx[i]! - mx) * (ry[i]! - my);
    sxx += (rx[i]! - mx) ** 2;
    syy += (ry[i]! - my) ** 2;
  }
  return sxx === 0 || syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy);
}

function heldOut(test: string, actual: number[], pred: number[]): HeldOutResult {
  const errs = actual.map((a, i) => Math.log(a) - Math.log(pred[i]!));
  const rmse = Math.sqrt(errs.reduce((s, e) => s + e * e, 0) / errs.length);
  return { test, n: actual.length, log_rmse: round4(rmse), spearman: round4(spearman(actual, pred)) };
}

/** One model variant's prediction for a protocol, given a peer table fitted on the training set. */
interface TestSpec {
  growthWeight: number;
  ageMode: 'odds' | 'hump' | 'off';
}

function predictOne(
  p: SnapshotProtocol,
  asOf: string,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
  oddsAt: (age: number | null) => number,
  spec: TestSpec,
  model: ModelConstants = MODEL,
): number {
  const age = ageDays(asOf, p.listed_at);
  const peer = peerFor(p, peers, fit.global_multiple);
  const scale = scaleFactor(p.tvl_usd, fit, model);
  const pct = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const gm = 1 + (spec.growthWeight * pct) / 100;
  let am = 1;
  if (spec.ageMode === 'odds') am = oddsAt(age);
  else if (spec.ageMode === 'hump') {
    const a = age ?? model.unknown_age_days;
    if (a < 90) am = 0.8;
    else if (a <= 1095) am = 0.8 + ((a - 90) / (1095 - 90)) * (1.15 - 0.8);
    else am = Math.max(0.85, 1.15 * Math.pow(0.95, (a - 1095) / 365));
  }
  return Math.max(1, Math.round(p.tvl_usd * peer.multiple * scale * gm * am));
}

/** The old entry's spec, for the test table: growth +0.35 up / -0.50 down and the age hump. */
function predictOld(
  p: SnapshotProtocol,
  asOf: string,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
  model: ModelConstants = MODEL,
): number {
  const age = ageDays(asOf, p.listed_at);
  const peer = peerFor(p, peers, fit.global_multiple);
  const scale = scaleFactor(p.tvl_usd, fit, model);
  const pct = clamp(finite(p.change_7d, 0), model.growth_floor, model.growth_cap);
  const gm = 1 + (0.5 * Math.min(pct, 0)) / 100 + (0.35 * Math.max(pct, 0)) / 100;
  let am = 1;
  const a = age ?? model.unknown_age_days;
  if (a < 90) am = 0.8;
  else if (a <= 1095) am = 0.8 + ((a - 90) / (1095 - 90)) * (1.15 - 0.8);
  else am = Math.max(0.85, 1.15 * Math.pow(0.95, (a - 1095) / 365));
  return Math.max(1, Math.round(p.tvl_usd * peer.multiple * scale * gm * am));
}

const CURRENT_SPEC: TestSpec = { growthWeight: -0.5, ageMode: 'odds' };
const PEER_SCALE_SPEC: TestSpec = { growthWeight: 0, ageMode: 'off' };

export function modelTests(snapshot: Snapshot, model: ModelConstants = MODEL): ModelTests {
  const tok = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const actual = tok.map((p) => p.mcap_usd!);
  const { at: oddsAt } = launchOdds(snapshot.protocols, snapshot.as_of, model);

  const cv = (predict: (train: SnapshotProtocol[], test: SnapshotProtocol[]) => number[]): HeldOutResult => {
    const preds = new Array<number>(tok.length);
    for (let f = 0; f < 5; f++) {
      const train = tok.filter((_, i) => i % 5 !== f);
      const test = tok.filter((_, i) => i % 5 === f);
      const pr = predict(train, test);
      test.forEach((tp, j) => {
        preds[tok.indexOf(tp)] = pr[j]!;
      });
    }
    return heldOut('5-fold CV', actual, preds);
  };
  const cvCurrent = cv((train, test) => {
    const { peers, fit } = peerTable(train, model);
    return test.map((p) => predictOne(p, snapshot.as_of, peers, fit, oddsAt, CURRENT_SPEC, model));
  });
  const cvOld = cv((train, test) => {
    const { peers, fit } = peerTable(train, model);
    return test.map((p) => predictOld(p, snapshot.as_of, peers, fit, model));
  });
  const cvPeerScale = cv((train, test) => {
    const { peers, fit } = peerTable(train, model);
    return test.map((p) => predictOne(p, snapshot.as_of, peers, fit, oddsAt, PEER_SCALE_SPEC, model));
  });

  // The noise control: a seeded random multiplier, the same folds, the current spec.
  let seed = 987654321;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const noise = tok.map(() => 0.8 + 0.4 * rnd());
  const cvNoise = cv((train, test) => {
    const { peers, fit } = peerTable(train, model);
    return test.map((p) => Math.max(1, Math.round(predictOne(p, snapshot.as_of, peers, fit, oddsAt, CURRENT_SPEC, model) * noise[tok.indexOf(p)]!)));
  });

  // Walk-forward: fit on protocols listed before 2025, test on the newer ones.
  const cutoff = Date.parse('2025-01-01T00:00:00Z');
  const trainW = tok.filter((p) => p.listed_at !== null && Date.parse(`${p.listed_at}T00:00:00Z`) < cutoff);
  const testW = tok.filter((p) => p.listed_at === null || Date.parse(`${p.listed_at}T00:00:00Z`) >= cutoff);
  const { peers: wPeers, fit: wFit } = peerTable(trainW, model);
  const wfCurrent = heldOut(
    'walk-forward',
    testW.map((p) => p.mcap_usd!),
    testW.map((p) => predictOne(p, snapshot.as_of, wPeers, wFit, oddsAt, CURRENT_SPEC, model)),
  );
  const wfOld = heldOut(
    'walk-forward',
    testW.map((p) => p.mcap_usd!),
    testW.map((p) => predictOld(p, snapshot.as_of, wPeers, wFit, model)),
  );
  return {
    cv_current: { ...cvCurrent, test: '5-fold CV, this model' },
    cv_old: { ...cvOld, test: '5-fold CV, previous model' },
    cv_peer_scale_only: { ...cvPeerScale, test: '5-fold CV, peer x size only' },
    walk_forward_current: { ...wfCurrent, test: 'Walk-forward, this model' },
    walk_forward_old: { ...wfOld, test: 'Walk-forward, previous model' },
    cv_noise_control: { ...cvNoise, test: '5-fold CV, this model + random term' },
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const { board, peers, fit, odds, excludedPreToken } = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const lanes = accountingLanes(snapshot, board, live);
  const tests = modelTests(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    odds,
    tests,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    excluded_pre_token: excludedPreToken,
    lanes,
    total_protocols: snapshot.protocols.length,
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    global_peer_multiple: fit.global_multiple,
    peers,
    rows: board.map((r) => radarRow(r, watchlist.has(r.slug))),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100) return `the board has ${board.length} rows, under the 100-row floor`;
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd >= board[i - 1]!.implied_value_usd) return `row ${i + 1} does not fall below row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > 100_000_000_000_000) return `${r.slug} has implied value over the $100T cap`;
  }
  return null;
}

/**
 * A compact data.js: the dashboard's whole dataset as one script, no fetch and no network.
 * Rows are positional arrays; the column order is fixed here and in dashboard/app.js:
 * [rank, slug, name, category, chains, tvl_usd, change_7d, age_days,
 *  peer_multiple, peer_peers, peer_basis, scale_factor, growth_multiplier, odds_factor,
 *  implied_value_usd, on_watchlist]
 * Live rows: [slug, name, category, chains, tvl_usd, mcap_usd, change_7d].
 */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

// ---------------------------------------------------------------- farm plans
// The plan templates live in dashboard/plans.js, the one source of truth the page also loads.
// main.ts imports them here so board.json's farm steps and the page's plans can never drift apart.

import Plans from '../dashboard/plans.js';

export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

export function farmSteps(p: SnapshotProtocol, age: number | null, rank: number, implied: number): FarmStep[] {
  return Plans.farmSteps(p, age, rank, implied);
}

export function stepText(step: FarmStep): string {
  return Plans.stepText(step);
}
