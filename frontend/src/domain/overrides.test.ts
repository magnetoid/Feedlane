import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { initialRules } from "@/data/rulesets";
import { applyRules, openRuleset, publishedRuleset, type RulesAction, type RulesState } from "./rulesets";
import { attributeValue, buildFeed, describeRule, insertRule, isOverride, leaveOut, overrideSku, slotOf, valueOverride, type Rule } from "./rules";

const meta = { at: "2026-12-06T12:00:00.000Z", actor: "You" };
const run = (state: RulesState, ...actions: RulesAction[]) => actions.reduce((s, a) => applyRules(s, a, meta), state);
const FEED = "feed-ib-google";
const ib = catalogFor("shop-ib");
const published = publishedRuleset(initialRules(), FEED).rules;
const withIds = (rules: Rule[], extra: Rule[]) => extra.reduce((rs, r) => insertRule(rs, r, r.kind === "fixed" ? "first" : "last"), rules);

describe("overrides", () => {
  const offer = buildFeed(ib, published, "google-merchant").offers.find((o) => o.status === "valid")!;

  it("a value override wins over the shop's value for that SKU only", () => {
    const ov = { ...valueOverride(offer.sku, "title", "Jane Eyre, 2026 Harbour edition"), id: "ov-1" } as Rule;
    const b = buildFeed(ib, withIds(published, [ov]), "google-merchant");
    expect(b.byKey.get(offer.key)!.values.title).toMatchObject({ value: "Jane Eyre, 2026 Harbour edition", ruleId: "ov-1" });
    const other = b.offers.find((o) => o.status !== "excluded" && o.key !== offer.key)!;
    expect(other.values.title.ruleId).not.toBe("ov-1");
  });

  it("leaving one offer out excludes only that SKU", () => {
    const before = buildFeed(ib, published, "google-merchant");
    const lo = { ...leaveOut(offer.sku, "Rights not cleared"), id: "ov-2" } as Rule;
    const after = buildFeed(ib, withIds(published, [lo]), "google-merchant");
    expect(after.byKey.get(offer.key)).toMatchObject({ status: "excluded", excludedBy: "ov-2" });
    expect(after.counts.eligible).toBe(before.counts.eligible - 1);
  });

  it("knows which rules are overrides and says which SKU they're for", () => {
    const ov = valueOverride("JE-HB-004", "price", "34.00 USD");
    expect(overrideSku(ov)).toBe("JE-HB-004");
    expect(describeRule(ov)).toBe('"34.00 USD" for SKU JE-HB-004 only');
    expect(describeRule(leaveOut("JE-HB-004"))).toBe("Leave out SKU JE-HB-004");
    expect(isOverride({ kind: "fixed", attribute: "brand", value: "Harbour Classics" })).toBe(false);
  });

  it("works out the value the rules would give without an override", () => {
    const ov = { ...valueOverride(offer.sku, "title", "Changed"), id: "ov-1" } as Rule;
    const rules = withIds(published, [ov]);
    expect(attributeValue(rules, "title", offer.variant)).toBe("Changed");
    expect(attributeValue(rules, "title", offer.variant, "USD", new Set(["ov-1"]))).toBe(offer.values.title.value);
  });
});

describe("overrides in the draft", () => {
  it("a value override goes first among its attribute's rules", () => {
    const s = run(initialRules(), { type: "draft/addRule", feedId: FEED, rule: valueOverride("X-1", "title", "T"), position: "first" });
    const titles = openRuleset(s, FEED)!.rules.filter((r) => slotOf(r) === "title");
    expect(isOverride(titles[0])).toBe(true);
  });

  it("a bulk value goes last, so it only fills offers the other rules leave empty", () => {
    const fill = { kind: "fixed", attribute: "brand", value: "Harbour Classics" } as const;
    const s = run(initialRules(), { type: "draft/addRule", feedId: FEED, rule: fill });
    const draft = openRuleset(s, FEED)!.rules;
    const brands = draft.filter((r) => slotOf(r) === "brand");
    expect(brands.at(-1)).toMatchObject(fill);

    const before = buildFeed(ib, published, "google-merchant");
    const after = buildFeed(ib, draft, "google-merchant");
    const empty = before.offers.filter((o) => o.status !== "excluded" && !o.values.brand.value);
    expect(empty.length).toBeGreaterThan(0);
    for (const o of empty) expect(after.byKey.get(o.key)!.values.brand.value).toBe("Harbour Classics");
    const kept = before.offers.find((o) => o.values.brand?.value)!;
    expect(after.byKey.get(kept.key)!.values.brand.value).toBe(kept.values.brand.value);
  });

  it("removing a rule starts a draft without it, and leaves the published rules alone", () => {
    const target = published[0];
    const s = run(initialRules(), { type: "draft/removeRule", feedId: FEED, ruleId: target.id });
    expect(openRuleset(s, FEED)!.rules.some((r) => r.id === target.id)).toBe(false);
    expect(publishedRuleset(s, FEED).rules.some((r) => r.id === target.id)).toBe(true);
  });

  it("removing a rule that isn't there changes nothing", () => {
    const s = initialRules();
    expect(run(s, { type: "draft/removeRule", feedId: FEED, ruleId: "nope" })).toBe(s);
  });

  it("a change waiting for approval can't be edited", () => {
    const s = run(initialRules(), { type: "draft/start", feedId: FEED }, { type: "draft/submit", feedId: FEED, note: "", catalogRevision: 1 });
    expect(run(s, { type: "draft/removeRule", feedId: FEED, ruleId: published[0].id })).toBe(s);
  });
});
