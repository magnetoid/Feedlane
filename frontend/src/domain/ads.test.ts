import { describe, expect, it } from "vitest";
import { AD_DAYS, sampleCampaigns } from "@/data/ads";
import { catalogFor } from "@/data/catalog";
import { googleExport, initialChannel } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { SNAPSHOTS, snapshotCatalog } from "@/data/runs";
import { adProblem, adReach, adResultOf, dailyTotals, periods, productResults, roas, totals, withAdResults } from "./ads";
import { CHANNEL_ISSUES, googleResults } from "./channel";
import { buildFeed, insertRule, type Rule } from "./rules";
import { publishedRuleset } from "./rulesets";
import { assessRun } from "./runs";

const campaigns = sampleCampaigns();
const rules = initialRules();
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

describe("sample ad results", () => {
  it("has four campaigns over the same 60 days, ending yesterday", () => {
    expect(campaigns.map((c) => c.id)).toEqual(["cmp-ib-shopping", "cmp-ib-pmax", "cmp-outlet-shopping", "cmp-ib-walmart-sp"]);
    for (const c of campaigns) {
      expect(c.days).toHaveLength(AD_DAYS);
      expect(c.days.map((d) => d.date)).toEqual(campaigns[0].days.map((d) => d.date));
    }
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(campaigns[0].days.at(-1)!.date).toBe(yesterday.toLocaleDateString("en-CA"));
  });

  it("splits each campaign's spend and sales across its products in full", () => {
    for (const c of campaigns) {
      close(c.products.reduce((n, p) => n + p.spend, 0), 1);
      close(c.products.reduce((n, p) => n + p.sales, 0), 1);
    }
  });

  it("product figures add up to the campaign totals for any period", () => {
    for (const range of [7, 30]) {
      const all = totals(campaigns.flatMap((c) => periods(c, range).current));
      const byProduct = productResults(campaigns, range);
      close(byProduct.reduce((n, p) => n + p.spend, 0), all.spend);
      close(byProduct.reduce((n, p) => n + p.sales, 0), all.sales);
      close(totals(dailyTotals(campaigns, range)).spend, all.spend);
    }
  });

  it("merges a product advertised by two campaigns into one row", () => {
    const top = productResults(campaigns, 30);
    const both = top.find((p) => p.campaignIds.length === 2)!;
    expect(both.feedId).toBe("feed-ib-google");
    expect(both.campaignIds).toEqual(["cmp-ib-shopping", "cmp-ib-pmax"]);
  });

  it("compares a period with the one before it", () => {
    const { current, previous } = periods(campaigns[0], 30);
    expect(current).toHaveLength(30);
    expect(previous).toHaveLength(30);
    expect(previous.at(-1)!.date < current[0].date).toBe(true);
    expect(roas(totals(current))).toBeGreaterThan(4);
  });
});

describe("spend on offers with a problem now", () => {
  const ibGoogle = buildFeed(catalogFor("shop-ib"), publishedRuleset(rules, "feed-ib-google").rules, "google-merchant");
  const imp = initialChannel().imports["feed-ib-google"];
  const results = googleResults(ibGoogle, googleExport("feed-ib-google", imp.exportId), imp);

  const outletRules = publishedRuleset(rules, "feed-outlet-google").rules;
  const outletLive = buildFeed(catalogFor("shop-outlet"), outletRules, "google-merchant");
  const outletNext = buildFeed(snapshotCatalog("outlet-4187"), outletRules, "google-merchant");
  const dropped = new Map(
    assessRun(outletLive, outletNext, "google-merchant", SNAPSHOTS["outlet-4187"].report).dropped.flatMap((d) =>
      d.keys.map((k) => [k, d.reason] as const),
    ),
  );

  const problemOf = (feedId: string, key: string) => {
    if (feedId === "feed-outlet-google")
      return adProblem({ offer: outletLive.byKey.get(key), destination: "google-merchant", leaving: dropped.get(key) });
    const item = results.items.get(key);
    return adProblem({
      offer: ibGoogle.byKey.get(key),
      destination: "google-merchant",
      item,
      issue: item?.issue ? CHANNEL_ISSUES[item.issue] : undefined,
    });
  };

  it("flags disapproved and out-of-stock offers among Irving Books' top Google spend", () => {
    const google = campaigns.filter((c) => c.feedId === "feed-ib-google");
    const top = productResults(google, 30).slice(0, 12);
    const kinds = top.map((p) => problemOf(p.feedId, p.key)?.kind).filter(Boolean);
    expect(kinds.filter((k) => k === "disapproved")).toHaveLength(3);
    expect(kinds.filter((k) => k === "out-of-stock")).toHaveLength(2);
    expect(kinds.filter((k) => k === "invalid")).toHaveLength(1);
  });

  it("advertises no ebooks on Google, since the template keeps them out of Shopping ads", () => {
    const google = campaigns.filter((c) => c.plugin === "google-ads");
    expect(google.flatMap((c) => c.products).filter((p) => p.key.includes("-EB-"))).toEqual([]);
  });

  it("has no problems on Walmart beyond the one out-of-stock book", () => {
    const walmart = buildFeed(catalogFor("shop-ib"), publishedRuleset(rules, "feed-ib-walmart").rules, "walmart-us");
    const sp = campaigns.filter((c) => c.plugin === "walmart-connect");
    const problems = productResults(sp, 30)
      .map((p) => adProblem({ offer: walmart.byKey.get(p.key), destination: "walmart-us" })?.kind)
      .filter(Boolean);
    expect(problems).toEqual(["out-of-stock"]);
  });

  it("flags the outlet's drafted annotated editions that the held run keeps advertising", () => {
    const outlet = campaigns.filter((c) => c.feedId === "feed-outlet-google");
    const flagged = productResults(outlet, 30)
      .map((p) => ({ p, problem: problemOf(p.feedId, p.key) }))
      .filter((r) => r.problem);
    expect(flagged).toHaveLength(4);
    for (const { p, problem } of flagged) {
      expect(problem).toMatchObject({ kind: "leaving", label: "Draft in the shop", severity: "warning" });
      expect(outletLive.byKey.get(p.key)!.variant.fields.title).toMatch(/Annotated Edition$/);
    }
  });

  it("puts a missing or failing offer ahead of anything else", () => {
    expect(adProblem({ offer: undefined, destination: "google-merchant" })?.kind).toBe("not-sent");
    const invalid = { ...ibGoogle.offers[0], status: "invalid" as const };
    expect(adProblem({ offer: invalid, destination: "google-merchant", leaving: "draft" })?.kind).toBe("invalid");
    expect(adProblem({ offer: ibGoogle.offers.find((o) => o.status === "valid")!, destination: "google-merchant" })).toBeUndefined();
  });
});

