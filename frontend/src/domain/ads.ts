import type { ChannelIssueType, ChannelItem } from "./channel";
import type { SourceVariant } from "./catalog";
import type { BuiltOffer, FeedBuild } from "./rules";
import type { DropReason } from "./runs";
import type { PluginId } from "./types";

/*
  Ad results, read from the ad accounts the paid-ads plugins connect.

  Feedlane doesn't run campaigns. It reads what they spent and sold, by day and by product,
  so spend shows next to the feeds and offers behind it, and spend on an offer that has a
  problem now (disapproved, out of stock, failing Feedlane's checks, or leaving with a held
  run) is easy to see.
*/

export type AdPlugin = Extract<PluginId, "google-ads" | "walmart-connect">;
export type CampaignType = "Shopping" | "Performance Max" | "Sponsored Products";
export type CampaignStatus = "active" | "limited" | "paused";

export interface AdMetrics {
  spend: number;
  impressions: number;
  clicks: number;
  orders: number;
  sales: number;
}

export interface AdDay extends AdMetrics {
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
}

/** A product's share of a campaign's spend and of its sales, each summing to 1 across the campaign. */
export interface ProductShare {
  key: string;
  spend: number;
  sales: number;
}

export interface Campaign {
  id: string;
  shopId: string;
  /** The feed whose offers the campaign advertises. */
  feedId: string;
  plugin: AdPlugin;
  name: string;
  type: CampaignType;
  status: CampaignStatus;
  dailyBudget: number;
  /** Oldest first, ending yesterday. */
  days: AdDay[];
  products: ProductShare[];
}

export const ZERO: AdMetrics = { spend: 0, impressions: 0, clicks: 0, orders: 0, sales: 0 };

export function add(a: AdMetrics, b: AdMetrics): AdMetrics {
  return {
    spend: a.spend + b.spend,
    impressions: a.impressions + b.impressions,
    clicks: a.clicks + b.clicks,
    orders: a.orders + b.orders,
    sales: a.sales + b.sales,
  };
}

export const totals = (rows: AdMetrics[]): AdMetrics => rows.reduce(add, ZERO);

/** Sales for each dollar spent, or undefined when nothing was spent. */
export const roas = (m: AdMetrics): number | undefined => (m.spend > 0 ? m.sales / m.spend : undefined);

/** A campaign's last `range` days and the `range` days before them. */
export function periods(c: Campaign, range: number): { current: AdDay[]; previous: AdDay[] } {
  const n = c.days.length;
  return { current: c.days.slice(n - range), previous: c.days.slice(Math.max(0, n - 2 * range), n - range) };
}

/** Day by day totals across campaigns, oldest first. Campaigns share the same calendar. */
export function dailyTotals(campaigns: Campaign[], range: number): AdDay[] {
  if (campaigns.length === 0) return [];
  const first = periods(campaigns[0], range).current;
  return first.map((day, i) => ({
    ...totals(campaigns.map((c) => periods(c, range).current[i])),
    date: day.date,
  }));
}

export interface ProductAdResult extends AdMetrics {
  key: string;
  feedId: string;
  shopId: string;
  campaignIds: string[];
}

/** What each product spent and sold over the last `range` days, across campaigns, most spend first. */
export function productResults(campaigns: Campaign[], range: number): ProductAdResult[] {
  const byOffer = new Map<string, ProductAdResult>();
  for (const c of campaigns) {
    const t = totals(periods(c, range).current);
    for (const p of c.products) {
      const id = `${c.feedId}:${p.key}`;
      const row = byOffer.get(id) ?? { ...ZERO, key: p.key, feedId: c.feedId, shopId: c.shopId, campaignIds: [] };
      byOffer.set(id, {
        ...row,
        ...add(row, {
          spend: t.spend * p.spend,
          clicks: t.clicks * p.spend,
          impressions: t.impressions * p.spend,
          sales: t.sales * p.sales,
          orders: t.orders * p.sales,
        }),
        campaignIds: [...row.campaignIds, c.id],
      });
    }
  }
  return [...byOffer.values()].sort((a, b) => b.spend - a.spend);
}

/* ---------- Spend on offers with a problem now ---------- */

export type AdProblemKind = "invalid" | "not-sent" | "leaving" | "disapproved" | "out-of-stock";

export interface AdProblem {
  kind: AdProblemKind;
  label: string;
  detail: string;
  severity: "error" | "warning";
}

const LEAVING: Record<DropReason, string> = {
  draft: "Draft in the shop",
  deleted: "Deleted in the shop",
  missing: "Gone from the shop",
  excluded: "Leaving the feed",
  invalid: "Leaving the feed",
};

const OUT_OF_STOCK: Partial<Record<PluginId, (o: BuiltOffer) => boolean>> = {
  "google-merchant": (o) => o.values.availability?.value === "out_of_stock",
  "walmart-us": (o) => o.values.quantity?.value === "0",
};

