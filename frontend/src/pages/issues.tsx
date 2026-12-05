import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { IssueCard } from "@/components/issue-card";
import { EmptyState, PageHeader } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ISSUES } from "@/data/sample";
import { useScoped } from "@/state/store";

type SeverityFilter = "all" | "error" | "warning";

export function IssuesPage() {
  const { feeds, feedIds } = useScoped();
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [feedFilter, setFeedFilter] = useState("all");
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  const inScope = ISSUES.filter((i) => feedIds.has(i.feedId) && (feedFilter === "all" || i.feedId === feedFilter));
  const issues = inScope
    .filter((i) => severity === "all" || i.severity === severity)
    .sort((a, b) => Number(b.severity === "error") - Number(a.severity === "error") || b.affected - a.affected);
  const count = (s: "error" | "warning") => inScope.filter((i) => i.severity === s).length;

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

      {issues.length === 0 ? (
        <EmptyState title="No issues match these filters" />
      ) : (
        <div className="space-y-4">
          {issues.map((issue) => (
            <IssueCard key={issue.id} issue={issue} feed={feeds.find((f) => f.id === issue.feedId)!} />
          ))}
        </div>
      )}
    </>
  );
}
