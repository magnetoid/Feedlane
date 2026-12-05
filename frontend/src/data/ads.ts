import type { AdDay, AdPlugin, Campaign, CampaignStatus, CampaignType, ProductShare } from "@/domain/ads";
import type { SourceVariant } from "@/domain/catalog";
import { buildFeed } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import type { PluginId } from "@/domain/types";
import { catalogFor, mulberry32, shuffle } from "./catalog";
import { googleExport, walmartSnapshot } from "./channel";
import { initialRules } from "./rulesets";

/*
  Sample ad results: 60 days ending yesterday, so any period up to 30 days can be compared
  with the one before it.

    Irving Books on Google Ads: a standard Shopping campaign for the classics and a
      Performance Max campaign on all books, both on the Merchant Center feed. Some of their
      spend went to offers Google has since disapproved (a price mismatch, an image with a
      sale badge, a product page it couldn't reach), to two books now out of stock, and to a paperback Feedlane
      stopped sending when it got a sale price without sale dates. Ebooks aren't advertised:
      the Google template keeps them in free listings only.

    Irving Books on Walmart Connect: Sponsored Products on the Walmart pilot list.

    Irving Books Outlet on Google Ads: one Shopping campaign, limited by budget. Four of its
      busiest books are annotated editions the shop has just set to draft. The outlet's run
      is held, so they're still in the feed and their ads keep running.
*/

export const AD_DAYS = 60;

interface CampaignPlan {
  id: string;
  shopId: string;
  feedId: string;
  plugin: AdPlugin;
  name: string;
  type: CampaignType;
  status: CampaignStatus;
  dailyBudget: number;
  /** Average cost per click, click-through rate, sales per dollar, and order value. */
  cpc: number;
  ctr: number;
  roas: number;
  orderValue: number;
  /** How far sales per dollar rose (or fell) over the 60 days. */
  trend: number;
  seed: number;
  /** Products the campaign advertises, in no order. */
  pool: () => SourceVariant[];
  /** Products placed at fixed spend ranks, with how well each sold for its spend. */
  placed: () => { key: string; rank: number; sold: number }[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function generateDays(plan: CampaignPlan): AdDay[] {
  const rand = mulberry32(plan.seed);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  return Array.from({ length: AD_DAYS }, (_, i) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (AD_DAYS - i));
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    const pace = plan.status === "limited" ? 0.96 + 0.05 * rand() : (0.7 + 0.25 * rand()) * (weekend ? 0.9 : 1);
    const spend = round2(plan.dailyBudget * pace);
    const clicks = Math.round(spend / (plan.cpc * (0.9 + 0.2 * rand())));
    const impressions = Math.round(clicks / (plan.ctr * (0.85 + 0.3 * rand())));
    const roas = plan.roas * (1 - plan.trend / 2 + (plan.trend * i) / (AD_DAYS - 1));
    const orders = Math.round(((spend * roas) / plan.orderValue) * (0.7 + 0.6 * rand()));
    const sales = round2(orders * plan.orderValue * (0.85 + 0.3 * rand()));
    return { date: localDate(date), spend, impressions, clicks, orders, sales };
  });
}

/** Spend falls away by rank; sales follow spend, with each product selling better or worse for it. */
function generateProducts(plan: CampaignPlan, size: number): ProductShare[] {
  const rand = mulberry32(plan.seed * 7);
  const placed = plan.placed();
  const placedKeys = new Set(placed.map((p) => p.key));
  const rest = shuffle(
    plan.pool().filter((v) => !placedKeys.has(v.key)),
    rand,
  ).slice(0, size - placed.length);

  const ranked: { key: string; sold: number }[] = rest.map((v) => ({ key: v.key, sold: 0.25 + 1.5 * rand() }));
  for (const p of [...placed].sort((a, b) => a.rank - b.rank)) ranked.splice(p.rank, 0, { key: p.key, sold: p.sold });

  const weights = ranked.map((r, i) => ({ key: r.key, spend: 1 / (i + 1) ** 0.85, sales: (1 / (i + 1) ** 0.85) * r.sold }));
  const spendSum = weights.reduce((n, w) => n + w.spend, 0);
  const salesSum = weights.reduce((n, w) => n + w.sales, 0);
  return weights.map((w) => ({ key: w.key, spend: w.spend / spendSum, sales: w.sales / salesSum }));
}

/* ---------- Which products each campaign advertises ---------- */

const isBook = (v: SourceVariant) => v.fields.category === "Classics";
const productNumber = (v: SourceVariant) => Number(v.key.slice(-3));

/** Offers each feed sends under its initially published rules. */
const sendCache = new Map<string, Set<string>>();
function sendable(feedId: string, shopId: string, destination: PluginId): Set<string> {
  if (!sendCache.has(feedId)) {
    const build = buildFeed(catalogFor(shopId), publishedRuleset(initialRules(), feedId).rules, destination);
    sendCache.set(feedId, new Set(build.offers.filter((o) => o.status === "valid" || o.status === "warning").map((o) => o.key)));
  }
  return sendCache.get(feedId)!;
}

// Google campaigns don't advertise ebooks: the Google template keeps them in free listings only.
const notEbook = (key: string) => !key.includes("-EB-");
const ibBooks = () =>
  catalogFor("shop-ib").filter((v) => isBook(v) && notEbook(v.key) && sendable("feed-ib-google", "shop-ib", "google-merchant").has(v.key));
const outletBooks = () =>
  catalogFor("shop-outlet").filter(
    (v) => isBook(v) && notEbook(v.key) && sendable("feed-outlet-google", "shop-outlet", "google-merchant").has(v.key),
  );
