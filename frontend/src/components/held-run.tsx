import { Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { effectiveFeed } from "@/domain/effective";
import { publishedRuleset } from "@/domain/rulesets";
import { DEFAULT_CHECKS, type CheckResult, type DropReason, type RunAssessment } from "@/domain/runs";
import type { Feed } from "@/domain/types";
import { num, plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor } from "@/state/builds";
import type { HeldRun } from "@/state/runs";
import { useStore } from "@/state/store";
import { Panel } from "./page";
import { RunPill } from "./status";

/*
  A run Feedlane held instead of publishing: which check stopped it, which live offers it
  would take out and why, what waits while it's held, and the two ways out. Publishing is
  the reviewed path for a change that's meant; keeping the live version is for one that
  isn't, while the shop is fixed.
*/

const pct = (share: number) => `${Math.round(share * 100)}%`;
const channelName = (feed: Feed) => (feed.destination === "walmart-us" ? "Walmart" : "Google");

const DROP_LABEL: Record<DropReason, string> = {
  draft: "Set to Draft in the shop",
  deleted: "Deleted from the shop",
  missing: "Missing from the import",
  excluded: "Now excluded by your rules",
  invalid: "Now failing Feedlane's checks",
};

const DROP_NOTE: Record<DropReason, string> = {
  draft: "set to Draft in the shop",
  deleted: "deleted from it",
  missing: "missing from the import",
  excluded: "excluded by rules",
  invalid: "invalid",
};

/** One line about the hold, for feed cards, the feed page and lists. */
export function holdSummary(held: HeldRun): string {
  const a = held.assessment;
  const failed = a.checks.find((c) => !c.passed)?.id;
  if (failed === "import") return "The import didn't finish.";
  if (failed === "prices") return `${plural(a.priceFalls.length, "price")} would fall by half or more.`;
  return `${num(a.droppedCount)} of ${num(a.liveCount)} offers would drop out.`;
}

/** The hold, in a line, with a way to the review. */
export function HeldNotice({ held, className }: { held: HeldRun; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-md bg-warn-soft px-3 py-2", className)}>
      <p className="min-w-0 text-ink-2">
        <span className="font-medium text-ink">Run held {timeAgo(held.run.startedAt)}.</span> {holdSummary(held)} Version{" "}
        {held.live.version} stays live, generated {timeAgo(held.live.generatedAt)}.
      </p>
      <Button asChild size="sm" variant="outline" className="bg-surface">
        <Link to={`/feeds/${held.feed.id}?tab=runs`}>Review held run</Link>
      </Button>
    </div>
  );
}

/** What every run is checked for, for when nothing is held. */
export function PublishingChecksNote() {
  return (
    <p className="max-w-[80ch] text-ink-2">
      Before publishing a run, Feedlane checks that the import finished, that no more than {pct(DEFAULT_CHECKS.maxDropShare)} of
      the live offers would drop out, and that no more than {DEFAULT_CHECKS.maxPriceFalls} prices would fall by half or more. A
      run that fails a check is held, and the live version stays up until someone decides.
    </p>
  );
}

/* ---------- The review ---------- */

export function HeldRunReview({ held, showFeed = false }: { held: HeldRun; showFeed?: boolean }) {
  const { feed, run, assessment: a } = held;

  return (
    <Panel className="border-warn/40 p-5">
      <div className="flex flex-wrap items-center gap-2.5">
        <RunPill status="held" />
        <h3 className="text-[0.95rem] font-semibold text-ink">
          {showFeed ? `${feed.name}: run held ${timeAgo(run.startedAt)}` : `Run held ${timeAgo(run.startedAt)}`}
        </h3>
      </div>
      <p className="mt-2 max-w-[75ch] text-ink-2">
        Feedlane held this run instead of publishing it. {holdSummary(held)} Version {held.live.version} stays live until
        you decide.
        {showFeed && (
          <>
            {" "}
            <Link to={`/feeds/${feed.id}?tab=runs`} className="text-ink underline-offset-4 hover:underline">
              Open the feed
            </Link>
          </>
        )}
      </p>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        <div>
          <h4 className="font-medium text-ink">Checks before publishing</h4>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {a.checks.map((c) => (
              <CheckRow key={c.id} check={c} />
            ))}
          </ul>
        </div>
        <div className="space-y-5">
          {a.dropped.length > 0 && <DropGroups held={held} />}
          <Waiting held={held} />
        </div>
      </div>

      <Decision held={held} />
    </Panel>
  );
}

function checkText(c: CheckResult): { label: string; detail: string } {
  switch (c.id) {
    case "import":
      return {
        label: "Import finished",
        detail: c.passed
          ? `Read all ${num(c.of!)} variants the shop reported.`
          : `Read ${num(c.value)} of ${num(c.of!)} variants. Feedlane doesn't take offers out on an unfinished import.`,
      };
    case "drop":
      return {
        label: "Offers dropping out",
        detail: c.value
          ? `${num(c.value)} of ${num(c.of!)} (${pct(c.value / c.of!)}). Holds above ${pct(DEFAULT_CHECKS.maxDropShare)}.`
          : `None. Holds above ${pct(DEFAULT_CHECKS.maxDropShare)}.`,
      };
    case "prices":
      return {
        label: "Prices falling by half or more",
        detail: `${c.value ? plural(c.value, "offer") : "None"}. Holds above ${c.limit}.`,
      };
  }
}

function CheckRow({ check }: { check: CheckResult }) {
  const { label, detail } = checkText(check);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 px-3 py-2.5">
      <span
        aria-hidden
        className={cn(
          "mt-0.5 flex size-5 items-center justify-center rounded-full",
          check.passed ? "bg-live-soft text-live" : "bg-warn-soft text-warn",
        )}
      >
        {check.passed ? <Check className="size-3.5" /> : <X className="size-3.5" />}
      </span>
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium text-ink">{label}</span>
          <span className={cn("text-xs font-medium", check.passed ? "text-live" : "text-warn")}>
            {check.passed ? "Passed" : "Held the run"}
          </span>
        </div>
        <p className="text-ink-2">{detail}</p>
      </div>
    </li>
  );
}

