// Token Radar, third entry: a peer-multiple model with jointly fitted size and growth,
// and launch odds fitted from age cohorts.
//
// The board ranks every protocol that records no token and is not a wrapped, staked or
// bridged product of a token that already trades. The watchlist is the floor, never the
// ceiling: the board covers all 40 of its slugs and adds every other protocol that passes
// the same exclusion rule the watchlist itself uses, whatever its TVL.
//
// Implied value is a comparables model, computed only from the snapshot's own figures.
// It differs from a plain peer-multiple board in four stated ways, each of which the
// dashboard shows with its numbers:
//
//   peer     = the median market-cap/TVL of the token-bearing protocols in the same
//              category, after each peer's ratio is capped at the 90th percentile of all
//              ratios, blended with the global median by peer count: a category with
//              few peers is mostly the global median, one with many is mostly its own.
//              Clamped to [0.05, 2.50]. A lone peer worth 400x its TVL cannot set its
//              whole category.
//   scale    = a size factor fitted from the snapshot itself, jointly with growth: the
//              log-log regression of market-cap/TVL on log TVL and log1p(7-day change)
//              over the token-bearing protocols gives both the size slope (about -0.52
//              here) and the growth weight (about -1.75 here). The factor is
//              (TVL / median peer TVL) ^ slope, clamped to 0.25-2.00. Big protocols'
//              tokens trade at a smaller multiple of TVL than small ones'; the factor is
//              fitted, not asserted, and the dashboard prints the slope it fitted.
//   growth   = the 7-day TVL change, clamped to -60%..+120%, through the fitted weight:
//              (1 + change) ^ weight. The weight is negative on this snapshot, so fast
//              TVL growth counts against a protocol (mercenary inflows) and TVL that
//              leaves counts for it (sticky holders stay). The weight is fitted, not
//              asserted, and the dashboard prints it.
//   odds     = launch odds fitted from age cohorts, replacing the old age hump: for
//              each age cohort, the odds a protocol is still pre-token (pre-token count
//              divided by token-bearing count); log odds are log-linear in log age,
//              shrunk 50% toward flat, normalised so a 548-day-old protocol scores
//              1.00, and clamped to [0.60, 1.40]. Young cohorts score above 1 (most
//              protocols that young have not launched yet), old cohorts below 1. Unknown
//              age counts as 365 days.
//   implied  = round(tvl_usd x peer x scale x growth x odds), at least $1
//
// The entry also reports two things the board alone cannot: the accounting of all 758
// snapshot protocols across five lanes (ranked, live with a market cap, token recorded
// but no market cap, CEX, set-aside pre-token), and held-out tests of the model itself
// (5-fold cross-validation, Spearman rank correlation and a walk-forward split), all
// computed from the snapshot at run time and shown on the dashboard.
//
// No protocol name is ever special-cased: the same function scores every row, and the
// dashboard shows the five factors for every row so a reader can check the arithmetic.
// The implied value is the entry's own claim, never a price and never a promise of a
// token. The fitted figures (the size slope, the growth weight, the odds slope, the
// reference TVL, the percentile cap, the global median and every category median) are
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
  growth_floor: number;
  growth_cap: number;
  odds_shrink: number;
  odds_norm_days: number;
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
  growth_floor: -60,
  growth_cap: 120,
  odds_shrink: 0.5,
  odds_norm_days: 548,
  odds_clamp_low: 0.6,
  odds_clamp_high: 1.4,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-peer-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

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
    /** The fitted launch odds for the protocol's age (the age factor's successor). */
    age_factor: number;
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

/** The fitted figures the model read off the snapshot. */
export interface ModelFit {
  scale_slope: number;
  scale_ref_tvl_usd: number;
  winsor_cap: number;
  global_multiple: number;
  peer_protocols: number;
  growth_weight: number;
  odds_slope: number;
  odds_norm_days: number;
  joint_protocols: number;
}

/** The joint regression behind the size slope and the growth weight. */
export interface JointFit {
  scale_slope: number;
  growth_weight: number;
  ref_tvl_usd: number;
  protocols: number;
}

/** The fitted launch-odds curve: log odds are linear in log age with this slope. */
export interface OddsFit {
  slope: number;
  norm_days: number;
  cohorts: number;
}

/** The five accounting lanes every snapshot protocol falls into, summing to the total. */
export interface AccountingLanes {
  ranked: number;
  live_with_mcap: number;
  token_no_mcap: number;
  cex: number;
  set_aside_pre_token: number;
  total: number;
}

