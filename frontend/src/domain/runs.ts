import type { FeedBuild, OfferStatus } from "./rules";
import type { PluginId, Run } from "./types";

/*
  Checks before publishing.

  Every run builds a new version from the latest import, then compares it with the version
  that's live. If the import didn't finish, if too many live offers would drop out, or if
  too many prices would fall sharply, Feedlane holds the run: the live version stays up
  and someone with publishing permission decides. Publishing a held run is the reviewed
  path for a large change that's meant; keeping the live version is the path for one
  that isn't, while the shop is fixed.
*/

export interface PublishingChecks {
  /** Hold if more than this share of the live offers would drop out. */
  maxDropShare: number;
  /** Hold if more than this many prices would fall by `priceFall` or more. */
  maxPriceFalls: number;
  priceFall: number;
}

export const DEFAULT_CHECKS: PublishingChecks = { maxDropShare: 0.2, maxPriceFalls: 5, priceFall: 0.5 };

export type RemovedFromSource = "draft" | "deleted";

/** What the import that started a run reported. */
export interface ImportReport {
  /** Variants the shop said it has. */
  reported: number;
  /** Variants Feedlane read. */
  read: number;
  /** Variants no longer in the import, and why, as the shop reported it. */
  removed: Record<string, RemovedFromSource>;
}

export type CheckId = "import" | "drop" | "prices";

export interface CheckResult {
  id: CheckId;
  passed: boolean;
  /** What was measured: variants read, offers dropping out, prices falling. */
  value: number;
  /** Out of how many, where that applies. */
  of?: number;
  /** The most allowed before the run is held. */
  limit: number;
}

export type DropReason = RemovedFromSource | "missing" | "excluded" | "invalid";

export interface PriceFall {
  key: string;
  before: number;
  after: number;
}

export interface RunAssessment {
  held: boolean;
  checks: CheckResult[];
  /** Live offers the run would take out, grouped by why, largest group first. */
  dropped: { reason: DropReason; keys: string[] }[];
  droppedCount: number;
  liveCount: number;
  nextCount: number;
  priceFalls: PriceFall[];
  /** Changes to offers in both versions, which wait while the run is held. */
  waiting: { prices: string[]; stock: string[] };
}

const isLive = (s: OfferStatus | undefined) => s === "valid" || s === "warning";
const priceOf = (value: string | undefined) => Number.parseFloat(value ?? "");
const STOCK_ATTRIBUTE: Partial<Record<PluginId, string>> = { "google-merchant": "availability", "walmart-us": "quantity" };

export function assessRun(
  live: FeedBuild,
  next: FeedBuild,
  destination: PluginId,
  report: ImportReport,
  limits: PublishingChecks = DEFAULT_CHECKS,
): RunAssessment {
  const liveKeys = live.offers.filter((o) => isLive(o.status)).map((o) => o.key);
  const nextCount = next.offers.filter((o) => isLive(o.status)).length;

  const groups = new Map<DropReason, string[]>();
  const prices: string[] = [];
  const stock: string[] = [];
  const priceFalls: PriceFall[] = [];
  const stockAttr = STOCK_ATTRIBUTE[destination];

  for (const key of liveKeys) {
    const after = next.byKey.get(key);
    if (!after || !isLive(after.status)) {
      const reason: DropReason = !after
        ? (report.removed[key] ?? "missing")
        : after.status === "excluded"
          ? "excluded"
          : "invalid";
      groups.set(reason, [...(groups.get(reason) ?? []), key]);
      continue;
    }
    const before = live.byKey.get(key)!;
    const [p0, p1] = [priceOf(before.values.price?.value), priceOf(after.values.price?.value)];
    if (p0 !== p1) prices.push(key);
    if (p1 <= p0 * (1 - limits.priceFall)) priceFalls.push({ key, before: p0, after: p1 });
    if (stockAttr && before.values[stockAttr]?.value !== after.values[stockAttr]?.value) stock.push(key);
  }

  const droppedCount = [...groups.values()].reduce((n, keys) => n + keys.length, 0);
  const checks: CheckResult[] = [
    { id: "import", passed: report.read >= report.reported, value: report.read, of: report.reported, limit: report.reported },
    {
      id: "drop",
      passed: droppedCount <= liveKeys.length * limits.maxDropShare,
      value: droppedCount,
      of: liveKeys.length,
      limit: Math.floor(liveKeys.length * limits.maxDropShare),
    },
    { id: "prices", passed: priceFalls.length <= limits.maxPriceFalls, value: priceFalls.length, limit: limits.maxPriceFalls },
  ];

  return {
    held: checks.some((c) => !c.passed),
    checks,
    dropped: [...groups.entries()].map(([reason, keys]) => ({ reason, keys })).sort((a, b) => b.keys.length - a.keys.length),
    droppedCount,
    liveCount: liveKeys.length,
    nextCount,
    priceFalls,
    waiting: { prices, stock },
  };
}

/* ---------- Deciding on a held run ---------- */

export interface RunDecision {
  decision: "published" | "kept";
  by: string;
  at: string;
  /** The feed version it was published as. */
  version?: number;
}

export interface RunsState {
  decisions: Record<string, RunDecision>;
  /** Runs started from the dashboard, newest first. */
  runs: Run[];
  seq: number;
}

export type RunsAction =
  | { type: "held/publish"; run: Run; version: number; note: string }
  | { type: "held/keep"; run: Run };

export function initialRunsState(): RunsState {
  return { decisions: {}, runs: [], seq: 0 };
}

export function applyRuns(state: RunsState, action: RunsAction, meta: { at: string; actor: string }): RunsState {
  const { run } = action;
  if (run.status !== "held" || state.decisions[run.id]) return state;

  switch (action.type) {
    case "held/publish": {
      const seq = state.seq + 1;
      const published: Run = {
        id: `run-m${seq}`,
        feedId: run.feedId,
        trigger: "Manual",
        startedAt: meta.at,
        durationSec: 16,
        status: "published",
        version: action.version,
        offers: run.offers,
        snapshot: run.snapshot,
        note: action.note,
      };
      return {
        seq,
        runs: [published, ...state.runs],
        decisions: { ...state.decisions, [run.id]: { decision: "published", by: meta.actor, at: meta.at, version: action.version } },
      };
    }
    case "held/keep":
      return { ...state, decisions: { ...state.decisions, [run.id]: { decision: "kept", by: meta.actor, at: meta.at } } };
  }
}

/** The run a feed is waiting on a decision for: its latest run, if that was held and nobody has decided yet. */
export function awaitingDecision(runs: Run[], feedId: string): Run | undefined {
  const latest = runs.find((r) => r.feedId === feedId);
  return latest?.status === "held" && !latest.decision && latest.snapshot ? latest : undefined;
}

/** The source snapshot a feed builds from: the one its latest published run used, or the sample import. */
export function sourceSnapshotOf(runs: Run[], feedId: string): string | undefined {
  return runs.find((r) => r.feedId === feedId && r.status === "published" && r.snapshot)?.snapshot;
}
