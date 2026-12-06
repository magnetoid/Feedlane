import { insertRule, valueOverride, type NewRule, type Rule } from "@/domain/rules";
import type { RulesState } from "@/domain/rulesets";
import type { PluginId } from "@/domain/types";
import type { IssueCode } from "@/domain/rules";
import { ago } from "./sample";

/*
  Sample rules for the three feeds, each starting from its channel template, with the
  version history the plan's run history refers to.
*/

const GOOGLE_STOCK = { instock: "in_stock", outofstock: "out_of_stock", onbackorder: "backorder" };

function googleTemplate(p: string, idPrefix: string): Rule[] {
  return [
    { id: `${p}-id`, origin: "template", kind: "template", attribute: "id", template: `${idPrefix}-{slug}-{edition_code}` },
    { id: `${p}-title`, origin: "template", kind: "template", attribute: "title", template: "{title}, {edition} by {author}" },
    { id: `${p}-desc`, origin: "template", kind: "field", attribute: "description", from: "description" },
    { id: `${p}-link`, origin: "template", kind: "field", attribute: "link", from: "permalink" },
    { id: `${p}-img`, origin: "template", kind: "field", attribute: "image_link", from: "image" },
    { id: `${p}-price`, origin: "template", kind: "field", attribute: "price", from: "price", transform: "price" },
    { id: `${p}-sale`, origin: "template", kind: "field", attribute: "sale_price", from: "salePrice", transform: "price" },
    { id: `${p}-avail`, origin: "template", kind: "lookup", attribute: "availability", from: "stockStatus", table: GOOGLE_STOCK },
    { id: `${p}-gtin`, origin: "template", kind: "field", attribute: "gtin", from: "gtin" },
    { id: `${p}-brand`, origin: "template", kind: "field", attribute: "brand", from: "brand" },
    { id: `${p}-cond`, origin: "template", kind: "field", attribute: "condition", from: "condition" },
    { id: `${p}-cond-default`, origin: "template", kind: "fixed", attribute: "condition", value: "new" },
    {
      id: `${p}-cat-ab`,
      origin: "template",
      kind: "fixed",
      attribute: "google_product_category",
      value: "Media > Books > Audiobooks",
      when: { field: "edition", op: "is", value: "Audiobook" },
    },
    {
      id: `${p}-cat-eb`,
      origin: "template",
      kind: "fixed",
      attribute: "google_product_category",
      value: "Media > Books > E-books",
      when: { field: "edition", op: "is", value: "Ebook" },
    },
    { id: `${p}-cat`, origin: "template", kind: "fixed", attribute: "google_product_category", value: "Media > Books > Print Books" },
    // Ad labels: campaigns split bids by edition, and by bestsellers and gift editions.
    { id: `${p}-cl0`, origin: "template", kind: "field", attribute: "custom_label_0", from: "edition" },
    {
      id: `${p}-cl1-best`,
      origin: "template",
      kind: "fixed",
      attribute: "custom_label_1",
      value: "bestseller",
      when: { field: "tags", op: "contains", value: "bestseller" },
    },
    {
      id: `${p}-cl1-gift`,
      origin: "template",
      kind: "fixed",
      attribute: "custom_label_1",
      value: "gift",
      when: { field: "title", op: "contains", value: "Gift Edition" },
    },
    // Ebooks sell for under $14, too little for a paid click: free listings only.
    {
      id: `${p}-xd-ebook`,
      origin: "template",
      kind: "fixed",
      attribute: "excluded_destination",
      value: "Shopping_ads",
      when: { field: "edition", op: "is", value: "Ebook" },
    },
  ];
}

const walmartTemplate: Rule[] = [
  { id: "wm-sku", origin: "template", kind: "field", attribute: "sku", from: "sku" },
  { id: "wm-isbn", origin: "template", kind: "field", attribute: "productIdentifiers.ISBN", from: "gtin", transform: "isbn13" },
  { id: "wm-name", origin: "template", kind: "template", attribute: "productName", template: "{title} ({edition})" },
  { id: "wm-pages", origin: "template", kind: "field", attribute: "numberOfPages", from: "pageCount" },
  { id: "wm-desc", origin: "template", kind: "field", attribute: "shortDescription", from: "description" },
  { id: "wm-price", origin: "template", kind: "field", attribute: "price", from: "price", transform: "price" },
  { id: "wm-qty", origin: "template", kind: "field", attribute: "quantity", from: "stockQuantity" },
  { id: "wm-node", origin: "template", kind: "fixed", attribute: "shipNode", value: "Main warehouse" },
];

/** The rules a new feed starts from, and the template's name. */
export function templateFor(destination: PluginId, prefix: string): { name: string; rules: Rule[] } {
  if (destination === "walmart-us") return { name: "Walmart books", rules: walmartTemplate };
  return { name: "Google books", rules: googleTemplate(prefix, prefix) };
}

const exclude = (id: string, category: string, label: string): Rule => ({
  id,
  kind: "exclude",
  label,
  when: { field: "category", op: "is", value: category },
});

const ibGoogle1 = googleTemplate("ibg", "ib");
const ibGoogle2 = [exclude("ibg-x-events", "Events", "Event tickets"), exclude("ibg-x-subs", "Subscriptions", "Subscriptions"), ...ibGoogle1];
// Version 3 also carries an override: one offer's title, set by hand for a new cover.
const coverTitle: Rule = {
  ...(valueOverride("JE-HB-004", "title", "Jane Eyre (2026 Harbour edition), hardback by Charlotte Brontë", "Matches the new cover on the landing page.") as Rule),
  id: "ibg-ov-1",
};
const ibGoogle3 = insertRule(
  [...ibGoogle2.slice(0, 2), exclude("ibg-x-gift", "Gift cards", "Gift cards"), ...ibGoogle1],
  coverTitle,
  "first",
);

