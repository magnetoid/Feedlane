/*
  The normalized catalog: sellable variants as Feedlane stores them after import.
  Every value keeps the shop field it came from, so the dashboard can trace any feed
  value back to its source.
*/

export type SourceField =
  | "id"
  | "sku"
  | "slug"
  | "title"
  | "author"
  | "edition"
  | "category"
  | "gtin"
  | "isbn"
  | "brand"
  | "publisher"
  | "pageCount"
  | "legacyPages"
  | "price"
  | "salePrice"
  | "stockStatus"
  | "stockQuantity"
  | "description"
  | "image"
  | "permalink"
  | "condition"
  | "tags"
  | "adResults";

export interface SourceVariant {
  key: string;
  fields: Record<SourceField, string>;
  /** Main image size in pixels, from the import's image check. */
  imageSize: [number, number];
  /** Whether a sale price has start and end dates. */
  hasSaleDates: boolean;
  /** Title of the Walmart catalog item this variant's identifier matched, if any. */
  walmartMatchTitle?: string;
}

export const SOURCE_FIELDS: Record<SourceField, { path: string; label: string }> = {
  id: { path: "variant.id", label: "Variant ID" },
  sku: { path: "variant.sku", label: "SKU" },
  slug: { path: "product.slug", label: "Product slug" },
  title: { path: "product.name", label: "Product name" },
  author: { path: "product.attributes.author", label: "Author" },
  edition: { path: "variant.attributes.format", label: "Format" },
  category: { path: "product.categories", label: "Category" },
  gtin: { path: "variant.meta.gtin", label: "GTIN" },
  isbn: { path: "variant.meta.isbn", label: "ISBN in book metadata" },
  brand: { path: "product.attributes.brand", label: "Brand" },
  publisher: { path: "product.attributes.publisher", label: "Publisher" },
  pageCount: { path: "product.attributes.page_count", label: "Page count" },
  legacyPages: { path: "product.meta.pages", label: "Pages (older field)" },
  price: { path: "variant.regular_price", label: "Regular price" },
  salePrice: { path: "variant.sale_price", label: "Sale price" },
  stockStatus: { path: "variant.stock_status", label: "Stock status" },
  stockQuantity: { path: "variant.stock_quantity", label: "Stock quantity" },
  description: { path: "product.description", label: "Description" },
  image: { path: "product.images[0].src", label: "Main image" },
  permalink: { path: "variant.permalink", label: "Product page URL" },
  condition: { path: "product.attributes.condition", label: "Condition" },
  tags: { path: "product.tags", label: "Tags" },
  // Not from the shop: how the product's ads did, read from the ad account the feed's ads plugin connects.
  adResults: { path: "feedlane.ad_results", label: "Ad results, last 30 days" },
};

export const SOURCE_FIELD_IDS = Object.keys(SOURCE_FIELDS) as SourceField[];

export const PRINT_EDITIONS = new Set(["Hardback", "Paperback"]);
export const BOOK_EDITIONS = new Set(["Hardback", "Paperback", "Ebook", "Audiobook"]);

export function displayName(v: SourceVariant): string {
  const { title, edition } = v.fields;
  return BOOK_EDITIONS.has(edition) ? `${title}, ${edition.toLowerCase()}` : title;
}

/* GTIN-13 / ISBN-13 check digit: weights 1 and 3, alternating. */
export function checkDigit13(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

export function isValid13(value: string): boolean {
  return /^\d{13}$/.test(value) && checkDigit13(value.slice(0, 12)) === Number(value[12]);
}
