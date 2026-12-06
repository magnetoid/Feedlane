import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { googleExport, initialChannel, NEWER_EXPORT, sampleSubmissions, walmartSnapshot } from "@/data/channel";
import { initialRules, JANUS_PROPOSALS } from "@/data/rulesets";
import { applyChannel, googleResults, walmartResults } from "./channel";
import { buildFeed, insertRule, type Rule } from "./rules";
import { publishedRuleset } from "./rulesets";

const rules = initialRules();
const ib = catalogFor("shop-ib");
const ibGoogle = buildFeed(ib, publishedRuleset(rules, "feed-ib-google").rules, "google-merchant");
const ibWalmart = buildFeed(ib, publishedRuleset(rules, "feed-ib-walmart").rules, "walmart-us");
const outlet = buildFeed(catalogFor("shop-outlet"), publishedRuleset(rules, "feed-outlet-google").rules, "google-merchant");
const channel = initialChannel();
const meta = { at: new Date().toISOString(), actor: "You" };
const groupSize = (r: ReturnType<typeof googleResults>, code: string) => r.groups.find((g) => g.code === code)?.offerKeys.length ?? 0;

describe("Google results from an issues export", () => {
  const imp = channel.imports["feed-ib-google"];

  it("splits the 1,176 offers served into approved, pending and disapproved", () => {
    const r = googleResults(ibGoogle, googleExport("feed-ib-google", imp.exportId), imp);
    expect(r.sent).toBe(1176);
    expect(r.counts).toEqual({ approved: 1159, pending: 5, disapproved: 12 });
    expect(r.accepted).toBe(1159);
    expect(groupSize(r, "price_mismatch")).toBe(7);
    expect(groupSize(r, "landing_page")).toBe(3);
    expect(groupSize(r, "image_overlay")).toBe(2);
  });

  it("treats offers added since the export as pending", () => {
    const p = JANUS_PROPOSALS.find((x) => x.code === "gtin_missing")!;
    const withIsbn = insertRule(publishedRuleset(rules, "feed-ib-google").rules, { ...p.rule, id: "isbn" } as Rule);
    const r = googleResults(buildFeed(ib, withIsbn, "google-merchant"), googleExport("feed-ib-google", imp.exportId), imp);
    expect(r.sent).toBe(1188);
    expect(r.counts.pending).toBe(17);
    expect(r.accepted).toBe(1159);
  });

  it("a newer export clears four price mismatches and the pending offers", () => {
    const next = applyChannel(channel, { type: "google/import", feedId: "feed-ib-google", exportId: NEWER_EXPORT }, meta);
    const imported = next.imports["feed-ib-google"];
    expect(imported.importedBy).toBe("You");
    const r = googleResults(ibGoogle, googleExport("feed-ib-google", imported.exportId), imported);
    expect(r.counts).toEqual({ approved: 1168, disapproved: 8 });
    expect(groupSize(r, "price_mismatch")).toBe(3);
  });

  it("the outlet has two availability mismatches", () => {
    const o = channel.imports["feed-outlet-google"];
    const r = googleResults(outlet, googleExport("feed-outlet-google", o.exportId), o);
    expect(r.counts).toEqual({ approved: 228, disapproved: 2 });
  });
});

describe("Walmart item results", () => {
  const now = Date.now();

  it("accounts for every one of the 397 offers sent", () => {
    const r = walmartResults(ibWalmart, walmartSnapshot(), [], now);
    expect(r.sent).toBe(397);
    expect(r.counts).toEqual({ live: 372, accepted: 6, processing: 8, retrying: 2, unpublished: 6, rejected: 3 });
    expect(r.groups.map((g) => [g.code, g.offerKeys.length])).toEqual([
      ["image_download", 3],
      ["unpublished_price", 3],
      ["unpublished_image", 2],
      ["unpublished_end_date", 1],
      ["system_error", 2],
    ]);
  });

  it("sample submissions add up to the item results", () => {
    const subs = sampleSubmissions("feed-ib-walmart");
    const setup = subs.find((s) => s.kind === "item_setup" && !s.reason)!;
    expect(setup.result).toEqual({ accepted: 12, rejected: 3, errors: 2 });
    expect(setup.keys).toHaveLength(17);
  });

  it("resubmitting sends only the affected SKUs, which process and then come back accepted", () => {
    const before = walmartResults(ibWalmart, walmartSnapshot(), [], now);
    const keys = before.groups.find((g) => g.code === "image_download")!.offerKeys;
    const next = applyChannel(channel, { type: "walmart/resubmit", feedId: "feed-ib-walmart", keys, reason: "resubmit" }, meta);
    const sub = next.submissions[0];
    expect(sub.items).toBe(3);
    expect(sub.walmartFeedId).toMatch(/^[0-9A-F]{32}$/);

    const during = walmartResults(ibWalmart, walmartSnapshot(), next.submissions, Date.parse(meta.at) + 1000);
    expect(during.counts.rejected).toBeUndefined();
    expect(during.counts.processing).toBe(11);

    const after = walmartResults(ibWalmart, walmartSnapshot(), next.submissions, Date.parse(meta.at) + 60_000);
    expect(after.counts.processing).toBe(8);
    expect(after.counts.accepted).toBe(9);
    expect(after.groups.map((g) => g.code)).toEqual(["unpublished_price", "unpublished_image", "unpublished_end_date", "system_error"]);
  });

  it("ignores an empty resubmission", () => {
    expect(applyChannel(channel, { type: "walmart/resubmit", feedId: "feed-ib-walmart", keys: [], reason: "retry" }, meta)).toBe(channel);
  });
});
