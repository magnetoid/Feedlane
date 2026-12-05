import { PLUGINS } from "@/domain/plugins";
import type { PluginId, Run, SettingsState, WorkspacePluginSetting } from "@/domain/types";

export type { Run, RunStatus, Severity } from "@/domain/types";

/*
  Sample settings and run history for the dashboard until the Django API exists.

  It follows the plan's own example: one merchant with two shops on WooCommerce and Google,
  with Walmart and Janus turned on for only one of them. Feed counts, issues and offers are
  not stored here: the rules engine builds them from the sample catalog (./catalog.ts) and
  each feed's rules (./rulesets.ts).
*/

const MIN = 60_000;
const now = Date.now();
export const ago = (minutes: number) => new Date(now - minutes * MIN).toISOString();

/** Every plugin is allowed and off by default, apart from the ones the sample changes. */
function workspacePlugins(overrides: Partial<Record<PluginId, WorkspacePluginSetting>>): Record<PluginId, WorkspacePluginSetting> {
  return Object.fromEntries(
    PLUGINS.map((p) => [p.id, overrides[p.id] ?? { allowed: true, defaultOn: false }]),
  ) as Record<PluginId, WorkspacePluginSetting>;
}

export function initialSettings(): SettingsState {
  return {
    revision: 14,
    workspace: {
      id: "ws-irving",
      name: "Irving Books",
      paused: false,
      suspended: false,
      plugins: workspacePlugins({
        woocommerce: { allowed: true, defaultOn: true },
        "google-merchant": { allowed: true, defaultOn: true },
      }),
    },
    shops: [
      {
        id: "shop-ib",
        name: "Irving Books",
        domain: "irvingbooks.example",
        market: "United States",
        language: "English",
        currency: "USD",
        paused: false,
        plugins: {
          woocommerce: "default",
          "google-merchant": "default",
          "walmart-us": "on",
          janus: "on",
          "google-ads": "on",
          "walmart-connect": "on",
        },
        connections: {
          woocommerce: "connected",
          "walmart-us": "connected",
          "google-ads": "connected",
          "walmart-connect": "connected",
        },
        products: 642,
        variants: 1284,
        lastSyncedAt: ago(7),
      },
      {
        id: "shop-outlet",
        name: "Irving Books Outlet",
        domain: "outlet.irvingbooks.example",
        market: "United States",
        language: "English",
        currency: "USD",
        paused: false,
        plugins: { woocommerce: "default", "google-merchant": "default", "google-ads": "on" },
        connections: { woocommerce: "connected", "google-ads": "connected" },
        // The latest import, after 43 products were set to Draft or deleted. The feed's held runs come from it.
        products: 78,
        variants: 150,
        lastSyncedAt: ago(9),
      },
    ],
    feeds: [
      {
        id: "feed-ib-google",
        shopId: "shop-ib",
        destination: "google-merchant",
        name: "Irving Books on Google US",
        paused: false,
        delivery: "hosted-xml",
        hostedUrl: "https://feeds.feedlane.example/ws-irving/ib-google-us.xml",
        schedule: "Every 30 minutes",
        version: 212,
        lastGeneratedAt: ago(6),
        lastFetchedAt: ago(41),
      },
      {
        id: "feed-ib-walmart",
        shopId: "shop-ib",
        destination: "walmart-us",
        name: "Irving Books on Walmart US",
        paused: false,
        delivery: "api",
        schedule: "On change, reconciled hourly",
        version: 37,
        lastGeneratedAt: ago(12),
      },
      {
        id: "feed-outlet-google",
        shopId: "shop-outlet",
        destination: "google-merchant",
        name: "Outlet on Google US",
        paused: false,
        delivery: "hosted-xml",
        hostedUrl: "https://feeds.feedlane.example/ws-irving/outlet-google-us.xml",
        schedule: "Every 30 minutes",
        version: 96,
        lastGeneratedAt: ago(190),
        lastFetchedAt: ago(73),
      },
    ],
    audit: [
      {
        id: "chg-14",
        at: ago(60 * 26),
        actor: "Dana Irving",
        revision: 14,
        scope: "Irving Books",
        setting: "Janus",
        from: "Use workspace default",
        to: "On",
      },
      {
        id: "chg-13",
        at: ago(60 * 27),
        actor: "Dana Irving",
        revision: 13,
        scope: "Irving Books",
        setting: "Walmart Marketplace US",
        from: "Use workspace default",
        to: "On",
      },
    ],
  };
}

export const RUNS: Run[] = [
  { id: "run-1", feedId: "feed-ib-google", trigger: "Product change", startedAt: ago(6), durationSec: 48, status: "published", version: 212, offers: 1176 },
  { id: "run-2", feedId: "feed-ib-walmart", trigger: "Product change", startedAt: ago(12), durationSec: 95, status: "processing", version: 37, offers: 23, note: "Walmart is processing 23 updated SKUs." },
  { id: "run-3", feedId: "feed-outlet-google", trigger: "Schedule", startedAt: ago(9), durationSec: 15, status: "held", offers: 144, snapshot: "outlet-4187", note: "86 of 230 offers would drop out. Version 96 stayed live." },
  { id: "run-11", feedId: "feed-outlet-google", trigger: "Product change", startedAt: ago(39), durationSec: 17, status: "held", offers: 144, snapshot: "outlet-4187", note: "86 of 230 offers would drop out. Version 96 stayed live." },
  { id: "run-12", feedId: "feed-outlet-google", trigger: "Schedule", startedAt: ago(70), durationSec: 13, status: "no-change", offers: 230 },
  { id: "run-4", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(36), durationSec: 51, status: "published", version: 211, offers: 1171 },
  { id: "run-5", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(66), durationSec: 302, status: "failed", offers: 0, note: "WooCommerce timed out after 3 retries. Version 210 stayed live." },
  { id: "run-6", feedId: "feed-ib-walmart", trigger: "Schedule", startedAt: ago(72), durationSec: 88, status: "published", version: 36, offers: 389 },
  { id: "run-7", feedId: "feed-outlet-google", trigger: "Schedule", startedAt: ago(190), durationSec: 14, status: "published", version: 96, offers: 230 },
  { id: "run-8", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(60 * 5), durationSec: 47, status: "held", offers: 702, note: "41% of offers would have dropped out. Version 209 stayed live until the import was complete." },
  { id: "run-9", feedId: "feed-ib-google", trigger: "Rule change", startedAt: ago(60 * 26), durationSec: 55, status: "published", version: 209, offers: 1168, note: "Approved rules version 3: Exclude gift cards." },
  { id: "run-10", feedId: "feed-ib-walmart", trigger: "Rule change", startedAt: ago(60 * 27), durationSec: 140, status: "published", version: 35, offers: 380, note: "Approved rules version 2: Limit the first submissions to the pilot SKU list." },
];