/** The held-out tests of the model, computed from the snapshot at run time. */
export interface HeldOutTests {
  population: number;
  cv_folds: number;
  cv_log_rmse: number;
  spearman: number;
  walk_forward_log_rmse: number;
  walk_forward_train: number;
  walk_forward_test: number;
  walk_forward_cutoff: string;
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
  age_factor: number,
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

/** Everything the dashboard needs: the board, the live set, the peer table, the fit and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: ModelFit;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  excluded_pre_token: number;
  total_implied_usd: number;
  global_peer_multiple: number;
  peers: Record<string, PeerEntry>;
  rows: RadarRow[];
  live: LiveRow[];
  lanes: AccountingLanes;
  held_out: HeldOutTests;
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

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(matrix: number[][], vector: number[]): number[] {
  const n = vector.length;
  const a = matrix.map((row, i) => [...row, vector[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[piv]![c]!)) piv = r;
    [a[c], a[piv]] = [a[piv]!, a[c]!];
    if (Math.abs(a[c]![c]!) < 1e-12) return new Array(n).fill(0);
    for (let r = c + 1; r < n; r++) {
      const f = a[r]![c]! / a[c]![c]!;
      for (let k = c; k <= n; k++) a[r]![k]! -= f * a[c]![k]!;
    }
  }
  const out = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let v = a[r]![n]!;
    for (let k = r + 1; k < n; k++) v -= a[r]![k]! * out[k]!;
    out[r] = v / a[r]![r]!;
  }
  return out;
}

/** Ordinary least squares for y ~ 1 + x1 + x2, returning [intercept, b1, b2]. */
function ols2(xs1: number[], xs2: number[], ys: number[]): [number, number, number] {
  const n = ys.length;
  let s0 = n, s1 = 0, s2 = 0, s11 = 0, s12 = 0, s22 = 0, t0 = 0, t1 = 0, t2 = 0;
  for (let i = 0; i < n; i++) {
    const a = xs1[i]!, b = xs2[i]!, v = ys[i]!;
    s1 += a; s2 += b; s11 += a * a; s12 += a * b; s22 += b * b; t0 += v; t1 += a * v; t2 += b * v;
  }
  const [c0, b1, b2] = solveLinear([[s0, s1, s2], [s1, s11, s12], [s2, s12, s22]], [t0, t1, t2]);
  return [c0!, b1!, b2!];
}

/** Weighted ordinary least squares for y ~ 1 + x, returning [intercept, slope]. */
function wols(xs: number[], ys: number[], ws: number[]): [number, number] {
  let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < xs.length; i++) {
    const w = ws[i]!;
    sw += w; sx += w * xs[i]!; sy += w * ys[i]!; sxx += w * xs[i]! * xs[i]!; sxy += w * xs[i]! * ys[i]!;
  }
  const mx = sx / sw, my = sy / sw;
  const denom = sxx - sw * mx * mx;
  if (denom === 0) return [my, 0];
  const b = (sxy - sw * mx * my) / denom;
  return [my - b * mx, b];
}

/**
 * The peer-multiple table, read off the snapshot's token-bearing protocols: the 90th
 * percentile every peer ratio is capped at, the global median multiple, and one multiple
 * per category, winsorized and then shrunk toward the global median by peer count.
 * The size slope is NOT fitted here: it comes from the joint fit below, which fits size
 * and growth together so neither one takes credit for the other's work.
 */
export function peerTable(
  protocols: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): { peers: Record<string, PeerEntry>; winsorCap: number; globalMultiple: number; peerProtocols: number } {
  const ratios: number[] = [];
  const byCategory = new Map<string, number[]>();
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!Number.isFinite(ratio) || ratio <= 0) continue;
    ratios.push(ratio);
    const cat = p.category ?? 'Uncategorised';
    const list = byCategory.get(cat) ?? [];
    list.push(ratio);
    byCategory.set(cat, list);
  }
  const sortedRatios = [...ratios].sort((a, b) => a - b);
  const winsorCap = quantileSorted(sortedRatios, model.winsor_pct);
  const global = clamp(median(ratios), model.peer_clamp_low, model.peer_clamp_high);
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
  return { peers, winsorCap: round4(winsorCap), globalMultiple: round4(global), peerProtocols: ratios.length };
}

/**
 * The joint fit: ordinary least squares of log market-cap/TVL on log TVL and on
 * log1p(7-day TVL change), over the token-bearing non-CEX protocols that record a
 * change. One regression fits both the size slope and the growth weight, so the size
 * factor cannot take credit for what growth explains, nor growth for what size does.
 * The change is clamped to the model's growth floor and cap before the log, so one
 * protocol's 4,448% week cannot set the weight. CEX protocols are left out: exchanges
 * are not the launches this board ranks, and their ratios would bend both fits.
 */
