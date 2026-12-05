import { describe, expect, it } from "vitest";
import { initialSettings } from "@/data/sample";
import { applySettings, type SettingsAction } from "./reducer";
import { effectiveFeed, effectivePlugin, effectiveShop, impactOf, isEmptyImpact, REASONS } from "./effective";
import type { SettingsState } from "./types";

const meta = { at: "2026-12-05T12:00:00.000Z", actor: "Test" };
const apply = (state: SettingsState, ...actions: SettingsAction[]) =>
  actions.reduce((s, a) => applySettings(s, a, meta), state);

describe("the plan's example", () => {
  // Two shops on WooCommerce and Google; Walmart and Janus on for one of them.
  const base = initialSettings();

  it("starts with every feed live", () => {
    for (const feed of base.feeds) expect(effectiveFeed(base, feed.id).status).toBe("on");
  });

  it("turning Walmart off for a shop stops only its Walmart feed", () => {
    const after = apply(base, { type: "shop/setPlugin", shopId: "shop-ib", pluginId: "walmart-us", choice: "off" });
    expect(effectiveFeed(after, "feed-ib-walmart")).toEqual({ status: "off", reason: "Walmart is off for this shop" });
    expect(effectiveFeed(after, "feed-ib-google").status).toBe("on");
    expect(effectiveFeed(after, "feed-outlet-google").status).toBe("on");
    expect(effectivePlugin(after, "shop-ib", "janus").status).toBe("on");
  });

  it("pausing a shop pauses its feeds and Janus, and the other shop keeps publishing", () => {
    const after = apply(base, { type: "shop/setPaused", shopId: "shop-ib", paused: true });
    expect(effectiveFeed(after, "feed-ib-google")).toEqual({ status: "paused", reason: REASONS.shopPaused });
    expect(effectiveFeed(after, "feed-ib-walmart")).toEqual({ status: "paused", reason: REASONS.shopPaused });
    expect(effectivePlugin(after, "shop-ib", "janus")).toEqual({ status: "paused", reason: REASONS.shopPaused });
    expect(effectiveFeed(after, "feed-outlet-google").status).toBe("on");
  });
});

describe("precedence", () => {
  const base = initialSettings();

  it("a workspace ban wins over a shop that turned the plugin on", () => {
    const after = apply(base, { type: "workspace/setPluginAllowed", pluginId: "walmart-us", allowed: false });
    expect(effectivePlugin(after, "shop-ib", "walmart-us")).toEqual({ status: "off", reason: REASONS.notAllowed });
    expect(effectiveFeed(after, "feed-ib-walmart").reason).toBe("Walmart isn't allowed in this workspace");
  });

  it("a paused workspace pauses every shop, plugin and feed", () => {
    const after = apply(base, { type: "workspace/setPaused", paused: true });
    for (const shop of after.shops) expect(effectiveShop(after, shop.id).reason).toBe(REASONS.workspacePaused);
    for (const feed of after.feeds) expect(effectiveFeed(after, feed.id).status).toBe("paused");
  });

  it("a platform suspension can't be lifted by resuming the workspace", () => {
    const suspended = { ...base, workspace: { ...base.workspace, suspended: true, paused: true } };
    const after = apply(suspended, { type: "workspace/setPaused", paused: false });
    expect(after.workspace.paused).toBe(false);
    expect(effectiveShop(after, "shop-ib")).toEqual({ status: "paused", reason: REASONS.suspended });
  });

  it("'Use workspace default' follows the workspace default", () => {
    // The outlet uses the default for Janus, which is off.
    expect(effectivePlugin(base, "shop-outlet", "janus")).toEqual({ status: "off", reason: REASONS.offByDefault });
    const after = apply(base, { type: "workspace/setPluginDefault", pluginId: "janus", defaultOn: true });
    expect(effectivePlugin(after, "shop-outlet", "janus")).toEqual({ status: "on", reason: REASONS.onByDefault });
  });

  it("a paused feed only affects itself", () => {
    const after = apply(base, { type: "feed/setPaused", feedId: "feed-ib-google", paused: true });
    expect(effectiveFeed(after, "feed-ib-google")).toEqual({ status: "paused", reason: REASONS.feedPaused });
    expect(effectiveFeed(after, "feed-ib-walmart").status).toBe("on");
  });

  it("a paused parent wins over a paused feed's own reason", () => {
    const after = apply(
      base,
      { type: "feed/setPaused", feedId: "feed-ib-google", paused: true },
      { type: "workspace/setPaused", paused: true },
    );
    expect(effectiveFeed(after, "feed-ib-google").reason).toBe(REASONS.workspacePaused);
  });
});

describe("dependencies and connections", () => {
  const base = initialSettings();

  it("blocks destinations when the WooCommerce connection is missing", () => {
    const state = structuredClone(base);
    state.shops[0].connections.woocommerce = "missing";
    expect(effectiveFeed(state, "feed-ib-google")).toEqual({ status: "blocked", reason: "WooCommerce connection required" });
    expect(effectiveFeed(state, "feed-ib-walmart").status).toBe("blocked");
  });

  it("blocks destinations when the WooCommerce source is turned off", () => {
    const after = apply(base, { type: "shop/setPlugin", shopId: "shop-ib", pluginId: "woocommerce", choice: "off" });
    expect(effectiveFeed(after, "feed-ib-google")).toEqual({ status: "blocked", reason: "WooCommerce is off for this shop" });
  });

  it("blocks Walmart until the seller authorisation is in place", () => {
    const after = apply(base, { type: "shop/setPlugin", shopId: "shop-outlet", pluginId: "walmart-us", choice: "on" });
    expect(effectivePlugin(after, "shop-outlet", "walmart-us")).toEqual({
      status: "blocked",
      reason: "Walmart seller authorisation required",
    });
  });
});

describe("impact of a change", () => {
  const base = initialSettings();

  it("turning Janus off reaches no feeds", () => {
    const after = apply(base, { type: "shop/setPlugin", shopId: "shop-ib", pluginId: "janus", choice: "off" });
    const impact = impactOf(base, after);
    expect(impact.feeds).toHaveLength(0);
    expect(impact.plugins.map((p) => p.item.pluginId)).toEqual(["janus"]);
  });

  it("pausing the workspace lists both shops and all three feeds", () => {
    const after = apply(base, { type: "workspace/setPaused", paused: true });
    const impact = impactOf(base, after);
    expect(impact.shops).toHaveLength(2);
    expect(impact.feeds).toHaveLength(3);
  });

  it("a change that alters nothing has no impact", () => {
    const after = apply(base, { type: "workspace/setPluginDefault", pluginId: "walmart-us", defaultOn: false });
    expect(isEmptyImpact(impactOf(base, after))).toBe(true);
  });
});

describe("recording changes", () => {
  const base = initialSettings();

  it("bumps the revision and records the previous value", () => {
    const after = apply(base, { type: "shop/setPlugin", shopId: "shop-ib", pluginId: "walmart-us", choice: "off" });
    expect(after.revision).toBe(base.revision + 1);
    expect(after.audit[0]).toMatchObject({
      revision: base.revision + 1,
      scope: "Irving Books",
      setting: "Walmart Marketplace US",
      from: "On",
      to: "Off",
      actor: "Test",
    });
  });

  it("ignores a change to the value already saved", () => {
    const after = apply(base, { type: "shop/setPaused", shopId: "shop-ib", paused: false });
    expect(after).toBe(base);
  });
});
