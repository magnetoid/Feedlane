import { useState } from "react";
import { Link } from "react-router";
import { PageHeader, Panel, Section } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { catalogFor } from "@/data/catalog";
import {
  DEFAULT_SYNC,
  STOCK_LOCATIONS,
  SYNC_EVENTS,
  SYNC_SETTINGS,
  ZERO_STOCK_LABEL,
  type SyncSetting,
  type ZeroStock,
} from "@/data/previews";
import { PRINT_EDITIONS } from "@/domain/catalog";
import { plugin } from "@/domain/plugins";
import type { Feed } from "@/domain/types";
import { dateTime, num, plural, timeAgo } from "@/lib/format";
import { latestArtifact, useRuns } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

/*
  Preview of stock and price sync: how prices and stock reach each channel, what's waiting
  to go out, the buffers and zero-stock behaviour per feed, and the stock locations each
  channel sells from.
*/

export function StockSyncPage() {
  const { settings } = useStore();
  const { feeds, shops } = useScoped();
  const runs = useRuns();
  const held = useHeldRuns(feeds);
  const channel = useChannelResultsMap(feeds);
  // Changes stay on this page: the preview doesn't save them.
  const [changed, setChanged] = useState<Record<string, SyncSetting>>({});
  const setting = (id: string) => changed[id] ?? SYNC_SETTINGS[id] ?? DEFAULT_SYNC;
  const update = (id: string, patch: Partial<SyncSetting>) => setChanged((c) => ({ ...c, [id]: { ...setting(id), ...patch } }));

  const waitingFor = (feed: Feed): string => {
    const h = held.find((x) => x.feed.id === feed.id);
    if (h) {
      const n = h.assessment.waiting.prices.length + h.assessment.waiting.stock.length;
      return `${plural(n, "change")} behind the held run`;
    }
    const processing = channel.get(feed.id)?.counts.processing ?? 0;
    if (feed.destination === "walmart-us" && processing > 0) return `${num(processing)} processing at Walmart`;
    return "Nothing";
  };
  const lastSent = (feed: Feed) => {
    if (feed.destination === "walmart-us") return runs.find((r) => r.feedId === feed.id && r.offers > 0)?.startedAt ?? feed.lastGeneratedAt;
    return latestArtifact(feed, runs).generatedAt;
  };

  const shopIds = new Set(shops.map((s) => s.id));
  const locations = STOCK_LOCATIONS.filter((l) => shopIds.has(l.shopId));
  const feedName = (id: string) => settings.feeds.find((f) => f.id === id)?.name ?? id;
  const events = SYNC_EVENTS.filter((e) => feeds.some((f) => f.id === e.feedId));

  return (
    <>
      <PageHeader
        title="Stock and price sync"
        description="Prices and stock reach every channel from one place: within minutes for Walmart, and with each regenerated file for Google. Buffers keep a few units back, and you choose what happens when a SKU runs out."
      />
      <PreviewNote pluginId="stock-sync" />

      <div className="space-y-10">
        <Section title="By feed" description="What's waiting to go out, and how each feed treats low and zero stock.">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Feed</TableHead>
                  <TableHead>Reaches the channel</TableHead>
                  <TableHead>Last sent</TableHead>
                  <TableHead>Waiting to go out</TableHead>
                  <TableHead>Buffer per SKU</TableHead>
                  <TableHead className="pr-5">At zero stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feeds.map((feed) => {
                  const s = setting(feed.id);
                  const at = lastSent(feed);
                  return (
                    <TableRow key={feed.id}>
                      <TableCell className="py-3 pl-5">
                        <Link to={`/feeds/${feed.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                          {feed.name}
                        </Link>
                        <div className="text-xs text-ink-2">{plugin(feed.destination).name}</div>
                      </TableCell>
                      <TableCell className="text-ink-2">{s.cadence}</TableCell>
                      <TableCell className="text-ink-2" title={dateTime(at)}>
                        {timeAgo(at)}
                      </TableCell>
                      <TableCell className="text-ink">{waitingFor(feed)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min={0}
                            max={20}
                            value={s.buffer}
                            onChange={(e) => update(feed.id, { buffer: Math.max(0, Number(e.target.value) || 0) })}
                            aria-label={`Buffer per SKU for ${feed.name}`}
                            className="tabular h-8 w-16 bg-surface"
                          />
                          <span className="text-xs text-ink-2">{s.buffer === 1 ? "unit" : "units"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="pr-5">
                        <Select value={s.zeroStock} onValueChange={(v) => update(feed.id, { zeroStock: v as ZeroStock })}>
                          <SelectTrigger className="h-8 w-[15rem] bg-surface" aria-label={`At zero stock, for ${feed.name}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {(Object.keys(ZERO_STOCK_LABEL) as ZeroStock[])
                              .filter((z) => (feed.destination === "google-merchant" ? z !== "zero-quantity" : true))
                              .map((z) => (
                                <SelectItem key={z} value={z}>
                                  {ZERO_STOCK_LABEL[z]}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Panel>
          <p className="mt-2 max-w-[80ch] text-xs text-ink-2">
            A buffer of 2 sends a SKU with 5 copies as 3, and one with 2 copies as out of stock. Ending an offer removes it from the
            channel until stock comes back; sending quantity 0 keeps a Walmart listing and its reviews.
          </p>
        </Section>

        {locations.length > 0 && (
          <Section
            title="Stock locations"
            description="Where print copies are kept, and how much of it each channel may sell. Digital editions don't count against stock."
          >
            <Panel className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Location</TableHead>
                    <TableHead className="text-right">Print copies</TableHead>
                    <TableHead>Sells to</TableHead>
                    <TableHead className="pr-5 text-right">Walmart may sell</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {locations.map((loc) => {
                    const print = catalogFor(loc.shopId).filter((v) => PRINT_EDITIONS.has(v.fields.edition) && v.fields.stockStatus === "instock");
                    const units = print.reduce((n, v) => n + Number(v.fields.stockQuantity || 0), 0);
                    const buffer = setting("feed-ib-walmart").buffer;
                    const walmart = loc.walmartShare
                      ? print.reduce((n, v) => n + Math.max(0, Math.floor(Number(v.fields.stockQuantity || 0) * loc.walmartShare!) - buffer), 0)
                      : null;
                    const sellsTo = settings.feeds.filter((f) => f.shopId === loc.shopId).map((f) => plugin(f.destination).shortName);
                    return (
                      <TableRow key={loc.id}>
                        <TableCell className="py-3 pl-5 whitespace-normal">
                          <div className="font-medium text-ink">{loc.name}</div>
                          <div className="max-w-[56ch] text-xs text-ink-2">
                            {settings.shops.find((s) => s.id === loc.shopId)?.name}. {loc.note}
                            {loc.shipNode && <> Walmart ship node: {loc.shipNode}.</>}
                          </div>
                        </TableCell>
                        <TableCell className="tabular text-right">{num(units)}</TableCell>
                        <TableCell className="text-ink-2">{[...new Set(sellsTo)].join(" and ") || "No feeds yet"}</TableCell>
                        <TableCell className="tabular pr-5 text-right">
                          {walmart === null ? <span className="text-ink-2">No allocation</span> : `${num(walmart)} copies`}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Panel>
          </Section>
        )}

        <Section title="Recent activity" description="Price and stock updates, newest first.">
          <Panel>
            <ul className="divide-y divide-line">
              {events.map((e) => (
                <li key={`${e.feedId}-${e.at}`} className="grid gap-1 px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
                  <span className="text-ink-2" title={dateTime(e.at)}>
                    {timeAgo(e.at)}
                  </span>
                  <span className="text-ink">
                    <span className="font-medium">{feedName(e.feedId)}.</span> {e.text}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </Section>
      </div>
    </>
  );
}
