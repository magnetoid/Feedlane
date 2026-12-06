import type { FeedBuild } from "./rules";
import type { Severity } from "./types";

/*
  What the channels say about the offers Feedlane sent. Feedlane tracks generation,
  delivery and acceptance separately: an offer can pass Feedlane's checks, be served or
  submitted, and still be disapproved by Google or rejected by Walmart for reasons only
  the channel can see, such as the price on the product page.

  Google's hosted feed has no status API in the first release, so its statuses come from
  a Merchant Center issues export the merchant imports. Walmart reports a result for every
  item, which Feedlane reads even after a batch is marked as processed.
*/

export type Channel = "google" | "walmart";

export type GoogleStatus = "approved" | "pending" | "disapproved";
/** "accepted" means Walmart took the item but hasn't published it yet; "unpublished" that it took it down again. */
export type WalmartStatus = "processing" | "accepted" | "live" | "unpublished" | "rejected" | "retrying";
export type ChannelStatus = GoogleStatus | WalmartStatus;

export interface ChannelIssueType {
  channel: Channel;
  severity: Severity;
  /** In plain words. */
  title: string;
  /** How the channel itself words it, so it can be found in Merchant Center or Seller Center. */
  wording: string;
  detail: string;
  fix: string;
  attribute?: string;
}

export const CHANNEL_ISSUES = {
  price_mismatch: {
    channel: "google",
    severity: "error",
    title: "Price on the product page doesn't match the feed",
    wording: "Mismatched value (page crawl) [price]",
    detail:
      "Google read a different price on the product page than the feed sends. A page cache serving an old price, or a sale shown on the page but not set in the shop, are the usual causes.",
    fix: "Fix it in the shop: clear the page cache, or set the sale in WooCommerce so the feed carries it too.",
    attribute: "price",
  },
  availability_mismatch: {
    channel: "google",
    severity: "error",
    title: "Product page says out of stock",
    wording: "Mismatched value (page crawl) [availability]",
    detail: "The feed says these are in stock, but the product page shows them as out of stock.",
    fix: "Fix it in the shop: check the product's stock status and any page cache.",
    attribute: "availability",
  },
  landing_page: {
    channel: "google",
    severity: "error",
    title: "Product page not found",
    wording: "Unavailable desktop landing page",
    detail: "Google got an error (HTTP 404) when it opened the product page. The product may be a draft, or its address changed.",
    fix: "Fix it in the shop: publish the product or correct its permalink.",
    attribute: "link",
  },
  image_overlay: {
    channel: "google",
    severity: "error",
    title: "Text or a badge on the main image",
    wording: "Promotional overlay on image [image_link]",
    detail: "Google doesn't accept sale badges, watermarks or text on the main product image.",
    fix: "Fix it in the shop: replace the main image with a clean product photo.",
    attribute: "image_link",
  },
  image_download: {
    channel: "walmart",
    severity: "error",
    title: "Walmart couldn't download the main image",
    wording: "Image could not be downloaded. The URL returned HTTP 403.",
    detail:
      "These are new items, so Walmart needs the full item setup, images included. The image host refused Walmart's request, so the setup failed.",
    fix: "Let Walmart fetch images from your image host, then resubmit these SKUs. Feedlane sends only the affected SKUs.",
  },
  system_error: {
    channel: "walmart",
    severity: "warning",
    title: "Walmart had a system error",
    wording: "System error. Retry the item later.",
    detail: "Walmart couldn't process these items, for reasons on its side. Nothing in the item data needs changing.",
    fix: "Nothing to do: Feedlane retries with a longer wait each time, up to 5 tries, then asks you to look.",
  },
  unpublished_price: {
    channel: "walmart",
    severity: "error",
    title: "Unpublished: Walmart thinks the price is too high",
    wording: "REASONABLE_PRICE_NOT_SATISFIED",
    detail: "Walmart accepted these, then took them off the site because the price is well above what it sees elsewhere.",
    fix: "Lower the price in the shop, then send the update.",
    attribute: "price",
  },
  unpublished_image: {
    channel: "walmart",
    severity: "error",
    title: "Unpublished: the main image is missing",
    wording: "PRIMARY_IMAGE_MISSING",
    detail: "Walmart accepted these, but has no main image for them now, so shoppers can't see them.",
    fix: "Check the main image in the shop, then send the update.",
  },
  unpublished_end_date: {
    channel: "walmart",
    severity: "error",
    title: "Unpublished: the listing's end date has passed",
    wording: "END_DATE",
    detail: "The listing has an end date on Walmart that has passed. Feedlane doesn't send end dates, so it was set in Seller Center.",
    fix: "Remove or extend the end date in Seller Center, then send the update.",
  },
} satisfies Record<string, ChannelIssueType>;