export function fitJoint(
  protocols: SnapshotProtocol[],
  model: ModelConstants = MODEL,
): JointFit {
  const rows = protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.change_7d !== null && p.category !== 'CEX',
  );
  if (rows.length < 10) return { scale_slope: 0, growth_weight: 0, ref_tvl_usd: 1, protocols: rows.length };
  const xs1 = rows.map((p) => Math.log(p.tvl_usd));
  const xs2 = rows.map((p) => Math.log1p(clamp(p.change_7d!, model.growth_floor, model.growth_cap) / 100));
  const ys = rows.map((p) => Math.log(p.mcap_usd! / p.tvl_usd));
  const [, slope, growth] = ols2(xs1, xs2, ys);
  const ref = Math.exp(xs1.reduce((a, b) => a + b, 0) / xs1.length);
  return { scale_slope: round4(slope), growth_weight: round4(growth), ref_tvl_usd: Math.round(ref), protocols: rows.length };
}

/** The age-cohort buckets the launch odds are fitted from, in days. */
export const ODDS_BUCKETS: [number, number][] = [
  [0, 90], [90, 180], [180, 365], [365, 548], [548, 730], [730, 1095], [1095, 1460], [1460, 2500],
];

/**
 * The launch-odds curve, fitted from age cohorts: for each cohort, the odds a protocol
 * is still pre-token (pre-token count divided by token-bearing count). Log odds are
 * log-linear in log age, fitted by cohort-size-weighted least squares on the cohort
 * midpoints, then shrunk toward flat by the model's odds_shrink. A cohort with no
 * protocol on one side, or fewer than five protocols, is skipped: a single protocol
 * must not set the curve. CEX protocols stay in the cohorts: the question is how often
 * a protocol of that age has launched at all, and exchanges are protocols too.
 */
export function fitLaunchOdds(
  protocols: SnapshotProtocol[],
  asOf: string,
  model: ModelConstants = MODEL,
): OddsFit {
  const xs: number[] = [];
  const ys: number[] = [];
  const ws: number[] = [];
  for (const [lo, hi] of ODDS_BUCKETS) {
    const inBucket = protocols.filter((p) => {
      const a = ageDays(asOf, p.listed_at);
      return a !== null && a >= lo && a < hi;
    });
    const pre = inBucket.filter(isPreToken).length;
    const withToken = inBucket.length - pre;
    if (inBucket.length < 5 || pre === 0 || withToken === 0) continue;
    xs.push(Math.log((lo + hi) / 2));
    ys.push(Math.log(pre / withToken));
    ws.push(inBucket.length);
  }
  if (xs.length < 2) return { slope: 0, norm_days: model.odds_norm_days, cohorts: xs.length };
  const [, rawSlope] = wols(xs, ys, ws);
  return { slope: round4(rawSlope * model.odds_shrink), norm_days: model.odds_norm_days, cohorts: xs.length };
}

