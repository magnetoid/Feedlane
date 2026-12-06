import type { ReactNode } from "react";
import { Link } from "react-router";
import { channelSummary } from "@/components/channel-results";
import { DELIVERY_LABEL } from "@/components/feed-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { EffectiveState } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { openRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { num, timeAgo } from "@/lib/format";
import { feedCounts, latestArtifact, usePublishedBuilds, useRuns } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped, useStore } from "@/state/store";

/*
  The table needs about 59rem. Where the content is narrower (a phone, a tablet, or a laptop
  with the sidebar open), each feed is a short block with the same facts, labelled.
*/

export function FeedsPage() {
  const { settings, rules } = useStore();
  const { feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const held = useHeldRuns(feeds);
  const runs = useRuns();

  const rows = feeds.map((feed) => {
    const build = builds.get(feed.id)!;
    return {
      feed,
      counts: feedCounts(feed, build),
      invalid: build.counts.invalid,
      warnings: build.counts.warnings,
      artifact: latestArtifact(feed, runs),
      open: openRuleset(rules, feed.id),
      onChannel: channelSummary(channel.get(feed.id)!),
      hold: held.find((h) => h.feed.id === feed.id),
      effective: effectiveFeed(settings, feed.id),
    };
  });
  type Row = (typeof rows)[number];

  const name = (r: Row) => (
    <>
      <Link to={`/feeds/${r.feed.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
        {r.feed.name}
      </Link>
      <div className="text-xs text-ink-2">
        {plugin(r.feed.destination).name}. {DELIVERY_LABEL[r.feed.delivery]}
      </div>
    </>
  );
  const published = (r: Row) => (
    <span className="tabular">
      {num(r.counts.published)}
      <span className="text-ink-2"> of {num(r.counts.eligible)}</span>
    </span>
  );
  const problems = (r: Row) => <Problems feed={r.feed} invalid={r.invalid} warnings={r.warnings} />;
  const onChannel = (r: Row) => (
    <>
      <Link to={`/feeds/${r.feed.id}?tab=channel`} className="tabular text-ink underline-offset-4 hover:underline">
        {r.onChannel.main}
      </Link>
      {r.onChannel.note && <div className={`text-xs ${r.onChannel.bad ? "text-error" : "text-ink-2"}`}>{r.onChannel.note}</div>}
    </>
  );
  const rulesState = (r: Row) =>
    r.open ? (
      <Link to={`/feeds/${r.feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
        {r.open.status === "pending" ? "Waiting for approval" : "Draft in progress"}
      </Link>
    ) : (
      <span className="text-ink-2">Published</span>
    );
  const generated = (r: Row) => (
    <>
      <div>{timeAgo(r.artifact.generatedAt)}</div>
      <div className="tabular text-xs text-ink-2">version {r.artifact.version}</div>
      {r.hold && (
        <Link to={`/feeds/${r.feed.id}?tab=runs`} className="text-xs text-warn underline-offset-4 hover:underline">
          Run held {timeAgo(r.hold.run.startedAt)}
        </Link>
      )}
    </>
  );

  return (
    <>
      <PageHeader
        title="Feeds"
        description="One feed per shop and destination. Open a feed to preview what it sends, change its rules, or see its versions."
      />
      {feeds.length === 0 ? (
        <EmptyState title="No feeds in this shop yet" />
      ) : (
        <div className="@container">
          <Panel className="hidden overflow-x-auto @min-[59rem]:block">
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
                {rows.map((r) => (
                  <TableRow key={r.feed.id}>
                    <TableCell className="py-3 pl-5">{name(r)}</TableCell>
                    <TableCell>
                      <EffectiveState effective={r.effective} kind="feed" />
                    </TableCell>
                    <TableCell className="text-right">{published(r)}</TableCell>
                    <TableCell>{problems(r)}</TableCell>
                    <TableCell>{onChannel(r)}</TableCell>
                    <TableCell>{rulesState(r)}</TableCell>
                    <TableCell className="pr-5 text-right">{generated(r)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>

          <Panel className="@min-[59rem]:hidden">
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.feed.id} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">{name(r)}</div>
                    <EffectiveState effective={r.effective} kind="feed" className="shrink-0" />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <Fact label="Published">{published(r)}</Fact>
                    <Fact label="Problems">{problems(r)}</Fact>
                    <Fact label="On the channel">{onChannel(r)}</Fact>
                    <Fact label="Last generated">{generated(r)}</Fact>
                    <Fact label="Rules">{rulesState(r)}</Fact>
                  </dl>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  );
}

function Problems({ feed, invalid, warnings }: { feed: Feed; invalid: number; warnings: number }) {
  if (invalid === 0 && warnings === 0) return <span className="text-ink-2">None</span>;
  return (
    <Link to={`/feeds/${feed.id}?tab=issues`} className="group tabular block underline-offset-4">
      {invalid > 0 ? (
        <span className="block font-medium text-error group-hover:underline">{num(invalid)} invalid</span>
      ) : (
        <span className="block text-ink-2">None invalid</span>
      )}
      {warnings > 0 && <span className="block text-xs text-warn">{num(warnings)} with warnings</span>}
    </Link>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
