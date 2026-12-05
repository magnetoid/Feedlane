import { ago } from "./sample";

/*
  Sample data for features that aren't built yet: stock and price sync, overrides, alerts
  and the team. The preview pages read it next to the live sample, so the numbers they
  show line up with the feeds, held runs and channel results elsewhere.
*/

/* ---------- Stock and price sync ---------- */

export type ZeroStock = "out-of-stock" | "end-offer" | "zero-quantity";

export const ZERO_STOCK_LABEL: Record<ZeroStock, string> = {
  "out-of-stock": "Show as out of stock",
  "end-offer": "End the offer",
  "zero-quantity": "Send quantity 0, keep the listing",
};

export interface SyncSetting {
  /** Units held back from the channel, per SKU. */
  buffer: number;
  zeroStock: ZeroStock;
  /** How often prices and stock reach the channel. */
  cadence: string;
}

export const SYNC_SETTINGS: Record<string, SyncSetting> = {
  "feed-ib-google": { buffer: 0, zeroStock: "out-of-stock", cadence: "With each file, every 30 minutes" },
  "feed-ib-walmart": { buffer: 2, zeroStock: "zero-quantity", cadence: "Within 5 minutes of a change" },
  "feed-outlet-google": { buffer: 1, zeroStock: "out-of-stock", cadence: "With each file, every 30 minutes" },
};

export const DEFAULT_SYNC: SyncSetting = { buffer: 0, zeroStock: "out-of-stock", cadence: "With each file, every 30 minutes" };

export interface StockLocation {
  id: string;
  shopId: string;
  name: string;
  /** Walmart's name for it, where it's a ship node. */
  shipNode?: string;
  /** Share of each SKU's units that Walmart may sell, when it has an allocation. */
  walmartShare?: number;
  note: string;
}

export const STOCK_LOCATIONS: StockLocation[] = [
  {
    id: "loc-main",
    shopId: "shop-ib",
    name: "Main warehouse",
    shipNode: "Main warehouse",
    walmartShare: 0.3,
    note: "Walmart sells from 30% of each SKU's units, so a Walmart sale can't take the last copy a Google shopper sees.",
  },
  {
    id: "loc-outlet",
    shopId: "shop-outlet",
    name: "Outlet stockroom",
    note: "Ships Google orders only.",
  },
];

export interface SyncEvent {
  at: string;
  feedId: string;
  text: string;
}

export const SYNC_EVENTS: SyncEvent[] = [
  { at: ago(6), feedId: "feed-ib-google", text: "Prices and stock for 1,176 offers went out with version 212." },
  { at: ago(9), feedId: "feed-outlet-google", text: "12 price cuts and 5 books out of stock wait behind the held run. Version 96 still has the old values." },
  { at: ago(12), feedId: "feed-ib-walmart", text: "Stock for 23 SKUs sent after store sales. Walmart is processing them." },
  { at: ago(72), feedId: "feed-ib-walmart", text: "Hourly check found Walmart and the store in step for 389 SKUs." },
  { at: ago(60 * 3), feedId: "feed-ib-walmart", text: "2 SKUs reached their buffer and were sent with quantity 0." },
];

/* ---------- Overrides ---------- */

export interface OverrideSample {
  id: string;
  feedId: string;
  /** Which offer: the nth sent offer of the feed, of an edition if given, so the sample follows the catalog. */
  pick: { nth: number; edition?: string };
  attribute: string;
  /** Leave out the offer instead of changing a value. */
  exclude?: boolean;
  /** The value the override sets, worked out from the value the rules give. */
  value?: (fromRules: string) => string;
  reason: string;
  by: string;
  at: string;
  /** When it stops applying, if it does. */
  until?: string;
}

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString();

