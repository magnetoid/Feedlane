import { Link } from "react-router";
import { effectiveFeed } from "@/domain/effective";
import { openRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { timeAgo } from "@/lib/format";
import { feedCounts, latestArtifact, usePublishedBuild, useRuns } from "@/state/builds";
import { useChannelResults } from "@/state/channel";
import { useHeldRun } from "@/state/runs";
import { useStore } from "@/state/store";
import { FeedLane } from "./feed-lane";
import { HeldNotice } from "./held-run";
import { Panel } from "./page";
import { EffectiveState } from "./status";

export const DELIVERY_LABEL: Record<Feed["delivery"], string> = {
  "hosted-xml": "Hosted XML feed",
  api: "Walmart API",
};

/** What stopping means for this kind of delivery, in the merchant's terms. */
export function stoppedNote(feed: Feed): string {
  return feed.delivery === "hosted-xml"
    ? "The hosted URL doesn't serve this feed until it runs again."
    : "No new Walmart submissions until it runs again. Live offers stay up.";
}

export function FeedCard({ feed }: { feed: Feed }) {
  const { settings, rules } = useStore();
  const eff = effectiveFeed(settings, feed.id);
  const build = usePublishedBuild(feed);
  const artifact = latestArtifact(feed, useRuns());
  const open = openRuleset(rules, feed.id);
  const channel = useChannelResults(feed);
  const held = useHeldRun(feed);

  return (
    <Panel className="p-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/feeds/${feed.id}`} className="text-base font-semibold text-ink underline-offset-4 hover:underline">
            {feed.name}
          </Link>
          <p className="text-ink-2">
            {DELIVERY_LABEL[feed.delivery]}, {feed.schedule.toLowerCase()}
          </p>
          {open && (
            <Link
              to={`/feeds/${feed.id}?tab=rules`}
              className="mt-1 inline-block text-xs text-brand underline-offset-4 hover:underline"
            >
              {open.status === "pending" ? "Rules change waiting for approval" : "Rules draft in progress"}
            </Link>
          )}
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <EffectiveState effective={eff} kind="feed" />
          <span className="text-xs text-ink-2">
            Version {artifact.version}, generated {timeAgo(artifact.generatedAt)}
          </span>
        </div>
      </div>
      <FeedLane counts={feedCounts(feed, build)} channel={channel} effective={eff} />
      {held && <HeldNotice held={held} className="mt-4" />}
      {eff.status !== "on" && (
        <p className="mt-4 rounded-md bg-paused-soft px-3 py-2 text-ink-2">
          <span className="font-medium text-ink">{eff.reason}.</span> {stoppedNote(feed)}
        </p>
      )}
    </Panel>
  );
}
