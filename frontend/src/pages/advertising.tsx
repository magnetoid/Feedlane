import { SettingsLink } from "@/components/settings-dialog";
import { useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { ChartLegend, SpendSalesChart, SpendSalesTable } from "@/components/ad-chart";
import { EmptyState, PageHeader, Panel, Section } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { AdProblemPill, CampaignPill, StagePill } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { sampleCampaigns } from "@/data/ads";
import {
  AD_RESULT_LABEL,
  AD_RESULT_LIMITS,
  adProblem,
  adResultOf,
  dailyTotals,
  periods,
  productResults,
  roas,
  totals,
  type AdPlugin,
  type AdProblem,
  type Campaign,
  type ProductAdResult,
} from "@/domain/ads";
import { CHANNEL_ISSUES } from "@/domain/channel";
import { effectivePlugin } from "@/domain/effective";
import { plugin, PLUGINS } from "@/domain/plugins";
import type { DropReason } from "@/domain/runs";
import type { Feed, PluginDef, Shop } from "@/domain/types";
import { change, dollars, money, num, plural, times } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePublishedBuilds } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

/*
  Advertising: what the campaigns on your feeds spent and sold, read from the ad accounts
  the paid-ads plugins connect, next to the offers behind them. Only shops with the plugin
  switched on show results.
*/

type Range = "7" | "14" | "30";
const RANGES: { value: Range; label: string }[] = [
  { value: "7", label: "Last 7 days" },
  { value: "14", label: "Last 14 days" },
  { value: "30", label: "Last 30 days" },
];

const TOP = 12;

interface ProductRow extends ProductAdResult {
  feed: Feed;
  name: string;
  sku: string;
  problem?: AdProblem;
}

