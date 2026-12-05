import type { SettingsState } from "@/domain/types";

/*
  Sample data for the dashboard until the Django API exists.

  It follows the plan's own example: one merchant with two shops on WooCommerce and Google,
  with Walmart and Janus turned on for only one of them. The catalog is a bookshop with
  hardback, paperback, ebook and audiobook editions, as in the Irving Books pilot.
*/

const MIN = 60_000;
const now = Date.now();
export const ago = (minutes: number) => new Date(now - minutes * MIN).toISOString();

export function initialSettings(): SettingsState {
  return {
    revision: 14,
    workspace: {
      id: "ws-irving",
      name: "Irving Books",
      paused: false,
      suspended: false,
      plugins: {
        woocommerce: { allowed: true, defaultOn: true },
        "google-merchant": { allowed: true, defaultOn: true },
        "walmart-us": { allowed: true, defaultOn: false },
        janus: { allowed: true, defaultOn: false },
      },
    },
    shops: [
      {
        id: "shop-ib",
        name: "Irving Books",
        domain: "irvingbooks.example",
        market: "United States",
        language: "English",
        currency: "USD",
        paused: false,
        plugins: { woocommerce: "default", "google-merchant": "default", "walmart-us": "on", janus: "on" },
        connections: { woocommerce: "connected", "walmart-us": "connected" },
        products: 642,
        variants: 1284,
        lastSyncedAt: ago(7),
      },
      {
        id: "shop-outlet",
        name: "Irving Books Outlet",
        domain: "outlet.irvingbooks.example",
        market: "United States",
        language: "English",
        currency: "USD",
        paused: false,
        plugins: { woocommerce: "default", "google-merchant": "default", "walmart-us": "default", janus: "default" },
        connections: { woocommerce: "connected" },
        products: 151,
        variants: 236,
        lastSyncedAt: ago(19),
      },
    ],
    feeds: [
      {
        id: "feed-ib-google",
        shopId: "shop-ib",
        destination: "google-merchant",
        name: "Irving Books on Google US",
        paused: false,
        delivery: "hosted-xml",
        hostedUrl: "https://feeds.feedlane.example/ws-irving/ib-google-us.xml",
        schedule: "Every 30 minutes",
        version: 212,
        lastGeneratedAt: ago(6),
        lastFetchedAt: ago(41),
        counts: { source: 1284, eligible: 1212, valid: 1176, warnings: 58, published: 1176 },
      },
      {
        id: "feed-ib-walmart",
        shopId: "shop-ib",
        destination: "walmart-us",
        name: "Irving Books on Walmart US",
        paused: false,
        delivery: "api",
        schedule: "On change, reconciled hourly",
        version: 37,
        lastGeneratedAt: ago(12),
        counts: { source: 1284, eligible: 412, valid: 397, warnings: 6, published: 389 },
      },
      {
        id: "feed-outlet-google",
        shopId: "shop-outlet",
        destination: "google-merchant",
        name: "Outlet on Google US",
        paused: false,
        delivery: "hosted-xml",
        hostedUrl: "https://feeds.feedlane.example/ws-irving/outlet-google-us.xml",
        schedule: "Every 30 minutes",
        version: 96,
        lastGeneratedAt: ago(18),
        lastFetchedAt: ago(73),
        counts: { source: 236, eligible: 230, valid: 230, warnings: 4, published: 230 },
      },
    ],
    audit: [
      {
        id: "chg-14",
        at: ago(60 * 26),
        actor: "Dana Irving",
        revision: 14,
        scope: "Irving Books",
        setting: "Janus",
        from: "Use workspace default",
        to: "On",
      },
      {
        id: "chg-13",
        at: ago(60 * 27),
        actor: "Dana Irving",
        revision: 13,
        scope: "Irving Books",
        setting: "Walmart Marketplace US",
        from: "Use workspace default",
        to: "On",
      },
    ],
  };
}

/* ---------- Read-only observations: issues, runs and offers ---------- */

export type Severity = "error" | "warning";

export interface IssueExample {
  sku: string;
  title: string;
  value: string;
}

export interface Issue {
  id: string;
  feedId: string;
  severity: Severity;
  title: string;
  /** What causes it and what a fix looks like, in plain words. */
  detail: string;
  field: string;
  affected: number;
  firstSeen: string;
  examples: IssueExample[];
  /** A draft Janus prepared, shown only where Janus is on for the shop. */
  janus?: JanusProposal;
}

