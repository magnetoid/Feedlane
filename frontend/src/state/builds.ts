import { sampleCampaigns } from "@/data/ads";
import { catalogFor } from "@/data/catalog";
import { snapshotCatalog } from "@/data/runs";
import { productResults, withAdResults } from "@/domain/ads";
import type { SourceVariant } from "@/domain/catalog";
import { buildFeed, type FeedBuild, type Rule } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import type { Feed, FeedCounts, Run } from "@/domain/types";
import { useStore } from "./store";

/*
  Feed builds: the rules engine run over a shop's catalog. A build depends only on the
  feed, the import it builds from and its rules, and rule lists are replaced rather than
  edited, so builds are cached by the rules array itself.
*/

const sourceKey = (feed: Feed) => `${feed.id}:${feed.sourceSnapshot ?? ""}:${feed.confirmedMatches?.join(",") ?? ""}`;

const sources = new Map<string, SourceVariant[]>();

/**
 * The source catalog a feed builds from: the sample import, or a newer one its latest version
 * used, with the last 30 days of results from the campaigns advertising the feed's offers.
 * A Walmart match someone confirmed no longer counts as a mismatch.
 */
export function sourceFor(feed: Feed): SourceVariant[] {
  const key = sourceKey(feed);
  let source = sources.get(key);
  if (!source) {
    const imported = feed.sourceSnapshot ? snapshotCatalog(feed.sourceSnapshot) : catalogFor(feed.shopId);
    const campaigns = sampleCampaigns().filter((c) => c.feedId === feed.id);
    source = campaigns.length ? withAdResults(imported, productResults(campaigns, 30)) : imported;
    if (feed.confirmedMatches?.length) {
      const confirmed = new Set(feed.confirmedMatches);
      source = source.map((v) => (confirmed.has(v.key) ? { ...v, walmartMatchTitle: undefined } : v));
    }
    sources.set(key, source);
  }
  return source;
}

const cache = new WeakMap<Rule[], Map<string, FeedBuild>>();

export function buildFor(feed: Feed, rules: Rule[]): FeedBuild {
  let byFeed = cache.get(rules);
  if (!byFeed) cache.set(rules, (byFeed = new Map()));
  const key = sourceKey(feed);
  let build = byFeed.get(key);
  if (!build) byFeed.set(key, (build = buildFeed(sourceFor(feed), rules, feed.destination, feed.currency)));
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

/** Every run, newest first: sample runs, ones rule approvals started and ones started here. */
export function useRuns(): Run[] {
  return useStore().runs;
}

/** The feed version currently published, and when it was generated. */
export function latestArtifact(feed: Feed, runs: Run[]): { version: number; generatedAt: string } {
  const latest = runs.find((r) => r.feedId === feed.id && r.version !== undefined && r.status === "published");
  return latest && latest.version! > feed.version
    ? { version: latest.version!, generatedAt: latest.startedAt }
    : { version: feed.version, generatedAt: feed.lastGeneratedAt };
}
