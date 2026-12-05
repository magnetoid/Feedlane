import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { ChannelIssueCard } from "@/components/channel-results";
import { IssueCard } from "@/components/issue-card";
import { EmptyState, PageHeader } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ChannelIssueGroup, ChannelResults } from "@/domain/channel";
import type { FeedBuild, IssueGroup } from "@/domain/rules";
import type { Feed, Severity } from "@/domain/types";
import { usePublishedBuilds } from "@/state/builds";
import { useChannelResultsMap } from "@/state/channel";
import { useScoped } from "@/state/store";

type SeverityFilter = "all" | "error" | "warning";
type SourceFilter = "all" | "feedlane" | "channel";

/** One card on the page: a cause Feedlane found, or one the channel reported. */
type Entry =
  | { source: "feedlane"; feed: Feed; severity: Severity; size: number; group: IssueGroup; build: FeedBuild }
  | { source: "channel"; feed: Feed; severity: Severity; size: number; group: ChannelIssueGroup; results: ChannelResults };

export function IssuesPage() {
  const { feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const channel = useChannelResultsMap(feeds);
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const [feedFilter, setFeedFilter] = useState("all");
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const inFeeds: Entry[] = feeds
    .filter((f) => feedFilter === "all" || f.id === feedFilter)
    .flatMap((feed) => {
      const build = builds.get(feed.id)!;
      const results = channel.get(feed.id)!;
      return [
        ...build.issues.map(
          (group): Entry => ({ source: "feedlane", feed, severity: group.severity, size: group.offerKeys.length, group, build }),
        ),
        ...results.groups.map(
          (group): Entry => ({ source: "channel", feed, severity: group.type.severity, size: group.offerKeys.length, group, results }),
        ),
      ];
    });
  const inScope = inFeeds.filter((e) => source === "all" || e.source === source);
  const shown = inScope
    .filter((e) => severity === "all" || e.severity === severity)
    .sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error") || b.size - a.size);
  const count = (s: Severity) => inScope.filter((e) => e.severity === s).length;
  const from = (s: Exclude<SourceFilter, "all">) => inFeeds.filter((e) => e.source === s).length;
  const channelNames = [...new Set(feeds.map((f) => (f.destination === "google-merchant" ? "Google" : "Walmart")))].sort().join(" and ");

  return (
    <>
      <PageHeader
        title="Issues"
        description="Grouped by cause. Fix a cause once, in your feed rules or in the shop, and every affected offer clears on the next run. Problems Google and Walmart report sit alongside Feedlane's own checks."
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Severity"
          value={severity}
          onChange={setSeverity}
          options={[
            { value: "all", label: `All (${inScope.length})` },
            { value: "error", label: `Errors (${count("error")})` },
            { value: "warning", label: `Warnings (${count("warning")})` },
          ]}
        />
        <Segmented
          label="Found by"
          value={source}
          onChange={setSource}
          options={[
            { value: "all", label: "All" },
            { value: "feedlane", label: `Feedlane's checks (${from("feedlane")})` },
            { value: "channel", label: `${channelNames || "Channels"} (${from("channel")})` },
          ]}
        />
        <Select value={feedFilter} onValueChange={setFeedFilter}>
          <SelectTrigger className="w-64 bg-surface" aria-label="Feed">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All feeds</SelectItem>
            <SelectSeparator />
            {feeds.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="No issues match these filters" />
      ) : (
        <div className="space-y-4">
          {shown.map((e) =>
            e.source === "feedlane" ? (
              <IssueCard key={`${e.feed.id}-${e.group.code}`} group={e.group} feed={e.feed} build={e.build} />
            ) : (
              <ChannelIssueCard key={`${e.feed.id}-channel-${e.group.code}`} group={e.group} feed={e.feed} results={e.results} />
            ),
          )}
        </div>
      )}
    </>
  );
}