export type ChannelIssueCode = keyof typeof CHANNEL_ISSUES;

/* ---------- What the channels sent back ---------- */

/** A Merchant Center issues export: the offers Google listed with a problem, or as pending. */
export interface GoogleExport {
  id: string;
  issues: Record<string, ChannelIssueCode>;
  pending: string[];
  /** Offers the export covers. Offers in the feed but not in the export are pending. */
  covers: (key: string) => boolean;
}

export interface GoogleImport {
  exportId: string;
  importedAt: string;
  importedBy: string;
}

export interface WalmartItemResult {
  status: WalmartStatus;
  issue?: ChannelIssueCode;
  attempts?: number;
  nextRetryAt?: string;
}

/** Walmart's item results as of the last check, keyed by offer. */
export interface WalmartSnapshot {
  checkedAt: string;
  items: Record<string, WalmartItemResult>;
}

export type SubmissionKind = "item_match" | "item_setup" | "maintenance" | "price_inventory" | "inventory";

export const SUBMISSION_KIND: Record<SubmissionKind, { label: string; walmartType: string }> = {
  item_match: { label: "Offer on an existing Walmart item", walmartType: "MP_ITEM_MATCH" },
  item_setup: { label: "Full item setup", walmartType: "MP_ITEM" },
  maintenance: { label: "Listing update", walmartType: "MP_MAINTENANCE" },
  price_inventory: { label: "Price and inventory update", walmartType: "PRICE_AND_INVENTORY" },
  inventory: { label: "Inventory reconciliation", walmartType: "INVENTORY" },
};

/** One Walmart feed submission. Sample ones carry fixed results; ones made here finish after a short wait. */
export interface WalmartSubmission {
  id: string;
  feedId: string;
  walmartFeedId: string;
  kind: SubmissionKind;
  submittedAt: string;
  items: number;
  /** Offers in it, for submissions that set up or fix items. */
  keys?: string[];
  /** Set for sample submissions. */
  result?: { accepted: number; rejected: number; errors: number; inProgress?: boolean };
  /** For submissions made here: how long Walmart takes, in seconds. */
  processingSec?: number;
  reason?: "resubmit" | "retry";
}

export function submissionDone(s: WalmartSubmission, now: number): boolean {
  if (s.result) return !s.result.inProgress;
  return now >= Date.parse(s.submittedAt) + (s.processingSec ?? 0) * 1000;
}

/* ---------- Results: the build joined with what the channel said ---------- */

export interface ChannelItem {
  key: string;
  status: ChannelStatus;
  issue?: ChannelIssueCode;
  attempts?: number;
  nextRetryAt?: string;
}

export interface ChannelIssueGroup {
  code: ChannelIssueCode;
  type: ChannelIssueType;
  offerKeys: string[];
}

export interface ChannelResults {
  channel: Channel;
  items: Map<string, ChannelItem>;
  counts: Partial<Record<ChannelStatus, number>>;
  /** Offers sent: in the hosted file, or submitted to Walmart. */
  sent: number;
  /** Approved by Google, or live on Walmart. */
  accepted: number;
  groups: ChannelIssueGroup[];
  /** When the statuses were last known. */
  asOf: string;
}

/** Offers that go to the channel: everything that passed Feedlane's checks. */
function sentKeys(build: FeedBuild): string[] {
  return build.offers.filter((o) => o.status === "valid" || o.status === "warning").map((o) => o.key);
}

function summarize(channel: Channel, items: ChannelItem[], asOf: string): ChannelResults {
  const counts: Partial<Record<ChannelStatus, number>> = {};
  const groups = new Map<ChannelIssueCode, ChannelIssueGroup>();
  for (const item of items) {
    counts[item.status] = (counts[item.status] ?? 0) + 1;
    if (item.issue) {
      const g = groups.get(item.issue) ?? { code: item.issue, type: CHANNEL_ISSUES[item.issue], offerKeys: [] as string[] };
      g.offerKeys.push(item.key);
      groups.set(item.issue, g);
    }
  }
  const accepted = channel === "google" ? (counts.approved ?? 0) : (counts.live ?? 0);
  return {
    channel,
    items: new Map(items.map((i) => [i.key, i])),
    counts,
    sent: items.length,
    accepted,
    groups: [...groups.values()].sort(
      (a, b) => Number(b.type.severity === "error") - Number(a.type.severity === "error") || b.offerKeys.length - a.offerKeys.length,
    ),
    asOf,
  };
}

export function googleResults(build: FeedBuild, exp: GoogleExport, imported: GoogleImport): ChannelResults {
  const pending = new Set(exp.pending);
  const items = sentKeys(build).map((key): ChannelItem => {
    if (!exp.covers(key) || pending.has(key)) return { key, status: "pending" };
    const issue = exp.issues[key];
    return issue ? { key, status: "disapproved", issue } : { key, status: "approved" };
  });
  return summarize("google", items, imported.importedAt);
}