export interface JanusProposal {
  /** The rule it would add, in the rule editor's words. */
  rule: string;
  summary: string;
  fixes: number;
  review: number;
  preview: { sku: string; title: string; before: string; after: string }[];
}

export const ISSUES: Issue[] = [
  {
    id: "iss-gtin",
    feedId: "feed-ib-google",
    severity: "error",
    title: "Print editions missing a GTIN",
    detail:
      "Google needs a GTIN for books with an ISBN. These variants have no value in the mapped GTIN field.",
    field: "gtin",
    affected: 18,
    firstSeen: ago(60 * 50),
    examples: [
      { sku: "MM-HB-01", title: "Middlemarch, hardback", value: "(empty)" },
      { sku: "NS-PB-03", title: "North and South, paperback", value: "(empty)" },
      { sku: "VF-HB-02", title: "Vanity Fair, hardback", value: "(empty)" },
    ],
    janus: {
      rule: "When GTIN is empty, use variant.meta.isbn if it passes the ISBN-13 check",
      summary:
        "12 of these have an ISBN in the variant's book metadata that passes the check-digit test. Map it to GTIN for those 12 and flag the other 6 for review.",
      fixes: 12,
      review: 6,
      preview: [
        { sku: "MM-HB-01", title: "Middlemarch, hardback", before: "(empty)", after: "9780000000110" },
        { sku: "NS-PB-03", title: "North and South, paperback", before: "(empty)", after: "9780000000356" },
        { sku: "VF-HB-02", title: "Vanity Fair, hardback", before: "(empty)", after: "Flagged: ISBN fails check digit" },
      ],
    },
  },
  {
    id: "iss-image",
    feedId: "feed-ib-google",
    severity: "error",
    title: "Main image is too small",
    detail: "Google rejects images under 100 × 100 px. Replace the product image in WooCommerce.",
    field: "image_link",
    affected: 9,
    firstSeen: ago(60 * 120),
    examples: [
      { sku: "CR-PB-01", title: "Cranford, paperback", value: "80 × 120 px" },
      { sku: "SL-PB-02", title: "Silas Marner, paperback", value: "64 × 96 px" },
    ],
  },
  {
    id: "iss-sale",
    feedId: "feed-ib-google",
    severity: "error",
    title: "Sale price without a sale period",
    detail:
      "A sale price is set but the sale has no start and end date, so the price on the page and in the feed can disagree.",
    field: "sale_price_effective_date",
    affected: 9,
    firstSeen: ago(60 * 6),
    examples: [{ sku: "BH-PB-04", title: "Bleak House, paperback", value: "$9.99, no dates" }],
  },
  {
    id: "iss-brand",
    feedId: "feed-ib-google",
    severity: "warning",
    title: "Brand is empty, publisher is available",
    detail: "Google uses brand to match offers. The publisher field is filled for all of these.",
    field: "brand",
    affected: 41,
    firstSeen: ago(60 * 72),
    examples: [{ sku: "JE-AB-01", title: "Jane Eyre, audiobook", value: "(empty); publisher is Harbour Audio" }],
    janus: {
      rule: "When brand is empty, use product.attributes.publisher",
      summary: "Map publisher to brand when brand is empty. All 41 offers have a publisher.",
      fixes: 41,
      review: 0,
      preview: [
        { sku: "JE-AB-01", title: "Jane Eyre, audiobook", before: "(empty)", after: "Harbour Audio" },
        { sku: "MM-HB-01", title: "Middlemarch, hardback", before: "(empty)", after: "Harbour Classics" },
      ],
    },
  },
  {
    id: "iss-desc",
    feedId: "feed-ib-google",
    severity: "warning",
    title: "Description is very short",
    detail: "Descriptions under 150 characters tend to perform worse. These are accepted, but thin.",
    field: "description",
    affected: 17,
    firstSeen: ago(60 * 200),
    examples: [{ sku: "PP-EB-01", title: "Persuasion, ebook", value: "42 characters" }],
  },
  {
    id: "iss-wm-pages",
    feedId: "feed-ib-walmart",
    severity: "error",
    title: "Missing required attribute: number of pages",
    detail: "Walmart's Books product type requires a page count for print editions.",
    field: "numberOfPages",
    affected: 11,
    firstSeen: ago(60 * 30),
    examples: [{ sku: "MM-PB-02", title: "Middlemarch, paperback", value: "(empty)" }],
    janus: {
      rule: "Map product.attributes.pages to numberOfPages",
      summary: "Page count is in the 'pages' product attribute for 9 of these. Map it; 2 need a value entered.",
      fixes: 9,
      review: 2,
      preview: [
        { sku: "MM-PB-02", title: "Middlemarch, paperback", before: "(empty)", after: "880" },
        { sku: "CR-HB-01", title: "Cranford, hardback", before: "(empty)", after: "Needs a value: no page count in the shop" },
      ],
    },
  },
  {
    id: "iss-wm-match",
    feedId: "feed-ib-walmart",
    severity: "error",
    title: "Matched catalog item has a different title",
    detail:
      "The ISBN matches an existing Walmart item whose title differs. Review the match before the offer is attached to it.",
    field: "productIdentifiers",
    affected: 4,
    firstSeen: ago(60 * 9),
    examples: [{ sku: "OT-HB-01", title: "Oliver Twist, hardback", value: "Walmart item: Oliver Twist (Illustrated)" }],
  },
  {
    id: "iss-outlet-cond",
    feedId: "feed-outlet-google",
    severity: "warning",
    title: "Condition not set",
    detail: "Feedlane sends 'new' when condition is empty. Outlet stock may be used; set it if so.",
    field: "condition",
    affected: 4,
    firstSeen: ago(60 * 90),
    examples: [{ sku: "OUT-WH-11", title: "Wuthering Heights, paperback", value: "(empty) → new" }],
  },
];

