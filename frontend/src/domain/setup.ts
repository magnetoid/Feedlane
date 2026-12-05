import { plugin } from "./plugins";
import type { CatalogSpec, Feed, PluginId, SettingsState, Shop } from "./types";

/*
  Adding a shop: connect the store, import its products, choose where they go, then work
  through what's left. Feeds chosen during setup wait in the shop's setup until their
  starting rules are approved; only then do they join the shop's feeds and start running.
  Steps outside Feedlane (adding the feed URL in Merchant Center) are marked done by hand.
*/

export interface Market {
  name: string;
  code: string;
  currency: string;
  language: string;
}

export const MARKETS: Market[] = [
  { name: "United States", code: "US", currency: "USD", language: "English" },
  { name: "Canada", code: "CA", currency: "CAD", language: "English" },
  { name: "United Kingdom", code: "UK", currency: "GBP", language: "English" },
  { name: "Germany", code: "DE", currency: "EUR", language: "German" },
  { name: "Australia", code: "AU", currency: "AUD", language: "English" },
];

export const marketNamed = (name: string): Market => MARKETS.find((m) => m.name === name) ?? MARKETS[0];

/** Why a destination can't be chosen for this market, if it can't. */
export function destinationBlock(id: PluginId, market: Market): string | null {
  const def = plugin(id);
  if (def.stage !== "available") return "Not released yet";
  if (id === "walmart-us" && market.code !== "US") return "Sells in the United States only";
  return null;
}

/** Destinations a new shop can send to today. */
export const SETUP_DESTINATIONS: PluginId[] = ["google-merchant", "walmart-us"];

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

/** A store address as typed, without its scheme, path or trailing slash. */
export function cleanDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "");
}

export function isDomain(input: string): boolean {
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(cleanDomain(input));
}

/** A shop id and SKU prefix that no other shop uses. */
function uniqueIds(name: string, shops: Shop[]): { id: string; skuPrefix: string } {
  const base = slugify(name) || "shop";
  let id = `shop-${base}`;
  for (let n = 2; shops.some((s) => s.id === id); n++) id = `shop-${base}-${n}`;
  const initials =
    name
      .split(/\s+/)
      .map((w) => w[0] ?? "")
      .join("")
      .toUpperCase()
      .replace(/[^A-Z]/g, "")
      .slice(0, 3) || "NEW";
  // The sample's shops use no prefix and OUT-; added ones get their initials.
  const used = new Set(["", "OUT-", ...shops.map((s) => s.catalog?.skuPrefix ?? "")]);
  let skuPrefix = `${initials}-`;
  for (let n = 2; used.has(skuPrefix); n++) skuPrefix = `${initials}${n}-`;
  return { id, skuPrefix };
}