describe("feed tools for ads", () => {
  const build = buildFeed(catalogFor("shop-ib"), publishedRuleset(rules, "feed-ib-google").rules, "google-merchant");
  const reach = adReach(build);
  const sent = build.offers.filter((o) => o.status === "valid" || o.status === "warning");

  it("keeps ebooks out of Shopping ads but in free listings", () => {
    expect(reach.sent).toBe(1176);
    expect(reach.freeOnly).toBe(sent.filter((o) => o.variant.fields.edition === "Ebook").length);
    expect(reach.freeOnly).toBeGreaterThan(0);
    expect(reach.adsAndFree + reach.freeOnly).toBe(reach.sent);
  });

  it("labels every offer with its edition, and bestsellers and gift editions on the second label", () => {
    const [edition, group, ...unused] = reach.labels;
    expect(edition.set).toBe(1176);
    expect(edition.values.map((v) => v.value).sort()).toEqual(["Audiobook", "Ebook", "Hardback", "Paperback"]);
    const bestsellers = sent.filter((o) => o.variant.fields.tags.includes("bestseller")).length;
    expect(bestsellers).toBeGreaterThan(20);
    expect(group.values.find((v) => v.value === "bestseller")?.count).toBe(bestsellers);
    expect(group.values.find((v) => v.value === "gift")?.count).toBeGreaterThan(0);
    expect(unused.every((l) => l.set === 0)).toBe(true);
  });

  it("leaves the Walmart pilot list as it was", () => {
    const walmart = buildFeed(catalogFor("shop-ib"), publishedRuleset(rules, "feed-ib-walmart").rules, "walmart-us");
    expect(walmart.counts.eligible).toBe(412);
  });
});

describe("ad results as a field", () => {
  const m = (spend: number, sales: number, orders: number) => ({ spend, sales, orders, clicks: 0, impressions: 0 });

  it("sorts a product by its return and orders", () => {
    expect(adResultOf(m(0, 0, 0))).toBeUndefined();
    expect(adResultOf(m(40, 220, 9))).toBe("top-seller");
    expect(adResultOf(m(40, 220, 3))).toBe("steady");
    expect(adResultOf(m(40, 60, 4))).toBe("low-return");
    expect(adResultOf(m(10, 12, 1))).toBe("steady");
  });

  const google = productResults(campaigns.filter((c) => c.feedId === "feed-ib-google"), 30);
  const catalog = withAdResults(catalogFor("shop-ib"), google);

  it("fills the field for advertised products only", () => {
    const filled = catalog.filter((v) => v.fields.adResults);
    expect(filled).toHaveLength(google.length);
    const count = (result: string) => filled.filter((v) => v.fields.adResults === result).length;
    expect(count("top-seller")).toBeGreaterThan(5);
    expect(count("low-return")).toBeGreaterThan(5);
    expect(catalogFor("shop-ib").every((v) => v.fields.adResults === "")).toBe(true);
  });

  it("a label rule on it changes labels, and nothing a channel checks", () => {
    const published = publishedRuleset(rules, "feed-ib-google").rules;
    const label: Rule = { id: "ads-label", kind: "field", attribute: "custom_label_2", from: "adResults" };
    const before = buildFeed(catalog, published, "google-merchant");
    const after = buildFeed(catalog, insertRule(published, label), "google-merchant");
    expect(after.counts).toEqual(before.counts);
    expect(adReach(after).labels[2].set).toBe(google.filter((p) => after.byKey.get(p.key)?.status !== "invalid").length);
    expect(adReach(after).labels[2].values.map((v) => v.value).sort()).toEqual(["low-return", "steady", "top-seller"]);
  });
});
