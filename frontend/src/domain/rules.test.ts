import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { initialRules, JANUS_PROPOSALS } from "@/data/rulesets";
import { isValid13 } from "./catalog";
import { publishedRuleset, ruleSince } from "./rulesets";
import { buildFeed, diffBuilds, insertRule, moveRule, slotOf, specFor, traceAttribute, type Rule } from "./rules";

const state = initialRules();
const rulesFor = (feedId: string) => publishedRuleset(state, feedId).rules;
const ib = catalogFor("shop-ib");
const outlet = catalogFor("shop-outlet");

const groupSize = (build: ReturnType<typeof buildFeed>, code: string) =>
  build.issues.find((i) => i.code === code)?.offerKeys.length ?? 0;

describe("sample catalog", () => {
  it("has the variant counts the shops report", () => {
    expect(ib).toHaveLength(1284);
    expect(outlet).toHaveLength(236);
    expect(new Set(ib.map((v) => v.key)).size).toBe(1284);
  });

  it("checks GTIN-13 check digits", () => {
    expect(isValid13("9780306406157")).toBe(true);
    expect(isValid13("9780306406158")).toBe(false);
    expect(isValid13("978030640615")).toBe(false);
  });
});

describe("published feeds", () => {
  it("Irving Books on Google: 1,284 in, 72 excluded, 36 invalid, 58 with warnings", () => {
    const b = buildFeed(ib, rulesFor("feed-ib-google"), "google-merchant");
    expect(b.counts).toEqual({ source: 1284, eligible: 1212, valid: 1176, invalid: 36, warnings: 58 });
    expect(groupSize(b, "gtin_missing")).toBe(18);
    expect(groupSize(b, "image_small")).toBe(9);
    expect(groupSize(b, "sale_no_dates")).toBe(9);
    expect(groupSize(b, "brand_empty")).toBe(41);
    expect(groupSize(b, "description_short")).toBe(17);
    expect(b.excludedByRule.get("ibg-x-gift")).toBe(12);
  });

  it("Irving Books on Walmart: only the 412 pilot SKUs, 15 invalid, 6 with warnings", () => {
    const b = buildFeed(ib, rulesFor("feed-ib-walmart"), "walmart-us");
    expect(b.counts).toEqual({ source: 1284, eligible: 412, valid: 397, invalid: 15, warnings: 6 });
    expect(groupSize(b, "pages_missing")).toBe(11);
    expect(groupSize(b, "match_title")).toBe(4);
  });

  it("Outlet on Google: 6 gift cards out, 4 with no condition", () => {
    const b = buildFeed(outlet, rulesFor("feed-outlet-google"), "google-merchant");
    expect(b.counts).toEqual({ source: 236, eligible: 230, valid: 230, invalid: 0, warnings: 4 });
    expect(groupSize(b, "condition_unset")).toBe(4);
  });

  it("traces each value to the rule and shop field it came from", () => {
    const b = buildFeed(ib, rulesFor("feed-ib-google"), "google-merchant");
    const offer = b.byKey.get("MM-PB-001")!;
    expect(offer.values.title).toMatchObject({ value: "Middlemarch, Paperback by George Eliot", ruleId: "ibg-title" });
    expect(offer.values.availability).toMatchObject({ ruleId: "ibg-avail", from: "stockStatus", sourceValue: "instock" });
    expect(offer.values.price.value).toMatch(/ USD$/);
  });
});

describe("Janus proposals", () => {
  const add = (feedId: string, code: string) => {
    const p = JANUS_PROPOSALS.find((x) => x.feedId === feedId && x.code === code)!;
    return insertRule(rulesFor(feedId), { ...p.rule, id: "test" } as Rule);
  };

  it("ISBN as GTIN fixes 12 of 18 and leaves 6 for review", () => {
    const before = buildFeed(ib, rulesFor("feed-ib-google"), "google-merchant");
    const after = buildFeed(ib, add("feed-ib-google", "gtin_missing"), "google-merchant");
    expect(groupSize(after, "gtin_missing")).toBe(6);
    expect(after.counts.valid - before.counts.valid).toBe(12);
    const diff = diffBuilds(before, after);
    expect(diff.changed).toHaveLength(12);
    expect(diff.changed.every((c) => c.fields.some((f) => f.attribute === "gtin"))).toBe(true);
  });

  it("publisher as brand clears all 41 brand warnings", () => {
    const after = buildFeed(ib, add("feed-ib-google", "brand_empty"), "google-merchant");
    expect(groupSize(after, "brand_empty")).toBe(0);
  });

  it("the older pages field fixes 9 of 11 Walmart page counts", () => {
    const after = buildFeed(ib, add("feed-ib-walmart", "pages_missing"), "walmart-us");
    expect(groupSize(after, "pages_missing")).toBe(2);
  });

  it("inserts a fallback right after the attribute's existing rules", () => {
    const rules = add("feed-ib-google", "gtin_missing");
    const i = rules.findIndex((r) => r.id === "ibg-gtin");
    expect(rules[i + 1].id).toBe("test");
  });
});