/** How the sample stands in for a store's import: a size that depends on its address, so each store differs. */
export function importSpec(name: string, domain: string, shops: Shop[]): CatalogSpec {
  const hash = [...cleanDomain(domain)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return { products: 48 + (hash % 40), skuPrefix: uniqueIds(name, shops).skuPrefix, isbnOffset: 1_000_000 * (shops.length + 1) };
}

export interface NewShopInput {
  name: string;
  domain: string;
  platform: PluginId;
  market: Market;
  destinations: PluginId[];
  catalog: CatalogSpec;
  variants: number;
  importedAt: string;
}

const CHANNEL_NAME: Partial<Record<PluginId, string>> = { "google-merchant": "Google", "walmart-us": "Walmart" };

/** The shop and the feeds it starts with, ready for "shop/add". */
export function newShop(input: NewShopInput, shops: Shop[], at: string): Shop {
  const { id } = uniqueIds(input.name, shops);
  const slug = id.replace(/^shop-/, "");
  const feeds: Feed[] = input.destinations.map((dest) => {
    const google = dest === "google-merchant";
    const marketCode = dest === "walmart-us" ? "US" : input.market.code;
    return {
      id: `feed-${slug}-${google ? "google" : "walmart"}`,
      shopId: id,
      destination: dest,
      name: `${input.name} on ${CHANNEL_NAME[dest] ?? plugin(dest).shortName} ${marketCode}`,
      paused: false,
      delivery: google ? "hosted-xml" : "api",
      hostedUrl: google ? `https://feeds.feedlane.example/ws-irving/${slug}-google-${marketCode.toLowerCase()}.xml` : undefined,
      schedule: google ? "Every 30 minutes" : "On change, reconciled hourly",
      currency: input.market.currency,
      version: 0,
      lastGeneratedAt: at,
    };
  });

  return {
    id,
    name: input.name.trim(),
    domain: cleanDomain(input.domain),
    market: input.market.name,
    language: input.market.language,
    currency: input.market.currency,
    paused: false,
    platform: input.platform,
    plugins: Object.fromEntries([input.platform, ...input.destinations].map((p) => [p, "on"])),
    connections: { [input.platform]: "connected" },
    products: input.catalog.products,
    variants: input.variants,
    lastSyncedAt: input.importedAt,
    addedAt: at,
    catalog: input.catalog,
    setup: { pendingFeeds: feeds, done: {} },
  };
}

/* ---------- What's left ---------- */

export type StepKind = "connect" | "import" | "approve" | "feed-url" | "authorise";
export type StepState = "done" | "todo" | "waiting";

export interface SetupStep {
  id: string;
  kind: StepKind;
  title: string;
  state: StepState;
  /** For a waiting step: what it waits on. */
  waitingOn?: string;
  feed?: Feed;
  /** Set once the feed has had its first rules approved. */
  live?: boolean;
}

export interface SetupSection {
  title: string;
  feed?: Feed;
  steps: SetupStep[];
}

export interface SetupProgress {
  sections: SetupSection[];
  done: number;
  total: number;
  complete: boolean;
}

/** The shop's feeds from setup: live ones and ones still waiting for their first approval. */
export function setupFeeds(settings: SettingsState, shop: Shop): { feed: Feed; live: boolean }[] {
  const live = settings.feeds.filter((f) => f.shopId === shop.id).map((feed) => ({ feed, live: true }));
  const pending = (shop.setup?.pendingFeeds ?? []).map((feed) => ({ feed, live: false }));
  return [...pending, ...live].sort((a, b) => a.feed.id.localeCompare(b.feed.id));
}

export function setupProgress(settings: SettingsState, shop: Shop): SetupProgress | null {
  if (!shop.setup) return null;
  const platform = plugin(shop.platform ?? "woocommerce");
  const sections: SetupSection[] = [
    {
      title: shop.name,
      steps: [
        {
          id: "connect",
          kind: "connect",
          title: `Connect ${platform.name}`,
          state: shop.connections[platform.id] === "connected" ? "done" : "todo",
        },
        { id: "import", kind: "import", title: "Import products", state: shop.variants > 0 ? "done" : "todo" },
      ],
    },
  ];

  for (const { feed, live } of setupFeeds(settings, shop)) {
    const steps: SetupStep[] = [
      { id: `approve:${feed.id}`, kind: "approve", title: "Approve the starting rules", state: live ? "done" : "todo", feed, live },
    ];
    if (feed.destination === "google-merchant") {
      const id = `feed-url:${feed.id}`;
      steps.push({
        id,
        kind: "feed-url",
        title: "Add the feed URL in Merchant Center",
        state: shop.setup.done[id] ? "done" : live ? "todo" : "waiting",
        waitingOn: "The URL serves the feed once its rules are approved.",
        feed,
        live,
      });
    }
    if (feed.destination === "walmart-us") {
      steps.unshift({
        id: `authorise:${feed.id}`,
        kind: "authorise",
        title: "Authorise your Walmart seller account",
        state: shop.connections["walmart-us"] === "connected" ? "done" : "todo",
        feed,
        live,
      });
    }
    sections.push({ title: feed.name, feed, steps });
  }

  const steps = sections.flatMap((s) => s.steps);
  const done = steps.filter((s) => s.state === "done").length;
  return { sections, done, total: steps.length, complete: done === steps.length };
}

/** Shops still being set up, with how far each has got. */
export function shopsInSetup(settings: SettingsState): { shop: Shop; progress: SetupProgress }[] {
  return settings.shops
    .map((shop) => ({ shop, progress: setupProgress(settings, shop) }))
    .filter((s): s is { shop: Shop; progress: SetupProgress } => !!s.progress && !s.progress.complete);
}
