import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { googleExport, hasSampleExport, sampleSubmissions, walmartSnapshotFor } from "@/data/channel";
import {
  googleNotFetched,
  googleResults,
  submissionDone,
  walmartResults,
  type ChannelResults,
  type ChannelState,
  type WalmartSubmission,
} from "@/domain/channel";
import { publishedRuleset, type RulesState } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { plural } from "@/lib/format";
import { buildFor } from "./builds";
import { useStore } from "./store";

/*
  Channel results for the feeds on screen: the published build joined with the last
  Merchant Center export or Walmart check, plus any resubmissions made here. Resubmissions
  finish after a few seconds, so screens showing one re-render until it's done.
*/

export function channelResultsFor(feed: Feed, rules: RulesState, channel: ChannelState, now: number): ChannelResults {
  const build = buildFor(feed, publishedRuleset(rules, feed.id).rules);
  if (feed.destination === "google-merchant") {
    const imported = channel.imports[feed.id];
    if (!imported || !hasSampleExport(feed.id)) return googleNotFetched(build, feed.lastGeneratedAt);
    return googleResults(build, googleExport(feed.id, imported.exportId), imported);
  }
  return walmartResults(
    build,
    walmartSnapshotFor(feed),
    channel.submissions.filter((s) => s.feedId === feed.id),
    now,
  );
}

/** The current time, ticking every second while any of these submissions is still processing. */
export function useNow(submissions: WalmartSubmission[]): number {
  const [now, setNow] = useState(() => Date.now());
  const busy = submissions.some((s) => !submissionDone(s, now));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  return now;
}

export function useChannelResults(feed: Feed): ChannelResults {
  const { rules, channel } = useStore();
  const now = useNow(channel.submissions);
  return useMemo(() => channelResultsFor(feed, rules, channel, now), [feed, rules, channel, now]);
}

export function useChannelResultsMap(feeds: Feed[]): Map<string, ChannelResults> {
  const { rules, channel } = useStore();
  const now = useNow(channel.submissions);
  return useMemo(
    () => new Map(feeds.map((f) => [f.id, channelResultsFor(f, rules, channel, now)])),
    [feeds, rules, channel, now],
  );
}

/** Walmart submissions for a feed, the ones made here first, newest first. */
export function useSubmissions(feed: Feed): { submissions: WalmartSubmission[]; now: number } {
  const { channel } = useStore();
  const now = useNow(channel.submissions);
  const submissions = useMemo(
    () =>
      [...channel.submissions.filter((s) => s.feedId === feed.id), ...sampleSubmissions(feed.id)].sort(
        (a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt),
      ),
    [channel.submissions, feed.id],
  );
  return { submissions, now };
}

/** Tells the merchant when a resubmission made here comes back, wherever they are in the app. */
export function useSubmissionNotices() {
  const { channel, settings } = useStore();
  const now = useNow(channel.submissions);
  const announced = useRef<Set<string> | null>(null);

  useEffect(() => {
    const done = channel.submissions.filter((s) => submissionDone(s, now));
    if (!announced.current) {
      // Anything already finished when the app opened was announced before.
      announced.current = new Set(done.map((s) => s.id));
      return;
    }
    for (const s of done) {
      if (announced.current.has(s.id)) continue;
      announced.current.add(s.id);
      const feed = settings.feeds.find((f) => f.id === s.feedId);
      toast.success(`Walmart accepted ${plural(s.items, "SKU")}`, {
        description: `${feed?.name ?? "The feed"}: they go live once Walmart publishes them.`,
      });
    }
  }, [channel.submissions, now, settings.feeds]);
}
