import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FETCHES, googleExport, hasSampleExport, NEWER_EXPORT } from "@/data/channel";
import {
  googleResults,
  SUBMISSION_KIND,
  submissionDone,
  type ChannelIssueGroup,
  type ChannelItem,
  type ChannelResults,
  type ChannelStatus,
  type WalmartSubmission,
} from "@/domain/channel";
import { effectiveFeed } from "@/domain/effective";
import type { BuiltOffer } from "@/domain/rules";
import type { Feed } from "@/domain/types";
import { dateTime, num, plural, timeAgo, timeUntil } from "@/lib/format";
import { cn } from "@/lib/utils";
import { latestArtifact, usePublishedBuild, useRuns } from "@/state/builds";
import { useChannelResults, useSubmissions } from "@/state/channel";
import { ACTOR, useStore } from "@/state/store";
import { EmptyState, Panel, Section } from "./page";
import { SeverityPill } from "./status";

/*
  What Google and Walmart said about the offers Feedlane sent. Shown per feed in its
  results tab, and issue by issue on the Issues page next to Feedlane's own checks.
*/

const who = (name: string) => (name === ACTOR ? "you" : name);

/* ---------- Status breakdown ---------- */

const STATUS: Record<ChannelStatus, { label: string; bar: string }> = {
  approved: { label: "Approved", bar: "bg-live" },
  live: { label: "Live", bar: "bg-live" },
  accepted: { label: "Accepted, not live yet", bar: "bg-info/50" },
  pending: { label: "Pending", bar: "bg-info/50" },
  processing: { label: "Processing", bar: "bg-info" },
  retrying: { label: "Retrying", bar: "bg-warn" },
  disapproved: { label: "Disapproved", bar: "bg-error" },
  rejected: { label: "Rejected", bar: "bg-error" },
  unpublished: { label: "Unpublished", bar: "bg-error/60" },
};

const ORDER: Record<ChannelResults["channel"], ChannelStatus[]> = {
  google: ["approved", "pending", "disapproved"],
  walmart: ["live", "accepted", "processing", "retrying", "unpublished", "rejected"],
};

