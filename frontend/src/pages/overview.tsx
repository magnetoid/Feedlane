import { Link } from "react-router";
import { FeedCard } from "@/components/feed-card";
import { EmptyState, PageHeader, Panel, Section } from "@/components/page";
import { RunPill, SeverityPill } from "@/components/status";
import { effectiveFeed } from "@/domain/effective";
import { plural, timeAgo } from "@/lib/format";
import { usePublishedBuilds, useRuns } from "@/state/builds";
import { useScoped, useStore } from "@/state/store";

export function OverviewPage() {
  const { settings } = useStore();
  const { shops, feeds, feedIds, scope } = useScoped();
  const builds = usePublishedBuilds(feeds);

  const live = feeds.filter((f) => effectiveFeed(settings, f.id).status === "on").length;
  const lastSync = shops.map((s) => s.lastSyncedAt).sort().at(-1);
  const issues = feeds
    .flatMap((feed) => builds.get(feed.id)!.issues.map((group) => ({ group, feed })))
    .sort(
      (a, b) =>
        Number(b.group.severity === "error") - Number(a.group.severity === "error") ||
        b.group.offerKeys.length - a.group.offerKeys.length,
    );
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

      <div className="space-y-4">
        {feeds.length === 0 ? (
          <EmptyState title="No feeds in this shop yet">
            Turn on a destination for the shop in{" "}
            <Link to="/settings" className="text-brand hover:underline">
              Settings
            </Link>
            , then set up its feed.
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
            {issues.length === 0 ? (
              <p className="p-5 text-ink-2">Nothing needs attention.</p>
            ) : (
              <ul className="divide-y divide-line">
                {issues.slice(0, 5).map(({ group, feed }) => (
                  <li key={`${feed.id}-${group.code}`}>
                    <Link
                      to={`/issues#${`${feed.id}-${group.code}`.replace(/[^a-z0-9-]/gi, "-")}`}
                      className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:outline-none"
                    >
                      <SeverityPill severity={group.severity} />
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{group.title}</span>
                        <span className="text-xs text-ink-2">
                          {plural(group.offerKeys.length, "offer")} in {feed.name}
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
