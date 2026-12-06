import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { googleExport, initialChannel, walmartSnapshot } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { initialSettings } from "@/data/sample";
import { SNAPSHOTS, snapshotCatalog } from "@/data/runs";
import { googleResults, walmartResults } from "./channel";
import { listingFor, matchesSearch, needsAttention, productRows, type FeedContext, type ListingState } from "./products";
import { buildFeed } from "./rules";
import { publishedRuleset } from "./rulesets";
import { assessRun } from "./runs";
import type { Feed } from "./types";

const rules = initialRules();
const channel = initialChannel();
const feeds = initialSettings().feeds;
const feed = (id: string) => feeds.find((f) => f.id === id)!;
const on = { status: "on" as const, reason: "Active" };

function context(f: Feed, leaving = new Map()): FeedContext {
  const ruleset = publishedRuleset(rules, f.id).rules;
  const build = buildFeed(catalogFor(f.shopId), ruleset, f.destination);
  const results =
    f.destination === "google-merchant"
      ? googleResults(build, googleExport(f.id, channel.imports[f.id].exportId), channel.imports[f.id])
      : walmartResults(build, walmartSnapshot(), [], Date.now());
  return { feed: f, effective: on, rules: ruleset, build, channel: results, leaving };
}

const tally = (ctx: FeedContext) => {
  const counts: Partial<Record<ListingState, number>> = {};
  for (const v of catalogFor(ctx.feed.shopId)) {
    const s = listingFor(v.key, ctx).state;
    counts[s] = (counts[s] ?? 0) + 1;
  }
  return counts;
};

describe("where each product stands in a feed", () => {
  it("adds up to the Google lane for Irving Books", () => {
    expect(tally(context(feed("feed-ib-google")))).toEqual({ live: 1159, waiting: 5, problem: 12, fails: 36, "left-out": 72 });
  });

  it("adds up to the Walmart results, with the rest not on the pilot list", () => {
    expect(tally(context(feed("feed-ib-walmart")))).toEqual({ live: 372, waiting: 16, problem: 9, fails: 15, "left-out": 872 });
  });

  it("marks the outlet's drafted and deleted books as leaving with the held run", () => {
    const f = feed("feed-outlet-google");
    const ctx = context(f);
    const next = buildFeed(snapshotCatalog("outlet-4187"), ctx.rules, f.destination);
    const dropped = assessRun(ctx.build, next, f.destination, SNAPSHOTS["outlet-4187"].report).dropped;
    const leaving = new Map(dropped.flatMap((d) => d.keys.map((k) => [k, d.reason] as const)));
    expect(tally({ ...ctx, leaving }).leaving).toBe(86);
  });

  it("explains a disapproval and an exclusion in plain words", () => {
    const ctx = context(feed("feed-ib-google"));
    const disapproved = [...ctx.channel.items.values()].find((i) => i.issue === "price_mismatch")!;
    expect(listingFor(disapproved.key, ctx)).toMatchObject({ state: "problem", label: "Disapproved", detail: "Price on the product page doesn't match the feed." });
    const gift = catalogFor("shop-ib").find((v) => v.fields.category === "Gift cards")!;
    expect(listingFor(gift.key, ctx)).toMatchObject({ state: "left-out", detail: "Kept out by the rule for gift cards." });
  });

  it("a paused feed stops every listing in it", () => {
    const ctx = { ...context(feed("feed-ib-google")), effective: { status: "paused" as const, reason: "Paused for this feed" } };
    expect(tally(ctx)).toEqual({ stopped: 1284 });
  });
});

describe("product rows", () => {
  const ctxs = [context(feed("feed-ib-google")), context(feed("feed-ib-walmart"))];
  const rows = productRows(catalogFor("shop-ib"), "shop-ib", ctxs);

  it("has one row per product, with a listing for each of the shop's feeds", () => {
    expect(rows).toHaveLength(1284);
    expect(rows.every((r) => r.listings.length === 2)).toBe(true);
  });

  it("needs attention when any channel has a problem", () => {
    const attention = rows.filter(needsAttention);
    expect(attention.length).toBeGreaterThan(0);
    expect(attention.every((r) => r.listings.some((l) => ["problem", "fails", "leaving"].includes(l.state)))).toBe(true);
  });

  it("finds a product by name, SKU or ISBN", () => {
    const row = rows.find((r) => r.sku === "MM-HB-001")!;
    expect(matchesSearch(row, "middlemarch")).toBe(true);
    expect(matchesSearch(row, "mm-hb")).toBe(true);
    expect(matchesSearch(row, row.variant.fields.isbn.slice(-6))).toBe(true);
    expect(matchesSearch(row, "dracula")).toBe(false);
  });
});
