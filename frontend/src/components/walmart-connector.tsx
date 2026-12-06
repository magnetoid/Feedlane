import { Check, Circle } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ITEM_SPEC, SPEC_CHANGES } from "@/data/walmart";
import { effectiveFeed } from "@/domain/effective";
import { describeRule, isEligibility, specFor } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { compareMatch, pilotChecks, specImpact, type WalmartMatch } from "@/domain/walmart";
import { dateTime, num, plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { usePublishedBuild } from "@/state/builds";
import { useSubmissions } from "@/state/channel";
import { ACTOR, useStore } from "@/state/store";
import { useWalmartMatches } from "@/state/walmart";
import { ConsentDialog } from "./consent-dialog";
import { EmptyState, Panel, Section } from "./page";

/* The Walmart connector for one feed: matches to review, the pilot, required fields and access. */

const PERMISSIONS = ["Create and update items", "Update prices and inventory", "Read item and feed status"];

export function WalmartConnectorTab({ feed }: { feed: Feed }) {
  return (
    <div className="space-y-8">
      <Connection feed={feed} />
      <MatchReview feed={feed} />
      <Pilot feed={feed} />
      <RequiredFields feed={feed} />
    </div>
  );
}

const PILL = "inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap";

/* ---------- Connection ---------- */

const CONNECTION = {
  connected: { label: "Connected", tone: "bg-live-soft text-live" },
  missing: { label: "Not connected", tone: "bg-warn-soft text-warn" },
  expired: { label: "Connection expired", tone: "bg-error-soft text-error" },
} as const;

function Connection({ feed }: { feed: Feed }) {
  const { settings, apply } = useStore();
  const [open, setOpen] = useState(false);
  const shop = settings.shops.find((s) => s.id === feed.shopId)!;
  const status = shop.connections["walmart-us"] ?? "missing";
  const connected = status === "connected";

  return (
    <Panel className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
      <div className="max-w-[70ch]">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-base font-semibold text-ink">Seller account</h2>
          <span className={cn(PILL, CONNECTION[status].tone)}>{CONNECTION[status].label}</span>
        </div>
        <p className="mt-1 text-ink-2">
          {connected
            ? `${shop.name} approved Feedlane in Walmart Seller Center.`
            : "An admin on the seller account approves Feedlane in Seller Center. Nothing is sent to Walmart until then."}
        </p>
      </div>
      <Button variant={connected ? "outline" : "default"} onClick={() => setOpen(true)}>
        {connected ? "View access" : "Connect Walmart"}
      </Button>
      {connected ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>What Feedlane can do on Walmart</DialogTitle>
              <DialogDescription>The seller account for {shop.name} approved these.</DialogDescription>
            </DialogHeader>
            <ul className="space-y-1.5 rounded-md border border-line bg-paper p-4">
              {PERMISSIONS.map((p) => (
                <li key={p} className="flex gap-2 text-ink">
                  <Check className="mt-0.5 size-4 shrink-0 text-live" aria-hidden />
                  {p}
                </li>
              ))}
            </ul>
            <p className="text-ink-2">
              You can remove Feedlane's access in Seller Center at any time. Live items stay up if you do.
            </p>
            <DialogFooter showCloseButton />
          </DialogContent>
        </Dialog>
      ) : (
        <ConsentDialog
          open={open}
          onOpenChange={setOpen}
          title="Approve Feedlane in Walmart Seller Center"
          where="The live product opens Seller Center, where an admin on your seller account approves Feedlane."
          asks={PERMISSIONS}
          note="You can remove Feedlane's access in Seller Center at any time. Live items stay up if you do."
          approveLabel="Approve access"
          onApprove={() => {
            apply({ type: "shop/connect", shopId: shop.id, pluginId: "walmart-us" });
            toast.success("Walmart seller account connected");
          }}
        />
      )}
    </Panel>
  );
}

/* ---------- Match review ---------- */

