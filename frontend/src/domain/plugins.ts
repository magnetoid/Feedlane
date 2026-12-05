import type { PluginCategory, PluginDef, PluginId, PluginStage } from "./types";

/*
  The plugin registry. In the product each plugin registers itself with an ID, version,
  category, config schema, dependencies and capabilities; the registry drives Settings.

  Every input (shop platforms and files products come from) and output (marketplaces,
  shopping channels and ad channels products go to) Feedlane plans to support is listed,
  so a workspace can decide what its shops may use. Only the "available" ones work in this
  dashboard: WooCommerce, Google Merchant Center and Walmart from the first release, Janus,
  and the Google Ads and Walmart Connect readers that the Advertising page uses. The rest
  are placeholders: they can be switched on, and wait for their release.
*/

const source: PluginId[] = ["woocommerce"];

type Entry = Omit<PluginDef, "group">;

/** A plugin that isn't built yet: listed so it can be allowed and chosen ahead of its release. */
function placeholder(
  id: PluginId,
  name: string,
  category: PluginDef["category"],
  summary: string,
  extra: Partial<Entry> = {},
): Entry {
  return {
    id,
    name,
    shortName: name,
    category,
    stage: "planned",
    version: "0.0.0",
    summary,
    requires: category === "source" ? [] : source,
    connection: { label: `${name} connection` },
    ...extra,
  };
}