export function AdvertisingPage() {
  const { settings } = useStore();
  const { shops, feeds, scope } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const held = useHeldRuns(feeds);

  const [range, setRange] = useState<Range>("30");
  const [network, setNetwork] = useState<"all" | AdPlugin>("all");
  const [view, setView] = useState<"chart" | "table">("chart");
  const [productFilter, setProductFilter] = useState<"all" | "problems">("all");
  const productsRef = useRef<HTMLElement>(null);
  const days = Number(range);

  const shopIds = new Set(shops.map((s) => s.id));
  const inScope = sampleCampaigns().filter((c) => shopIds.has(c.shopId));
  const reading = inScope.filter((c) => effectivePlugin(settings, c.shopId, c.plugin).status === "on");
  const notReading = inScope.filter((c) => !reading.includes(c));
  const networks = [...new Set(reading.map((c) => c.plugin))];
  const campaigns = reading.filter((c) => network === "all" || c.plugin === network);

  const current = totals(campaigns.flatMap((c) => periods(c, days).current));
  const previous = totals(campaigns.flatMap((c) => periods(c, days).previous));
  const daily = dailyTotals(campaigns, days);

  // Each advertised offer joined with its feed, its channel status and any held run.
  const leaving = useMemo(() => {
    const byFeed = new Map<string, Map<string, DropReason>>();
    for (const h of held) byFeed.set(h.feed.id, new Map(h.assessment.dropped.flatMap((d) => d.keys.map((k) => [k, d.reason] as const))));
    return byFeed;
  }, [held]);

  const products: ProductRow[] = productResults(campaigns, days).flatMap((p) => {
    const feed = feeds.find((f) => f.id === p.feedId);
    if (!feed) return [];
    const offer = builds.get(feed.id)?.byKey.get(p.key);
    const item = channel.get(feed.id)?.items.get(p.key);
    const problem = adProblem({
      offer,
      destination: feed.destination,
      item,
      issue: item?.issue ? CHANNEL_ISSUES[item.issue] : undefined,
      leaving: leaving.get(feed.id)?.get(p.key),
    });
    return [{ ...p, feed, name: offer?.name ?? p.key, sku: offer?.sku ?? p.key, problem }];
  });
  const withProblems = products.filter((p) => p.problem);
  const problemSpend = withProblems.reduce((n, p) => n + p.spend, 0);
  const shownProducts = (productFilter === "problems" ? withProblems : products).slice(0, TOP);

  const period = RANGES.find((r) => r.value === range)!.label.toLowerCase();
  const googleFeedId = campaigns.find((c) => c.plugin === "google-ads")?.feedId ?? feeds.find((f) => f.destination === "google-merchant")?.id;
  const scopeName = scope === "all" ? "your shops" : shops[0]?.name;

  return (
    <>
      <PageHeader
        title="Advertising"
        description={
          <>
            What the campaigns advertising {scopeName === "your shops" ? "your feeds" : `${scopeName}'s feeds`} spent and
            sold, read from the ad accounts. Campaigns are set up and run in Google Ads and Walmart Connect; Feedlane shows
            their results next to the offers behind them.
          </>
        }
      />

      {reading.length === 0 ? (
        <NoResults shops={shops} notReading={notReading} />
      ) : (
        <div className="space-y-9">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Period" value={range} onChange={setRange} options={RANGES} />
              {networks.length > 1 && (
                <Segmented
                  label="Ad channel"
                  value={network}
                  onChange={setNetwork}
                  options={[{ value: "all", label: "All ad channels" }, ...networks.map((id) => ({ value: id, label: plugin(id).shortName ?? plugin(id).name }))]}
                />
              )}
              <p className="text-xs text-ink-2 md:ml-auto">Results up to the end of yesterday, compared with the {days} days before.</p>
            </div>

            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Ad spend" value={dollars(current.spend)} note={`${cap(change(current.spend, previous.spend))} on the ${days} days before`} />
              <Stat label="Sales from ads" value={dollars(current.sales)} note={`${cap(change(current.sales, previous.sales))} on the ${days} days before`} />
              <Stat
                label="Return on ad spend"
                value={times(roas(current))}
                note={`${money(roas(current) ?? 0)} in sales for each $1, ${(roas(previous) ?? 0).toFixed(2)}× before`}
              />
              <Stat label="Orders from ads" value={num(current.orders)} note={`${cap(change(current.orders, previous.orders))} on the ${days} days before`} />
            </dl>

            {withProblems.length > 0 && (
              <div className="flex flex-col gap-3 rounded-lg border border-warn/30 bg-warn-soft px-4 py-3 md:flex-row md:items-center md:justify-between">
                <p className="text-ink">
                  <span className="font-medium">
                    {dollars(problemSpend)} of ad spend in the {period} went to {plural(withProblems.length, "offer")} that{" "}
                    {withProblems.length === 1 ? "has" : "have"} a problem now.
                  </span>{" "}
                  <span className="text-ink-2">Their ads have stopped, or keep running on products the shop has taken down.</span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setProductFilter("problems");
                    productsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="shrink-0 self-start rounded-md border border-line-strong bg-surface px-3 py-1.5 font-medium text-ink transition-colors hover:bg-paper focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:self-auto"
                >
                  Show these offers
                </button>
              </div>
            )}
          </div>

          <Section
            title="Spend and sales by day"
            actions={
              <Segmented
                label="Show as"
                value={view}
                onChange={setView}
                options={[
                  { value: "chart", label: "Chart" },
                  { value: "table", label: "Table" },
                ]}
              />
            }
          >
            <Panel className="p-4 md:p-5">
              {view === "chart" ? (
                <div className="space-y-3">
                  <ChartLegend />
                  <SpendSalesChart days={daily} />
                </div>
              ) : (
                <SpendSalesTable days={daily} />
              )}
            </Panel>
          </Section>

          <Section title="Campaigns" description={`${plural(campaigns.length, "campaign")} with results in the ${period}.`}>
            <Panel>
              <CampaignTable campaigns={campaigns} days={days} shops={settings.shops} feeds={feeds} />
            </Panel>
            {notReading.length > 0 && <NotReadingNote campaigns={notReading} shops={settings.shops} />}
          </Section>

          <Section
            id="products"
            title="Top products by ad spend"
            description="Spend is split by product the way the ad accounts report it. The problem column is the offer's state now, from Feedlane's checks, the channel and any held run."
            actions={
              <Segmented
                label="Show products"
                value={productFilter}
                onChange={setProductFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "problems", label: `With a problem (${withProblems.length})` },
                ]}
              />
            }
          >
            <span ref={productsRef} className="block scroll-mt-20" />
            <Panel>
              {shownProducts.length === 0 ? (
                <p className="p-5 text-ink-2">No advertised offers have a problem now.</p>
              ) : (
                <ProductTable rows={shownProducts} multiFeed={new Set(products.map((p) => p.feedId)).size > 1} />
              )}
            </Panel>
            <p className="mt-2 text-xs text-ink-2">
              {products.length > TOP && productFilter === "all" && <>The {TOP} with the most spend, of {plural(products.length, "advertised offer")}. </>}
              A top seller returns {AD_RESULT_LIMITS.topReturn}× or better with {AD_RESULT_LIMITS.topOrders} or more orders; low
              return is under {AD_RESULT_LIMITS.lowReturn}× on ${AD_RESULT_LIMITS.lowSpend} or more of spend.
              {googleFeedId && (
                <>
                  {" "}
                  A Google feed's{" "}
                  <Link to={`/feeds/${googleFeedId}?tab=ads`} className="text-brand underline-offset-4 hover:underline">
                    Ads tab
                  </Link>{" "}
                  can put each product's result in a custom label for bidding.
                </>
              )}
            </p>
          </Section>

          <AdChannels shops={shops} />
        </div>
      )}
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3.5">
      <dt className="text-ink-2">{label}</dt>
      <dd className="mt-1 text-2xl leading-tight font-semibold tracking-[-0.015em] text-ink">{value}</dd>
      <dd className="mt-1 text-xs text-ink-2">{note}</dd>
    </div>
  );
}

