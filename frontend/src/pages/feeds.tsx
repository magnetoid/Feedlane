import { Link } from "react-router";
import { channelSummary } from "@/components/channel-results";
import { DELIVERY_LABEL } from "@/components/feed-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { EffectiveState } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { openRuleset } from "@/domain/rulesets";
import { num, timeAgo } from "@/lib/format";
import { feedCounts, latestArtifact, usePublishedBuilds, useRuns } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

export function FeedsPage() {
  const { settings, rules } = useStore();
  const { feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const held = useHeldRuns(feeds);
  const runs = useRuns();

  return (
    <>
      <PageHeader
        title="Feeds"
        description="One feed per shop and destination. Open a feed to preview what it sends, change its rules, or see its versions."
      />
      {feeds.length === 0 ? (
        <EmptyState title="No feeds in this shop yet" />
      ) : (
        <Panel className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Feed</TableHead>
                <TableHead>In effect</TableHead>
                <TableHead className="text-right">Published</TableHead>
                <TableHead>Problems</TableHead>
                <TableHead>On the channel</TableHead>
                <TableHead>Rules</TableHead>
                <TableHead className="pr-5 text-right">Last generated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {feeds.map((feed) => {
                const build = builds.get(feed.id)!;
                const counts = feedCounts(feed, build);
                const artifact = latestArtifact(feed, runs);
                const open = openRuleset(rules, feed.id);
                const onChannel = channelSummary(channel.get(feed.id)!);
                const hold = held.find((h) => h.feed.id === feed.id);
                return (
                  <TableRow key={feed.id}>
                    <TableCell className="py-3 pl-5">
                      <Link to={`/feeds/${feed.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                        {feed.name}
                      </Link>
                      <div className="text-xs text-ink-2">
                        {plugin(feed.destination).name}. {DELIVERY_LABEL[feed.delivery]}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EffectiveState effective={effectiveFeed(settings, feed.id)} kind="feed" />
                    </TableCell>
                    <TableCell className="tabular text-right">
                      {num(counts.published)}
                      <span className="text-ink-2"> of {num(counts.eligible)}</span>
                    </TableCell>
                    <TableCell className="tabular">
                      {build.counts.invalid === 0 && build.counts.warnings === 0 ? (
                        <span className="text-ink-2">None</span>
                      ) : (
                        <Link to={`/feeds/${feed.id}?tab=issues`} className="group block underline-offset-4">
                          {build.counts.invalid > 0 ? (
                            <span className="block font-medium text-error group-hover:underline">{num(build.counts.invalid)} invalid</span>
                          ) : (
                            <span className="block text-ink-2">None invalid</span>
                          )}
                          {build.counts.warnings > 0 && (
                            <span className="block text-xs text-warn">{num(build.counts.warnings)} with warnings</span>
                          )}
                        </Link>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link to={`/feeds/${feed.id}?tab=channel`} className="tabular text-ink underline-offset-4 hover:underline">
                        {onChannel.main}
                      </Link>
                      {onChannel.note && (
                        <div className={`text-xs ${onChannel.bad ? "text-error" : "text-ink-2"}`}>{onChannel.note}</div>
                      )}
                    </TableCell>
                    <TableCell>
                      {open ? (
                        <Link
                          to={`/feeds/${feed.id}?tab=rules`}
                          className="text-brand underline-offset-4 hover:underline"
                        >
                          {open.status === "pending" ? "Waiting for approval" : "Draft in progress"}
                        </Link>
                      ) : (
                        <span className="text-ink-2">Published</span>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div>{timeAgo(artifact.generatedAt)}</div>
                      <div className="tabular text-xs text-ink-2">version {artifact.version}</div>
                      {hold && (
                        <Link to={`/feeds/${feed.id}?tab=runs`} className="text-xs text-warn underline-offset-4 hover:underline">
                          Run held {timeAgo(hold.run.startedAt)}
                        </Link>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}
    </>
  );
}
