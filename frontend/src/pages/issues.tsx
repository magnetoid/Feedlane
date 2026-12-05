import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { IssueCard } from "@/components/issue-card";
import { EmptyState, PageHeader } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePublishedBuilds } from "@/state/builds";
import { useScoped } from "@/state/store";

type SeverityFilter = "all" | "error" | "warning";

export function IssuesPage() {
  const { feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [feedFilter, setFeedFilter] = useState("all");
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const inScope = feeds
    .filter((f) => feedFilter === "all" || f.id === feedFilter)
    .flatMap((feed) => builds.get(feed.id)!.issues.map((group) => ({ group, feed, build: builds.get(feed.id)! })));
  const shown = inScope
    .filter((i) => severity === "all" || i.group.severity === severity)
    .sort(
      (a, b) =>
        Number(b.group.severity === "error") - Number(a.group.severity === "error") ||
        b.group.offerKeys.length - a.group.offerKeys.length,
    );
  const count = (s: "error" | "warning") => inScope.filter((i) => i.group.severity === s).length;

  return (
    <>
      <PageHeader
        title="Issues"
        description="Grouped by cause. Fix a cause once, in your feed rules or in the shop, and every affected offer clears on the next run."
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
          {shown.map(({ group, feed, build }) => (
            <IssueCard key={`${feed.id}-${group.code}`} group={group} feed={feed} build={build} />
          ))}
        </div>
      )}
    </>
  );
}