function MatchReview({ feed }: { feed: Feed }) {
  const matches = useWalmartMatches(feed);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const waiting = matches.filter((m) => !m.decision);

  return (
    <Section
      title="Match review"
      count={waiting.length}
      description="The ISBN matched a Walmart item with a different title. These offers wait until someone checks it's the same book."
      actions={
        waiting.length > 0 && (
          <Button className="shrink-0" onClick={() => setReviewing(waiting[0].key)}>
            Review {plural(waiting.length, "match", "matches")}
          </Button>
        )
      }
    >
      {matches.length === 0 ? (
        <EmptyState title="No matches to review">Every ISBN Walmart recognised has the same title there.</EmptyState>
      ) : (
        <Panel>
          <ul className="divide-y divide-line">
            {matches.map((m) => (
              <li key={m.key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3.5">
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-medium text-ink">{m.variant.fields.title}</p>
                  <p className="text-xs text-ink-2">
                    <code className="font-mono">{m.key}</code> matched "{m.item.title}"
                  </p>
                </div>
                <MatchState match={m} />
                {m.decision?.decision !== "confirmed" && (
                  <Button variant="outline" size="sm" onClick={() => setReviewing(m.key)}>
                    {m.decision ? "Review again" : "Review"}
                    <span className="sr-only"> {m.variant.fields.title}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <MatchDialog feed={feed} matches={matches} current={reviewing} onChange={setReviewing} />
    </Section>
  );
}

function MatchState({ match }: { match: WalmartMatch }) {
  const d = match.decision;
  if (!d) return <span className={cn(PILL, "bg-warn-soft text-warn")}>Needs review</span>;
  const confirmed = d.decision === "confirmed";
  return (
    <span
      className={cn(PILL, confirmed ? "bg-live-soft text-live" : "bg-error-soft text-error")}
      title={`${d.by === ACTOR ? "You" : d.by}, ${dateTime(d.at)}`}
    >
      {confirmed ? "Confirmed" : "Rejected"}
    </span>
  );
}

function MatchDialog({
  feed,
  matches,
  current,
  onChange,
}: {
  feed: Feed;
  matches: WalmartMatch[];
  current: string | null;
  onChange: (key: string | null) => void;
}) {
  const { settings, applyChannel } = useStore();
  const match = matches.find((m) => m.key === current);
  const eff = effectiveFeed(settings, feed.id);
  const blocked = eff.status !== "on";

  const decide = (m: WalmartMatch, decision: "confirmed" | "rejected") => {
    applyChannel({ type: "walmart/decideMatch", feedId: feed.id, key: m.key, decision });
    toast.success(decision === "confirmed" ? "Match confirmed" : "Match rejected", {
      description:
        decision === "confirmed"
          ? `${m.key} is on its way to Walmart.`
          : `${m.key} stays out of the feed. Correct its ISBN in the shop.`,
    });
    onChange(matches.find((x) => x.key !== m.key && !x.decision)?.key ?? null);
  };

  return (
    <Dialog open={!!match} onOpenChange={(open) => !open && onChange(null)}>
      {match && (
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Is this the same book?</DialogTitle>
            <DialogDescription>
              Confirm to sell <code className="font-mono">{match.key}</code> on Walmart's existing item. Reject if it's a
              different book or edition.
            </DialogDescription>
          </DialogHeader>
          <table key={match.key} className="reveal w-full table-fixed border-collapse text-left [overflow-wrap:anywhere]">
            <thead>
              <tr className="border-b border-line text-xs text-ink-2">
                <th scope="col" className="w-16 py-2 font-medium sm:w-24">
                  <span className="sr-only">Field</span>
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Your shop
                </th>
                <th scope="col" className="py-2 font-medium">
                  Walmart item {match.item.itemId}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {compareMatch(match).map((r) => (
                <tr key={r.label} className="align-top">
                  <th scope="row" className="py-2.5 pr-2 font-normal text-ink-2">
                    {r.label}
                  </th>
                  <td className="py-2.5 pr-3 text-ink">{r.ours}</td>
                  <td className="py-2.5 text-ink">
                    {r.theirs}
                    {r.differs && <span className="mt-0.5 block text-xs font-medium text-warn">Different</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {blocked && (
            <p className="rounded-md bg-paused-soft px-3 py-2 text-ink-2">
              {eff.reason}. You can confirm once the feed runs again.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => decide(match, "rejected")} disabled={match.decision?.decision === "rejected"}>
              Reject match
            </Button>
            <Button onClick={() => decide(match, "confirmed")} disabled={blocked}>
              Confirm match
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}

/* ---------- Pilot ---------- */

function Pilot({ feed }: { feed: Feed }) {
  const { submissions, now } = useSubmissions(feed);
  const checks = pilotChecks(submissions, now);
  const passed = checks.filter((c) => c.passedAt).length;
  const done = passed === checks.length;

  return (
    <Section
      title="Pilot checklist"
      description={
        done
          ? "All checks passed. Before turning on automatic stock updates, make sure the shop's stock goes down when a book sells on Walmart."
          : `${passed} of ${checks.length} passed. Feedlane ticks each one off when Walmart accepts it.`
      }
    >
      <Panel>
        <ul className="divide-y divide-line">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-3 px-5 py-3.5">
              {c.passedAt ? (
                <Check className="pop mt-0.5 size-4 shrink-0 text-live" aria-hidden />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-ink-3" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium text-ink">{c.label}</p>
                <p className="text-ink-2">{c.detail}</p>
              </div>
              {c.passedAt ? (
                <span className="shrink-0 text-live" title={dateTime(c.passedAt)}>
                  Passed {timeAgo(c.passedAt)}
                </span>
              ) : c.id === "corrected" ? (
                <Link to={`/feeds/${feed.id}?tab=channel`} className="shrink-0 text-brand underline-offset-4 hover:underline">
                  Walmart results
                </Link>
              ) : (
                <span className="shrink-0 text-ink-2">Not yet</span>
              )}
            </li>
          ))}
        </ul>
      </Panel>
    </Section>
  );
}

/* ---------- Required fields ---------- */

function RequiredFields({ feed }: { feed: Feed }) {
  const { rules } = useStore();
  const build = usePublishedBuild(feed);
  const [comparing, setComparing] = useState(false);
  const published = publishedRuleset(rules, feed.id).rules;
  const eligible = build.offers.filter((o) => o.status !== "excluded");
  const fields = specFor(feed.destination).attributes.filter((a) => a.required);

  return (
    <Section
      title="Required fields"
      description={`What Walmart's ${ITEM_SPEC.productType} item spec needs, and the rule that fills each field. This is a sample copy of the spec.`}
    >
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-info-soft px-5 py-3">
          <p className="text-ink">
            Walmart released a newer spec. <span className="text-ink-2 [overflow-wrap:anywhere]">This feed is checked against {ITEM_SPEC.version}.</span>
          </p>
          <Button variant="outline" size="sm" onClick={() => setComparing(true)}>
            See what changes
          </Button>
        </div>
        <ul className="divide-y divide-line">
          {fields.map((a) => {
            const missing = eligible.filter((o) => !o.values[a.name]?.value).length;
            const own = published.filter((r) => !isEligibility(r) && r.attribute === a.name);
            return (
              <li key={a.name} className="grid gap-x-4 gap-y-1 px-5 py-3 sm:grid-cols-[14rem_minmax(0,1fr)_auto] sm:items-center">
                <code className="font-mono text-xs text-ink">{a.name}</code>
                <span className="text-ink-2">{own.length ? own.map(describeRule).join(", then ") : "No rule fills it"}</span>
                {missing ? (
                  <Link to={`/feeds/${feed.id}?tab=issues`} className="tabular text-error underline-offset-4 hover:underline">
                    Missing on {plural(missing, "offer")}
                  </Link>
                ) : (
                  <span className="tabular text-live">Filled on all {num(eligible.length)}</span>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <SpecDialog feed={feed} open={comparing} onOpenChange={setComparing} />
    </Section>
  );
}

function SpecDialog({ feed, open, onOpenChange }: { feed: Feed; open: boolean; onOpenChange: (open: boolean) => void }) {
  const build = usePublishedBuild(feed);
  const changes = useMemo(() => SPEC_CHANGES.map((c) => ({ ...c, stopped: specImpact(build, c) })), [build]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>What the newer spec changes</DialogTitle>
          <DialogDescription className="[overflow-wrap:anywhere]">
            {ITEM_SPEC.newer}, compared with the offers this feed sends now. The changes are made up for the sample.
          </DialogDescription>
        </DialogHeader>
        <ul className="space-y-4">
          {changes.map((c) => (
            <li key={c.attribute}>
              <p className="text-ink">
                <code className="font-mono text-xs">{c.attribute}</code> {c.change.charAt(0).toLowerCase() + c.change.slice(1)}.
              </p>
              {c.stopped.length === 0 ? (
                <p className="text-live">No offers would stop.</p>
              ) : (
                <>
                  <p className="font-medium text-error">{plural(c.stopped.length, "offer")} would stop being accepted:</p>
                  <ul className="mt-2 divide-y divide-line rounded-md border border-line">
                    {c.stopped.map((o) => (
                      <li key={o.key} className="flex items-baseline justify-between gap-3 px-3 py-2">
                        <span className="min-w-0 truncate text-ink">{o.name}</span>
                        <span className="shrink-0 text-xs text-ink-2">{o.why}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </li>
          ))}
        </ul>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