function StatusBreakdown({ results }: { results: ChannelResults }) {
  const statuses = ORDER[results.channel].filter((s) => results.counts[s]);
  return (
    <div>
      <div className="flex h-3 w-full gap-px overflow-hidden rounded-full bg-line" aria-hidden>
        {statuses.map((s) => (
          <div
            key={s}
            className={cn("min-w-[4px]", STATUS[s].bar)}
            style={{ width: `${((results.counts[s] ?? 0) / Math.max(1, results.sent)) * 100}%` }}
          />
        ))}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        {statuses.map((s) => (
          <div key={s} className="flex items-center gap-2">
            <span aria-hidden className={cn("size-2.5 rounded-full", STATUS[s].bar)} />
            <dt className="text-ink-2">{STATUS[s].label}</dt>
            <dd className="tabular font-semibold text-ink">{num(results.counts[s] ?? 0)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ---------- One issue the channel reported ---------- */

function itemDetail(group: ChannelIssueGroup, offer: BuiltOffer, item?: ChannelItem): string {
  const v = offer.values;
  switch (group.code) {
    case "price_mismatch":
      return `Feed sends ${v.price?.value}${v.sale_price?.value ? `, on sale at ${v.sale_price.value}` : ""}`;
    case "availability_mismatch":
      return `Feed sends ${v.availability?.value}`;
    case "landing_page":
      return v.link?.value ?? "";
    case "image_overlay":
      return v.image_link?.value ?? "";
    case "unpublished_price":
      return `Feed sends ${v.price?.value}`;
    case "unpublished_end_date":
      return "End date set in Seller Center";
    case "unpublished_image":
    case "image_download":
      return offer.variant.fields.image;
    case "system_error":
      return item?.nextRetryAt ? `Tried ${item.attempts} of 5 times. Next try ${timeUntil(item.nextRetryAt)}.` : "";
  }
}

export function ChannelIssueCard({
  group,
  feed,
  results,
  showFeed = true,
}: {
  group: ChannelIssueGroup;
  feed: Feed;
  results: ChannelResults;
  showFeed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const build = usePublishedBuild(feed);
  const t = group.type;
  const google = t.channel === "google";
  const shown = group.offerKeys.slice(0, 5);

  return (
    <Panel>
      <div id={channelAnchor(feed.id, group.code)} className="scroll-mt-20 p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-3">
          <div className="max-w-[70ch] min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {group.code === "system_error" ? (
                <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-warn-soft px-2.5 text-xs font-medium text-warn">
                  <span aria-hidden className="size-1.5 rounded-full bg-current" />
                  Retrying
                </span>
              ) : (
                <SeverityPill severity={t.severity} />
              )}
              <h3 className="text-[0.95rem] font-semibold text-ink">{t.title}</h3>
            </div>
            <p className="mt-2 text-ink-2">{t.detail}</p>
            <p className="mt-2 text-ink">{t.fix}</p>
          </div>
          <div className="text-right">
            <div className="tabular text-lg font-semibold text-ink">{plural(group.offerKeys.length, "offer")}</div>
            <div className="text-xs text-ink-2">
              {google ? "in the export from" : "checked"} {timeAgo(results.asOf)}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
          {showFeed && (
            <Link to={`/feeds/${feed.id}?tab=channel`} className="text-ink underline-offset-4 hover:underline">
              {feed.name}
            </Link>
          )}
          <span>Reported by {google ? "Google" : "Walmart"}</span>
          <span>
            {google ? "Google's" : "Walmart's"} wording: <span className="text-ink">{t.wording}</span>
          </span>
          {t.attribute && (
            <span>
              Field <code className="font-mono text-ink">{t.attribute}</code>
            </span>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Collapsible open={open} onOpenChange={setOpen} className="w-full">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="-ml-2 text-ink-2">
                  <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
                  {open ? "Hide affected offers" : `Show affected offers (${shown.length} of ${num(group.offerKeys.length)})`}
                </Button>
              </CollapsibleTrigger>
              {/* On the feed's own tab the import sits once, at the top. */}
              {!(google && !showFeed) && <IssueAction group={group} feed={feed} results={results} />}
            </div>
            <CollapsibleContent>
              <ul className="mt-2 divide-y divide-line rounded-md border border-line">
                {shown.map((k) => {
                  const o = build.byKey.get(k);
                  if (!o) return null;
                  return (
                    <li key={k} className="grid gap-1 px-3 py-2 [overflow-wrap:anywhere] sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.2fr)]">
                      <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                      <span className="text-ink">{o.name}</span>
                      <span className="text-ink-2">{itemDetail(group, o, results.items.get(k))}</span>
                    </li>
                  );
                })}
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>
    </Panel>
  );
}

export const channelAnchor = (feedId: string, code: string) => `${feedId}-channel-${code}`.replace(/[^a-z0-9-]/gi, "-");

function IssueAction({ group, feed, results }: { group: ChannelIssueGroup; feed: Feed; results: ChannelResults }) {
  if (group.code === "image_download")
    return <ResubmitButton feed={feed} keys={group.offerKeys} reason="resubmit" />;
  if (group.code === "unpublished_price") return <ResubmitButton feed={feed} keys={group.offerKeys} reason="resubmit" kind="price_inventory" />;
  if (group.code === "unpublished_image" || group.code === "unpublished_end_date")
    return <ResubmitButton feed={feed} keys={group.offerKeys} reason="resubmit" kind="maintenance" />;
  if (group.code === "system_error") return <ResubmitButton feed={feed} keys={group.offerKeys} reason="retry" />;
  return <ImportExportButton feed={feed} results={results} variant="outline" />;
}

/* ---------- Walmart: resubmitting the affected SKUs ---------- */

function ResubmitButton({
  feed,
  keys,
  reason,
  kind,
}: {
  feed: Feed;
  keys: string[];
  reason: "resubmit" | "retry";
  /** Set when the items are already on Walmart and only need an update. */
  kind?: "maintenance" | "price_inventory";
}) {
  const { settings, applyChannel } = useStore();
  const build = usePublishedBuild(feed);
  const [open, setOpen] = useState(false);
  const eff = effectiveFeed(settings, feed.id);
  const blocked = eff.status !== "on";
  const label = reason === "retry" ? "Retry now" : `${kind ? "Send update for" : "Resubmit"} ${plural(keys.length, "SKU")}`;

  return (
    <>
      <Button
        size="sm"
        variant={reason === "retry" ? "outline" : "default"}
        onClick={() => setOpen(true)}
        disabled={blocked}
        title={blocked ? `${eff.reason}. Nothing is sent to Walmart until it runs again.` : undefined}
      >
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{reason === "retry" ? `Retry ${plural(keys.length, "SKU")} now?` : kind ? `${label}?` : `${label} to Walmart?`}</DialogTitle>
            <DialogDescription>
              {reason === "retry"
                ? "Walmart reported a system error for these. Retrying sends the same data again now instead of waiting for the next automatic try."
                : kind
                  ? "Feedlane sends Walmart the current data for only these SKUs. Do this once the cause is fixed. Walmart decides whether to publish them again."
                  : "Feedlane sends only these SKUs, as a new full item setup. Do this once the cause is fixed: Feedlane can't check your image host from here."}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded-md border border-line">
            {keys.map((k) => {
              const o = build.byKey.get(k);
              return (
                <li key={k} className="flex items-baseline justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 truncate text-ink">{o?.name}</span>
                  <code className="shrink-0 font-mono text-xs text-ink-2">{o?.sku}</code>
                </li>
              );
            })}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                applyChannel({ type: "walmart/resubmit", feedId: feed.id, keys, reason, kind });
                setOpen(false);
                toast.success(reason === "retry" ? "Sent again" : kind ? "Update sent" : "Resubmitted", {
                  description: "Walmart is processing them. Feedlane reads each SKU's result and shows it here.",
                });
              }}
            >
              {label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- Google: importing a newer issues export ---------- */

function ImportExportButton({
  feed,
  results,
  variant = "default",
}: {
  feed: Feed;
  results: ChannelResults;
  variant?: "default" | "outline";
}) {
  const { channel, applyChannel } = useStore();
  const build = usePublishedBuild(feed);
  const [open, setOpen] = useState(false);
  const imported = channel.imports[feed.id];

  const load = () => {
    const after = googleResults(build, googleExport(feed.id, NEWER_EXPORT), { ...imported, exportId: NEWER_EXPORT });
    applyChannel({ type: "google/import", feedId: feed.id, exportId: NEWER_EXPORT });
    setOpen(false);
    const before = results.counts.disapproved ?? 0;
    const now = after.counts.disapproved ?? 0;
    toast.success("Issues export imported", {
      description:
        before === now
          ? `Still ${plural(now, "disapproved offer")}.`
          : `Disapproved offers went from ${num(before)} to ${num(now)}.`,
    });
  };

  return (
    <>
      <Button size="sm" variant={variant} onClick={() => setOpen(true)}>
        Import a newer export
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import a Merchant Center issues export</DialogTitle>
            <DialogDescription>
              Until the Google Merchant API plugin is added, Google's verdict on each offer comes from an export you download
              from Merchant Center.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-1.5 pl-5 text-ink">
            <li>In Merchant Center, open the list of products that need attention.</li>
            <li>Download the list as a CSV file.</li>
            <li>Add the file here. Feedlane matches each row to an offer by its ID.</li>
          </ol>
          <p className="rounded-md bg-paper px-3 py-2 text-ink-2">
            This sample can't read a real file. Load the sample export to see what a newer one would change.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={load}>Load the sample export</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/* ---------- The results tab ---------- */

export function ChannelTab({ feed }: { feed: Feed }) {
  return feed.destination === "walmart-us" ? <WalmartTab feed={feed} /> : <GoogleTab feed={feed} />;
}

function GoogleTab({ feed }: { feed: Feed }) {
  const { channel } = useStore();
  const results = useChannelResults(feed);
  const imported = channel.imports[feed.id];

  if (!imported || !hasSampleExport(feed.id))
    return (
      <div className="space-y-8">
        <Panel className="p-5">
          <p className="max-w-[70ch] text-ink">
            Google hasn't reported on this feed yet. All {num(results.sent)} offers in it show as pending until Merchant Center
            fetches the feed URL and you import its issues export here.
          </p>
          <p className="mt-1 max-w-[70ch] text-xs text-ink-2">
            Google fetches a new feed on the schedule you set when you add it, usually within a day.
          </p>
          <div className="mt-5">
            <StatusBreakdown results={results} />
          </div>
        </Panel>
        <FetchHistory feed={feed} />
      </div>
    );

  return (
    <div className="space-y-8">
      <Panel className="p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="max-w-[70ch]">
            <p className="text-ink">
              Google's verdict on the {num(results.sent)} offers in the feed, from the Merchant Center issues export{" "}
              {who(imported.importedBy)} imported {timeAgo(imported.importedAt)}.
            </p>
            <p className="mt-1 text-xs text-ink-2">
              Offers added since that export show as pending. With the Google Merchant API plugin, planned for a later release,
              these would update on their own.
            </p>
          </div>
          <ImportExportButton feed={feed} results={results} />
        </div>
        <div className="mt-5">
          <StatusBreakdown results={results} />
        </div>
      </Panel>

      <Section title="What Google reported">
        {results.groups.length === 0 ? (
          <EmptyState title="No problems in the last export" />
        ) : (
          <div className="space-y-4">
            {results.groups.map((g) => (
              <ChannelIssueCard key={g.code} group={g} feed={feed} results={results} showFeed={false} />
            ))}
          </div>
        )}
      </Section>

      <FetchHistory feed={feed} />
    </div>
  );
}

function FetchHistory({ feed }: { feed: Feed }) {
  const { settings } = useStore();
  const runs = useRuns();
  const fetches = FETCHES[feed.id] ?? [];
  const latest = latestArtifact(feed, runs);
  const last = fetches[0];
  const paused = effectiveFeed(settings, feed.id).status !== "on";

  return (
    <Section
      title="Google's requests for the feed URL"
      description="Each request is Google fetching the hosted file. Generating a version and Google picking it up are separate steps."
    >
      {last && (
        <p className="mb-3 text-ink">
          Google's copy is version {last.version}, from {timeAgo(last.at)}.{" "}
          {latest.version > last.version
            ? `Version ${latest.version} is ready and goes out at Google's next request.`
            : "It's the latest version."}
        </p>
      )}
      {paused && (
        <p className="mb-3 rounded-md bg-paused-soft px-3 py-2 text-ink-2">
          While the feed is paused, requests for the URL get an error (HTTP 503) and Google keeps the offers it already has.
        </p>
      )}
      {fetches.length === 0 ? (
        <EmptyState title="No requests yet">Google requests the URL once you add it in Merchant Center.</EmptyState>
      ) : (
        <FetchTable fetches={fetches} />
      )}
    </Section>
  );
}

function FetchTable({ fetches }: { fetches: (typeof FETCHES)[string] }) {
  return (
    <Panel className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Requested</TableHead>
            <TableHead className="text-right">Version</TableHead>
            <TableHead>Response</TableHead>
            <TableHead className="pr-5">Sent</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fetches.map((f) => (
            <TableRow key={f.at}>
              <TableCell className="pl-5 text-ink-2" title={dateTime(f.at)}>
                {timeAgo(f.at)}
              </TableCell>
              <TableCell className="tabular text-right">{f.version}</TableCell>
              <TableCell>{f.status === 200 ? "File sent (200)" : "Not modified (304)"}</TableCell>
              <TableCell className="pr-5 text-ink-2">
                {f.status === 200
                  ? `${num(f.offers)} offers, ${((f.offers * 1.9) / 1024).toFixed(1)} MB`
                  : "Nothing; Google's copy was current"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}

function WalmartTab({ feed }: { feed: Feed }) {
  const results = useChannelResults(feed);
  const build = usePublishedBuild(feed);
  const notSent = build.counts.invalid;

  return (
    <div className="space-y-8">
      <Panel className="p-5">
        <p className="max-w-[70ch] text-ink">
          Walmart's result for each of the {num(results.sent)} SKUs Feedlane sent, checked {timeAgo(results.asOf)}. Feedlane reads
          every item's result, even after Walmart marks a batch as processed.
        </p>
        {notSent > 0 && (
          <p className="mt-1 text-xs text-ink-2">
            {plural(notSent, "offer")} weren't sent because they fail Feedlane's checks.{" "}
            <Link to={`/feeds/${feed.id}?tab=issues`} className="text-brand underline-offset-4 hover:underline">
              See the issues
            </Link>
          </p>
        )}
        <div className="mt-5">
          <StatusBreakdown results={results} />
        </div>
      </Panel>

      <Section title="What Walmart reported">
        {results.groups.length === 0 ? (
          <EmptyState
            title={
              (results.counts.processing ?? 0) === results.sent
                ? "Walmart hasn't finished with any SKU yet"
                : "Every SKU Walmart has finished with was accepted"
            }
          />
        ) : (
          <div className="space-y-4">
            {results.groups.map((g) => (
              <ChannelIssueCard key={g.code} group={g} feed={feed} results={results} showFeed={false} />
            ))}
          </div>
        )}
      </Section>

      <Submissions feed={feed} />
    </div>
  );
}

function submissionResult(s: WalmartSubmission, now: number): { text: string; tone: string; status: string } {
  if (!submissionDone(s, now)) return { text: "Waiting for Walmart", tone: "bg-info-soft text-info", status: "In progress" };
  const r = s.result ?? { accepted: s.items, rejected: 0, errors: 0 };
  const parts = [
    r.accepted && `${num(r.accepted)} accepted`,
    r.rejected && `${num(r.rejected)} rejected`,
    r.errors && `${num(r.errors)} system ${r.errors === 1 ? "error" : "errors"}`,
  ].filter(Boolean);
  const clean = !r.rejected && !r.errors;
  return {
    text: parts.join(", "),
    tone: clean ? "bg-live-soft text-live" : "bg-warn-soft text-warn",
    status: clean ? "Processed" : "Processed with problems",
  };
}

function Submissions({ feed }: { feed: Feed }) {
  const { submissions, now } = useSubmissions(feed);
  return (
    <Section
      title="Submissions to Walmart"
      description="Each one is a Walmart feed. Feedlane keeps its ID and maps every item's result back to the shop variant."
    >
      {submissions.length === 0 ? (
        <EmptyState title="No submissions recorded yet">
          Each one shows here with its Walmart feed ID once Walmart acknowledges it.
        </EmptyState>
      ) : (
        <Panel className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Submitted</TableHead>
                <TableHead>What</TableHead>
                <TableHead>Walmart feed ID</TableHead>
                <TableHead className="text-right">SKUs</TableHead>
                <TableHead>Result</TableHead>
                <TableHead className="pr-5">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {submissions.map((s) => {
                const r = submissionResult(s, now);
                return (
                  <TableRow key={s.id}>
                    <TableCell className="pl-5 text-ink-2" title={dateTime(s.submittedAt)}>
                      {timeAgo(s.submittedAt)}
                    </TableCell>
                    <TableCell>
                      <span className="text-ink">
                        {SUBMISSION_KIND[s.kind].label}
                        {s.reason === "resubmit" && ", resubmitted"}
                        {s.reason === "retry" && ", retry"}
                      </span>
                      <code className="block font-mono text-[0.7rem] text-ink-3">{SUBMISSION_KIND[s.kind].walmartType}</code>
                    </TableCell>
                    <TableCell>
                      <code className="font-mono text-xs text-ink-2" title={s.walmartFeedId}>
                        {s.walmartFeedId.slice(0, 8)}…{s.walmartFeedId.slice(-4)}
                      </code>
                    </TableCell>
                    <TableCell className="tabular text-right">{num(s.items)}</TableCell>
                    <TableCell className="text-ink-2">{r.text}</TableCell>
                    <TableCell className="pr-5">
                      <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap", r.tone)}>
                        {r.status}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}
    </Section>
  );
}

/* ---------- Small summaries for lists ---------- */

/** "1,159 approved" with what's still wrong, for tables. */
export function channelSummary(results: ChannelResults): { main: string; note?: string; bad: boolean } {
  const c = results.counts;
  if (results.channel === "google") {
    const note = [c.disapproved && `${num(c.disapproved)} disapproved`, c.pending && `${num(c.pending)} pending`].filter(Boolean).join(", ");
    return { main: `${num(results.accepted)} approved`, note: note || undefined, bad: !!c.disapproved };
  }
  const note = [c.rejected && `${num(c.rejected)} rejected`, c.unpublished && `${num(c.unpublished)} unpublished`, c.retrying && `${num(c.retrying)} retrying`].filter(Boolean).join(", ");
  return { main: `${num(results.accepted)} live`, note: note || undefined, bad: !!c.rejected || !!c.unpublished };
}