export const OVERRIDES: OverrideSample[] = [
  {
    id: "ov-1",
    feedId: "feed-ib-google",
    pick: { nth: 0, edition: "Hardback" },
    attribute: "title",
    value: (t) => `${t}, 2026 Harbour edition`,
    reason: "Matches the cover on the landing page.",
    by: "Dana Irving",
    at: ago(60 * 24 * 3),
  },
  {
    id: "ov-2",
    feedId: "feed-ib-walmart",
    pick: { nth: 4 },
    attribute: "price",
    value: (p) => p.replace(/^[\d.]+/, (n) => (Number(n) - 1).toFixed(2)),
    reason: "Price match for a Walmart promotion.",
    by: "You",
    at: ago(60 * 20),
    until: inDays(5),
  },
  {
    id: "ov-3",
    feedId: "feed-ib-google",
    pick: { nth: 2, edition: "Audiobook" },
    attribute: "offer",
    exclude: true,
    reason: "Held back while the audio rights are renewed.",
    by: "Sam Okafor",
    at: ago(60 * 24 * 8),
    until: inDays(21),
  },
  {
    id: "ov-4",
    feedId: "feed-outlet-google",
    pick: { nth: 2, edition: "Paperback" },
    attribute: "condition",
    value: () => "used",
    reason: "Shelf-worn copies from the shop floor.",
    by: "Dana Irving",
    at: ago(60 * 24 * 15),
  },
];

/* ---------- Alerts ---------- */

export type AlertChannel = "email" | "slack";

export interface AlertRule {
  id: string;
  title: string;
  detail: string;
  on: boolean;
  channels: AlertChannel[];
}

export const ALERT_RULES: AlertRule[] = [
  {
    id: "held",
    title: "A run is held",
    detail: "The checks before publishing kept the live version up. Someone needs to publish the run or keep the live version.",
    on: true,
    channels: ["email", "slack"],
  },
  {
    id: "disapprovals",
    title: "Google disapproves more offers",
    detail: "Disapprovals in an imported export rise by more than 2% of the feed.",
    on: true,
    channels: ["email"],
  },
  {
    id: "walmart",
    title: "Walmart rejects items",
    detail: "Item results from Walmart include errors, after a submission or a retry.",
    on: true,
    channels: ["email"],
  },
  {
    id: "fetch",
    title: "Google stops fetching a feed",
    detail: "No request for the hosted URL in 24 hours while the feed is live.",
    on: true,
    channels: ["email", "slack"],
  },
  {
    id: "connection",
    title: "A connection expires or is about to",
    detail: "A store, Walmart or ad account connection stops working, or will within 7 days.",
    on: true,
    channels: ["email"],
  },
  {
    id: "approval",
    title: "A rule change waits for approval",
    detail: "Sent to people who can approve, once a day while anything waits.",
    on: false,
    channels: ["email"],
  },
];

/* ---------- Team ---------- */

export type Role = "owner" | "admin" | "publisher" | "editor" | "viewer";

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  publisher: "Publisher",
  editor: "Editor",
  viewer: "Viewer",
};

export interface Member {
  id: string;
  name: string;
  role: Role;
  /** Shop ids, or "all". */
  shops: string[] | "all";
  lastActive: string;
  you?: boolean;
  invited?: boolean;
}

export const MEMBERS: Member[] = [
  { id: "m-1", name: "Dana Irving", role: "owner", shops: "all", lastActive: ago(60 * 26) },
  { id: "m-2", name: "You", role: "publisher", shops: "all", lastActive: ago(0), you: true },
  { id: "m-3", name: "Sam Okafor", role: "editor", shops: ["shop-ib"], lastActive: ago(60 * 5) },
  { id: "m-4", name: "Lena Brandt", role: "viewer", shops: ["shop-outlet"], lastActive: ago(60 * 24 * 6) },
  { id: "m-5", name: "Alex Moreno", role: "editor", shops: ["shop-outlet"], lastActive: ago(60 * 24 * 2), invited: true },
];

/** What each role can do. Janus has its own row: it can draft, never publish. */
export const PERMISSIONS: { label: string; roles: Role[]; janus: boolean }[] = [
  { label: "See feeds, issues and run history", roles: ["owner", "admin", "publisher", "editor", "viewer"], janus: true },
  { label: "Edit rule drafts", roles: ["owner", "admin", "publisher", "editor"], janus: true },
  { label: "Approve rule changes and publish", roles: ["owner", "admin", "publisher"], janus: false },
  { label: "Decide on held runs", roles: ["owner", "admin", "publisher"], janus: false },
  { label: "Pause and resume shops and feeds", roles: ["owner", "admin", "publisher"], janus: false },
  { label: "Allow plugins and connect accounts", roles: ["owner", "admin"], janus: false },
  { label: "Add shops and manage the team", roles: ["owner", "admin"], janus: false },
  { label: "Pause the workspace", roles: ["owner"], janus: false },
];