const ENTRIES: Entry[] = [
  /* ---------- Sources ---------- */
  {
    id: "woocommerce",
    name: "WooCommerce",
    shortName: "WooCommerce",
    category: "source",
    stage: "available",
    version: "0.1.0",
    summary: "Imports products and variants through a read-only connection.",
    requires: [],
    connection: { label: "WooCommerce connection" },
  },
  {
    id: "shopify",
    name: "Shopify",
    shortName: "Shopify",
    category: "source",
    stage: "next",
    version: "0.0.0",
    summary: "Imports products, variants and inventory from a Shopify store.",
    requires: [],
    connection: { label: "Shopify app install" },
  },
  {
    id: "file-import",
    name: "CSV or XML file",
    shortName: "File import",
    category: "source",
    stage: "planned",
    version: "0.0.0",
    summary: "Imports a catalog from a file, or from a product feed you already have, on a schedule.",
    requires: [],
  },
  {
    id: "medusa",
    name: "Medusa",
    shortName: "Medusa",
    category: "source",
    stage: "planned",
    version: "0.0.0",
    summary: "Imports products and variants from a Medusa store's API.",
    requires: [],
    connection: { label: "Medusa API key" },
  },

  /* ---------- Marketplaces ---------- */
  {
    id: "walmart-us",
    name: "Walmart Marketplace US",
    shortName: "Walmart",
    category: "marketplace",
    stage: "available",
    version: "0.1.0",
    summary: "Submits seller-fulfilled listings, prices and inventory through the Walmart API.",
    markets: "United States",
    requires: source,
    connection: { label: "Walmart seller authorisation" },
  },
  {
    id: "amazon",
    name: "Amazon",
    shortName: "Amazon",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Offers on existing Amazon catalog pages or new listings, with price and inventory updates.",
    markets: "United States, Canada, Mexico, United Kingdom, Europe and more",
    requires: source,
    connection: { label: "Amazon seller authorisation" },
  },
  {
    id: "ebay",
    name: "eBay",
    shortName: "eBay",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Fixed-price listings with price and inventory updates.",
    markets: "United States and eBay's international sites",
    requires: source,
    connection: { label: "eBay seller authorisation" },
  },
  {
    id: "etsy",
    name: "Etsy",
    shortName: "Etsy",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings for handmade, vintage and craft supply items.",
    markets: "Worldwide",
    requires: source,
    connection: { label: "Etsy shop connection" },
  },
  {
    id: "target-plus",
    name: "Target Plus",
    shortName: "Target Plus",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings on Target's invitation-only marketplace for third-party sellers.",
    markets: "United States",
    requires: source,
    connection: { label: "Target Plus partner account" },
  },
  {
    id: "best-buy",
    name: "Best Buy Marketplace",
    shortName: "Best Buy",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings on Best Buy's marketplace for third-party sellers.",
    markets: "United States, Canada",
    requires: source,
    connection: { label: "Best Buy seller account" },
  },
  {
    id: "wayfair",
    name: "Wayfair",
    shortName: "Wayfair",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Products, prices and inventory for Wayfair, sent as a supplier.",
    markets: "United States, Canada, United Kingdom",
    requires: source,
    connection: { label: "Wayfair supplier account" },
  },
  {
    id: "newegg",
    name: "Newegg",
    shortName: "Newegg",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings with price and inventory updates, mostly electronics.",
    markets: "United States, Canada",
    requires: source,
    connection: { label: "Newegg seller account" },
  },
  {
    id: "abebooks",
    name: "AbeBooks",
    shortName: "AbeBooks",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings for new, used and rare books.",
    markets: "Worldwide",
    requires: source,
    connection: { label: "AbeBooks seller account" },
  },
  {
    id: "kaufland",
    name: "Kaufland Global Marketplace",
    shortName: "Kaufland",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings with price and inventory updates.",
    markets: "Germany and other European countries",
    requires: source,
    connection: { label: "Kaufland seller account" },
  },
  {
    id: "bol",
    name: "Bol",
    shortName: "Bol",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Offers on existing Bol products or new listings, with price and inventory updates.",
    markets: "Netherlands, Belgium",
    requires: source,
    connection: { label: "Bol seller account" },
  },
  {
    id: "allegro",
    name: "Allegro",
    shortName: "Allegro",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Offers with price and inventory updates.",
    markets: "Poland, Czechia, Slovakia, Hungary",
    requires: source,
    connection: { label: "Allegro seller account" },
  },
  {
    id: "mercado-libre",
    name: "Mercado Libre",
    shortName: "Mercado Libre",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Listings with price and inventory updates.",
    markets: "Latin America",
    requires: source,
    connection: { label: "Mercado Libre seller account" },
  },
  {
    id: "zalando",
    name: "Zalando",
    shortName: "Zalando",
    category: "marketplace",
    stage: "planned",
    version: "0.0.0",
    summary: "Fashion and lifestyle items through Zalando's partner program.",
    markets: "Europe",
    requires: source,
    connection: { label: "Zalando partner account" },
  },

  /* ---------- Shopping channels ---------- */
  {
    id: "google-merchant",
    name: "Google Merchant Center",
    shortName: "Google",
    category: "channel",
    stage: "available",
    version: "0.1.0",
    summary: "Publishes a hosted XML feed that Merchant Center fetches on a schedule. It feeds free listings and Shopping ads.",
    requires: source,
  },
  {
    id: "meta-catalog",
    name: "Meta catalog",
    shortName: "Meta",
    category: "channel",
    stage: "next",
    version: "0.0.0",
    summary: "Publishes a catalog for Facebook and Instagram shops and for catalog ads.",
    requires: source,
    connection: { label: "Meta business connection" },
  },
  {
    id: "microsoft-merchant",
    name: "Microsoft Merchant Center",
    shortName: "Microsoft",
    category: "channel",
    stage: "planned",
    version: "0.0.0",
    summary: "Publishes a feed for Bing shopping results and Microsoft Shopping ads.",
    requires: source,
    connection: { label: "Microsoft Merchant Center store" },
  },
  {
    id: "pinterest",
    name: "Pinterest catalog",
    shortName: "Pinterest",
    category: "channel",
    stage: "planned",
    version: "0.0.0",
    summary: "Publishes a catalog for product Pins and Pinterest shopping ads.",
    requires: source,
    connection: { label: "Pinterest business account" },
  },
  {
    id: "tiktok",
    name: "TikTok catalog",
    shortName: "TikTok",
    category: "channel",
    stage: "planned",
    version: "0.0.0",
    summary: "Publishes a catalog for TikTok catalog ads.",
    requires: source,
    connection: { label: "TikTok business account" },
  },
  {
    id: "snapchat",
    name: "Snapchat catalog",
    shortName: "Snapchat",
    category: "channel",
    stage: "planned",
    version: "0.0.0",
    summary: "Publishes a catalog for Snapchat dynamic product ads.",
    requires: source,
    connection: { label: "Snapchat business account" },
  },

  /* ---------- Paid ads ---------- */
  {
    id: "google-ads",
    name: "Google Ads",
    shortName: "Google Ads",
    category: "ads",
    stage: "available",
    version: "0.1.0",
    summary: "Reads Shopping and Performance Max results for the products in your Merchant Center feed.",
    requires: ["google-merchant"],
    connection: { label: "Google Ads account link" },
  },
  {
    id: "walmart-connect",
    name: "Walmart Connect",
    shortName: "Walmart Connect",
    category: "ads",
    stage: "available",
    version: "0.1.0",
    summary: "Reads Sponsored Products results for your Walmart listings.",
    requires: ["walmart-us"],
    connection: { label: "Walmart Connect account" },
  },
  {
    id: "meta-ads",
    name: "Meta Advantage+ catalog ads",
    shortName: "Meta ads",
    category: "ads",
    stage: "next",
    version: "0.0.0",
    summary: "Reads catalog ad results from Facebook and Instagram for the products in your Meta catalog.",
    requires: ["meta-catalog"],
    connection: { label: "Meta ad account" },
  },
  {
    id: "microsoft-ads",
    name: "Microsoft Advertising",
    shortName: "Microsoft Ads",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Reads Shopping campaign results for the products in Microsoft Merchant Center.",
    requires: ["microsoft-merchant"],
    connection: { label: "Microsoft Advertising account" },
  },
  {
    id: "amazon-ads",
    name: "Amazon Sponsored Products",
    shortName: "Amazon Ads",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Reads Sponsored Products results for your Amazon listings.",
    requires: ["amazon"],
    connection: { label: "Amazon Ads account" },
  },
  {
    id: "pinterest-ads",
    name: "Pinterest shopping ads",
    shortName: "Pinterest ads",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Reads shopping ad results for the products in your Pinterest catalog.",
    requires: ["pinterest"],
    connection: { label: "Pinterest ad account" },
  },
  {
    id: "tiktok-ads",
    name: "TikTok catalog ads",
    shortName: "TikTok ads",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Reads catalog ad results for the products in your TikTok catalog.",
    requires: ["tiktok"],
    connection: { label: "TikTok ad account" },
  },
  {
    id: "snapchat-ads",
    name: "Snapchat dynamic product ads",
    shortName: "Snapchat ads",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Reads dynamic product ad results for the products in your Snapchat catalog.",
    requires: ["snapchat"],
    connection: { label: "Snapchat ad account" },
  },
  {
    id: "criteo",
    name: "Criteo",
    shortName: "Criteo",
    category: "ads",
    stage: "planned",
    version: "0.0.0",
    summary: "Sends a product feed for Criteo retargeting ads and reads their results.",
    requires: source,
    connection: { label: "Criteo account" },
  },

  /* ---------- More shop platforms and files ---------- */
  placeholder("bigcommerce", "BigCommerce", "source", "Imports products and variants from a BigCommerce store.", { connection: { label: "BigCommerce app install" } }),
  placeholder("wix", "Wix", "source", "Imports products and variants from a Wix store.", { connection: { label: "Wix app install" } }),
  placeholder("squarespace", "Squarespace", "source", "Imports products and variants from a Squarespace store."),
  placeholder("ecwid", "Ecwid", "source", "Imports products and options from an Ecwid store.", { connection: { label: "Ecwid app install" } }),
  placeholder("magento", "Magento Open Source", "source", "Imports simple and configurable products with their stock.", { shortName: "Magento" }),
  placeholder("prestashop", "PrestaShop", "source", "Imports products and combinations through the PrestaShop web service."),
  placeholder("shopware", "Shopware", "source", "Imports products and variants from Shopware 6."),
  placeholder("opencart", "OpenCart", "source", "Imports products and options from an OpenCart store."),
  placeholder("adobe-commerce", "Adobe Commerce", "source", "Imports products and stock from Adobe Commerce, Magento's commercial edition."),
  placeholder("salesforce-commerce", "Salesforce Commerce Cloud", "source", "Imports products and inventory from Salesforce B2C Commerce.", { shortName: "Salesforce" }),
  placeholder("commercetools", "commercetools", "source", "Imports products and variants from a commercetools project."),
  placeholder("google-sheets", "Google Sheets", "source", "Imports a catalog kept in a spreadsheet, row by row.", { connection: { label: "Google account connection" } }),

  /* ---------- More marketplaces ---------- */
  placeholder("otto", "OTTO Market", "marketplace", "Listings on OTTO's marketplace for partner sellers.", { shortName: "OTTO", markets: "Germany" }),
  placeholder("cdiscount", "Cdiscount", "marketplace", "Listings on Cdiscount's marketplace.", { markets: "France" }),
  placeholder("fnac", "Fnac Marketplace", "marketplace", "Listings on Fnac's marketplace, known for books, music and electronics.", { shortName: "Fnac", markets: "France" }),
  placeholder("empik", "Empik Marketplace", "marketplace", "Listings on Empik's marketplace, known for books and media.", { shortName: "Empik", markets: "Poland" }),
  placeholder("rakuten", "Rakuten", "marketplace", "Listings on Rakuten's marketplaces.", { markets: "Japan, France" }),
  placeholder("back-market", "Back Market", "marketplace", "Listings for refurbished electronics, graded by condition.", { markets: "United States and Europe" }),
  placeholder("reverb", "Reverb", "marketplace", "Listings for musical instruments and audio gear.", { markets: "Worldwide" }),
  placeholder("onbuy", "OnBuy", "marketplace", "Listings on OnBuy's marketplace.", { markets: "United Kingdom" }),
  placeholder("fruugo", "Fruugo", "marketplace", "One catalog listed, translated and priced for many countries.", { markets: "Worldwide" }),
  placeholder("shopee", "Shopee", "marketplace", "Listings on Shopee.", { markets: "Southeast Asia, Taiwan, Brazil" }),
  placeholder("lazada", "Lazada", "marketplace", "Listings on Lazada.", { markets: "Southeast Asia" }),
  placeholder("flipkart", "Flipkart", "marketplace", "Listings on Flipkart's marketplace.", { markets: "India" }),
  placeholder("noon", "noon", "marketplace", "Listings on noon.", { markets: "United Arab Emirates, Saudi Arabia, Egypt" }),
  placeholder("trendyol", "Trendyol", "marketplace", "Listings on Trendyol's marketplace.", { markets: "Türkiye and more" }),
  placeholder("emag", "eMAG Marketplace", "marketplace", "Listings on eMAG's marketplace.", { shortName: "eMAG", markets: "Romania, Bulgaria, Hungary" }),

  /* ---------- Price comparison ---------- */
  placeholder("idealo", "idealo", "channel", "Publishes a feed for idealo's price comparison.", { markets: "Germany, Austria and other European countries" }),
  placeholder("pricerunner", "PriceRunner", "channel", "Publishes a feed for PriceRunner's price comparison.", { markets: "United Kingdom and the Nordics" }),
  placeholder("ceneo", "Ceneo", "channel", "Publishes a feed for Ceneo's price comparison.", { markets: "Poland" }),

  /* ---------- Features ---------- */
  {
    id: "janus",
    name: "Janus",
    shortName: "Janus",
    category: "feature",
    stage: "available",
    version: "0.1.0",
    summary: "Suggests mappings, explains feed issues and drafts fixes for you to review.",
    requires: source,
  },

  /* ---------- More features (previews with sample data) ---------- */
  placeholder("category-mapping", "Category mapping", "feature", "Maps each shop category to the channels' own categories once, for every feed.", { stage: "next", connection: undefined }),
  placeholder("bulk-edit", "Bulk edit and overrides", "feature", "Changes feed values for chosen offers without touching the store, with approval.", { connection: undefined }),
  placeholder("translations", "Translations", "feature", "Translates titles and descriptions for feeds in another language.", { connection: undefined }),
  placeholder("title-tests", "Title tests", "feature", "Tries two title templates on halves of a feed and compares clicks.", { connection: undefined }),
  placeholder("stock-sync", "Stock and price sync", "feature", "Keeps stock and prices the same on every channel, with buffers and stock locations.", { stage: "next", connection: undefined }),
  placeholder("alerts", "Alerts", "feature", "Tells you by email or in Slack when a run is held, disapprovals rise or a connection lapses.", { stage: "next", connection: { label: "Slack workspace connection" } }),
  placeholder("order-import", "Order import", "feature", "Brings marketplace orders into the store, so stock is right after each sale.", { connection: undefined }),
  placeholder("repricing", "Repricing", "feature", "Moves marketplace prices within limits you set, following other sellers.", { connection: undefined }),
];

