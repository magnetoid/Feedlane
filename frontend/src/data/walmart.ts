import type { SourceVariant } from "@/domain/catalog";
import type { SpecChange, WalmartItem } from "@/domain/walmart";

/*
  Sample Walmart catalog items and item spec. The version names follow Walmart's format; the
  changes between them are made up for the sample.
*/

/** The Walmart item a variant's ISBN matched. Every other one is from a different publisher. */
export function sampleItem(v: SourceVariant): WalmartItem {
  const n = Number(v.fields.gtin.slice(-6)) || 0;
  const other = n % 2 === 1;
  return {
    itemId: String(510_000_000 + n),
    title: v.walmartMatchTitle ?? v.fields.title,
    brand: other || !v.fields.brand ? "Lantern Illustrated Press" : v.fields.brand,
    price: (Number(v.fields.price) * (other ? 1.6 : 0.97)).toFixed(2),
  };
}

export const ITEM_SPEC = {
  productType: "Books",
  version: "5.0.20260607-22_38_54-api",
  newer: "5.0.20260829-12_49_39-api",
};

export const SPEC_CHANGES: SpecChange[] = [
  {
    attribute: "shortDescription",
    change: "Must be at least 150 characters",
    fails: (_, value) => (value.length < 150 ? `${value.length} characters` : undefined),
  },
  {
    attribute: "bookFormat",
    change: "Becomes required. The shop's Format field can fill it",
    fails: (v) => (v.fields.edition ? undefined : "No format in the shop"),
  },
];
