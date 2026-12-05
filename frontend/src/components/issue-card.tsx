import { ChevronDown, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Issue } from "@/data/sample";
import { effectivePlugin } from "@/domain/effective";
import type { Feed } from "@/domain/types";
import { plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";
import { Panel } from "./page";
import { SeverityPill } from "./status";

export function IssueCard({ issue, feed, showFeed = true }: { issue: Issue; feed: Feed; showFeed?: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <Panel className="scroll-mt-20">
      <div id={issue.id} className="scroll-mt-20 p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-3">
          <div className="min-w-0 max-w-[70ch]">
            <div className="flex flex-wrap items-center gap-2.5">
              <SeverityPill severity={issue.severity} />
              <h3 className="text-[0.95rem] font-semibold text-ink">{issue.title}</h3>
            </div>
            <p className="mt-2 text-ink-2">{issue.detail}</p>
          </div>
          <div className="text-right">
            <div className="tabular text-lg font-semibold text-ink">{plural(issue.affected, "offer")}</div>
            <div className="text-xs text-ink-2">first seen {timeAgo(issue.firstSeen)}</div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
          {showFeed && (
            <Link to={`/feeds/${feed.id}`} className="text-ink underline-offset-4 hover:underline">
              {feed.name}
            </Link>
          )}
          <span>
            Field <code className="font-mono text-ink">{issue.field}</code>
          </span>
        </div>

        <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-2 text-ink-2">
              <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
              {open ? "Hide affected offers" : `Show affected offers (${issue.examples.length} of ${issue.affected})`}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 divide-y divide-line rounded-md border border-line">
              {issue.examples.map((ex) => (
                <li key={ex.sku} className="grid gap-1 px-3 py-2 sm:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <code className="font-mono text-xs text-ink-2">{ex.sku}</code>
                  <span className="text-ink">{ex.title}</span>
                  <span className="text-ink-2">{ex.value}</span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </div>

      {issue.janus && <JanusBlock issue={issue} feed={feed} />}
    </Panel>
  );
}

function JanusBlock({ issue, feed }: { issue: Issue; feed: Feed }) {
  const { settings } = useStore();
  const [preview, setPreview] = useState(false);
  const janus = effectivePlugin(settings, feed.shopId, "janus");
  const proposal = issue.janus!;

  if (janus.status !== "on") {
    return (
      <div className="border-t border-line px-5 py-3 text-xs text-ink-2">
        Janus isn't running for this shop ({janus.reason.toLowerCase()}), so its suggested fix is hidden. You can edit
        rules yourself, or turn Janus on in{" "}
        <Link to={`/settings#${feed.shopId}`} className="text-brand underline-offset-4 hover:underline">
          Settings
        </Link>
        .
      </div>
    );
  }

  const saveDraft = () => {
    setPreview(false);
    toast.success("Draft saved", {
      description: "Someone with publishing permission reviews and approves it before it goes live.",
    });
  };

  return (
    <div className="rounded-b-lg border-t border-brand/20 bg-brand-soft/60 px-5 py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-[72ch] gap-2.5">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          <div>
            <p className="font-medium text-ink">Janus suggests a rule</p>
            <p className="mt-0.5 text-ink-2">{proposal.summary}</p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" onClick={() => setPreview(true)}>
            Preview change
          </Button>
        </div>
      </div>

      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preview the proposed rule</DialogTitle>
            <DialogDescription>
              Simulated against the current catalog. Nothing is published until someone with publishing permission
              approves it.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-line bg-paper px-3 py-2.5">
            <div className="text-xs text-ink-2">Rule</div>
            <div className="font-mono text-[0.8rem] text-ink">{proposal.rule}</div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Offers fixed" value={proposal.fixes} />
            <Stat label="Flagged for review" value={proposal.review} />
            <Stat label="Other offers changed" value={0} />
          </div>

          <div className="overflow-hidden rounded-md border border-line">
            <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line bg-paper px-3 py-2 text-xs font-medium text-ink-2">
              <span>Offer</span>
              <span>Now</span>
              <span>With this rule</span>
            </div>
            <ul className="divide-y divide-line">
              {proposal.preview.map((row) => (
                <li key={row.sku} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-3 py-2">
                  <span>
                    <span className="block text-ink">{row.title}</span>
                    <code className="font-mono text-xs text-ink-2">{row.sku}</code>
                  </span>
                  <span className="text-ink-2">{row.before}</span>
                  <span className={cn(/^(Flagged|Needs)/.test(row.after) ? "text-warn" : "font-medium text-live")}>
                    {row.after}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(false)}>
              Close
            </Button>
            <Button onClick={saveDraft}>Save as draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-line px-3 py-2">
      <div className="tabular text-lg font-semibold text-ink">{value}</div>
      <div className="text-xs text-ink-2">{label}</div>
    </div>
  );
}