/* ---------- Kinds of plugin ---------- */

/** Each category's kinds, in the order Settings shows them, with the plugins of each kind. */
export const GROUPS: Record<PluginDef["category"], Record<string, PluginId[]>> = {
  source: {
    "Hosted platforms": ["shopify", "bigcommerce", "wix", "squarespace", "ecwid"],
    "Self-hosted platforms": ["woocommerce", "magento", "prestashop", "shopware", "opencart", "medusa"],
    "Enterprise platforms": ["adobe-commerce", "salesforce-commerce", "commercetools"],
    "Files and spreadsheets": ["file-import", "google-sheets"],
  },
  marketplace: {
    General: [
      "walmart-us", "amazon", "ebay", "target-plus", "kaufland", "otto", "cdiscount", "bol", "allegro", "emag",
      "onbuy", "fruugo", "rakuten", "mercado-libre", "trendyol", "noon", "flipkart", "shopee", "lazada",
    ],
    "Books and media": ["abebooks", "fnac", "empik"],
    Electronics: ["best-buy", "newegg", "back-market"],
    "Fashion": ["zalando"],
    "Home and furniture": ["wayfair"],
    "Handmade and specialist": ["etsy", "reverb"],
  },
  channel: {
    "Search and shopping": ["google-merchant", "microsoft-merchant"],
    Social: ["meta-catalog", "pinterest", "tiktok", "snapchat"],
    "Price comparison": ["idealo", "pricerunner", "ceneo"],
  },
  ads: {
    "Search and shopping ads": ["google-ads", "microsoft-ads"],
    "Social ads": ["meta-ads", "pinterest-ads", "tiktok-ads", "snapchat-ads"],
    "Retail media and retargeting": ["walmart-connect", "amazon-ads", "criteo"],
  },
  feature: {
    Assistant: ["janus"],
    "Catalog tools": ["category-mapping", "bulk-edit", "translations", "title-tests"],
    Operations: ["stock-sync", "alerts", "order-import", "repricing"],
  },
};

