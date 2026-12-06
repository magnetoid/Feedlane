import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { initialChannel, sampleSubmissions, walmartSnapshot } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { initialSettings } from "@/data/sample";
import { sampleItem, SPEC_CHANGES } from "@/data/walmart";
import { buildFor } from "@/state/builds";
import { applyChannel, confirmedMatches, walmartResults } from "./channel";
import { publishedRuleset } from "./rulesets";
import { compareMatch, pilotChecks, specImpact } from "./walmart";

const FEED = "feed-ib-walmart";
const KEY = "OT-HB-008";
const feed = initialSettings().feeds.find((f) => f.id === FEED)!;
const rules = publishedRuleset(initialRules(), FEED).rules;
const meta = { at: "2026-12-06T12:00:00.000Z", actor: "You" };
const at = Date.parse(meta.at);
const decide = (state: ReturnType<typeof initialChannel>, decision: "confirmed" | "rejected") =>
  applyChannel(state, { type: "walmart/decideMatch", feedId: FEED, key: KEY, decision }, meta);

describe("match review", () => {
  it("confirming a match clears the issue and sends the offer", () => {
    const next = decide(initialChannel(), "confirmed");
    const before = buildFor(feed, rules);
    const after = buildFor({ ...feed, confirmedMatches: confirmedMatches(next, FEED) }, rules);
    expect(before.byKey.get(KEY)!.status).toBe("invalid");
    expect(after.byKey.get(KEY)!.status).toBe("valid");
    expect(after.counts.invalid).toBe(before.counts.invalid - 1);

    expect(next.submissions[0]).toMatchObject({ kind: "item_match", keys: [KEY], items: 1 });
    const status = (now: number) => walmartResults(after, walmartSnapshot(), next.submissions, now).items.get(KEY)?.status;
    expect(status(at + 1000)).toBe("processing");
    expect(status(at + 60_000)).toBe("accepted");
  });

  it("rejecting sends nothing, and can be changed to confirmed but not back", () => {
    const rejected = decide(initialChannel(), "rejected");
    expect(rejected.submissions).toHaveLength(0);
    expect(confirmedMatches(rejected, FEED)).toEqual([]);
    const confirmed = decide(rejected, "confirmed");
    expect(confirmedMatches(confirmed, FEED)).toEqual([KEY]);
    expect(decide(confirmed, "rejected")).toBe(confirmed);
    expect(decide(confirmed, "confirmed")).toBe(confirmed);
  });

  it("works with state saved before match review", () => {
    expect(confirmedMatches({ imports: {}, submissions: [], seq: 1 }, FEED)).toEqual([]);
  });

  it("flags what differs", () => {
    const variant = catalogFor("shop-ib").find((v) => v.key === KEY)!;
    const rows = compareMatch({ key: KEY, variant, isbn: variant.fields.gtin, item: sampleItem(variant) });
    expect(rows.find((r) => r.label === "Title")!.differs).toBe(true);
    expect(rows.find((r) => r.label === "ISBN")!.differs).toBe(false);
  });
});

describe("item spec changes", () => {
  it("finds the offers sent now that a longer description would stop", () => {
    expect(SPEC_CHANGES.map((c) => specImpact(buildFor(feed, rules), c).length)).toEqual([6, 0]);
  });
});

describe("pilot checks", () => {
  it("passes all but the corrected item, which passes once a resubmission is accepted", () => {
    const passed = (subs = sampleSubmissions(FEED), now = at) => pilotChecks(subs, now).filter((c) => c.passedAt).map((c) => c.id);
    expect(passed(undefined, Date.now())).toEqual(["match", "setup", "price", "inventory"]);
    const next = applyChannel(initialChannel(), { type: "walmart/resubmit", feedId: FEED, keys: [KEY], reason: "resubmit" }, meta);
    expect(passed(next.submissions, at + 1000)).toEqual([]);
    expect(passed(next.submissions, at + 60_000)).toEqual(["corrected"]);
  });
});
