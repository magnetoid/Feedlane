import { useMemo, useState } from "react";
import { Link } from "react-router";
import { PageHeader, Panel } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { catalogFor } from "@/data/catalog";
import { categoryRows, type CategoryRow } from "@/domain/categories";
import { publishedRuleset } from "@/domain/rulesets";
import type { Shop } from "@/domain/types";
import { num } from "@/lib/format";
import { buildFor } from "@/state/builds";
import { useScoped, useStore } from "@/state/store";

/*
  Preview of category mapping: one table per shop, from the shop's own categories to
  Google's product categories and Walmart's product types. The Google column shows what the
  feed's rules give each edition today.
*/

const GOOGLE_BOOKS = ["Media > Books > Print Books", "Media > Books > E-books", "Media > Books > Audiobooks", "Media > Books"];

export function CategoriesPage() {
  const { shops } = useScoped();
  return (
    <>
      <PageHeader
        title="Category mapping"
        description="Map each shop category to the channels' own categories once, and every feed of the shop uses it. Today each feed sets its Google category with its own rules."
      />
      <PreviewNote pluginId="category-mapping" />
      <div className="space-y-8">
        {shops.map((shop) => (
          <ShopCategories key={shop.id} shop={shop} />
        ))}
      </div>
    </>
  );
}

function ShopCategories({ shop }: { shop: Shop }) {
  const { settings, rules } = useStore();
  const googleFeed = settings.feeds.find((f) => f.shopId === shop.id && f.destination === "google-merchant");
  const hasWalmart = settings.feeds.some((f) => f.shopId === shop.id && f.destination === "walmart-us");
  const [changed, setChanged] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    const google = googleFeed
      ? (() => {
          const r = publishedRuleset(rules, googleFeed.id).rules;
          return { build: buildFor(googleFeed, r), rules: r };
        })()
      : undefined;
    return categoryRows(catalogFor(shop.id), google);
  }, [shop.id, googleFeed, rules]);

  return (
    <section>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold text-ink">{shop.name}</h2>
        {googleFeed && (
          <Link to={`/feeds/${googleFeed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
            See the rules that set them today
          </Link>
        )}
      </div>
      <Panel className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Shop category</TableHead>
              <TableHead className="text-right">Variants</TableHead>
              <TableHead>Google product category</TableHead>
              <TableHead className="pr-5">Walmart product type</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="py-3 pl-5">
                  <div className="font-medium text-ink">{row.category}</div>
                  <div className="text-xs text-ink-2">{row.edition}</div>
                </TableCell>
                <TableCell className="tabular text-right">{num(row.variants)}</TableCell>
                <TableCell className="whitespace-normal">
                  <GoogleCell
                    row={row}
                    value={changed[row.id]}
                    onChange={(v) => setChanged((c) => ({ ...c, [row.id]: v }))}
                    shopName={shop.name}
                  />
                </TableCell>
                <TableCell className="pr-5 whitespace-normal">
                  {row.walmart.kind === "mapped" ? (
                    <span className="text-ink">{row.walmart.value}</span>
                  ) : (
                    <span className="text-ink-2">{row.walmart.why}</span>
                  )}
                  {!hasWalmart && row.walmart.kind === "mapped" && <div className="text-xs text-ink-2">Used once the shop has a Walmart feed</div>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </section>
  );
}

function GoogleCell({
  row,
  value,
  onChange,
  shopName,
}: {
  row: CategoryRow;
  value?: string;
  onChange: (v: string) => void;
  shopName: string;
}) {
  const g = row.google;
  if (!g) return <span className="text-ink-2">No Google feed</span>;
  if (g.kind === "excluded") return <span className="text-ink-2">Left out by the rule "{g.label}"</span>;
  const current = value ?? (g.kind === "mapped" ? g.value : undefined);
  return (
    <div className="max-w-[22rem]">
      <Select value={current} onValueChange={onChange}>
        <SelectTrigger className="h-8 w-full bg-surface" aria-label={`Google category for ${row.category}, ${row.edition}, in ${shopName}`}>
          <SelectValue placeholder="Choose a category" />
        </SelectTrigger>
        <SelectContent>
          {GOOGLE_BOOKS.map((c) => (
            <SelectItem key={c} value={c}>
              {c}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="mt-1 text-xs text-ink-2">
        {value && g.kind === "mapped" && value !== g.value
          ? `Changed here from ${g.value}. Not saved.`
          : g.kind === "missing"
            ? "No category yet"
            : "From the feed's rules"}
      </p>
    </div>
  );
}
