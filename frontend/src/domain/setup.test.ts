import { describe, expect, it } from "vitest";
import { addedShopCatalog, catalogFor, registerCatalog } from "@/data/catalog";
import { templateFor } from "@/data/rulesets";
import { initialSettings } from "@/data/sample";
import { effectiveFeed } from "./effective";
import { applySettings } from "./reducer";
import { buildFeed } from "./rules";
import { applyRules, publishedRuleset } from "./rulesets";
import type { PluginId } from "./types";
import { cleanDomain, destinationBlock, importSpec, isDomain, MARKETS, newShop, setupProgress, shopsInSetup } from "./setup";

const meta = { at: new Date().toISOString(), actor: "You" };
const us = MARKETS[0];

function added(destinations: PluginId[] = ["google-merchant", "walmart-us"]) {
  const settings = initialSettings();
  const domain = "kids.irvingbooks.example";
  const spec = importSpec("Irving Books Kids", domain, settings.shops);
  const catalog = addedShopCatalog(domain, spec);
  const shop = newShop(
    {
      name: "Irving Books Kids",
      domain: `https://${domain}/`,
      platform: "woocommerce",
      market: us,
      destinations,
      catalog: spec,
      variants: catalog.length,
      importedAt: meta.at,
    },
    settings.shops,
    meta.at,
  );
  return { settings: applySettings(settings, { type: "shop/add", shop }, meta), shop, catalog };
}

describe("adding a shop", () => {
  it("cleans the store address and checks it looks like one", () => {
    expect(cleanDomain(" HTTPS://Kids.IrvingBooks.example/shop/ ")).toBe("kids.irvingbooks.example");
    expect(isDomain("kids.irvingbooks.example")).toBe(true);
    expect(isDomain("not a store")).toBe(false);
  });

  it("gives the shop its own id and SKU prefix, and keeps its feeds out until approved", () => {
    const { settings, shop } = added();
    expect(shop).toMatchObject({ id: "shop-irving-books-kids", domain: "kids.irvingbooks.example", platform: "woocommerce" });
    expect(shop.catalog?.skuPrefix).toBe("IBK-");
    expect(shop.plugins).toEqual({ woocommerce: "on", "google-merchant": "on", "walmart-us": "on" });
    expect(shop.setup?.pendingFeeds.map((f) => f.name)).toEqual(["Irving Books Kids on Google US", "Irving Books Kids on Walmart US"]);
    expect(settings.shops).toHaveLength(3);
    expect(settings.feeds).toHaveLength(3);
    expect(settings.audit[0]).toMatchObject({ scope: "Irving Books Kids", setting: "Shop", to: "Added" });
  });

  it("a second shop with the same name gets ids of its own", () => {
    const { settings } = added();
    const again = newShop(
      { name: "Irving Books Kids", domain: "kids2.example", platform: "woocommerce", market: us, destinations: [], catalog: importSpec("Irving Books Kids", "kids2.example", settings.shops), variants: 1, importedAt: meta.at },
      settings.shops,
      meta.at,
    );
    expect(again.id).toBe("shop-irving-books-kids-2");
    expect(again.catalog?.skuPrefix).toBe("IBK2-");
  });

  it("offers Walmart only for the United States", () => {
    expect(destinationBlock("walmart-us", us)).toBeNull();
    expect(destinationBlock("walmart-us", MARKETS.find((m) => m.code === "DE")!)).toBe("Sells in the United States only");
    expect(destinationBlock("amazon", us)).toBe("Not released yet");
  });

  it("generates the same stand-in catalog for the same store, with no SKU shared with the sample", () => {
    const { shop, catalog } = added();
    registerCatalog(shop.id, shop.domain, shop.catalog!);
    expect(catalogFor(shop.id).map((v) => v.key)).toEqual(catalog.map((v) => v.key));
    const sampleKeys = new Set(catalogFor("shop-ib").map((v) => v.key));
    expect(catalog.some((v) => sampleKeys.has(v.key))).toBe(false);
    expect(catalog.every((v) => v.key.startsWith("IBK-"))).toBe(true);
  });
});