function CampaignTable({ campaigns, days, shops, feeds }: { campaigns: Campaign[]; days: number; shops: Shop[]; feeds: Feed[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Campaign</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Daily budget</TableHead>
          <TableHead className="text-right">Spend</TableHead>
          <TableHead className="text-right">Sales</TableHead>
          <TableHead className="text-right">Return</TableHead>
          <TableHead className="text-right">Orders</TableHead>
          <TableHead className="pr-5 text-right">Clicks</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {campaigns.map((c) => {
          const t = totals(periods(c, days).current);
          const shop = shops.find((s) => s.id === c.shopId);
          const feed = feeds.find((f) => f.id === c.feedId);
          return (
            <TableRow key={c.id}>
              <TableCell className="min-w-64 pl-5 whitespace-normal">
                <span className="block font-medium text-ink">{c.name}</span>
                <span className="block text-xs text-ink-2">
                  {plugin(c.plugin).shortName ?? plugin(c.plugin).name} {c.type}, {shop?.name}.{" "}
                  {feed && (
                    <>
                      Advertises offers in{" "}
                      <Link to={`/feeds/${feed.id}`} className="text-ink underline-offset-4 hover:underline">
                        {feed.name}
                      </Link>
                      .
                    </>
                  )}
                </span>
              </TableCell>
              <TableCell>
                <CampaignPill status={c.status} />
              </TableCell>
              <TableCell className="tabular text-right">{money(c.dailyBudget)}</TableCell>
              <TableCell className="tabular text-right">{money(t.spend)}</TableCell>
              <TableCell className="tabular text-right">{money(t.sales)}</TableCell>
              <TableCell className="tabular text-right">{times(roas(t))}</TableCell>
              <TableCell className="tabular text-right">{num(t.orders)}</TableCell>
              <TableCell className="tabular pr-5 text-right">{num(t.clicks)}</TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function NotReadingNote({ campaigns, shops }: { campaigns: Campaign[]; shops: Shop[] }) {
  const groups = new Map<string, Campaign[]>();
  for (const c of campaigns) groups.set(`${c.shopId}:${c.plugin}`, [...(groups.get(`${c.shopId}:${c.plugin}`) ?? []), c]);
  return (
    <ul className="mt-2 space-y-1 text-xs text-ink-2">
      {[...groups.values()].map((group) => {
        const { shopId, plugin: id } = group[0];
        const shop = shops.find((s) => s.id === shopId);
        return (
          <li key={`${shopId}:${id}`}>
            {plugin(id).name} isn't on for {shop?.name}, so {group.length === 1 ? "its campaign isn't" : `its ${group.length} campaigns aren't`}{" "}
            shown.{" "}
            <SettingsLink target={shopId} className="text-brand underline-offset-4 hover:underline">
              Change plugins for {shop?.name}
            </SettingsLink>
          </li>
        );
      })}
    </ul>
  );
}

function ProductTable({ rows, multiFeed }: { rows: ProductRow[]; multiFeed: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Product</TableHead>
          <TableHead className="text-right">Spend</TableHead>
          <TableHead className="text-right">Sales</TableHead>
          <TableHead className="text-right">Return</TableHead>
          <TableHead className="text-right">Orders</TableHead>
          <TableHead>Result</TableHead>
          <TableHead className="pr-5">Problem now</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((p) => (
          <TableRow key={`${p.feedId}:${p.key}`} className="align-top">
            <TableCell className="min-w-56 pl-5 whitespace-normal">
              <Link to={`/feeds/${p.feed.id}?offer=${encodeURIComponent(p.key)}`} className="font-medium text-ink underline-offset-4 hover:underline">
                {p.name}
              </Link>
              <span className="block text-xs text-ink-2">
                {p.sku}
                {multiFeed && <>, {p.feed.name}</>}
              </span>
            </TableCell>
            <TableCell className="tabular text-right">{money(p.spend)}</TableCell>
            <TableCell className="tabular text-right">{money(p.sales)}</TableCell>
            <TableCell className="tabular text-right">{times(roas(p))}</TableCell>
            <TableCell className="tabular text-right">{num(Math.round(p.orders))}</TableCell>
            <TableCell className="text-ink-2">{AD_RESULT_LABEL[adResultOf(p) ?? "steady"]}</TableCell>
            <TableCell className={cn("pr-5 whitespace-normal", p.problem && "min-w-64")}>
              {p.problem ? (
                <div className="space-y-1">
                  <AdProblemPill problem={p.problem} />
                  <p className="text-xs text-ink-2">{p.problem.detail}</p>
                </div>
              ) : (
                <span className="text-ink-3">None</span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Paid-ads plugins not on for any shop in view: ones to switch on, and ones on the way. */
function AdChannels({ shops }: { shops: Shop[] }) {
  const { settings } = useStore();
  const ads = PLUGINS.filter((p) => p.category === "ads");
  const unused = ads.filter((p) => shops.every((s) => effectivePlugin(settings, s.id, p.id).status !== "on"));
  if (unused.length === 0) return null;
  const settingsTarget = shops.length === 1 ? shops[0].id : "plugins";

  return (
    <Section
      title="More ad channels"
      description="Paid-ads plugins that aren't on for these shops. Each reads results from its ad account; it needs the shopping channel or marketplace it advertises."
      actions={
        <SettingsLink target={settingsTarget} className="shrink-0 text-brand underline-offset-4 hover:underline">
          Plugin settings
        </SettingsLink>
      }
    >
      <Panel>
        <ul className="divide-y divide-line">
          {unused.map((def) => (
            <AdChannelRow key={def.id} def={def} shops={shops} />
          ))}
        </ul>
      </Panel>
    </Section>
  );
}

function AdChannelRow({ def, shops }: { def: PluginDef; shops: Shop[] }) {
  const { settings } = useStore();
  const needs = def.requires.filter((id) => plugin(id).category !== "source").map((id) => plugin(id).name);
  const states = shops.map((s) => ({ shop: s, effective: effectivePlugin(settings, s.id, def.id) }));
  const waiting = states.filter((s) => s.effective.status === "waiting");
  const blocked = states.find((s) => s.effective.status === "blocked");

  // The stage pill already says a plugin isn't released; say more only when a shop is waiting for it.
  let state = "";
  if (def.stage !== "available")
    state = waiting.length > 0 ? `Switched on for ${waiting.map((w) => w.shop.name).join(" and ")}. Starts when it's released.` : "";
  else if (blocked) state = `${blocked.effective.reason} for ${blocked.shop.name}.`;
  else state = shops.length === 1 ? `Off for ${shops[0].name}.` : "Off for these shops.";

  return (
    <li className="flex flex-col gap-1 px-5 py-3 md:flex-row md:items-start md:justify-between md:gap-6">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-ink">{def.name}</span>
          <StagePill stage={def.stage} />
        </p>
        <p className="text-ink-2">
          {def.summary}
          {needs.length > 0 && <> Needs {needs.join(" and ")}.</>}
        </p>
      </div>
      {state && <p className="shrink-0 text-xs text-ink-2 md:max-w-[34ch] md:pt-1 md:text-right">{state}</p>}
    </li>
  );
}

function NoResults({ shops, notReading }: { shops: Shop[]; notReading: Campaign[] }) {
  return (
    <div className="space-y-9">
      <EmptyState title={notReading.length > 0 ? "Ad results are off for these shops" : "No ad accounts connected"}>
        {notReading.length > 0
          ? "Switch on Google Ads or Walmart Connect for a shop to see what its campaigns spend and sell."
          : "Connect Google Ads or Walmart Connect for a shop to see what its campaigns spend and sell."}{" "}
        <SettingsLink target={shops.length === 1 ? shops[0].id : "plugins"} className="text-brand underline-offset-4 hover:underline">
          Open plugin settings
        </SettingsLink>
      </EmptyState>
      <AdChannels shops={shops} />
    </div>
  );
}