const groupOf = (e: Entry): string => {
  const found = Object.entries(GROUPS[e.category]).find(([, ids]) => ids.includes(e.id));
  if (!found) throw new Error(`No kind set for plugin ${e.id}`);
  return found[0];
};

const order = (e: Entry): number => {
  const ids = Object.values(GROUPS[e.category]).flat();
  return ids.indexOf(e.id);
};

const CATEGORY_ORDER: PluginDef["category"][] = ["source", "marketplace", "channel", "ads", "feature"];

export const PLUGINS: PluginDef[] = [...ENTRIES]
  .sort((a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) || order(a) - order(b))
  .map((e) => ({ ...e, group: groupOf(e) }));

/** Inputs are where products come from; outputs are where they go. */
export type Direction = "input" | "output" | "feature";

export function directionOf(category: PluginDef["category"]): Direction {
  if (category === "source") return "input";
  if (category === "feature") return "feature";
  return "output";
}

export const PLUGIN_IDS = PLUGINS.map((p) => p.id);

export function plugin(id: PluginId): PluginDef {
  const def = PLUGINS.find((p) => p.id === id);
  if (!def) throw new Error(`Unknown plugin: ${id}`);
  return def;
}

export const CATEGORY_LABEL: Record<PluginCategory, string> = {
  source: "Source",
  marketplace: "Marketplace",
  channel: "Shopping channel",
  ads: "Paid ads",
  feature: "Feature",
};

