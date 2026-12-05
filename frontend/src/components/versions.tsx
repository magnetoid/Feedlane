import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { diffRules } from "@/domain/rules";
import { openRuleset, publishedRuleset, rulesetHistory, rulesetVersion, type Ruleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { dateTime, num, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor } from "@/state/builds";
import { ACTOR, useStore } from "@/state/store";
import { RuleChangesList, ruleChangeSummary } from "./rules-impact";
import { RulesetPill } from "./status";

/*
  Every rules version a feed has had, newest first, with what changed from the one before
  and what the feed would look like on those rules today. Any earlier version can be
  restored as a draft; restoring goes through approval like any other change.
*/

const who = (name?: string) => (name === ACTOR ? "you" : name);

export function VersionsTab({ feed }: { feed: Feed }) {
  const { rules } = useStore();
  const history = rulesetHistory(rules, feed.id);
  const published = publishedRuleset(rules, feed.id);
  const open = openRuleset(rules, feed.id);

  return (
    <ol className="relative space-y-3 before:absolute before:top-4 before:bottom-4 before:left-[0.6875rem] before:w-px before:bg-line-strong">
      {history.map((rs) => {
        const previous =
          rs.status === "draft" || rs.status === "pending"
            ? published
            : rs.version! > 1
              ? rulesetVersion(rules, feed.id, rs.version! - 1)
              : undefined;
        return <VersionItem key={rs.id} feed={feed} ruleset={rs} previous={previous} hasOpen={!!open} />;
      })}
    </ol>
  );
}

const DOT: Record<Ruleset["status"], string> = {
  published: "border-brand bg-brand",
  superseded: "border-line-strong bg-surface",
  draft: "border-info bg-info-soft",
  pending: "border-warn bg-warn-soft",
};

function VersionItem({ feed, ruleset: rs, previous, hasOpen }: { feed: Feed; ruleset: Ruleset; previous?: Ruleset; hasOpen: boolean }) {
  const { applyRules } = useStore();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const changes = previous ? diffRules(previous.rules, rs.rules) : undefined;
  const isOpen = rs.status === "draft" || rs.status === "pending";
  const counts = buildFor(feed, rs.rules).counts;

  const restore = () => {
    applyRules({ type: "draft/start", feedId: feed.id, fromVersion: rs.version });
    toast.success(`Draft created from version ${rs.version}`, {
      description: "Review what it changes, then submit it for approval.",
    });
    navigate(`/feeds/${feed.id}?tab=rules`);
  };

  return (
    <li className="relative pl-9">
      <span aria-hidden className={cn("absolute top-[1.15rem] left-1.5 size-3 rounded-full border-2", DOT[rs.status])} />
      <div className={cn("rounded-lg border bg-surface px-5 py-4", rs.status === "published" ? "border-brand/30" : "border-line")}>
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-ink">{isOpen ? "Next version" : `Version ${rs.version}`}</h3>
              <RulesetPill status={rs.status} />
            </div>
            {rs.note && <p className="mt-1 text-ink">{rs.note}</p>}
            <p className="mt-1 text-xs text-ink-2">
              <VersionMeta rs={rs} />
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isOpen ? (
              <Button asChild variant="outline" size="sm">
                <Link to={`/feeds/${feed.id}?tab=rules`}>{rs.status === "pending" ? "Review" : "Open draft"}</Link>
              </Button>
            ) : (
              rs.status === "superseded" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={restore}
                  disabled={hasOpen}
                  title={hasOpen ? "Finish or discard the open draft first" : undefined}
                >
                  Restore as draft
                </Button>
              )
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-ink-2">
          <span>
            On today's catalog: <span className="tabular text-ink">{num(counts.eligible)}</span> eligible,{" "}
            <span className="tabular text-ink">{num(counts.valid)}</span> valid,{" "}
            <span className={cn("tabular", counts.invalid ? "text-error" : "text-ink")}>{num(counts.invalid)}</span> invalid
          </span>
        </div>

        {changes ? (
          <Collapsible open={expanded} onOpenChange={setExpanded} className="mt-2">
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm" className="-ml-2 text-ink-2">
                <ChevronDown className={cn("transition-transform", expanded && "rotate-180")} />
                {ruleChangeSummary(changes)}, compared with {isOpen ? "the published" : "the version before"}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <RuleChangesList changes={changes} className="mt-1" />
            </CollapsibleContent>
          </Collapsible>
        ) : (
          <p className="mt-2 text-xs text-ink-2">The first version, set up from the destination's template.</p>
        )}
      </div>
    </li>
  );
}

function VersionMeta({ rs }: { rs: Ruleset }) {
  if (rs.status === "draft") {
    return (
      <>
        Draft started by {who(rs.author)} {timeAgo(rs.createdAt)}
        {rs.restoredFrom ? `, restoring version ${rs.restoredFrom}` : ""}. Last edited {timeAgo(rs.updatedAt)}.
      </>
    );
  }
  if (rs.status === "pending") {
    return (
      <>
        Submitted by {who(rs.submittedBy)} {rs.submittedAt && timeAgo(rs.submittedAt)}, waiting for approval.
      </>
    );
  }
  return (
    <>
      {rs.approvedBy && rs.approvedAt ? (
        <span title={dateTime(rs.approvedAt)}>
          Approved by {who(rs.approvedBy)} {timeAgo(rs.approvedAt)}
        </span>
      ) : (
        "Published"
      )}
      {rs.submittedBy && rs.submittedBy !== rs.approvedBy && <>, submitted by {who(rs.submittedBy)}</>}
      {rs.restoredFrom && <>, restoring version {rs.restoredFrom}</>}.
    </>
  );
}
