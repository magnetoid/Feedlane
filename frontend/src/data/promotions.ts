import { ago } from "./sample";

/*
  Sample Merchant Center promotions on the Google feeds, as Google last reported them.

    Irving Books: two promotions live, one under review, one disapproved because the landing
      page doesn't mention the offer, and Black Friday ended.
    Outlet: one code-based promotion, live.
*/

export type PromotionStatus = "live" | "scheduled" | "review" | "disapproved" | "ended";

export interface Promotion {
  /** The promotion_id in Merchant Center. */
  id: string;
  feedId: string;
  /** What shoppers see. */
  title: string;
  /** Which offers it covers, as the promotion's product filter says. */
  appliesTo: string;
  /** Shoppers enter it at checkout; promotions without one apply on their own. */
  code?: string;
  starts: string;
  ends: string;
  status: PromotionStatus;
  /** Why Google disapproved it. */
  issue?: string;
}

const days = (n: number) => ago(-n * 24 * 60);

const PROMOTIONS: Promotion[] = [
  {
    id: "WINTER20",
    feedId: "feed-ib-google",
    title: "20% off Harbour Classics hardbacks and paperbacks",
    appliesTo: "Brand is Harbour Classics",
    starts: days(-4),
    ends: days(19),
    status: "live",
  },
  {
    id: "FREESHIP35",
    feedId: "feed-ib-google",
    title: "Free shipping on orders over $35",
    appliesTo: "All products",
    starts: days(-40),
    ends: days(26),
    status: "live",
  },
  {
    id: "GIFTWRAP",
    feedId: "feed-ib-google",
    title: "Free gift wrap on gift editions",
    appliesTo: "22 item IDs",
    starts: days(-2),
    ends: days(19),
    status: "disapproved",
    issue: "The landing pages don't mention free gift wrap. Add it to the product pages, then ask Google to review it again.",
  },
  {
    id: "NEWYEAR15",
    feedId: "feed-ib-google",
    title: "15% off your first order in January",
    appliesTo: "All products",
    code: "NEWYEAR15",
    starts: days(27),
    ends: days(57),
    status: "review",
  },
  {
    id: "BLACKFRIDAY30",
    feedId: "feed-ib-google",
    title: "30% off everything for Black Friday",
    appliesTo: "All products",
    starts: days(-12),
    ends: days(-8),
    status: "ended",
  },
  {
    id: "OUTLET10",
    feedId: "feed-outlet-google",
    title: "Extra 10% off outlet books",
    appliesTo: "All products",
    code: "OUTLET10",
    starts: days(-15),
    ends: days(15),
    status: "live",
  },
];

/** A feed's promotions: running and upcoming first, ended last. */
export function promotionsFor(feedId: string): Promotion[] {
  const order: Record<PromotionStatus, number> = { disapproved: 0, live: 1, review: 2, scheduled: 3, ended: 4 };
  return PROMOTIONS.filter((p) => p.feedId === feedId).sort((a, b) => order[a.status] - order[b.status]);
}
