import { Link } from "react-router";
import { effectiveFeed } from "@/domain/effective";
import type { Feed } from "@/domain/types";
import { timeAgo } from "@/lib/format";
import { useStore } from "@/state/store";
import { FeedLane } from "./feed-lane";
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
  const { settings } = useStore();
  const eff = effectiveFeed(settings, feed.id);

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
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <EffectiveState effective={eff} kind="feed" />
          <span className="text-xs text-ink-2">
            Version {feed.version}, generated {timeAgo(feed.lastGeneratedAt)}
          </span>
        </div>
      </div>
      <FeedLane feed={feed} effective={eff} />
      {eff.status !== "on" && (
        <p className="mt-4 rounded-md bg-paused-soft px-3 py-2 text-ink-2">
          <span className="font-medium text-ink">{eff.reason}.</span> {stoppedNote(feed)}
        </p>
      )}
    </Panel>
  );
}
