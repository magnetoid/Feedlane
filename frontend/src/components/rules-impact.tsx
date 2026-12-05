import { useState } from "react";
import { Button } from "@/components/ui/button";
import { describeRule, diffBuilds, isEligibility, type BuildDiff, type FeedBuild, type Rule, type RuleChanges } from "@/domain/rules";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { OfferPill } from "./status";

/*
  What a change to the rules does to the feed, computed by building the feed with both
  rule sets over the same catalog. The approver sees the same numbers the editor did.
*/

/** Whether a count going up is good news, bad news or neither. */
const DIRECTION: Record<string, 1 | -1 | 0> = { eligible: 0, valid: 1, invalid: -1, warnings: -1 };

function Delta({ before, after, direction }: { before: number; after: number; direction: 1 | -1 | 0 }) {
  const d = after - before;
  if (d === 0) return <span className="text-ink-3">no change</span>;
  const good = direction === 0 ? undefined : Math.sign(d) === direction;
  return (
    <span className={cn("tabular font-medium", good === true && "text-live", good === false && "text-error", good === undefined && "text-ink")}>
      {d > 0 ? "+" : "−"}
      {num(Math.abs(d))}
    </span>
  );
}

export function CountChanges({ diff, className }: { diff: BuildDiff; className?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line", className)}>
      {diff.counts.map((c) => (
        <div key={c.key} className="bg-surface px-3 py-2.5">
          <dt className="text-xs text-ink-2">{c.label}</dt>
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
            <span className="tabular text-base font-semibold text-ink">{num(c.after)}</span>
            <span className="text-xs">
              <Delta before={c.before} after={c.after} direction={DIRECTION[c.key]} />
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One line on the outcome, for lists where there's no room for the full panel. */
export function impactSummary(diff: BuildDiff): string {
  const parts = diff.counts
    .filter((c) => c.before !== c.after && c.key !== "warnings")
    .map((c) => `${c.label.toLowerCase()} ${num(c.before)} to ${num(c.after)}`);
  if (!parts.length) return diff.changed.length ? `${num(diff.changed.length)} offers change, counts stay the same` : "No offers change";
  const s = parts.join(", ");
  return s[0].toUpperCase() + s.slice(1);
}

export function ImpactPanel({
  base,
  next,
  baseVersion,
  className,
}: {
  base: FeedBuild;
  next: FeedBuild;
  baseVersion: number;
  className?: string;
}) {
  const diff = diffBuilds(base, next);
  const [shown, setShown] = useState(6);
  const nothing = diff.changed.length === 0 && diff.counts.every((c) => c.before === c.after);

  return (
    <section aria-labelledby="impact-title" className={cn("rounded-lg border border-line bg-surface", className)}>
      <div className="border-b border-line px-4 py-3">
        <h3 id="impact-title" className="font-semibold text-ink">
          What this changes
        </h3>
        <p className="text-xs text-ink-2">Compared with published version {baseVersion}, on today's catalog</p>
      </div>

      {nothing ? (
        <p className="px-4 py-5 text-ink-2">No offers change yet. Edit a rule and the effect shows up here.</p>
      ) : (
        <div className="space-y-4 p-4">
          <CountChanges diff={diff} />

          {diff.issues.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-medium text-ink-2">Issues</h4>
              <ul className="space-y-1.5">
                {diff.issues.map((i) => (
                  <li key={i.code} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-ink">{i.title}</span>
                    <span className="tabular shrink-0 text-xs whitespace-nowrap">
                      <span className="text-ink-2">
                        {num(i.before)} to {num(i.after)}
                      </span>{" "}
                      <Delta before={i.before} after={i.after} direction={-1} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {diff.changed.length > 0 && (
            <div>
              <h4 className="mb-1.5 text-xs font-medium text-ink-2">
                {num(diff.changed.length)} {diff.changed.length === 1 ? "offer changes" : "offers change"}
              </h4>
              <ul className="divide-y divide-line rounded-md border border-line">
                {diff.changed.slice(0, shown).map((c) => (
                  <li key={c.key} className="px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block text-ink">{c.name}</span>
                        <code className="font-mono text-[0.7rem] text-ink-2">{c.sku}</code>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        {c.before !== c.after ? (
                          <>
                            <OfferPill status={c.before} />
                            <span aria-label="becomes" className="text-ink-3">
                              to
                            </span>
                            <OfferPill status={c.after} />
                          </>
                        ) : (
                          <OfferPill status={c.after} />
                        )}
                      </span>
                    </div>
                    {c.fields.slice(0, 2).map((f) => (
                      <div key={f.attribute} className="mt-1 text-xs [overflow-wrap:anywhere] text-ink-2">
                        <code className="font-mono text-ink">{f.attribute}</code>: {f.before || "empty"}{" "}
                        <span className="text-ink-3">to</span> <span className="text-ink">{f.after || "empty"}</span>
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
              {diff.changed.length > shown && (
                <Button variant="ghost" size="sm" className="mt-1 -ml-2 text-ink-2" onClick={() => setShown((n) => n + 12)}>
                  Show more ({num(diff.changed.length - shown)} left)
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* ---------- Rule changes, in words ---------- */

const where = (r: Rule) => (isEligibility(r) ? "Which products go in" : r.attribute);

export function RuleChangesList({ changes, className }: { changes: RuleChanges; className?: string }) {
  const rows = [
    ...changes.added.map((r) => ({ key: `a-${r.id}`, kind: "Added", tone: "text-live", where: where(r), text: describeRule(r), was: undefined as string | undefined, janus: r.origin === "janus" })),
    ...changes.removed.map((r) => ({ key: `r-${r.id}`, kind: "Removed", tone: "text-error", where: where(r), text: describeRule(r), was: undefined, janus: false })),
    ...changes.changed.map((c) => ({
      key: `c-${c.after.id}`,
      kind: "Changed",
      tone: "text-info",
      where: where(c.after),
      text: describeRule(c.after),
      was: describeRule(c.before),
      janus: false,
    })),
  ];

  if (!rows.length && !changes.moved) return <p className={cn("text-ink-2", className)}>No rule changes.</p>;

  return (
    <ul className={cn("divide-y divide-line rounded-md border border-line", className)}>
      {rows.map((row) => (
        <li key={row.key} className="grid gap-x-3 gap-y-0.5 px-3 py-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
          <span className={cn("text-xs font-medium", row.tone)}>{row.kind}</span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="text-xs text-ink-2">
              {row.where === "Which products go in" ? row.where : <code className="font-mono">{row.where}</code>}
              {row.janus && ", proposed by Janus"}
            </span>
            <span className="block text-ink">{row.text}</span>
            {row.was && <span className="block text-xs text-ink-2">Was: {row.was}</span>}
          </span>
        </li>
      ))}
      {changes.moved && (
        <li className="grid gap-x-3 px-3 py-2 sm:grid-cols-[5rem_minmax(0,1fr)]">
          <span className="text-xs font-medium text-info">Reordered</span>
          <span className="text-ink">The order rules are tried in has changed</span>
        </li>
      )}
    </ul>
  );
}

/** "2 rule changes: 1 added, 1 changed" */
export function ruleChangeSummary(c: RuleChanges): string {
  const parts = [
    c.added.length && `${c.added.length} added`,
    c.removed.length && `${c.removed.length} removed`,
    c.changed.length && `${c.changed.length} changed`,
    c.moved && "reordered",
  ].filter(Boolean) as string[];
  if (!parts.length) return "No rule changes";
  const total = c.added.length + c.removed.length + c.changed.length + (c.moved ? 1 : 0);
  return `${total} rule ${total === 1 ? "change" : "changes"}: ${parts.join(", ")}`;
}
