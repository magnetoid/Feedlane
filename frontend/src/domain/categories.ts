import type { SourceVariant } from "./catalog";
import type { FeedBuild, Rule } from "./rules";

/*
  Category mapping, as a preview: each shop category (split by edition, since books map by
  format) with the Google product category its feed's rules give it today, and the Walmart
  product type it would get. Today the Google categories come from fixed rules in each feed;
  the feature would keep one mapping per shop for every feed.
*/

export type GoogleMapping =
  | { kind: "mapped"; value: string; ruleId?: string }
  | { kind: "excluded"; label: string }
  | { kind: "missing" };

export type WalmartMapping = { kind: "mapped"; value: string } | { kind: "none"; why: string };

export interface CategoryRow {
  id: string;
  category: string;
  edition: string;
  variants: number;
  /** Null when the shop has no Google feed. */
  google: GoogleMapping | null;
  walmart: WalmartMapping;
}

const PRINT = new Set(["Hardback", "Paperback"]);

function walmartFor(category: string, edition: string): WalmartMapping {
  if (category !== "Classics") return { kind: "none", why: "Not sold on Walmart" };
  if (PRINT.has(edition)) return { kind: "mapped", value: "Books" };
  return { kind: "none", why: "No Walmart product type for digital editions" };
}

function googleFor(keys: string[], build: FeedBuild, rules: Rule[]): GoogleMapping {
  const offers = keys.map((k) => build.byKey.get(k)).filter((o) => !!o);
  const excluded = offers.find((o) => o.status === "excluded");
  if (excluded && offers.every((o) => o.status === "excluded")) {
    const rule = rules.find((r) => r.id === excluded.excludedBy);
    return { kind: "excluded", label: rule && "label" in rule && rule.label ? rule.label : "a rule" };
  }
  const counts = new Map<string, { n: number; ruleId?: string }>();
  for (const o of offers) {
    if (o.status === "excluded") continue;
    const v = o.values["google_product_category"];
    if (!v?.value) continue;
    const c = counts.get(v.value) ?? { n: 0, ruleId: v.ruleId };
    c.n++;
    counts.set(v.value, c);
  }
  const top = [...counts].sort((a, b) => b[1].n - a[1].n)[0];
  return top ? { kind: "mapped", value: top[0], ruleId: top[1].ruleId } : { kind: "missing" };
}

export function categoryRows(
  catalog: SourceVariant[],
  google?: { build: FeedBuild; rules: Rule[] },
): CategoryRow[] {
  const groups = new Map<string, { category: string; edition: string; keys: string[] }>();
  for (const v of catalog) {
    const { category, edition } = v.fields;
    const id = `${category}/${edition}`;
    const g = groups.get(id) ?? { category, edition, keys: [] };
    g.keys.push(v.key);
    groups.set(id, g);
  }
  return [...groups.entries()]
    .map(([id, g]) => ({
      id,
      category: g.category,
      edition: g.edition,
      variants: g.keys.length,
      google: google ? googleFor(g.keys, google.build, google.rules) : null,
      walmart: walmartFor(g.category, g.edition),
    }))
    .sort((a, b) => b.variants - a.variants);
}