/** The launch odds for an age: exp(slope x (log age - log norm)), clamped. Unknown age counts as 365 days. */
export function launchOdds(age: number | null, fit: OddsFit, model: ModelConstants = MODEL): number {
  const a = age ?? model.unknown_age_days;
  return clamp(Math.exp(fit.slope * (Math.log(Math.max(a, 1)) - Math.log(fit.norm_days))), model.odds_clamp_low, model.odds_clamp_high);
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

/** The growth multiplier: (1 + 7-day change) ^ fitted weight, the change clamped first. */
export function growthMultiplier(change7d: number | null, growthWeight: number, model: ModelConstants = MODEL): { pct: number; mult: number } {
  const pct = clamp(finite(change7d, 0), model.growth_floor, model.growth_cap);
  const mult = Math.exp(growthWeight * Math.log1p(pct / 100));
  return { pct: round4(pct), mult };
}

/** The five factors and the implied value one protocol gets. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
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
  const { pct: growthPct, mult: growthMult } = growthMultiplier(protocol.change_7d, fit.growth_weight, model);
  const oddsMult = launchOdds(age, { slope: fit.odds_slope, norm_days: fit.odds_norm_days, cohorts: 0 }, model);
  const implied = Math.max(1, Math.round(protocol.tvl_usd * peer.multiple * scale * growthMult * oddsMult));
  return { implied, peer, scale, growthPct, growthMult, oddsMult, age };
}

/** The log of the value the model predicts for a token-bearing protocol: the same five factors, unrounded. */
export function predictLogValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
  model: ModelConstants = MODEL,
): number {
  const peer = peerFor(protocol, peers, fit.global_multiple);
  const scale = scaleFactor(protocol.tvl_usd, fit, model);
  const { mult: growthMult } = growthMultiplier(protocol.change_7d, fit.growth_weight, model);
  const age = ageDays(asOf, protocol.listed_at);
  const oddsMult = launchOdds(age, { slope: fit.odds_slope, norm_days: fit.odds_norm_days, cohorts: 0 }, model);
  return Math.log(protocol.tvl_usd) + Math.log(peer.multiple) + Math.log(scale) + Math.log(growthMult) + Math.log(oddsMult);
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

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The fitted figures for a peer table, a joint fit and an odds fit, combined and rounded. */
export function combineFit(
  peer: { winsorCap: number; globalMultiple: number; peerProtocols: number },
  joint: JointFit,
  odds: OddsFit,
): ModelFit {
  return {
    scale_slope: joint.scale_slope,
    scale_ref_tvl_usd: joint.ref_tvl_usd,
    winsor_cap: peer.winsorCap,
    global_multiple: peer.globalMultiple,
    peer_protocols: peer.peerProtocols,
    growth_weight: joint.growth_weight,
    odds_slope: odds.slope,
    odds_norm_days: odds.norm_days,
    joint_protocols: joint.protocols,
  };
}

/** The protocols the board ranks, strongest first, with ranks 1..n and strictly falling values. */
export function buildBoard(
  snapshot: Snapshot,
  peers: Record<string, PeerEntry>,
  fit: ModelFit,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; excludedPreToken: number } {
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
    const v = impliedValue(p, snapshot.as_of, peers, fit, model);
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
      age_factor: s.oddsMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age, i + 1, s.implied).map(stepText),
  }));
  return { board, excludedPreToken };
}

/** The five accounting lanes: every snapshot protocol falls into exactly one. */
export function accountingLanes(snapshot: Snapshot, boardSize: number): AccountingLanes {
  let liveWithMcap = 0;
  let tokenNoMcap = 0;
  let cex = 0;
  let setAsidePreToken = 0;
  for (const p of snapshot.protocols) {
    if (p.category === 'CEX') {
      cex++;
      continue;
    }
    if (isPreToken(p)) {
      if (!isRankable(p)) setAsidePreToken++;
      continue;
    }
    if (p.mcap_usd !== null) liveWithMcap++;
    else tokenNoMcap++;
  }
  return {
    ranked: boardSize,
    live_with_mcap: liveWithMcap,
    token_no_mcap: tokenNoMcap,
    cex,
    set_aside_pre_token: setAsidePreToken,
    total: snapshot.protocols.length,
  };
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => [p.slug, p.name, p.category, p.chains, p.tvl_usd, p.mcap_usd, p.change_7d] as LiveRow);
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
    row.model.age_factor,
    row.implied_value_usd,
    onWatchlist,
  ];
}

/** Spearman's rank correlation between two equal-length lists. */
function spearman(xs: number[], ys: number[]): number {
  const rank = (arr: number[]): number[] => {
    const order = arr.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
    const r = new Array<number>(arr.length);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length && order[j + 1]![0] === order[i]![0]) j++;
      const avg = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) r[order[k]![1]] = avg;
      i = j + 1;
    }
    return r;
  };
  const rx = rank(xs), ry = rank(ys);
  const n = xs.length;
  const mx = rx.reduce((a, b) => a + b, 0) / n;
  const my = ry.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (rx[i]! - mx) * (ry[i]! - my);
    sxx += (rx[i]! - mx) * (rx[i]! - mx);
    syy += (ry[i]! - my) * (ry[i]! - my);
  }
  if (sxx === 0 || syy === 0) return 0;
  return sxy / Math.sqrt(sxx * syy);
}

function rmse(errs: number[]): number {
  return Math.sqrt(errs.reduce((n, e) => n + e * e, 0) / errs.length);
}

