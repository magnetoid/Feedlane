/*
  Feedlane's settings model, as the plan's core will own it:
  workspace → shops → plugins in each shop → feeds.

  The dashboard keeps this in the browser on sample data for now. The shapes are meant to
  match what the Django API will return, so the effective-state rules in ./effective.ts
  can be checked against the backend later.
*/

export type PluginId = "woocommerce" | "google-merchant" | "walmart-us" | "janus";
export type PluginCategory = "source" | "destination" | "feature";

export interface PluginDef {
  id: PluginId;
  name: string;
  /** Short label for tight spaces such as table cells and reasons. */
  shortName: string;
  category: PluginCategory;
  version: string;
  summary: string;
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

export interface Shop {
  id: string;
  name: string;
  domain: string;
  market: string;
  language: string;
  currency: string;
  paused: boolean;
  plugins: Record<PluginId, ShopPluginChoice>;
  connections: Partial<Record<PluginId, ConnectionStatus>>;
  products: number;
  variants: number;
  lastSyncedAt: string;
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
export type EffectiveStatus = "on" | "off" | "paused" | "blocked";

export interface Effective {
  status: EffectiveStatus;
  reason: string;
}