describe("what's left after adding a shop", () => {
  it("starts with the store connected and imported, and every feed step to do", () => {
    const { settings, shop } = added();
    const p = setupProgress(settings, settings.shops.find((s) => s.id === shop.id)!)!;
    expect(p.sections.map((s) => s.steps.map((st) => [st.kind, st.state]))).toEqual([
      [
        ["connect", "done"],
        ["import", "done"],
      ],
      [
        ["approve", "todo"],
        ["feed-url", "waiting"],
      ],
      [
        ["authorise", "todo"],
        ["approve", "todo"],
      ],
    ]);
    expect([p.done, p.total, p.complete]).toEqual([2, 6, false]);
    expect(shopsInSetup(settings).map((s) => s.shop.id)).toEqual([shop.id]);
  });

  it("approving the starting rules publishes version 1 and the feed joins the shop's feeds", () => {
    const { settings, shop, catalog } = added(["google-merchant"]);
    const feed = shop.setup!.pendingFeeds[0];
    const template = templateFor(feed.destination, "ibk");
    const build = buildFeed(catalog, template.rules, feed.destination, feed.currency);
    const rules = applyRules(
      { rulesets: [], runs: [], seq: 1 },
      { type: "ruleset/publishFirst", feedId: feed.id, rules: template.rules, template: template.name, offers: build.counts.valid },
      meta,
    );
    expect(publishedRuleset(rules, feed.id)).toMatchObject({ version: 1, approvedBy: "You" });
    expect(rules.runs[0]).toMatchObject({ feedId: feed.id, status: "published", version: 1, offers: build.counts.valid });

    const next = applySettings(settings, { type: "feed/add", feedId: feed.id }, meta);
    expect(next.feeds.find((f) => f.id === feed.id)).toMatchObject({ version: 1, currency: "USD" });
    expect(next.shops.find((s) => s.id === shop.id)!.setup!.pendingFeeds).toHaveLength(0);
    expect(effectiveFeed(next, feed.id).status).toBe("on");

    const p = setupProgress(next, next.shops.find((s) => s.id === shop.id)!)!;
    expect(p.sections[1].steps.map((st) => st.state)).toEqual(["done", "todo"]);
  });

  it("the starting rules leave a few offers for the merchant to fix", () => {
    const { shop, catalog } = added(["google-merchant"]);
    const feed = shop.setup!.pendingFeeds[0];
    const build = buildFeed(catalog, templateFor(feed.destination, "ibk").rules, feed.destination);
    expect(build.counts.valid).toBeGreaterThan(build.counts.source * 0.8);
    expect(build.issues.length).toBeGreaterThan(0);
  });

  it("is complete once Walmart is authorised, both feeds are approved and the URL is added", () => {
    let { settings } = added();
    const { shop } = added();
    settings = applySettings(settings, { type: "shop/connect", shopId: shop.id, pluginId: "walmart-us" }, meta);
    for (const f of shop.setup!.pendingFeeds) settings = applySettings(settings, { type: "feed/add", feedId: f.id }, meta);
    settings = applySettings(
      settings,
      { type: "setup/markDone", shopId: shop.id, stepId: `feed-url:${shop.setup!.pendingFeeds[0].id}`, label: "Feed URL added in Merchant Center" },
      meta,
    );
    const p = setupProgress(settings, settings.shops.find((s) => s.id === shop.id)!)!;
    expect([p.done, p.total, p.complete]).toEqual([6, 6, true]);
    expect(shopsInSetup(settings)).toHaveLength(0);
    expect(settings.audit.slice(0, 4).map((a) => a.setting)).toEqual([
      "Feed URL added in Merchant Center",
      "Feed",
      "Feed",
      "Walmart seller authorisation",
    ]);
  });

  it("the sample's shops have no setup", () => {
    const settings = initialSettings();
    expect(settings.shops.map((s) => setupProgress(settings, s))).toEqual([null, null]);
  });
});
