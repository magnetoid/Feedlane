/*
  Feedlane's settings model, as the plan's core will own it:
  workspace → shops → plugins in each shop → feeds.

  The dashboard keeps this in the browser on sample data for now. The shapes are meant to
  match what the Django API will return, so the effective-state rules in ./effective.ts
  can be checked against the backend later.
*/

export type PluginId =
  // Sources: shop platforms and files
  | "woocommerce"
  | "shopify"
  | "bigcommerce"
  | "wix"
  | "squarespace"
  | "ecwid"
  | "magento"
  | "prestashop"
  | "shopware"
  | "opencart"
  | "medusa"
  | "adobe-commerce"
  | "salesforce-commerce"
  | "commercetools"
  | "file-import"
  | "google-sheets"
  // Marketplaces
  | "walmart-us"
  | "amazon"
  | "ebay"
  | "etsy"
  | "target-plus"
  | "best-buy"
  | "wayfair"
  | "newegg"
  | "abebooks"
  | "kaufland"
  | "bol"
  | "allegro"
  | "mercado-libre"
  | "zalando"
  | "otto"
  | "cdiscount"
  | "fnac"
  | "empik"
  | "rakuten"
  | "back-market"
  | "reverb"
  | "onbuy"
  | "fruugo"
  | "shopee"
  | "lazada"
  | "flipkart"
  | "noon"
  | "trendyol"
  | "emag"
  // Shopping channels
  | "google-merchant"
  | "meta-catalog"
  | "microsoft-merchant"
  | "pinterest"
  | "tiktok"
  | "snapchat"
  | "idealo"
  | "pricerunner"
  | "ceneo"
  // Paid ads
  | "google-ads"
  | "walmart-connect"
  | "meta-ads"
  | "microsoft-ads"
  | "amazon-ads"
  | "pinterest-ads"
  | "tiktok-ads"
  | "snapchat-ads"
  | "criteo"
  // Features
  | "janus"
  | "category-mapping"
  | "translations"
  | "title-tests"
  | "stock-sync"
  | "alerts"
  | "order-import"
  | "repricing";

/** "channel" is a shopping channel: a product catalog for free listings and the ads that run on it. */
export type PluginCategory = "source" | "marketplace" | "channel" | "ads" | "feature";

/** "available" plugins work today; the others can be switched on and start when they're released. */
export type PluginStage = "available" | "next" | "planned";

export interface PluginDef {
  id: PluginId;
  name: string;
  /** Short label for tight spaces such as table cells and reasons. */
  shortName: string;
  category: PluginCategory;
  /** The kind of plugin within its category, such as "Hosted platforms" or "Books and media". */
  group: string;
  stage: PluginStage;
  version: string;
  summary: string;
  /** Where a marketplace sells. */
  markets?: string;
  /** Other plugins that must be on in the same shop for this one to work. */
  requires: PluginId[];
  /** Set when the plugin needs a per-shop connection before it can run. */
  connection?: { label: string };
}

export interface WorkspacePluginSetting {
  /** Whether shops in this workspace may use the plugin at all. */
  allowed: boolean;
  /** What a shop gets when its choice is "Use workspace default". */
  defaultOn: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  /** Paused by the merchant owner; the owner can resume it. */
  paused: boolean;
  /** Suspended by the platform; only the platform can lift it. */
  suspended: boolean;
  plugins: Record<PluginId, WorkspacePluginSetting>;
}

export type ShopPluginChoice = "default" | "on" | "off";
export type ConnectionStatus = "connected" | "missing" | "expired";

/** Sample only: how the stand-in catalog of a shop added in the dashboard is generated. */
export interface CatalogSpec {
  products: number;
  skuPrefix: string;
  isbnOffset: number;
}

/** Where a shop added in the dashboard is in its setup. */
export interface ShopSetup {
  /** Feeds chosen during setup that haven't had their first rules approved, so don't run yet. */
  pendingFeeds: Feed[];
  /** Steps outside Feedlane that the merchant marked as done, by step id. */
  done: Record<string, { at: string; by: string }>;
}

export interface Shop {
  id: string;
  name: string;
  domain: string;
  market: string;
  language: string;
  currency: string;
  paused: boolean;
  /** The shop's choice per plugin; a plugin it hasn't chosen for uses the workspace default. */
  plugins: Partial<Record<PluginId, ShopPluginChoice>>;
  connections: Partial<Record<PluginId, ConnectionStatus>>;
  products: number;
  variants: number;
  lastSyncedAt: string;
  /** The input plugin its products come from. The sample's shops are on WooCommerce. */
  platform?: PluginId;
  /** Set on shops added in the dashboard. */
  addedAt?: string;
  catalog?: CatalogSpec;
  setup?: ShopSetup;
}

export interface FeedCounts {
  /** Sellable variants imported from the source. */
  source: number;
  /** Left after inclusion and exclusion rules. */
  eligible: number;
  /** Passed local validation. */
  valid: number;
  /** Valid offers that still carry a warning. */
  warnings: number;
  /** Served in the hosted file, or sent to the channel's API. What the channel then accepted is in its results. */
  published: number;
}

export interface Feed {
  id: string;
  shopId: string;
  destination: PluginId;
  name: string;
  paused: boolean;
  delivery: "hosted-xml" | "api";
  /** Prices go out in this currency. The sample's feeds are in USD. */
  currency?: string;
  hostedUrl?: string;
  schedule: string;
  version: number;
  lastGeneratedAt: string;
  lastFetchedAt?: string;
  /**
   * The source import the feed builds from, when it isn't the sample's. It moves forward
   * only when a version built from a newer import is published.
   */
  sourceSnapshot?: string;
  /** Offers whose Walmart catalog match was confirmed here, so the match no longer holds them back. */
  confirmedMatches?: string[];
}

export type Severity = "error" | "warning";

export type RunStatus = "published" | "no-change" | "held" | "failed" | "processing";

export interface Run {
  id: string;
  feedId: string;
  trigger: "Schedule" | "Product change" | "Manual" | "Rule change";
  startedAt: string;
  durationSec: number;
  status: RunStatus;
  /** The feed version it published, if it published one. */
  version?: number;
  offers: number;
  note?: string;
  /** The source import the run built from, when it isn't the sample's. */
  snapshot?: string;
  /** For a held run: what someone decided about it. */
  decision?: { decision: "published" | "kept"; by: string; at: string; version?: number };
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  revision: number;
  scope: string;
  setting: string;
  from: string;
  to: string;
}

export interface SettingsState {
  /** Bumped on every switch change; workers compare it before publishing. */
  revision: number;
  workspace: Workspace;
  shops: Shop[];
  feeds: Feed[];
  audit: AuditEntry[];
}

/* What actually applies once every level above has had its say. */
/** "waiting" is a plugin that's switched on but not released yet. */
export type EffectiveStatus = "on" | "off" | "paused" | "blocked" | "waiting";

export interface Effective {
  status: EffectiveStatus;
  reason: string;
}
