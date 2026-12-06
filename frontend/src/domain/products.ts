import type { AdMetrics, AdResult } from "./ads";
import { adResultOf } from "./ads";
import type { SourceVariant } from "./catalog";
import { displayName } from "./catalog";
import { CHANNEL_ISSUES, type ChannelResults } from "./channel";
import { isEligibility, issueType, type FeedBuild, type Rule } from "./rules";
import type { DropReason } from "./runs";
import type { Effective, Feed, PluginId } from "./types";

/*
  Products across channels: one row per product, with where it stands in each feed of its
  shop. Feeds answer "what went out"; this answers "where is this book, and what's wrong
  with it", which is how merchants ask.
*/

export type ListingState = "live" | "waiting" | "problem" | "fails" | "leaving" | "left-out" | "stopped";

export interface Listing {
  feedId: string;
  destination: PluginId;
  state: ListingState;
  /** Short, for a pill. */
  label: string;
  /** Why, in a sentence. */
  detail?: string;
  /** Warnings Feedlane found on an offer that was still sent. */
  warnings: number;
}

/** Everything known about one feed that a product's listing in it depends on. */
export interface FeedContext {
  feed: Feed;
  effective: Effective;
  rules: Rule[];
  build: FeedBuild;
  channel: ChannelResults;
  /** Offers a held run would take out, and why. */
  leaving: Map<string, DropReason>;
}

const LEAVING: Record<DropReason, string> = {
  draft: "Set to draft in the shop. The held run would take it out; until it's decided, it stays listed.",
  deleted: "Deleted in the shop. The held run would take it out; until it's decided, it stays listed.",
  missing: "Gone from the latest import. The held run would take it out.",
  excluded: "A rule would keep it out of the held run's version.",
  invalid: "It would fail Feedlane's checks in the held run's version.",
};

const CHANNEL_LABEL: Record<string, { state: ListingState; label: string; detail?: string }> = {
  approved: { state: "live", label: "Approved" },
  pending: { state: "waiting", label: "Pending", detail: "Sent; Google hasn't reviewed it yet." },
  disapproved: { state: "problem", label: "Disapproved" },
  live: { state: "live", label: "Live" },
  accepted: { state: "waiting", label: "Accepted", detail: "Walmart accepted it but hasn't published it yet." },
  processing: { state: "waiting", label: "Processing", detail: "Walmart is still processing it." },
  retrying: { state: "waiting", label: "Retrying", detail: "Walmart hit a system error; Feedlane is retrying." },
  rejected: { state: "problem", label: "Rejected" },
  unpublished: { state: "problem", label: "Unpublished" },
};

export function listingFor(key: string, ctx: FeedContext): Listing {
  const { feed, effective, build, channel } = ctx;
  const base = { feedId: feed.id, destination: feed.destination, warnings: 0 };
  if (effective.status !== "on")
    return { ...base, state: "stopped", label: effective.status === "paused" ? "Feed paused" : "Feed off", detail: effective.reason };

  const offer = build.byKey.get(key);
  if (!offer) return { ...base, state: "left-out", label: "Not in the feed", detail: "Not in the import this feed version built from." };
  if (offer.status === "excluded") {
    const rule = ctx.rules.find((r) => r.id === offer.excludedBy);
    const detail =
      rule && isEligibility(rule)
        ? rule.kind === "include_only"
          ? `Not on the ${rule.label} this feed is limited to.`
          : `Kept out by the rule for ${rule.label.toLowerCase()}.`
        : "Kept out by a rule.";
    return { ...base, state: "left-out", label: "Not included", detail };
  }
  if (offer.status === "invalid") {
    const first = offer.issues.find((i) => i.severity === "error")!;
    return { ...base, state: "fails", label: "Fails checks", detail: `${issueType(first.code).title}. Feedlane doesn't send it.` };
  }

  const warnings = offer.issues.length;
  const leaving = ctx.leaving.get(key);
  if (leaving) return { ...base, warnings, state: "leaving", label: "Leaving", detail: LEAVING[leaving] };

  const item = channel.items.get(key);
  if (!item) return { ...base, warnings, state: "waiting", label: "Sent", detail: "Sent; no result from the channel yet." };
  const known = CHANNEL_LABEL[item.status];
  const issue = item.issue ? CHANNEL_ISSUES[item.issue] : undefined;
  return { ...base, warnings, state: known.state, label: known.label, detail: issue ? `${issue.title}.` : known.detail };
}

/* ---------- Rows ---------- */

export interface ProductAds extends AdMetrics {
  result?: AdResult;
}

export interface ProductRow {
  key: string;
  shopId: string;
  variant: SourceVariant;
  name: string;
  sku: string;
  listings: Listing[];
  ads?: ProductAds;
  /** The most serious state among its listings, for sorting and the "needs attention" view. */
  severity: number;
}

const SEVERITY: Record<ListingState, number> = { problem: 3, fails: 3, leaving: 2, waiting: 1, live: 0, "left-out": 0, stopped: 0 };
export const needsAttention = (row: ProductRow) => row.severity >= 2;

export function productRows(
  catalog: SourceVariant[],
  shopId: string,
  feeds: FeedContext[],
  ads: Map<string, AdMetrics> = new Map(),
): ProductRow[] {
  return catalog.map((variant) => {
    const listings = feeds.map((ctx) => listingFor(variant.key, ctx));
    const spend = ads.get(variant.key);
    return {
      key: variant.key,
      shopId,
      variant,
      name: displayName(variant),
      sku: variant.fields.sku,
      listings,
      ads: spend && { ...spend, result: adResultOf(spend) },
      severity: Math.max(0, ...listings.map((l) => SEVERITY[l.state])),
    };
  });
}

export function matchesSearch(row: ProductRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const f = row.variant.fields;
  return [row.name, row.sku, f.gtin, f.isbn, f.author].some((v) => v.toLowerCase().includes(q));
}