export type RunStatus = "published" | "no-change" | "held" | "failed" | "processing";

export interface Run {
  id: string;
  feedId: string;
  trigger: "Schedule" | "Product change" | "Manual" | "Rule change";
  startedAt: string;
  durationSec: number;
  status: RunStatus;
  version?: number;
  offers: number;
  note?: string;
}

export const RUNS: Run[] = [
  { id: "run-1", feedId: "feed-ib-google", trigger: "Product change", startedAt: ago(6), durationSec: 48, status: "published", version: 212, offers: 1176 },
  { id: "run-2", feedId: "feed-ib-walmart", trigger: "Product change", startedAt: ago(12), durationSec: 95, status: "processing", version: 37, offers: 23, note: "Walmart is processing 23 updated SKUs." },
  { id: "run-3", feedId: "feed-outlet-google", trigger: "Schedule", startedAt: ago(18), durationSec: 14, status: "no-change", offers: 230 },
  { id: "run-4", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(36), durationSec: 51, status: "published", version: 211, offers: 1171 },
  { id: "run-5", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(66), durationSec: 302, status: "failed", offers: 0, note: "WooCommerce timed out after 3 retries. Version 210 stayed live." },
  { id: "run-6", feedId: "feed-ib-walmart", trigger: "Schedule", startedAt: ago(72), durationSec: 88, status: "published", version: 36, offers: 389 },
  { id: "run-7", feedId: "feed-outlet-google", trigger: "Schedule", startedAt: ago(48), durationSec: 13, status: "published", version: 96, offers: 230 },
  { id: "run-8", feedId: "feed-ib-google", trigger: "Schedule", startedAt: ago(60 * 5), durationSec: 47, status: "held", offers: 702, note: "41% of offers would have dropped out. Version 209 stayed live until the import was complete." },
  { id: "run-9", feedId: "feed-ib-google", trigger: "Rule change", startedAt: ago(60 * 26), durationSec: 55, status: "published", version: 209, offers: 1168, note: "Approved rule: exclude gift cards." },
  { id: "run-10", feedId: "feed-ib-walmart", trigger: "Manual", startedAt: ago(60 * 27), durationSec: 140, status: "published", version: 35, offers: 380 },
];

/* Offers in a feed preview: the source value next to what the feed sends. */

export type OfferStatus = "valid" | "warning" | "invalid" | "excluded";
export type Provenance = "source" | "rule" | "default";

export interface OfferField {
  attribute: string;
  output: string;
  via: Provenance;
  /** Where the value came from in the shop, if anywhere. */
  sourcePath?: string;
  sourceValue?: string;
  rule?: string;
  issue?: Severity;
}

export interface Offer {
  id: string;
  feedId: string;
  sku: string;
  title: string;
  edition: "Hardback" | "Paperback" | "Ebook" | "Audiobook";
  status: OfferStatus;
  statusNote?: string;
  fields: OfferField[];
}

const TITLE_RULE = "Title template: {title}, {edition} by {author}";