function DropGroups({ held }: { held: HeldRun }) {
  const { rules } = useStore();
  const live = buildFor(held.feed, publishedRuleset(rules, held.feed.id).rules);
  return (
    <div>
      <h4 className="font-medium text-ink">Why they'd drop out</h4>
      <ul className="mt-2 divide-y divide-line rounded-md border border-line">
        {held.assessment.dropped.map((g) => (
          <DropGroup key={g.reason} reason={g.reason} keys={g.keys} live={live} />
        ))}
      </ul>
    </div>
  );
}

function DropGroup({ reason, keys, live }: { reason: DropReason; keys: string[]; live: ReturnType<typeof buildFor> }) {
  const [open, setOpen] = useState(false);
  const offers = keys.map((k) => live.byKey.get(k)!).filter(Boolean);
  const products = new Set(offers.map((o) => o.variant.fields.slug)).size;
  const shown = offers.slice(0, 8);
  return (
    <li className="px-3 py-2.5">
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium text-ink">{DROP_LABEL[reason]}</span>
          <span className="tabular text-ink-2">
            {plural(keys.length, "offer")} from {plural(products, "product")}
          </span>
        </div>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="-ml-2 h-7 text-ink-2">
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
            {open ? "Hide offers" : "Show offers"}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <ul className="mt-1 space-y-1">
            {shown.map((o) => (
              <li key={o.key} className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-ink">{o.name}</span>
                <code className="shrink-0 font-mono text-xs text-ink-2">{o.sku}</code>
              </li>
            ))}
          </ul>
          {offers.length > shown.length && <p className="mt-1 text-xs text-ink-2">And {num(offers.length - shown.length)} more.</p>}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function waitingText(a: RunAssessment, feed: Feed): string {
  const parts = [
    a.waiting.prices.length && plural(a.waiting.prices.length, "price"),
    a.waiting.stock.length && plural(a.waiting.stock.length, "stock level"),
  ].filter(Boolean);
  const changes = parts.length ? `the shop changed ${parts.join(" and ")}` : "nothing else changed in the shop";
  const keeps = parts.length
    ? ` ${channelName(feed)} keeps the old values until a new version goes out, so it can show prices you no longer charge or books you can't ship.`
    : "";
  return `Since then ${changes}.${keeps}`;
}

function Waiting({ held }: { held: HeldRun }) {
  return (
    <div>
      <h4 className="font-medium text-ink">While it's held</h4>
      <p className="mt-1 text-ink-2">
        Version {held.live.version} was generated {timeAgo(held.live.generatedAt)}. {waitingText(held.assessment, held.feed)}
      </p>
    </div>
  );
}

/* ---------- Publish or keep ---------- */

function Decision({ held }: { held: HeldRun }) {
  const { settings, applyRuns } = useStore();
  const [confirming, setConfirming] = useState(false);
  const { feed, run, assessment: a } = held;
  const eff = effectiveFeed(settings, feed.id);
  const blocked = eff.status !== "on";
  const channel = channelName(feed);

  const publish = () => {
    const why = a.dropped.map((g) => `${num(g.keys.length)} ${DROP_NOTE[g.reason]}`).join(", ");
    applyRuns({
      type: "held/publish",
      run,
      version: held.nextVersion,
      note: a.droppedCount
        ? `Published after review. ${num(a.droppedCount)} offers left the feed: ${why}.`
        : "Published after review.",
    });
    setConfirming(false);
    toast.success(`Version ${held.nextVersion} published`, {
      description:
        feed.delivery === "hosted-xml"
          ? `${plural(a.nextCount, "offer")}. Google picks it up at its next request for the file.`
          : `${plural(a.nextCount, "offer")}. The changes go to Walmart in the next submission.`,
    });
  };

  const keep = () => {
    applyRuns({ type: "held/keep", run });
    toast.success(`Version ${held.live.version} stays live`, {
      description: "Fix the products in the shop. Feedlane checks the next run the same way.",
    });
  };

  return (
    <div className="mt-6 border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => setConfirming(true)}
          disabled={blocked}
          title={blocked ? `${eff.reason}. Nothing is published until it runs again.` : undefined}
        >
          Publish version {held.nextVersion}
        </Button>
        <Button variant="outline" onClick={keep}>
          Keep version {held.live.version} live
        </Button>
      </div>
      <p className="mt-2 max-w-[80ch] text-xs text-ink-2">
        If the change in the shop was meant, publish version {held.nextVersion}. If it wasn't, fix it in the shop and keep
        version {held.live.version} live: the next run is checked the same way.
        {blocked && <> {eff.reason}, so nothing can be published until it runs again.</>}
      </p>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {a.droppedCount
                ? `Publish version ${held.nextVersion} without ${plural(a.droppedCount, "offer")}?`
                : `Publish version ${held.nextVersion}?`}
            </DialogTitle>
            <DialogDescription>
              {feed.delivery === "hosted-xml"
                ? `${channel} takes them out at its next request for the feed file.`
                : "Feedlane stops updating them on Walmart. Retiring the offers there is a separate step."}{" "}
              If the products come back in the shop, a later run adds them again.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 rounded-md border border-line px-3 py-2.5">
            <dt className="text-ink-2">Offers live now</dt>
            <dd className="tabular text-right text-ink">{num(a.liveCount)}</dd>
            <dt className="text-ink-2">Offers in version {held.nextVersion}</dt>
            <dd className="tabular text-right text-ink">{num(a.nextCount)}</dd>
            {a.dropped.map((g) => (
              <FragmentRow key={g.reason} label={DROP_LABEL[g.reason]} value={`${num(g.keys.length)} out`} />
            ))}
            {a.waiting.prices.length + a.waiting.stock.length > 0 && (
              <FragmentRow
                label="Price and stock changes that go out with it"
                value={num(a.waiting.prices.length + a.waiting.stock.length)}
              />
            )}
          </dl>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button onClick={publish}>Publish version {held.nextVersion}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FragmentRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-ink-2">{label}</dt>
      <dd className="tabular text-right text-ink">{value}</dd>
    </>
  );
}
