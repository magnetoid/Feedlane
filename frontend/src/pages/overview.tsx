import { SettingsLink } from "@/components/settings-dialog";
import { Link } from "react-router";
import { channelAnchor } from "@/components/channel-results";
import { FeedCard } from "@/components/feed-card";
import { holdSummary } from "@/components/held-run";
import { EmptyState, PageHeader, Panel, Section } from "@/components/page";
import { RunPill, SeverityPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { effectiveFeed } from "@/domain/effective";
import { shopsInSetup } from "@/domain/setup";
import { plural, timeAgo } from "@/lib/format";
import { usePublishedBuilds, useRuns } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

export function OverviewPage() {
  const { settings } = useStore();
  const { shops, feeds, feedIds, scope } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const held = useHeldRuns(feeds);

  const live = feeds.filter((f) => effectiveFeed(settings, f.id).status === "on").length;
  const inSetup = shopsInSetup(settings).filter(({ shop }) => shops.includes(shop));
  const lastSync = shops.map((s) => s.lastSyncedAt).sort().at(-1);
  // Feedlane's own findings and what the channels reported, worst first.
  const issues = feeds
    .flatMap((feed) => [
      ...builds.get(feed.id)!.issues.map((g) => ({
        key: `${feed.id}-${g.code}`,
        anchor: `${feed.id}-${g.code}`.replace(/[^a-z0-9-]/gi, "-"),
        severity: g.severity,
        title: g.title,
        size: g.offerKeys.length,
        reporter: undefined as string | undefined,
        feed,
      })),
      ...channel.get(feed.id)!.groups.map((g) => ({
        key: `${feed.id}-channel-${g.code}`,
        anchor: channelAnchor(feed.id, g.code),
        severity: g.type.severity,
        title: g.type.title,
        size: g.offerKeys.length,
        reporter: g.type.channel === "google" ? "Google" : "Walmart",
        feed,
      })),
    ])
    .sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error") || b.size - a.size);
  const runs = useRuns()
    .filter((r) => feedIds.has(r.feedId))
    .slice(0, 5);
  const feedName = (id: string) => feeds.find((f) => f.id === id)?.name ?? id;

  return (
    <>
      <PageHeader
        title={scope === "all" ? "Your feeds" : shops[0]?.name}
        description={
          <>
            {plural(feeds.length, "feed")} across {plural(shops.length, "shop")}, {live} live.
            {lastSync && <> Products last synced {timeAgo(lastSync)}.</>}
          </>
        }
      />

      {inSetup.length > 0 && (
        <div className="mb-4 space-y-2">
          {inSetup.map(({ shop, progress }) => (
            <Panel key={shop.id} className="flex flex-wrap items-center justify-between gap-3 bg-info-soft px-5 py-3">
              <p className="text-ink">
                <span className="font-medium">{shop.name} is still being set up.</span>{" "}
                <span className="tabular">
                  {progress.done} of {progress.total}
                </span>{" "}
                steps done; its feeds start once their rules are approved.
              </p>
              <Button size="sm" asChild>
                <Link to={`/shops/${shop.id}/setup`}>Continue setup</Link>
              </Button>
            </Panel>
          ))}
        </div>
      )}

      <div className="space-y-4">
        {feeds.length === 0 ? (
          <EmptyState title={shops.length === 0 ? "No shops yet" : "No feeds in this shop yet"}>
            {shops.length === 0 ? (
              <Link to="/shops/new" className="text-brand hover:underline">
                Add your first shop
              </Link>
            ) : inSetup.length > 0 ? (
              "Approve the starting rules on the setup page to publish the first feed."
            ) : (
              <>
                Turn on a destination for the shop in{" "}
                <SettingsLink className="text-brand hover:underline">
                  Settings
                </SettingsLink>
                , then set up its feed.
              </>
            )}
          </EmptyState>
        ) : (
          feeds.map((feed) => <FeedCard key={feed.id} feed={feed} />)
        )}
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <Section
          title="Needs attention"
          actions={
            <Link to="/issues" className="text-brand underline-offset-4 hover:underline">
              All issues
            </Link>
          }
        >
          <Panel>
            {issues.length === 0 && held.length === 0 ? (
              <p className="p-5 text-ink-2">Nothing needs attention.</p>
            ) : (
              <ul className="divide-y divide-line">
                {held.map((h) => (
                  <li key={h.run.id}>
                    <Link
                      to={`/feeds/${h.feed.id}?tab=runs`}
                      className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:outline-none"
                    >
                      <RunPill status="held" />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">Run held: {holdSummary(h).replace(/\.$/, "")}</span>
                        <span className="text-xs text-ink-2">
                          {h.feed.name}, {timeAgo(h.run.startedAt)}. Version {h.live.version} stays live.
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
                {issues.slice(0, Math.max(0, 5 - held.length)).map((issue) => (
                  <li key={issue.key}>
                    <Link
                      to={`/issues#${issue.anchor}`}
                      className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:outline-none"
                    >
                      <SeverityPill severity={issue.severity} />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{issue.title}</span>
                        <span className="text-xs text-ink-2">
                          {plural(issue.size, "offer")} in {issue.feed.name}
                          {issue.reporter && `, reported by ${issue.reporter}`}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </Section>

        <Section
          title="Latest runs"
          actions={
            <Link to="/runs" className="text-brand underline-offset-4 hover:underline">
              Run history
            </Link>
          }
        >
          <Panel>
            <ul className="divide-y divide-line">
              {runs.map((run) => (
                <li key={run.id} className="flex items-start gap-3 px-5 py-3">
                  <RunPill status={run.status} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap justify-between gap-x-3">
                      <span className="font-medium text-ink">{feedName(run.feedId)}</span>
                      <span className="text-xs text-ink-2">{timeAgo(run.startedAt)}</span>
                    </span>
                    {run.note && <span className="block text-xs text-ink-2">{run.note}</span>}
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