const pilotBooks = () => catalogFor("shop-ib").filter((v) => sendable("feed-ib-walmart", "shop-ib", "walmart-us").has(v.key));

/** Products with nothing wrong, for the rest of each campaign's spend: problems are placed on purpose. */
function trouble(): Set<string> {
  const keys = [
    ...Object.keys(googleExport("feed-ib-google", "a").issues),
    ...Object.keys(googleExport("feed-outlet-google", "a").issues),
    ...Object.entries(walmartSnapshot().items)
      .filter(([, r]) => r.status !== "live")
      .map(([k]) => k),
    ...catalogFor("shop-outlet")
      .filter((v) => (productNumber(v) >= 54 && productNumber(v) <= 93) || [108, 111, 114].includes(productNumber(v)))
      .map((v) => v.key),
  ];
  return new Set(keys);
}
const healthy = (books: () => SourceVariant[]) => () => {
  const avoid = trouble();
  return books().filter((v) => v.fields.stockStatus === "instock" && !avoid.has(v.key));
};

/** Offers Google has disapproved, in the export the sample starts from and in the newer one. */
function stillDisapproved(code: string): string[] {
  const newer = googleExport("feed-ib-google", "b").issues;
  return Object.entries(newer)
    .filter(([key, c]) => c === code && notEbook(key))
    .map(([k]) => k);
}

const outOfStock = (books: SourceVariant[]) => books.filter((v) => v.fields.stockStatus === "outofstock").map((v) => v.key);

/** A sale price with no sale dates: Feedlane stopped sending it when the sale price was added. */
const SALE_WITHOUT_DATES = "BH-PB-006";

/** Annotated editions the outlet set to draft in the import its held run built from. */
const draftedAnnotated = () =>
  outletBooks()
    .filter((v) => productNumber(v) >= 54 && productNumber(v) <= 93 && v.fields.edition === "Hardback")
    .map((v) => v.key);

const PLANS: CampaignPlan[] = [
  {
    id: "cmp-ib-shopping",
    shopId: "shop-ib",
    feedId: "feed-ib-google",
    plugin: "google-ads",
    name: "Classics, standard Shopping",
    type: "Shopping",
    status: "active",
    dailyBudget: 45,
    cpc: 0.42,
    ctr: 0.012,
    roas: 5.1,
    orderValue: 24,
    trend: 0.08,
    seed: 11,
    pool: healthy(ibBooks),
    placed: () => [
      { key: stillDisapproved("price_mismatch")[0], rank: 1, sold: 1.1 },
      { key: stillDisapproved("image_overlay")[0], rank: 2, sold: 0.9 },
      { key: stillDisapproved("landing_page")[0], rank: 3, sold: 0.2 },
      { key: outOfStock(ibBooks())[0], rank: 4, sold: 1.3 },
    ],
  },
  {
    id: "cmp-ib-pmax",
    shopId: "shop-ib",
    feedId: "feed-ib-google",
    plugin: "google-ads",
    name: "All books, Performance Max",
    type: "Performance Max",
    status: "active",
    dailyBudget: 60,
    cpc: 0.55,
    ctr: 0.009,
    roas: 3.7,
    orderValue: 27,
    trend: 0.15,
    seed: 12,
    pool: healthy(ibBooks),
    placed: () => [
      { key: stillDisapproved("price_mismatch")[0], rank: 2, sold: 1 },
      { key: outOfStock(ibBooks())[1], rank: 5, sold: 1.2 },
      { key: SALE_WITHOUT_DATES, rank: 7, sold: 0.9 },
    ],
  },
  {
    id: "cmp-outlet-shopping",
    shopId: "shop-outlet",
    feedId: "feed-outlet-google",
    plugin: "google-ads",
    name: "Outlet clearance, Shopping",
    type: "Shopping",
    status: "limited",
    dailyBudget: 20,
    cpc: 0.31,
    ctr: 0.014,
    roas: 2.6,
    orderValue: 17,
    trend: -0.1,
    seed: 13,
    pool: healthy(outletBooks),
    placed: () =>
      draftedAnnotated()
        .slice(0, 4)
        .map((key, i) => ({ key, rank: [0, 3, 5, 9][i], sold: 0.8 })),
  },
  {
    id: "cmp-ib-walmart-sp",
    shopId: "shop-ib",
    feedId: "feed-ib-walmart",
    plugin: "walmart-connect",
    name: "Walmart pilot, Sponsored Products",
    type: "Sponsored Products",
    status: "active",
    dailyBudget: 25,
    cpc: 0.48,
    ctr: 0.006,
    roas: 4.2,
    orderValue: 22,
    trend: 0.05,
    seed: 14,
    pool: healthy(pilotBooks),
    placed: () => [{ key: outOfStock(pilotBooks())[0], rank: 3, sold: 1.1 }],
  },
];

let cache: Campaign[] | undefined;

/** Every sample campaign, whatever its shop's plugins say; screens filter by what's switched on. */
export function sampleCampaigns(): Campaign[] {
  if (cache) return cache;
  return (cache = PLANS.map((plan) => ({
    id: plan.id,
    shopId: plan.shopId,
    feedId: plan.feedId,
    plugin: plan.plugin,
    name: plan.name,
    type: plan.type,
    status: plan.status,
    dailyBudget: plan.dailyBudget,
    days: generateDays(plan),
    products: generateProducts(plan, plan.shopId === "shop-outlet" ? 30 : 40),
  })));
}
