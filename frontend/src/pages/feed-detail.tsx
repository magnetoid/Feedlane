import { Copy } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { useChange } from "@/components/change-dialog";
import { DELIVERY_LABEL, stoppedNote } from "@/components/feed-card";
import { FeedLane } from "@/components/feed-lane";
import { IssueCard } from "@/components/issue-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { byNewest, RunsTable } from "@/components/runs-table";
import { Segmented } from "@/components/segmented";
import { EffectiveState } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ISSUES, OFFERS, RUNS, type Offer, type OfferField, type OfferStatus } from "@/data/sample";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

export function FeedDetailPage() {
  const { feedId } = useParams();
  const { settings } = useStore();
  const request = useChange();
  const feed = settings.feeds.find((f) => f.id === feedId);

  if (!feed) {
    return (
      <EmptyState title="This feed doesn't exist">
        <Link to="/feeds" className="text-brand underline-offset-4 hover:underline">
          Back to feeds
        </Link>
      </EmptyState>
    );
  }

  const shop = settings.shops.find((s) => s.id === feed.shopId)!;
  const eff = effectiveFeed(settings, feed.id);
  const dest = plugin(feed.destination);
  const issues = ISSUES.filter((i) => i.feedId === feed.id);
  const runs = RUNS.filter((r) => r.feedId === feed.id).sort(byNewest);
  const offers = OFFERS.filter((o) => o.feedId === feed.id);

  const togglePause = () =>
    request(
      feed.paused
        ? {
            action: { type: "feed/setPaused", feedId: feed.id, paused: false },
            title: `Resume ${feed.name}?`,
            confirmLabel: "Resume feed",
            done: `${feed.name} resumed`,
          }
        : {
            action: { type: "feed/setPaused", feedId: feed.id, paused: true },
            title: `Pause ${feed.name}?`,
            confirmLabel: "Pause feed",
            done: `${feed.name} paused`,
          },
    );

  const copyUrl = async () => {
    if (!feed.hostedUrl) return;
    try {
      await navigator.clipboard.writeText(feed.hostedUrl);
      toast.success("Feed URL copied");
    } catch {
      toast.error("Couldn't copy the URL. Select it and copy it by hand.");
    }
  };

  return (
    <>
      <PageHeader
        title={feed.name}
        description={
          <>
            {shop.name} to {dest.name}. {DELIVERY_LABEL[feed.delivery]}, {feed.schedule.toLowerCase()}.
          </>
        }
        actions={
          <>
            {feed.hostedUrl && (
              <Button variant="outline" onClick={copyUrl}>
                <Copy />
                Copy feed URL
              </Button>
            )}
            <Button variant="outline" onClick={togglePause}>
              {feed.paused ? "Resume feed" : "Pause feed"}
            </Button>
          </>
        }
      >
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <EffectiveState effective={eff} kind="feed" />
          <span className="text-ink-2">
            Version {feed.version} generated {timeAgo(feed.lastGeneratedAt)}.
            {feed.lastFetchedAt && <> Google last requested the file {timeAgo(feed.lastFetchedAt)}.</>}
          </span>
        </div>
        {feed.hostedUrl && (
          <code className="mt-2 block font-mono text-xs break-all text-ink-2">{feed.hostedUrl}</code>
        )}
      </PageHeader>

      <Panel className="p-5">
        <FeedLane feed={feed} effective={eff} />
        {eff.status !== "on" && (
          <p className="mt-4 rounded-md bg-paused-soft px-3 py-2 text-ink-2">
            <span className="font-medium text-ink">{eff.reason}.</span> {stoppedNote(feed)}
          </p>
        )}
      </Panel>

      <Tabs defaultValue="preview" className="mt-8">
        <TabsList>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="issues">Issues ({issues.length})</TabsTrigger>
          <TabsTrigger value="runs">Runs ({runs.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="preview" className="mt-4">
          <FeedPreview offers={offers} version={feed.version} />
        </TabsContent>
        <TabsContent value="issues" className="mt-4 space-y-4">
          {issues.length === 0 ? (
            <EmptyState title="No issues in this feed" />
          ) : (
            issues.map((issue) => <IssueCard key={issue.id} issue={issue} feed={feed} showFeed={false} />)
          )}
        </TabsContent>
        <TabsContent value="runs" className="mt-4">
          <Panel className="overflow-x-auto">
            <RunsTable runs={runs} feeds={settings.feeds} showFeed={false} />
          </Panel>
        </TabsContent>
      </Tabs>
    </>
  );
}

/* ---------- Preview: what's in the shop next to what the feed sends ---------- */

const OFFER_STATUS: Record<OfferStatus, { label: string; tone: string }> = {
  valid: { label: "Valid", tone: "bg-live-soft text-live" },
  warning: { label: "Warning", tone: "bg-warn-soft text-warn" },
  invalid: { label: "Invalid", tone: "bg-error-soft text-error" },
  excluded: { label: "Excluded", tone: "bg-paused-soft text-ink-2" },
};

function OfferStatusPill({ status }: { status: OfferStatus }) {
  return (
    <span className={cn("inline-flex h-5 items-center rounded-full px-2 text-[0.7rem] font-medium", OFFER_STATUS[status].tone)}>
      {OFFER_STATUS[status].label}
    </span>
  );
}

type Filter = "all" | OfferStatus;

function FeedPreview({ offers, version }: { offers: Offer[]; version: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | undefined>(offers[0]?.id);

  if (offers.length === 0) return <EmptyState title="No offers to preview yet" />;

  const shown = filter === "all" ? offers : offers.filter((o) => o.status === filter);
  const selected = shown.find((o) => o.id === selectedId) ?? shown[0];
  const count = (s: OfferStatus) => offers.filter((o) => o.status === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Show offers"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All (${offers.length})` },
            { value: "invalid", label: `Invalid (${count("invalid")})` },
            { value: "warning", label: `Warnings (${count("warning")})` },
            { value: "excluded", label: `Excluded (${count("excluded")})` },
          ]}
        />
        <span className="text-xs text-ink-2">Sample offers from version {version}</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[17rem_minmax(0,1fr)]">
        <Panel className="h-fit">
          {shown.length === 0 ? (
            <p className="p-4 text-ink-2">No offers match this filter.</p>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((o) => {
                const active = o.id === selected?.id;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(o.id)}
                      aria-current={active}
                      className={cn(
                        "flex w-full items-start justify-between gap-2 px-4 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                        active ? "bg-brand-soft" : "hover:bg-paper",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-ink">
                          {o.title}, {o.edition.toLowerCase()}
                        </span>
                        <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                      </span>
                      <OfferStatusPill status={o.status} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        {selected && <OfferDetail offer={selected} />}
      </div>
    </div>
  );
}

function OfferDetail({ offer }: { offer: Offer }) {
  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-ink">
            {offer.title}, {offer.edition.toLowerCase()}
          </h3>
          <code className="font-mono text-xs text-ink-2">{offer.sku}</code>
        </div>
        <div className="flex items-center gap-2">
          {offer.statusNote && <span className="text-ink-2">{offer.statusNote}</span>}
          <OfferStatusPill status={offer.status} />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[600px] table-fixed text-left">
          <colgroup>
            <col className="w-[22%]" />
            <col className="w-[26%]" />
            <col className="w-[26%]" />
            <col className="w-[26%]" />
          </colgroup>
          <thead>
            <tr className="border-b border-line text-xs text-ink-2">
              <th className="py-2 pr-3 pl-5 font-medium">Attribute</th>
              <th className="px-3 py-2 font-medium">In your shop</th>
              <th className="px-3 py-2 font-medium">In the feed</th>
              <th className="py-2 pr-5 pl-3 font-medium">Comes from</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {offer.fields.map((f) => (
              <FieldRow key={f.attribute} field={f} />
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function FieldRow({ field }: { field: OfferField }) {
  const empty = field.output === "";
  return (
    <tr className={cn("align-top", field.issue === "error" && "bg-error-soft/50", field.issue === "warning" && "bg-warn-soft/50")}>
      <td className="py-2.5 pr-3 pl-5 [overflow-wrap:anywhere]">
        <code className="font-mono text-[0.8rem] text-ink">{field.attribute}</code>
      </td>
      <td className="px-3 py-2.5 [overflow-wrap:anywhere]">
        {field.sourceValue !== undefined ? (
          <>
            <span className="block text-ink">{field.sourceValue}</span>
            <code className="font-mono text-[0.7rem] text-ink-3">{field.sourcePath}</code>
          </>
        ) : (
          <span className="text-ink-3">Not from the shop</span>
        )}
      </td>
      <td className="px-3 py-2.5 [overflow-wrap:anywhere]">
        {empty ? (
          <span className={cn("font-medium", field.issue === "error" ? "text-error" : "text-warn")}>
            {field.issue === "error" ? "Missing, required" : "Empty"}
          </span>
        ) : (
          <span className="text-ink">{field.output}</span>
        )}
      </td>
      <td className="py-2.5 pr-5 pl-3 text-ink-2">
        {field.via === "source" && "Shop field, unchanged"}
        {field.via === "rule" && <>Rule: {field.rule}</>}
        {field.via === "default" && <>{field.rule}</>}
      </td>
    </tr>
  );
}
