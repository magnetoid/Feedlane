import type {
  ChannelIssueCode,
  ChannelState,
  GoogleExport,
  WalmartItemResult,
  WalmartSnapshot,
  WalmartSubmission,
} from "@/domain/channel";
import { walmartFeedId } from "@/domain/channel";
import { buildFeed } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import { catalogFor, mulberry32, shuffle } from "./catalog";
import { initialRules } from "./rulesets";
import { ago } from "./sample";

/*
  Sample channel results. They're drawn from the offers each feed sent under its initially
  published rules, so every disapproved or rejected offer is a real one in the preview.

    Irving Books on Google: an issues export from 3 hours ago lists 12 disapproved offers
      (7 price mismatches, 3 missing product pages, 2 images with a sale badge) and 5 still
      pending. A newer sample export shows 4 of the price mismatches fixed.

    Irving Books on Walmart: of 397 offers sent, 8 are still processing, 3 full item setups
      were rejected because Walmart couldn't download the image, 2 hit a Walmart system
      error and are being retried, 6 were accepted but aren't published yet, 6 went live and
      were unpublished again (3 for price, 2 for a missing image, 1 past its end date) and
      372 are live.

    Outlet on Google: 2 offers disapproved for availability, cleared in the newer export.
*/

const SHOPS: Record<string, string> = {
  "feed-ib-google": "shop-ib",
  "feed-ib-walmart": "shop-ib",
  "feed-outlet-google": "shop-outlet",
};
const DESTINATIONS = { "feed-ib-google": "google-merchant", "feed-ib-walmart": "walmart-us", "feed-outlet-google": "google-merchant" } as const;

/** Offers each feed sent under its initially published rules, in a fixed random order. */
const sentCache = new Map<string, string[]>();
function sentShuffled(feedId: keyof typeof DESTINATIONS, seed: number): string[] {
  if (!sentCache.has(feedId)) {
    const rules = publishedRuleset(initialRules(), feedId).rules;
    const build = buildFeed(catalogFor(SHOPS[feedId]), rules, DESTINATIONS[feedId]);
    const keys = build.offers.filter((o) => o.status === "valid" || o.status === "warning").map((o) => o.key);
    sentCache.set(feedId, shuffle(keys, mulberry32(seed)));
  }
  return sentCache.get(feedId)!;
}

/** Hand out consecutive slices of a list. */
function slicer(keys: string[]) {
  let at = 0;
  return (n: number) => keys.slice(at, (at += n));
}

const tag = (keys: string[], code: ChannelIssueCode) => Object.fromEntries(keys.map((k) => [k, code]));

/* ---------- Google: Merchant Center issues exports ---------- */

let exportsCache: Record<string, Record<string, GoogleExport>> | undefined;

function googleExports(): Record<string, Record<string, GoogleExport>> {
  if (exportsCache) return exportsCache;

  const ib = sentShuffled("feed-ib-google", 211);
  const take = slicer(ib);
  const price = take(7);
  const landing = take(3);
  const overlay = take(2);
  const pending = take(5);
  const ibCovered = new Set(ib);

  const outlet = sentShuffled("feed-outlet-google", 96);
  const outletCovered = new Set(outlet);
  const availability = outlet.slice(0, 2);

  exportsCache = {
    "feed-ib-google": {
      a: {
        id: "a",
        issues: { ...tag(price, "price_mismatch"), ...tag(landing, "landing_page"), ...tag(overlay, "image_overlay") },
        pending,
        covers: (k) => ibCovered.has(k),
      },
      b: {
        id: "b",
        issues: { ...tag(price.slice(0, 3), "price_mismatch"), ...tag(landing, "landing_page"), ...tag(overlay, "image_overlay") },
        pending: [],
        covers: () => true,
      },
    },
    "feed-outlet-google": {
      a: { id: "a", issues: tag(availability, "availability_mismatch"), pending: [], covers: (k) => outletCovered.has(k) },
      b: { id: "b", issues: {}, pending: [], covers: () => true },
    },
  };
  return exportsCache;
}

export function googleExport(feedId: string, exportId: string): GoogleExport {
  const e = googleExports()[feedId]?.[exportId];
  if (!e) throw new Error(`No sample export ${exportId} for ${feedId}`);
  return e;
}

/** Whether the sample has Merchant Center exports for this feed. Feeds added here don't. */
export function hasSampleExport(feedId: string): boolean {
  return !!googleExports()[feedId];
}

/** The export a merchant would download next: the sample's newer one. */
export const NEWER_EXPORT = "b";

/* ---------- Google: requests for the hosted URL ---------- */

export interface FetchRecord {
  at: string;
  version: number;
  /** 200 when the file changed since Google's last request, 304 when it hadn't. */
  status: 200 | 304;
  offers: number;
}