export const OFFERS: Offer[] = [
  {
    id: "ib-mm-hb",
    feedId: "feed-ib-google",
    sku: "MM-HB-01",
    title: "Middlemarch",
    edition: "Hardback",
    status: "invalid",
    statusNote: "Missing GTIN",
    fields: [
      { attribute: "id", output: "ib-mm-hb", via: "rule", sourcePath: "variant.id", sourceValue: "4471", rule: "Stable ID from parent slug + edition" },
      { attribute: "title", output: "Middlemarch, Hardback by George Eliot", via: "rule", sourcePath: "product.name", sourceValue: "Middlemarch", rule: TITLE_RULE },
      { attribute: "gtin", output: "", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "(empty)", issue: "error" },
      { attribute: "brand", output: "", via: "source", sourcePath: "product.attributes.brand", sourceValue: "(empty)", issue: "warning" },
      { attribute: "price", output: "34.00 USD", via: "source", sourcePath: "variant.regular_price", sourceValue: "34.00" },
      { attribute: "availability", output: "in_stock", via: "rule", sourcePath: "variant.stock_status", sourceValue: "instock", rule: "Stock status → availability" },
      { attribute: "condition", output: "new", via: "default", rule: "Default for this feed" },
      { attribute: "google_product_category", output: "Media > Books > Print Books", via: "rule", sourcePath: "product.categories", sourceValue: "Classics", rule: "Category map: Classics → Print Books" },
      { attribute: "link", output: "https://irvingbooks.example/books/middlemarch?edition=hardback", via: "source", sourcePath: "variant.permalink", sourceValue: "https://irvingbooks.example/books/middlemarch?edition=hardback" },
    ],
  },
  {
    id: "ib-mm-pb",
    feedId: "feed-ib-google",
    sku: "MM-PB-02",
    title: "Middlemarch",
    edition: "Paperback",
    status: "valid",
    fields: [
      { attribute: "id", output: "ib-mm-pb", via: "rule", sourcePath: "variant.id", sourceValue: "4472", rule: "Stable ID from parent slug + edition" },
      { attribute: "title", output: "Middlemarch, Paperback by George Eliot", via: "rule", sourcePath: "product.name", sourceValue: "Middlemarch", rule: TITLE_RULE },
      { attribute: "gtin", output: "9780000000127", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "9780000000127" },
      { attribute: "brand", output: "Harbour Classics", via: "source", sourcePath: "product.attributes.brand", sourceValue: "Harbour Classics" },
      { attribute: "price", output: "14.00 USD", via: "source", sourcePath: "variant.regular_price", sourceValue: "14.00" },
      { attribute: "availability", output: "in_stock", via: "rule", sourcePath: "variant.stock_status", sourceValue: "instock", rule: "Stock status → availability" },
      { attribute: "condition", output: "new", via: "default", rule: "Default for this feed" },
      { attribute: "google_product_category", output: "Media > Books > Print Books", via: "rule", sourcePath: "product.categories", sourceValue: "Classics", rule: "Category map: Classics → Print Books" },
      { attribute: "link", output: "https://irvingbooks.example/books/middlemarch?edition=paperback", via: "source", sourcePath: "variant.permalink", sourceValue: "https://irvingbooks.example/books/middlemarch?edition=paperback" },
    ],
  },
  {
    id: "ib-je-ab",
    feedId: "feed-ib-google",
    sku: "JE-AB-01",
    title: "Jane Eyre",
    edition: "Audiobook",
    status: "warning",
    statusNote: "Brand is empty",
    fields: [
      { attribute: "id", output: "ib-je-ab", via: "rule", sourcePath: "variant.id", sourceValue: "5120", rule: "Stable ID from parent slug + edition" },
      { attribute: "title", output: "Jane Eyre, Audiobook by Charlotte Brontë", via: "rule", sourcePath: "product.name", sourceValue: "Jane Eyre", rule: TITLE_RULE },
      { attribute: "gtin", output: "9780000000431", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "9780000000431" },
      { attribute: "brand", output: "", via: "source", sourcePath: "product.attributes.brand", sourceValue: "(empty)", issue: "warning" },
      { attribute: "price", output: "19.99 USD", via: "source", sourcePath: "variant.regular_price", sourceValue: "19.99" },
      { attribute: "availability", output: "in_stock", via: "rule", sourcePath: "variant.stock_status", sourceValue: "instock", rule: "Stock status → availability" },
      { attribute: "condition", output: "new", via: "default", rule: "Default for this feed" },
      { attribute: "google_product_category", output: "Media > Books > Audiobooks", via: "rule", sourcePath: "variant.attributes.format", sourceValue: "Audiobook", rule: "Category map: format Audiobook → Audiobooks" },
      { attribute: "link", output: "https://irvingbooks.example/books/jane-eyre?edition=audiobook", via: "source", sourcePath: "variant.permalink", sourceValue: "https://irvingbooks.example/books/jane-eyre?edition=audiobook" },
    ],
  },
  {
    id: "ib-gc-50",
    feedId: "feed-ib-google",
    sku: "GIFT-50",
    title: "Gift card, $50",
    edition: "Paperback",
    status: "excluded",
    statusNote: "Excluded by rule: gift cards",
    fields: [
      { attribute: "id", output: "—", via: "rule", sourcePath: "variant.id", sourceValue: "90", rule: "Exclude category: Gift cards" },
      { attribute: "title", output: "—", via: "rule", sourcePath: "product.name", sourceValue: "Gift card, $50", rule: "Exclude category: Gift cards" },
      { attribute: "price", output: "—", via: "rule", sourcePath: "variant.regular_price", sourceValue: "50.00", rule: "Exclude category: Gift cards" },
    ],
  },
  {
    id: "wm-mm-pb",
    feedId: "feed-ib-walmart",
    sku: "MM-PB-02",
    title: "Middlemarch",
    edition: "Paperback",
    status: "invalid",
    statusNote: "Missing number of pages",
    fields: [
      { attribute: "sku", output: "MM-PB-02", via: "source", sourcePath: "variant.sku", sourceValue: "MM-PB-02" },
      { attribute: "productIdentifiers.ISBN", output: "9780000000127", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "9780000000127" },
      { attribute: "productName", output: "Middlemarch (Paperback)", via: "rule", sourcePath: "product.name", sourceValue: "Middlemarch", rule: "Title template: {title} ({edition})" },
      { attribute: "numberOfPages", output: "", via: "source", sourcePath: "product.attributes.pages", sourceValue: "880", issue: "error" },
      { attribute: "price", output: "14.00 USD", via: "source", sourcePath: "variant.regular_price", sourceValue: "14.00" },
      { attribute: "quantity", output: "23", via: "source", sourcePath: "variant.stock_quantity", sourceValue: "23" },
      { attribute: "shipNode", output: "Main warehouse", via: "default", rule: "Connection setting: fulfillment location" },
    ],
  },
  {
    id: "wm-ns-pb",
    feedId: "feed-ib-walmart",
    sku: "NS-PB-03",
    title: "North and South",
    edition: "Paperback",
    status: "valid",
    fields: [
      { attribute: "sku", output: "NS-PB-03", via: "source", sourcePath: "variant.sku", sourceValue: "NS-PB-03" },
      { attribute: "productIdentifiers.ISBN", output: "9780000000356", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "9780000000356" },
      { attribute: "productName", output: "North and South (Paperback)", via: "rule", sourcePath: "product.name", sourceValue: "North and South", rule: "Title template: {title} ({edition})" },
      { attribute: "numberOfPages", output: "544", via: "source", sourcePath: "product.attributes.pages", sourceValue: "544" },
      { attribute: "price", output: "12.50 USD", via: "source", sourcePath: "variant.regular_price", sourceValue: "12.50" },
      { attribute: "quantity", output: "8", via: "source", sourcePath: "variant.stock_quantity", sourceValue: "8" },
      { attribute: "shipNode", output: "Main warehouse", via: "default", rule: "Connection setting: fulfillment location" },
    ],
  },
  {
    id: "out-wh-pb",
    feedId: "feed-outlet-google",
    sku: "OUT-WH-11",
    title: "Wuthering Heights",
    edition: "Paperback",
    status: "warning",
    statusNote: "Condition not set",
    fields: [
      { attribute: "id", output: "out-wh-pb", via: "rule", sourcePath: "variant.id", sourceValue: "311", rule: "Stable ID from parent slug + edition" },
      { attribute: "title", output: "Wuthering Heights, Paperback by Emily Brontë", via: "rule", sourcePath: "product.name", sourceValue: "Wuthering Heights", rule: TITLE_RULE },
      { attribute: "gtin", output: "9780000000578", via: "source", sourcePath: "variant.meta.gtin", sourceValue: "9780000000578" },
      { attribute: "price", output: "6.00 USD", via: "source", sourcePath: "variant.sale_price", sourceValue: "6.00" },
      { attribute: "condition", output: "new", via: "default", rule: "Default for this feed", issue: "warning" },
    ],
  },
];