/** A Google feed with no issues export imported yet: everything sent waits on Google's first fetch. */
export function googleNotFetched(build: FeedBuild, since: string): ChannelResults {
  return summarize("google", sentKeys(build).map((key): ChannelItem => ({ key, status: "pending" })), since);
}

export function walmartResults(
  build: FeedBuild,
  snapshot: WalmartSnapshot,
  submissions: WalmartSubmission[],
  now: number,
): ChannelResults {
  // The latest submission made here for each offer overrides the last check.
  const latest = new Map<string, WalmartSubmission>();
  for (const s of [...submissions].sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt)))
    for (const k of s.keys ?? []) latest.set(k, s);

  const items = sentKeys(build).map((key): ChannelItem => {
    const resent = latest.get(key);
    if (resent) return { key, status: submissionDone(resent, now) ? "accepted" : "processing" };
    const r = snapshot.items[key];
    // Offers that started passing since the last check went out with the latest run.
    return r ? { key, ...r } : { key, status: "processing" };
  });
  return summarize("walmart", items, snapshot.checkedAt);
}

/* ---------- Changes ---------- */

export interface ChannelState {
  imports: Record<string, GoogleImport>;
  /** Submissions made from the dashboard. Sample history lives with the sample data. */
  submissions: WalmartSubmission[];
  seq: number;
  /** Decisions on Walmart catalog matches, by feed and then offer. Missing in state saved before match review. */
  matches?: Record<string, Record<string, MatchDecision>>;
}

export interface MatchDecision {
  decision: "confirmed" | "rejected";
  at: string;
  by: string;
}

/** Offers whose Walmart match someone confirmed, sorted. */
export function confirmedMatches(state: ChannelState, feedId: string): string[] {
  return Object.entries(state.matches?.[feedId] ?? {})
    .filter(([, d]) => d.decision === "confirmed")
    .map(([key]) => key)
    .sort();
}

export type ChannelAction =
  | { type: "google/import"; feedId: string; exportId: string }
  | { type: "walmart/resubmit"; feedId: string; keys: string[]; reason: "resubmit" | "retry"; kind?: SubmissionKind }
  | { type: "walmart/decideMatch"; feedId: string; key: string; decision: MatchDecision["decision"] };

/** A Walmart-style feed ID: 32 hex characters, deterministic for the sample. */
export function walmartFeedId(seed: number): string {
  let x = (seed * 2654435761) >>> 0;
  let out = "";
  for (let i = 0; i < 32; i++) {
    x = (Math.imul(x ^ (x >>> 13), 1274126177) + i) >>> 0;
    out += (x & 15).toString(16);
  }
  return out.toUpperCase();
}

export function applyChannel(state: ChannelState, action: ChannelAction, meta: { at: string; actor: string }): ChannelState {
  switch (action.type) {
    case "google/import":
      return {
        ...state,
        imports: { ...state.imports, [action.feedId]: { exportId: action.exportId, importedAt: meta.at, importedBy: meta.actor } },
      };
    case "walmart/resubmit": {
      if (!action.keys.length) return state;
      const seq = state.seq + 1;
      const submission: WalmartSubmission = {
        id: `sub-${seq}`,
        feedId: action.feedId,
        walmartFeedId: walmartFeedId(seq),
        kind: action.kind ?? "item_setup",
        submittedAt: meta.at,
        items: action.keys.length,
        keys: action.keys,
        processingSec: 8,
        reason: action.reason,
      };
      return { ...state, seq, submissions: [submission, ...state.submissions] };
    }
    case "walmart/decideMatch": {
      const own = state.matches?.[action.feedId] ?? {};
      const before = own[action.key]?.decision;
      // A confirmed match has already gone to Walmart, so it can't be taken back here.
      const unchanged = own[action.key]?.decision === action.decision;
      if (before === "confirmed" || unchanged) return state;
      const matches = {
        ...state.matches,
        [action.feedId]: { ...own, [action.key]: { decision: action.decision, at: meta.at, by: meta.actor } },
      };
      if (action.decision === "rejected") return { ...state, matches };
      const seq = state.seq + 1;
      const submission: WalmartSubmission = {
        id: `sub-${seq}`,
        feedId: action.feedId,
        walmartFeedId: walmartFeedId(seq),
        kind: "item_match",
        submittedAt: meta.at,
        items: 1,
        keys: [action.key],
        processingSec: 8,
      };
      return { ...state, matches, seq, submissions: [submission, ...state.submissions] };
    }
  }
}