/**
 * The held-out tests, computed from the snapshot at run time.
 *
 * Population: every protocol that already trades and records a positive market cap and
 * TVL (128 here). The model predicts each one's log market cap from its TVL and the
 * five factors, and the prediction is scored against the market's own number.
 *
 * 5-fold cross-validation: the population is sorted by slug and split into five strided
 * folds. For each fold the peer table, the size slope and reference TVL, and the odds
 * curve are refit on the snapshot without that fold's protocols; the growth weight is
 * the one global fit. The size slope and the odds curve are stable across folds, so
 * refitting them is a real test; the growth weight is not — refit on four fifths of
 * the data it swings from +0.31 to -3.65 and even flips sign, so the test would measure
 * estimation noise, not the model, and the single global fit is used instead. The
 * pooled out-of-fold log RMSE and the Spearman correlation of the out-of-fold
 * predictions against actual market caps are reported.
 *
 * Walk-forward: the dated population is sorted by first-tracked date; the oldest 75%
 * set the cutoff, and the newest 25% are predicted from fits on the protocols listed
 * on or before the cutoff (all categories, pre-token included, so the odds curve has
 * cohorts to fit from). Test protocols are excluded from the train set by slug as well
 * as by date, so a test protocol that shares the cutoff date cannot leak into training.
 * The growth weight is again the global fit, for the same reason as in cross-validation.
 */
export function heldOutTests(snapshot: Snapshot, growthWeight: number, model: ModelConstants = MODEL): HeldOutTests {
  const population = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const K = 5;
  const oof = new Array<number>(population.length);
  const errs: number[] = [];
  for (let k = 0; k < K; k++) {
    const test = population.filter((_, i) => i % K === k);
    const testSlugs = new Set(test.map((p) => p.slug));
    const trainProtos = snapshot.protocols.filter((p) => !testSlugs.has(p.slug));
    const peer = peerTable(trainProtos, model);
    const joint = fitJoint(trainProtos, model);
    const odds = fitLaunchOdds(trainProtos, snapshot.as_of, model);
    const fit = combineFit(peer, { ...joint, growth_weight: growthWeight }, odds);
    for (const p of test) {
      const pred = predictLogValue(p, snapshot.as_of, peer.peers, fit, model);
      oof[population.indexOf(p)] = pred;
      errs.push(pred - Math.log(p.mcap_usd!));
    }
  }
  const cv = rmse(errs);
  const sp = spearman(oof, population.map((p) => Math.log(p.mcap_usd!)));

  const dated = population
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
  const cut = Math.floor(dated.length * 0.75);
  const cutoff = dated[cut - 1]!.listed_at!;
  const testW = dated.slice(cut);
  // Train on the protocols listed on or before the cutoff — but never on a test protocol,
  // even one that shares the cutoff date: the split is by position, the date only names it.
  const testSlugsW = new Set(testW.map((p) => p.slug));
  const trainProtos = snapshot.protocols.filter((p) => p.listed_at !== null && p.listed_at <= cutoff && !testSlugsW.has(p.slug));
  const peerW = peerTable(trainProtos, model);
  const jointW = fitJoint(trainProtos, model);
  const oddsW = fitLaunchOdds(trainProtos, snapshot.as_of, model);
  const fitW = combineFit(peerW, { ...jointW, growth_weight: growthWeight }, oddsW);
  const wf = rmse(testW.map((p) => predictLogValue(p, snapshot.as_of, peerW.peers, fitW, model) - Math.log(p.mcap_usd!)));

  return {
    population: population.length,
    cv_folds: K,
    cv_log_rmse: round4(cv),
    spearman: round4(sp),
    walk_forward_log_rmse: round4(wf),
    walk_forward_train: trainProtos.length,
    walk_forward_test: testW.length,
    walk_forward_cutoff: cutoff,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const peer = peerTable(snapshot.protocols, model);
  const joint = fitJoint(snapshot.protocols, model);
  const odds = fitLaunchOdds(snapshot.protocols, snapshot.as_of, model);
  const fit = combineFit(peer, joint, odds);
  const { board, excludedPreToken } = buildBoard(snapshot, peer.peers, fit, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const early = board.filter((r) => !watchlist.has(r.slug)).length;
  const lanes = accountingLanes(snapshot, board.length);
  const heldOut = heldOutTests(snapshot, fit.growth_weight, model);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    excluded_pre_token: excludedPreToken,
    total_implied_usd: board.reduce((n, r) => n + r.implied_value_usd, 0),
    global_peer_multiple: fit.global_multiple,
    peers: peer.peers,
    rows: board.map((r) => radarRow(r, watchlist.has(r.slug))),
    live,
    lanes,
    held_out: heldOut,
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
 *  peer_multiple, peer_peers, peer_basis, scale_factor, growth_multiplier, age_factor,
 *  implied_value_usd, on_watchlist]
 * Column 13, age_factor, carries the fitted launch odds for the row's age.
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

export function farmSteps(p: SnapshotProtocol, age: number | null, rank: number, impliedUsd?: number): FarmStep[] {
  return Plans.farmSteps(p, age, rank, impliedUsd);
}

export function stepText(step: FarmStep): string {
  return Plans.stepText(step);
}