const pilotOnly: Rule = {
  id: "wm-pilot",
  kind: "include_only",
  label: "Walmart pilot list",
  when: { field: "tags", op: "contains", value: "walmart-pilot" },
};

export function initialRules(): RulesState {
  const owner = "Dana Irving";
  return {
    seq: 100,
    runs: [],
    rulesets: [
      {
        id: "rs-ibg-1",
        feedId: "feed-ib-google",
        status: "superseded",
        version: 1,
        rules: ibGoogle1,
        author: owner,
        createdAt: ago(60 * 24 * 9),
        updatedAt: ago(60 * 24 * 9),
        note: "Set up from the Google books template.",
        submittedBy: owner,
        submittedAt: ago(60 * 24 * 9),
        approvedBy: owner,
        approvedAt: ago(60 * 24 * 9 - 20),
      },
      {
        id: "rs-ibg-2",
        feedId: "feed-ib-google",
        status: "superseded",
        version: 2,
        basedOn: 1,
        rules: ibGoogle2,
        author: owner,
        createdAt: ago(60 * 24 * 4),
        updatedAt: ago(60 * 24 * 4),
        note: "Keep event tickets and subscriptions out of Shopping.",
        submittedBy: owner,
        submittedAt: ago(60 * 24 * 4),
        approvedBy: owner,
        approvedAt: ago(60 * 24 * 4 - 15),
      },
      {
        id: "rs-ibg-3",
        feedId: "feed-ib-google",
        status: "published",
        version: 3,
        basedOn: 2,
        rules: ibGoogle3,
        author: owner,
        createdAt: ago(60 * 26 + 10),
        updatedAt: ago(60 * 26 + 10),
        note: "Exclude gift cards, and give the Jane Eyre hardback its new cover's title.",
        submittedBy: owner,
        submittedAt: ago(60 * 26 + 5),
        approvedBy: owner,
        approvedAt: ago(60 * 26 + 1),
      },
      {
        id: "rs-ibw-1",
        feedId: "feed-ib-walmart",
        status: "superseded",
        version: 1,
        rules: walmartTemplate,
        author: owner,
        createdAt: ago(60 * 24 * 3),
        updatedAt: ago(60 * 24 * 3),
        note: "Set up from the Walmart Books template.",
        submittedBy: owner,
        submittedAt: ago(60 * 24 * 3),
        approvedBy: owner,
        approvedAt: ago(60 * 24 * 3 - 10),
      },
      {
        id: "rs-ibw-2",
        feedId: "feed-ib-walmart",
        status: "published",
        version: 2,
        basedOn: 1,
        rules: [pilotOnly, ...walmartTemplate],
        author: owner,
        createdAt: ago(60 * 27 + 20),
        updatedAt: ago(60 * 27 + 20),
        note: "Limit the first submissions to the pilot SKU list.",
        submittedBy: owner,
        submittedAt: ago(60 * 27 + 15),
        approvedBy: owner,
        approvedAt: ago(60 * 27 + 5),
      },
      {
        id: "rs-out-1",
        feedId: "feed-outlet-google",
        status: "published",
        version: 1,
        rules: [exclude("outg-x-gift", "Gift cards", "Gift cards"), ...googleTemplate("outg", "out")],
        author: owner,
        createdAt: ago(60 * 24 * 12),
        updatedAt: ago(60 * 24 * 12),
        note: "Set up from the Google books template, without gift cards.",
        submittedBy: owner,
        submittedAt: ago(60 * 24 * 12),
        approvedBy: owner,
        approvedAt: ago(60 * 24 * 12 - 30),
      },
    ],
  };
}

/* What Janus would propose for an issue, where it can see a fix in the shop's own data. */
export interface JanusProposal {
  feedId: string;
  code: IssueCode;
  rule: NewRule;
  reason: string;
}

export const JANUS_PROPOSALS: JanusProposal[] = [
  {
    feedId: "feed-ib-google",
    code: "gtin_missing",
    rule: { origin: "janus", kind: "field", attribute: "gtin", from: "isbn", transform: "isbn13" },
    reason: "Use the ISBN in the variant's book metadata as the GTIN when GTIN is empty, but only where it passes the ISBN-13 check.",
  },
  {
    feedId: "feed-ib-google",
    code: "brand_empty",
    rule: { origin: "janus", kind: "field", attribute: "brand", from: "publisher" },
    reason: "Use the publisher as the brand when brand is empty. Every one of these has a publisher.",
  },
  {
    feedId: "feed-ib-walmart",
    code: "pages_missing",
    rule: { origin: "janus", kind: "field", attribute: "numberOfPages", from: "legacyPages" },
    reason: "Some products keep their page count in an older 'pages' field. Use it when the page count is empty.",
  },
];

/* When each issue first appeared, for the sample feeds. */
export const ISSUE_FIRST_SEEN: Record<string, string> = {
  "feed-ib-google:gtin_missing": ago(60 * 50),
  "feed-ib-google:image_small": ago(60 * 120),
  "feed-ib-google:sale_no_dates": ago(60 * 6),
  "feed-ib-google:brand_empty": ago(60 * 72),
  "feed-ib-google:description_short": ago(60 * 200),
  "feed-ib-walmart:pages_missing": ago(60 * 30),
  "feed-ib-walmart:match_title": ago(60 * 9),
  "feed-ib-walmart:description_short": ago(60 * 30),
  "feed-outlet-google:condition_unset": ago(60 * 90),
};