describe("eligibility", () => {
  it("removing an exclusion brings those products back", () => {
    const rules = rulesFor("feed-ib-google").filter((r) => r.id !== "ibg-x-gift");
    const b = buildFeed(ib, rules, "google-merchant");
    expect(b.counts.eligible).toBe(1224);
  });
});

describe("moving rules", () => {
  it("swaps with the neighbour in the same attribute, skipping other attributes", () => {
    const rules = add2();
    const moved = moveRule(rules, "test", -1);
    const gtin = moved.filter((r) => slotOf(r) === "gtin").map((r) => r.id);
    expect(gtin).toEqual(["test", "ibg-gtin"]);
    expect(moved).toHaveLength(rules.length);
  });

  it("leaves the list alone at the edge of a slot", () => {
    const rules = rulesFor("feed-ib-google");
    expect(moveRule(rules, "ibg-x-events", -1)).toBe(rules);
    expect(moveRule(rules, "ibg-cat", 1)).toBe(rules);
  });

  it("moves eligibility rules among themselves only", () => {
    const rules = rulesFor("feed-ib-google");
    const moved = moveRule(rules, "ibg-x-gift", 1);
    expect(moved).toBe(rules);
    expect(moveRule(rules, "ibg-x-subs", 1).slice(0, 3).map((r) => r.id)).toEqual(["ibg-x-events", "ibg-x-gift", "ibg-x-subs"]);
  });

  function add2() {
    const p = JANUS_PROPOSALS.find((x) => x.code === "gtin_missing")!;
    return insertRule(rulesFor("feed-ib-google"), { ...p.rule, id: "test" } as Rule);
  }
});

describe("value trace", () => {
  const rules = rulesFor("feed-ib-google");
  const build = buildFeed(ib, rules, "google-merchant");
  const sent = build.offers.filter((o) => o.status !== "excluded");

  it("agrees with the build for every offer and attribute", () => {
    // One expect at the end: one per offer and attribute runs past the time limit on a busy machine.
    const disagree: string[] = [];
    for (const o of sent) {
      for (const a of specFor("google-merchant").attributes) {
        const used = traceAttribute(rules, a.name, o.variant).filter((s) => s.outcome === "used");
        const built = o.values[a.name];
        const agrees =
          used.length <= 1 && (used[0]?.value ?? "") === built.value && (!used[0] || used[0].rule.id === built.ruleId);
        if (!agrees) disagree.push(`${o.key} ${a.name}`);
      }
    }
    expect(disagree).toEqual([]);
  });

  it("says why each rule before the one used gave nothing, and marks the ones after it", () => {
    const steps = sent.flatMap((o) => specFor("google-merchant").attributes.map((a) => traceAttribute(rules, a.name, o.variant)));
    for (const trace of steps) {
      const at = trace.findIndex((s) => s.outcome === "used");
      trace.forEach((s, i) => {
        if (at === -1 || i < at) expect(s.outcome === "skipped" && !!s.reason).toBe(true);
        if (at !== -1 && i > at) expect(s.outcome).toBe("unreached");
      });
    }
    expect(steps.some((t) => t.some((s) => s.outcome === "skipped") && t.some((s) => s.outcome === "used"))).toBe(true);
  });

  it("lists the shop fields a title template reads", () => {
    const step = traceAttribute(rules, "title", sent[0].variant).find((s) => s.rule.kind === "template")!;
    expect(step.reads.map((r) => r.field)).toEqual(["title", "edition", "author"]);
  });

  it("finds the version a rule first appeared in", () => {
    const template = rules.find((r) => r.origin === "template")!;
    expect(ruleSince(state, "feed-ib-google", template.id)?.version).toBe(1);
    expect(ruleSince(state, "feed-ib-google", "no-such-rule")).toBeUndefined();
  });
});
