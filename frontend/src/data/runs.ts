import type { SourceVariant } from "@/domain/catalog";
import type { ImportReport, RemovedFromSource } from "@/domain/runs";
import { catalogFor, mulberry32, shuffle } from "./catalog";
import { ago } from "./sample";

/*
  Source imports newer than the sample catalog, for runs that built from them.

  Irving Books Outlet, 39 minutes ago: the shop set its 40 annotated editions to Draft
  (80 variants) and deleted 3 illustrated editions (6 variants). The same import marked
  12 prices down by 15% and 5 books out of stock. The outlet feed's runs since then would
  take 86 of its 230 live offers out, so they're held and version 96 stays live.
*/

export interface SourceSnapshot {
  id: string;
  shopId: string;
  importedAt: string;
  report: ImportReport;
  catalog: () => SourceVariant[];
}

/** Product number from a book SKU such as OUT-MM-HB-054. */
const productOf = (v: SourceVariant) => Number(v.key.slice(-3));
const isBook = (v: SourceVariant) => v.fields.category === "Classics";

let outletCache: { catalog: SourceVariant[]; removed: Record<string, RemovedFromSource> } | undefined;

function outletAfterClearance() {
  if (outletCache) return outletCache;
  const base = catalogFor("shop-outlet");
  const removed: Record<string, RemovedFromSource> = {};
  for (const v of base.filter(isBook)) {
    const p = productOf(v);
    if (p >= 54 && p <= 93) removed[v.key] = "draft";
    if (p === 108 || p === 111 || p === 114) removed[v.key] = "deleted";
  }

  const kept = base.filter((v) => !removed[v.key]).map((v) => ({ ...v, fields: { ...v.fields } }));
  const rand = mulberry32(41);
  const books = shuffle(kept.filter(isBook), rand);
  for (const v of books.slice(0, 12)) v.fields.price = (Number(v.fields.price) * 0.85).toFixed(2);
  for (const v of books.slice(12).filter((b) => b.fields.stockStatus === "instock").slice(0, 5)) {
    v.fields.stockStatus = "outofstock";
    v.fields.stockQuantity = "0";
  }
  return (outletCache = { catalog: kept, removed });
}

export const SNAPSHOTS: Record<string, SourceSnapshot> = {
  "outlet-4187": {
    id: "outlet-4187",
    shopId: "shop-outlet",
    importedAt: ago(39),
    get report() {
      const { catalog, removed } = outletAfterClearance();
      return { reported: catalog.length, read: catalog.length, removed };
    },
    catalog: () => outletAfterClearance().catalog,
  },
};

export function snapshotCatalog(id: string): SourceVariant[] {
  const s = SNAPSHOTS[id];
  if (!s) throw new Error(`No sample import ${id}`);
  return s.catalog();
}