/**
 * The problem an advertised offer has now, the most serious first. Spend in the period
 * happened while it was fine; the problem says what happens to its ads from here.
 */
export function adProblem({
  offer,
  destination,
  item,
  issue,
  leaving,
}: {
  offer: BuiltOffer | undefined;
  destination: PluginId;
  item?: ChannelItem;
  issue?: ChannelIssueType;
  /** Why a held run would take the offer out, if it would. */
  leaving?: DropReason;
}): AdProblem | undefined {
  if (!offer || offer.status === "excluded")
    return {
      kind: "not-sent",
      label: "Not in the feed",
      detail: "Feedlane doesn't send it, so the channel will drop it and its ads.",
      severity: "error",
    };
  if (offer.status === "invalid")
    return {
      kind: "invalid",
      label: "Fails checks",
      detail: "It has errors Feedlane won't send, so the channel keeps the last good version until it expires.",
      severity: "error",
    };
  if (leaving)
    return {
      kind: "leaving",
      label: LEAVING[leaving],
      detail: "The held run would take it out. While the run is held it stays in the feed, so its ads keep running.",
      severity: "warning",
    };
  if (item && (item.status === "disapproved" || item.status === "rejected"))
    return {
      kind: "disapproved",
      label: item.status === "disapproved" ? "Disapproved" : "Rejected",
      detail: issue ? `${issue.title}. Its ads stop until it's fixed.` : "Its ads stop until it's fixed.",
      severity: "error",
    };
  if (OUT_OF_STOCK[destination]?.(offer))
    return {
      kind: "out-of-stock",
      label: "Out of stock",
      detail: "Ads stop showing it until it's back in stock.",
      severity: "warning",
    };
  return undefined;
}

/* ---------- Feed tools for ads: labels and where offers show ---------- */

export const AD_LABELS = ["custom_label_0", "custom_label_1", "custom_label_2", "custom_label_3", "custom_label_4"] as const;

export interface LabelUse {
  attribute: string;
  /** Sent offers with a value. */
  set: number;
  /** Values, most used first. */
  values: { value: string; count: number }[];
}

export interface AdReach {
  /** Offers Feedlane sends. */
  sent: number;
  /** Sent offers that can show in Shopping ads and free listings. */
  adsAndFree: number;
  /** Sent offers kept out of Shopping ads with excluded_destination, so free listings only. */
  freeOnly: number;
  /** Offers that fail Feedlane's checks and show nowhere. */
  notSent: number;
  labels: LabelUse[];
}

const isSent = (o: BuiltOffer) => o.status === "valid" || o.status === "warning";

/** How a Google feed's offers are set up for ads: custom labels, and which are kept out of Shopping ads. */
export function adReach(build: FeedBuild): AdReach {
  const sent = build.offers.filter(isSent);
  const freeOnly = sent.filter((o) =>
    (o.values.excluded_destination?.value ?? "")
      .split(",")
      .map((v) => v.trim())
      .includes("Shopping_ads"),
  ).length;
  const labels = AD_LABELS.map((attribute): LabelUse => {
    const counts = new Map<string, number>();
    for (const o of sent) {
      const value = o.values[attribute]?.value;
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return {
      attribute,
      set: [...counts.values()].reduce((n, c) => n + c, 0),
      values: [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count),
    };
  });
  return { sent: sent.length, adsAndFree: sent.length - freeOnly, freeOnly, notSent: build.counts.invalid, labels };
}

/* ---------- Ad results as a field rules can use ---------- */

export type AdResult = "top-seller" | "low-return" | "steady";

/** A top seller returns at least 5× with 5 or more orders; low return is under 2× on $15 or more of spend. */
export const AD_RESULT_LIMITS = { topReturn: 5, topOrders: 5, lowReturn: 2, lowSpend: 15 };

export const AD_RESULT_LABEL: Record<AdResult, string> = {
  "top-seller": "Top seller",
  "low-return": "Low return",
  steady: "Steady",
};

/** How a product's ads did over a period, or undefined when nothing was spent on it. */
export function adResultOf(m: AdMetrics, limits = AD_RESULT_LIMITS): AdResult | undefined {
  if (m.spend <= 0) return undefined;
  const r = m.sales / m.spend;
  if (r >= limits.topReturn && Math.round(m.orders) >= limits.topOrders) return "top-seller";
  if (m.spend >= limits.lowSpend && r < limits.lowReturn) return "low-return";
  return "steady";
}

/**
 * The catalog with each advertised product's ad result in its adResults field, so feed rules
 * can use it like any shop field: a custom label for bidding, say.
 */
export function withAdResults(catalog: SourceVariant[], results: ProductAdResult[]): SourceVariant[] {
  const byKey = new Map(results.map((r) => [r.key, adResultOf(r)]));
  return catalog.map((v) => {
    const result = byKey.get(v.key);
    return result ? { ...v, fields: { ...v.fields, adResults: result } } : v;
  });
}