export const FETCHES: Record<string, FetchRecord[]> = {
  "feed-ib-google": [
    { at: ago(41), version: 210, status: 304, offers: 1176 },
    { at: ago(222), version: 210, status: 200, offers: 1176 },
    { at: ago(403), version: 209, status: 200, offers: 1174 },
    { at: ago(584), version: 209, status: 304, offers: 1174 },
    { at: ago(765), version: 209, status: 304, offers: 1174 },
    { at: ago(946), version: 209, status: 304, offers: 1174 },
  ],
  "feed-outlet-google": [
    { at: ago(73), version: 96, status: 200, offers: 230 },
    { at: ago(254), version: 95, status: 200, offers: 230 },
    { at: ago(435), version: 94, status: 200, offers: 229 },
    { at: ago(616), version: 94, status: 304, offers: 229 },
    { at: ago(797), version: 94, status: 304, offers: 229 },
  ],
};

/* ---------- Walmart: item results and feed submissions ---------- */

let walmartCache: { snapshot: WalmartSnapshot; submissions: WalmartSubmission[] } | undefined;

function walmart() {
  if (walmartCache) return walmartCache;
  const take = slicer(sentShuffled("feed-ib-walmart", 37));
  const processing = take(8);
  const rejected = take(3);
  const retrying = take(2);
  const accepted = take(6);
  const setupLive = take(6);
  const matched = take(372);

  const items: Record<string, WalmartItemResult> = {};
  const set = (keys: string[], r: WalmartItemResult) => keys.forEach((k) => (items[k] = r));
  set(matched, { status: "live" });
  set(matched.slice(0, 3), { status: "unpublished", issue: "unpublished_price" });
  set(matched.slice(3, 5), { status: "unpublished", issue: "unpublished_image" });
  set(matched.slice(5, 6), { status: "unpublished", issue: "unpublished_end_date" });
  set(setupLive, { status: "live" });
  set(accepted, { status: "accepted" });
  set(retrying, { status: "retrying", issue: "system_error", attempts: 3, nextRetryAt: ago(-(60 * 7 + 20)) });
  set(rejected, { status: "rejected", issue: "image_download" });
  set(processing, { status: "processing" });

  const setup = [...rejected, ...retrying, ...accepted, ...setupLive];
  const sub = (n: number, s: Omit<WalmartSubmission, "id" | "feedId" | "walmartFeedId">): WalmartSubmission => ({
    id: `wm-${n}`,
    feedId: "feed-ib-walmart",
    walmartFeedId: walmartFeedId(1000 + n),
    ...s,
  });

  walmartCache = {
    snapshot: { checkedAt: ago(4), items },
    submissions: [
      sub(7, { kind: "item_match", submittedAt: ago(12), items: 8, keys: processing, result: { accepted: 0, rejected: 0, errors: 0, inProgress: true } }),
      sub(6, { kind: "price_inventory", submittedAt: ago(12), items: 15, result: { accepted: 15, rejected: 0, errors: 0 } }),
      sub(5, { kind: "inventory", submittedAt: ago(72), items: 384, result: { accepted: 384, rejected: 0, errors: 0 } }),
      sub(4, { kind: "item_setup", submittedAt: ago(60 * 9), items: 2, keys: retrying, reason: "retry", result: { accepted: 0, rejected: 0, errors: 2 } }),
      sub(3, { kind: "item_setup", submittedAt: ago(60 * 25), items: 2, keys: retrying, reason: "retry", result: { accepted: 0, rejected: 0, errors: 2 } }),
      sub(2, { kind: "item_setup", submittedAt: ago(60 * 27 - 4), items: 17, keys: setup, result: { accepted: 12, rejected: 3, errors: 2 } }),
      sub(1, { kind: "item_match", submittedAt: ago(60 * 27 - 5), items: 372, result: { accepted: 372, rejected: 0, errors: 0 } }),
    ],
  };
  return walmartCache;
}

export function walmartSnapshot(): WalmartSnapshot {
  return walmart().snapshot;
}

/** The last Walmart check for a feed. Feeds added here haven't been checked: their items show as processing. */
export function walmartSnapshotFor(feed: { id: string; lastGeneratedAt: string }): WalmartSnapshot {
  return feed.id === "feed-ib-walmart" ? walmartSnapshot() : { checkedAt: feed.lastGeneratedAt, items: {} };
}

/** The sample submissions, newest first. */
export function sampleSubmissions(feedId: string): WalmartSubmission[] {
  return walmart().submissions.filter((s) => s.feedId === feedId);
}

/* ---------- Starting state ---------- */

export function initialChannel(): ChannelState {
  return {
    seq: 100,
    submissions: [],
    imports: {
      "feed-ib-google": { exportId: "a", importedAt: ago(180), importedBy: "Dana Irving" },
      "feed-outlet-google": { exportId: "a", importedAt: ago(60 * 24 + 40), importedBy: "Dana Irving" },
    },
  };
}