/** Plural headings, in the order Settings shows the groups. */
export const CATEGORY_GROUPS: { category: PluginCategory; title: string; description: string }[] = [
  { category: "source", title: "Shop platforms and files", description: "Feedlane imports products, variants, prices and stock from these." },
  { category: "marketplace", title: "Marketplaces", description: "Where you sell, with listings, prices and inventory kept in step." },
  {
    category: "channel",
    title: "Shopping channels",
    description: "Product catalogs for free listings, shops and the ads that run on them.",
  },
  {
    category: "ads",
    title: "Paid ads",
    description: "Ad accounts Feedlane reads results from, so ad spend shows next to the products and feeds behind it.",
  },
  { category: "feature", title: "Features", description: "Janus, catalog tools and operations inside Feedlane." },
];

/** Settings shows plugins in this order: what products come from, then where they go. */
export const DIRECTIONS: { direction: Direction; title: string; description: string; categories: PluginCategory[] }[] = [
  {
    direction: "input",
    title: "Input",
    description: "Where products come from: shop platforms, files and spreadsheets.",
    categories: ["source"],
  },
  {
    direction: "output",
    title: "Output",
    description: "Where products go: marketplaces, shopping channels and the ad accounts that promote them.",
    categories: ["marketplace", "channel", "ads"],
  },
  {
    direction: "feature",
    title: "Features",
    description: "Tools inside Feedlane that work across inputs and outputs. Most have a preview with sample data in the sidebar.",
    categories: ["feature"],
  },
];

/** "Sells in" for a marketplace, "Shows in" for a channel. */
export function marketsNote(def: PluginDef): string | null {
  if (!def.markets) return null;
  return `${def.category === "marketplace" ? "Sells in" : "Shows in"} ${def.markets}.`;
}

export const STAGE_LABEL: Record<PluginStage, string> = {
  available: "Available",
  next: "Coming next",
  planned: "Planned",
};
