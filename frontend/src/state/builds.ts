import { catalogFor } from "@/data/catalog";
import { RUNS } from "@/data/sample";
import { buildFeed, type FeedBuild, type Rule } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import type { Feed, FeedCounts, Run } from "@/domain/types";
import { useStore } from "./store";

/*
  Feed builds: the rules engine run over a shop's catalog. A build depends only on the
  feed and its rules, and rule lists are replaced rather than edited, so builds are cached
  by the rules array itself.
*/

const cache = new WeakMap<Rule[], Map<string, FeedBuild>>();

export function buildFor(feed: Feed, rules: Rule[]): FeedBuild {
  let byFeed = cache.get(rules);
  if (!byFeed) cache.set(rules, (byFeed = new Map()));
  let build = byFeed.get(feed.id);
  if (!build) byFeed.set(feed.id, (build = buildFeed(catalogFor(feed.shopId), rules, feed.destination)));
  return build;
}

/** The build of the feed's published rules: what it serves now. */
export function usePublishedBuild(feed: Feed): FeedBuild {
  const { rules } = useStore();
  return buildFor(feed, publishedRuleset(rules, feed.id).rules);
}

export function usePublishedBuilds(feeds: Feed[]): Map<string, FeedBuild> {
  const { rules } = useStore();
  return new Map(feeds.map((f) => [f.id, buildFor(f, publishedRuleset(rules, f.id).rules)]));
}

/** Lane counts up to what Feedlane sends: every valid offer. What the channel accepted comes from its results. */
export function feedCounts(_feed: Feed, build: FeedBuild): FeedCounts {
  const { source, eligible, valid, warnings } = build.counts;
  return { source, eligible, valid, warnings, published: valid };
}

/** Sample runs plus the ones rule approvals started, newest first. */
export function useRuns(): Run[] {
  const { rules } = useStore();
  return [...rules.runs, ...RUNS].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

/** The feed version currently published, and when it was generated. */
export function latestArtifact(feed: Feed, runs: Run[]): { version: number; generatedAt: string } {
  const latest = runs.find((r) => r.feedId === feed.id && r.version !== undefined && r.status === "published");
  return latest && latest.version! > feed.version
    ? { version: latest.version!, generatedAt: latest.startedAt }
    : { version: feed.version, generatedAt: feed.lastGeneratedAt };
}
