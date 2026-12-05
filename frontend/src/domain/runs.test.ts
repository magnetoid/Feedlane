import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { SNAPSHOTS, snapshotCatalog } from "@/data/runs";
import { initialRules } from "@/data/rulesets";
import { RUNS } from "@/data/sample";
import { buildFeed } from "./rules";
import { publishedRuleset } from "./rulesets";
import { applyRuns, assessRun, awaitingDecision, initialRunsState, sourceSnapshotOf } from "./runs";
import type { Run } from "./types";

const rules = publishedRuleset(initialRules(), "feed-outlet-google").rules;
const live = buildFeed(catalogFor("shop-outlet"), rules, "google-merchant");
const next = buildFeed(snapshotCatalog("outlet-4187"), rules, "google-merchant");
const report = SNAPSHOTS["outlet-4187"].report;
const meta = { at: new Date().toISOString(), actor: "You" };
const held = RUNS.find((r) => r.id === "run-3")!;

describe("checks before publishing", () => {
  it("holds the outlet run: 86 of its 230 live offers would drop out", () => {
    const a = assessRun(live, next, "google-merchant", report);
    expect(a.held).toBe(true);
    expect(a.liveCount).toBe(230);
    expect(a.nextCount).toBe(144);
    expect(held.offers).toBe(144);
    expect(a.checks.map((c) => [c.id, c.passed])).toEqual([
      ["import", true],
      ["drop", false],
      ["prices", true],
    ]);
    expect(a.dropped.map((d) => [d.reason, d.keys.length])).toEqual([
      ["draft", 80],
      ["deleted", 6],
    ]);
  });

  it("counts the price and stock changes waiting behind the hold", () => {
    const a = assessRun(live, next, "google-merchant", report);
    expect(a.waiting.prices).toHaveLength(12);
    expect(a.waiting.stock).toHaveLength(5);
    expect(a.priceFalls).toHaveLength(0);
  });

  it("drafted offers are the annotated editions, deleted ones illustrated", () => {
    const a = assessRun(live, next, "google-merchant", report);
    const titles = (reason: string) => a.dropped.find((d) => d.reason === reason)!.keys.map((k) => live.byKey.get(k)!.variant.fields.title);
    expect(titles("draft").every((t) => t.endsWith("Annotated Edition"))).toBe(true);
    expect(titles("deleted").every((t) => t.endsWith("Illustrated Edition"))).toBe(true);
  });

  it("passes a run that changes nothing", () => {
    const a = assessRun(live, live, "google-merchant", { reported: 236, read: 236, removed: {} });
    expect(a.held).toBe(false);
    expect(a.droppedCount).toBe(0);
  });

  it("holds an unfinished import, whatever else it shows", () => {
    const a = assessRun(live, live, "google-merchant", { reported: 236, read: 180, removed: {} });
    expect(a.held).toBe(true);
    expect(a.checks.find((c) => c.id === "import")!.passed).toBe(false);
  });

  it("holds a run where more than 5 prices fall by half", () => {
    const halved = catalogFor("shop-outlet").map((v, i) =>
      i < 6 ? { ...v, fields: { ...v.fields, price: (Number(v.fields.price) * 0.4).toFixed(2) } } : v,
    );
    const a = assessRun(live, buildFeed(halved, rules, "google-merchant"), "google-merchant", { reported: 236, read: 236, removed: {} });
    expect(a.priceFalls).toHaveLength(6);
    expect(a.checks.find((c) => c.id === "prices")!.passed).toBe(false);
    expect(a.held).toBe(true);
  });
});

describe("deciding on a held run", () => {
  const runs = (extra: Run[] = []) => [...extra, ...RUNS].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));

  it("the outlet feed is waiting on its latest run", () => {
    expect(awaitingDecision(runs(), "feed-outlet-google")?.id).toBe("run-3");
    expect(awaitingDecision(runs(), "feed-ib-google")).toBeUndefined();
  });

  it("publishing it starts a run on the new import, and the feed builds from it", () => {
    const state = applyRuns(initialRunsState(), { type: "held/publish", run: held, version: 97, note: "Published." }, meta);
    expect(state.decisions["run-3"]).toMatchObject({ decision: "published", by: "You", version: 97 });
    const run = state.runs[0];
    expect(run).toMatchObject({ status: "published", version: 97, offers: 144, snapshot: "outlet-4187", trigger: "Manual" });
    expect(sourceSnapshotOf(runs(state.runs), "feed-outlet-google")).toBe("outlet-4187");
    expect(sourceSnapshotOf(runs(), "feed-outlet-google")).toBeUndefined();
  });

  it("keeping the live version records the decision and nothing else", () => {
    const state = applyRuns(initialRunsState(), { type: "held/keep", run: held }, meta);
    expect(state.decisions["run-3"].decision).toBe("kept");
    expect(state.runs).toHaveLength(0);
  });

  it("decides once, and only on held runs", () => {
    const once = applyRuns(initialRunsState(), { type: "held/keep", run: held }, meta);
    expect(applyRuns(once, { type: "held/publish", run: held, version: 97, note: "" }, meta)).toBe(once);
    const published = RUNS.find((r) => r.status === "published")!;
    expect(applyRuns(initialRunsState(), { type: "held/keep", run: published }, meta).decisions).toEqual({});
  });
});
