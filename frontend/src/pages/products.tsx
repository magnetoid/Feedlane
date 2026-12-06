import { Download, Search } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { ListingPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sampleCampaigns } from "@/data/ads";
import { catalogFor } from "@/data/catalog";
import { AD_RESULT_LABEL, add, productResults, roas, type AdMetrics } from "@/domain/ads";
import { effectiveFeed, effectivePlugin } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { matchesSearch, needsAttention, productRows, type FeedContext, type ProductRow } from "@/domain/products";
import { publishedRuleset } from "@/domain/rulesets";
import type { DropReason } from "@/domain/runs";
import type { Feed, PluginId, Shop } from "@/domain/types";
import { downloadCsv, fileSlug } from "@/lib/csv";
import { money, num, plural, times } from "@/lib/format";
import { usePublishedBuilds } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

/*
  Products: one row per product in the shops in view, with where it stands in each channel.
  Feeds show what went out; this shows where a given book is and what's wrong with it.
*/

type View = "all" | "attention" | "out-of-stock" | "advertised";
const VIEWS: View[] = ["all", "attention", "out-of-stock", "advertised"];
const PAGE = 50;

const STOCK: Record<string, string> = { instock: "In stock", outofstock: "Out of stock", onbackorder: "On backorder" };

export function ProductsPage() {
  const { settings, rules } = useStore();
  const { shops, feeds, scope } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const held = useHeldRuns(feeds);
  const [params, setParams] = useSearchParams();

  const requested = params.get("view") as View;
  const view: View = VIEWS.includes(requested) ? requested : "all";
  const setView = (v: View) => {
    setParams(v === "all" ? {} : { view: v }, { replace: true });
    setLimit(PAGE);
  };
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);
  // The open product is in the URL (?product=<key>), so a search result or a link can open it.
  const openKey = params.get("product") ?? undefined;
  const setOpenKey = (key?: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (key) next.set("product", key);
        else next.delete("product");
        return next;
      },
      { replace: true },
    );

  const destinations = [...new Set(feeds.map((f) => f.destination))];

  // Rows are cheap to rebuild: builds and channel results are cached, and listings are lookups.
  const rows = (() => {
    // Ad spend over the last 30 days, from ad accounts switched on for each shop.
    const reading = sampleCampaigns().filter(
      (c) => shops.some((s) => s.id === c.shopId) && effectivePlugin(settings, c.shopId, c.plugin).status === "on",
    );
    const adsByShop = new Map<string, Map<string, AdMetrics>>();
    for (const p of productResults(reading, 30)) {
      const byKey = adsByShop.get(p.shopId) ?? new Map<string, AdMetrics>();
      byKey.set(p.key, byKey.has(p.key) ? add(byKey.get(p.key)!, p) : p);
      adsByShop.set(p.shopId, byKey);
    }

    return shops.flatMap((shop) => {
      const contexts: FeedContext[] = feeds
        .filter((f) => f.shopId === shop.id)
        .map((f) => {
          const h = held.find((x) => x.feed.id === f.id);
          return {
            feed: f,
            effective: effectiveFeed(settings, f.id),
            rules: publishedRuleset(rules, f.id).rules,
            build: builds.get(f.id)!,
            channel: channel.get(f.id)!,
            leaving: new Map<string, DropReason>(h?.assessment.dropped.flatMap((d) => d.keys.map((k) => [k, d.reason] as const)) ?? []),
          };
        });
      return productRows(catalogFor(shop.id), shop.id, contexts, adsByShop.get(shop.id));
    });
  })();

  const counts: Record<View, number> = {
    all: rows.length,
    attention: rows.filter(needsAttention).length,
    "out-of-stock": rows.filter((r) => r.variant.fields.stockStatus === "outofstock").length,
    advertised: rows.filter((r) => r.ads).length,
  };

  const inView = rows.filter((r) => {
    if (view === "attention") return needsAttention(r);
    if (view === "out-of-stock") return r.variant.fields.stockStatus === "outofstock";
    if (view === "advertised") return !!r.ads;
    return true;
  });
  const matches = inView.filter((r) => matchesSearch(r, query));
  const sorted = [...matches].sort((a, b) =>
    view === "attention"
      ? b.severity - a.severity || a.name.localeCompare(b.name)
      : view === "advertised"
        ? (b.ads?.spend ?? 0) - (a.ads?.spend ?? 0)
        : a.name.localeCompare(b.name),
  );
  const shown = sorted.slice(0, limit);
  const open = rows.find((r) => r.key === openKey);
  const shopName = (id: string) => shops.find((s) => s.id === id)?.name ?? id;

  return (
    <>
      <PageHeader
        title="Products"
        description={
          <>
            {plural(rows.length, "product")} in {scope === "all" ? plural(shops.length, "shop") : shops[0]?.name}, with where each
            stands in every channel. {plural(counts.attention, "product")} {counts.attention === 1 ? "needs" : "need"} attention.
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            disabled={sorted.length === 0}
            onClick={() => {
              downloadCsv(`${fileSlug(scope === "all" ? "all shops" : (shops[0]?.name ?? ""), "products", view)}.csv`, [
                ["Product", "SKU", "ISBN", "Author", "Edition", "Shop", "Price", "Sale price", "Stock", ...feeds.map((f) => f.name), "Ad spend, 30 days", "Ad sales, 30 days"],
                ...sorted.map((r) => {
                  const f = r.variant.fields;
                  return [
                    r.name,
                    r.sku,
                    f.isbn,
                    f.author,
                    f.edition,
                    shopName(r.shopId),
                    f.price,
                    f.salePrice,
                    f.stockStatus === "outofstock" ? "Out of stock" : f.stockQuantity,
                    ...feeds.map((feed) => r.listings.find((l) => l.feedId === feed.id)?.label ?? ""),
                    r.ads ? r.ads.spend.toFixed(2) : "",
                    r.ads ? r.ads.sales.toFixed(2) : "",
                  ];
                }),
              ]);
            }}
          >
            <Download aria-hidden />
            Download CSV ({num(sorted.length)})
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="Show products"
          value={view}
          onChange={setView}
          options={[
            { value: "all", label: `All (${num(counts.all)})` },
            { value: "attention", label: `Needs attention (${num(counts.attention)})` },
            { value: "out-of-stock", label: `Out of stock (${num(counts["out-of-stock"])})` },
            ...(counts.advertised ? [{ value: "advertised" as const, label: `Advertised (${num(counts.advertised)})` }] : []),
          ]}
        />
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" />
          <Input
            type="search"
            aria-label="Search products by name, SKU, ISBN or author"
            placeholder="Name, SKU, ISBN or author"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            className="w-64 bg-surface pl-8"
          />
        </div>
      </div>

      {matches.length === 0 ? (
        <EmptyState title={query ? "No products match" : "No products in this view"}>
          {query ? "Try a shorter name, or search by SKU or ISBN." : "Nothing here needs you right now."}
        </EmptyState>
      ) : (
        <>
          <div className="@container">
            <Panel className="hidden @min-[48rem]:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Product</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead>Stock</TableHead>
                    {destinations.map((d) => (
                      <TableHead key={d}>{plugin(d).shortName ?? plugin(d).name}</TableHead>
                    ))}
                    {counts.advertised > 0 && <TableHead className="pr-5 text-right">Ad spend, 30 days</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((row) => (
                    <ProductTableRow
                      key={`${row.shopId}:${row.key}`}
                      row={row}
                      destinations={destinations}
                      showShop={shops.length > 1}
                      shopName={shopName(row.shopId)}
                      showAds={counts.advertised > 0}
                      onOpen={() => setOpenKey(row.key)}
                    />
                  ))}
                </TableBody>
              </Table>
            </Panel>
            <Panel className="@min-[48rem]:hidden">
              <ul className="divide-y divide-line">
                {shown.map((row) => (
                  <ProductListItem
                    key={`${row.shopId}:${row.key}`}
                    row={row}
                    destinations={destinations}
                    showShop={shops.length > 1}
                    shopName={shopName(row.shopId)}
                    showAds={counts.advertised > 0}
                    onOpen={() => setOpenKey(row.key)}
                  />
                ))}
              </ul>
            </Panel>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-2">
              Showing {num(shown.length)} of {plural(matches.length, "product")}.
            </p>
            {shown.length < matches.length && (
              <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                Show {Math.min(PAGE, matches.length - shown.length)} more
              </Button>
            )}
          </div>
        </>
      )}

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenKey(undefined)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open && <ProductDetail row={open} feeds={feeds} shops={shops} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function ProductTableRow({
  row,
  destinations,
  showShop,
  shopName,
  showAds,
  onOpen,
}: {
  row: ProductRow;
  destinations: PluginId[];
  showShop: boolean;
  shopName: string;
  showAds: boolean;
  onOpen: () => void;
}) {
  const f = row.variant.fields;
  return (
    <TableRow className="align-top">
      <TableCell className="min-w-60 pl-5 whitespace-normal">
        <button
          type="button"
          onClick={onOpen}
          className="text-left font-medium text-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {row.name}
        </button>
        <span className="block text-xs text-ink-2">
          {row.sku}
          {showShop && <>, {shopName}</>}
        </span>
      </TableCell>
      <TableCell className="tabular text-right">
        <Price price={f.price} sale={f.salePrice} />
      </TableCell>
      <TableCell className="whitespace-nowrap text-ink-2">
        {STOCK[f.stockStatus] ?? f.stockStatus}
        {f.stockStatus === "instock" && <span className="tabular text-ink-3"> ({f.stockQuantity})</span>}
      </TableCell>
      {destinations.map((d) => {
        const listing = row.listings.find((l) => l.destination === d);
        return (
          <TableCell key={d}>
            {listing ? <ListingPill listing={listing} /> : <span className="text-xs text-ink-3">No feed</span>}
          </TableCell>
        );
      })}
      {showAds && (
        <TableCell className="tabular pr-5 text-right">
          {row.ads ? money(row.ads.spend) : <span className="text-ink-3">None</span>}
        </TableCell>
      )}
    </TableRow>
  );
}

/* One product where the table doesn't fit: name and price, then stock and each channel, labelled. */
function ProductListItem({
  row,
  destinations,
  showShop,
  shopName,
  showAds,
  onOpen,
}: {
  row: ProductRow;
  destinations: PluginId[];
  showShop: boolean;
  shopName: string;
  showAds: boolean;
  onOpen: () => void;
}) {
  const f = row.variant.fields;
  return (
    <li className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onOpen}
            className="text-left font-medium text-ink underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {row.name}
          </button>
          <span className="block text-xs text-ink-2">
            {row.sku}
            {showShop && <>, {shopName}</>}
          </span>
          <span className="block text-xs text-ink-2">
            {STOCK[f.stockStatus] ?? f.stockStatus}
            {f.stockStatus === "instock" && <span className="tabular"> ({f.stockQuantity})</span>}
          </span>
        </div>
        <div className="tabular shrink-0 text-right">
          <Price price={f.price} sale={f.salePrice} />
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {destinations.map((d) => {
          const listing = row.listings.find((l) => l.destination === d);
          return (
            <span key={d} className="inline-flex items-center gap-1.5">
              <span className="text-xs text-ink-2">{plugin(d).shortName ?? plugin(d).name}</span>
              {listing ? <ListingPill listing={listing} /> : <span className="text-xs text-ink-3">No feed</span>}
            </span>
          );
        })}
        {showAds && row.ads && (
          <span className="tabular text-xs text-ink-2">
            Ad spend <span className="text-ink">{money(row.ads.spend)}</span>
          </span>
        )}
      </div>
    </li>
  );
}

function Price({ price, sale }: { price: string; sale: string }) {
  if (!sale) return <>{money(Number(price))}</>;
  return (
    <>
      {money(Number(sale))}
      <span className="block text-xs text-ink-3">
        <span className="sr-only">Regular price </span>
        <s>{money(Number(price))}</s>
      </span>
    </>
  );
}

function ProductDetail({ row, feeds, shops }: { row: ProductRow; feeds: Feed[]; shops: Shop[] }) {
  const f = row.variant.fields;
  const feedName = (id: string) => feeds.find((x) => x.id === id)?.name ?? id;
  const shop = shops.find((s) => s.id === row.shopId);

  return (
    <>
      <SheetHeader className="border-b border-line pr-12">
        <SheetTitle className="text-ink">{row.name}</SheetTitle>
        <SheetDescription>
          {row.sku}, {shop?.name}
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-6 px-4 pb-6">
        <section>
          <h3 className="font-medium text-ink">In each channel</h3>
          <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-surface">
            {row.listings.map((l) => (
              <li key={l.feedId} className="space-y-1.5 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-ink">{feedName(l.feedId)}</span>
                  <ListingPill listing={l} />
                </div>
                {l.detail && <p className="text-ink-2">{l.detail}</p>}
                {l.warnings > 0 && <p className="text-xs text-warn">{plural(l.warnings, "warning")} from Feedlane's checks.</p>}
                <Link to={`/feeds/${l.feedId}?offer=${encodeURIComponent(row.key)}`} className="inline-block text-brand underline-offset-4 hover:underline">
                  Open in the feed
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {row.ads && (
          <section>
            <h3 className="font-medium text-ink">Ads, last 30 days</h3>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3">
              <Fact label="Spend" value={money(row.ads.spend)} />
              <Fact label="Sales" value={money(row.ads.sales)} />
              <Fact label="Return" value={times(roas(row.ads))} />
              <Fact label="Orders" value={num(Math.round(row.ads.orders))} />
              <Fact label="Result" value={row.ads.result ? AD_RESULT_LABEL[row.ads.result] : "None"} />
            </dl>
            {f.stockStatus === "outofstock" && (
              <p className="mt-2 text-warn">Out of stock, so ads stop showing it until it's back in stock.</p>
            )}
          </section>
        )}

        <section>
          <h3 className="font-medium text-ink">From the shop</h3>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg border border-line bg-surface px-4 py-3">
            <Fact label="Price" value={money(Number(f.price))} />
            <Fact label="Sale price" value={f.salePrice ? money(Number(f.salePrice)) : "None"} />
            <Fact label="Stock" value={`${STOCK[f.stockStatus] ?? f.stockStatus}${f.stockStatus === "instock" ? `, ${f.stockQuantity}` : ""}`} />
            <Fact label="Format" value={f.edition} />
            <Fact label="GTIN" value={f.gtin || "None"} />
            <Fact label="Author" value={f.author || "None"} />
            {f.tags && <Fact label="Tags" value={f.tags} wide />}
          </dl>
        </section>
      </div>
    </>
  );
}

function Fact({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "col-span-2" : undefined}>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="tabular break-words text-ink">{value}</dd>
    </div>
  );
}
