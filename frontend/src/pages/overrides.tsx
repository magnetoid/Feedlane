import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { EmptyState, PageHeader, Panel, Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { catalogFor } from "@/data/catalog";
import { displayName } from "@/domain/catalog";
import { attributeValue, NOT_BULK_EDITABLE, overrideSku, type Rule } from "@/domain/rules";
import { openRuleset, publishedRuleset, type Ruleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { num, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor } from "@/state/builds";
import { useScoped, useStore } from "@/state/store";

/*
  Overrides and bulk edit. An override changes one offer, on top of the rules: one value, or
  leaving it out. A bulk edit fills an attribute for every offer the rules leave empty. Both
  are rules, so they go into the feed's draft and are published only once approved.
*/

type OverrideState = "live" | "added" | "removed";

const STATE: Record<OverrideState, { label: (pending: boolean) => string; tone: string }> = {
  live: { label: () => "Live", tone: "bg-live-soft text-live" },
  added: { label: (p) => (p ? "Added, waiting for approval" : "Added in the draft"), tone: "bg-info-soft text-info" },
  removed: { label: (p) => (p ? "Removal waiting for approval" : "Removed in the draft"), tone: "bg-warn-soft text-warn" },
};

interface OverrideRow {
  rule: Rule;
  feed: Feed;
  state: OverrideState;
  /** The rules the override is part of: the published ones, or the draft's for one added there. */
  rules: Rule[];
  open?: Ruleset;
}

function overridesOf(feed: Feed, published: Ruleset, open?: Ruleset): OverrideRow[] {
  const inPublished = published.rules.filter((r) => overrideSku(r));
  if (!open) return inPublished.map((rule) => ({ rule, feed, state: "live", rules: published.rules }));
  const openIds = new Set(open.rules.map((r) => r.id));
  const publishedIds = new Set(inPublished.map((r) => r.id));
  return [
    ...inPublished.map((rule): OverrideRow => ({ rule, feed, open, rules: published.rules, state: openIds.has(rule.id) ? "live" : "removed" })),
    ...open.rules
      .filter((r) => overrideSku(r) && !publishedIds.has(r.id))
      .map((rule): OverrideRow => ({ rule, feed, open, rules: open.rules, state: "added" })),
  ];
}

export function OverridesPage() {
  const { rules } = useStore();
  const { feeds } = useScoped();
  const rows = feeds.flatMap((f) => overridesOf(f, publishedRuleset(rules, f.id), openRuleset(rules, f.id)));

  return (
    <>
      <PageHeader
        title="Overrides and bulk edit"
        description="Change what a feed sends without touching the shop. Overrides and bulk edits are rules, so they go into the feed's draft and reach the channel only once approved."
      />

      <div className="space-y-10">
        <Section
          title="Overrides"
          count={rows.length}
          description="One value for one offer, or one offer left out. Add one from an offer in a feed's preview."
        >
          {rows.length === 0 ? (
            <EmptyState title="No overrides">
              Open a feed's preview, pick an offer and choose Override a value or Leave it out.
            </EmptyState>
          ) : (
            <OverridesTable rows={rows} />
          )}
        </Section>

        {feeds.length > 0 && <BulkEdit feeds={feeds} />}
      </div>
    </>
  );
}

function OverridesTable({ rows }: { rows: OverrideRow[] }) {
  const { applyRules } = useStore();
  const navigate = useNavigate();

  return (
    <Panel className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Offer</TableHead>
            <TableHead>Attribute</TableHead>
            <TableHead>From the rules</TableHead>
            <TableHead>Override</TableHead>
            <TableHead>Why</TableHead>
            <TableHead className="pr-5">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ rule, feed, state, open, rules }) => {
            const sku = overrideSku(rule)!;
            const variant = catalogFor(feed.shopId).find((v) => v.fields.sku === sku);
            const pending = open?.status === "pending";
            const attribute = rule.kind === "fixed" ? rule.attribute : undefined;
            const fromRules = attribute && variant ? attributeValue(rules, attribute, variant, feed.currency, new Set([rule.id])) : "";
            const tone = STATE[state];
            return (
              <TableRow key={`${feed.id}-${rule.id}`} className="align-top">
                <TableCell className="py-3 pl-5 whitespace-normal">
                  {variant ? (
                    <Link
                      to={`/feeds/${feed.id}?tab=preview&offer=${encodeURIComponent(variant.key)}`}
                      className="block max-w-[26ch] font-medium text-ink underline-offset-4 hover:underline"
                    >
                      {displayName(variant)}
                    </Link>
                  ) : (
                    <span className="font-medium text-ink">No longer in the shop</span>
                  )}
                  <code className="font-mono text-xs text-ink-2">{sku}</code>
                  <div className="text-xs text-ink-2">{feed.name}</div>
                </TableCell>
                <TableCell className="py-3">
                  {attribute ? <code className="font-mono text-xs">{attribute}</code> : <span className="text-ink-2">Whole offer</span>}
                </TableCell>
                <TableCell className="max-w-[24ch] py-3 whitespace-normal text-ink-2">
                  {attribute ? fromRules || "Empty" : "In the feed"}
                </TableCell>
                <TableCell className="max-w-[24ch] py-3 whitespace-normal text-ink">
                  {rule.kind === "fixed" ? rule.value : "Left out of the feed"}
                </TableCell>
                <TableCell className="max-w-[28ch] py-3 whitespace-normal">
                  <div className={rule.note ? "text-ink" : "text-ink-3"}>{rule.note ?? "No reason given"}</div>
                  <span className={cn("mt-1 inline-block rounded px-1.5 py-0.5 text-xs font-medium", tone.tone)}>{tone.label(pending)}</span>
                </TableCell>
                <TableCell className="py-3 pr-5 text-right">
                  {state !== "removed" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      title={pending ? "A rule change for this feed is waiting for approval" : undefined}
                      onClick={() => {
                        applyRules({ type: "draft/removeRule", feedId: feed.id, ruleId: rule.id });
                        toast.success(state === "added" ? "Override taken out of the draft" : "Removal added to the draft", {
                          description: state === "added" ? undefined : "The override stays live until the draft is approved.",
                          action: { label: "Open draft", onClick: () => navigate(`/feeds/${feed.id}?tab=rules`) },
                        });
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Panel>
  );
}

function BulkEdit({ feeds }: { feeds: Feed[] }) {
  const { rules, applyRules } = useStore();
  const navigate = useNavigate();
  const [feedId, setFeedId] = useState(feeds[0].id);
  const feed = feeds.find((f) => f.id === feedId) ?? feeds[0];
  const open = openRuleset(rules, feed.id);
  const pending = open?.status === "pending";
  // Work from the draft when there is one, so a gap already filled there doesn't show again.
  const ruleset = open && !pending ? open : publishedRuleset(rules, feed.id);
  const build = buildFor(feed, ruleset.rules);

  // Attributes most offers have but some don't: the gaps worth filling in bulk.
  const gaps = useMemo(() => {
    const eligible = build.counts.eligible;
    return [...build.coverage]
      .filter(([attribute, n]) => n < eligible && n >= eligible / 2 && !NOT_BULK_EDITABLE.has(attribute))
      .map(([attribute, n]) => ({ attribute, missing: eligible - n }))
      .sort((a, b) => b.missing - a.missing);
  }, [build]);
  const [attribute, setAttribute] = useState<string>("");
  const chosen = gaps.find((g) => g.attribute === attribute) ?? gaps[0];
  const [value, setValue] = useState("");

  const matched = chosen ? build.offers.filter((o) => o.status !== "excluded" && !o.values[chosen.attribute]?.value) : [];

  const add = () => {
    if (!chosen || !value.trim()) return;
    applyRules({ type: "draft/addRule", feedId: feed.id, rule: { kind: "fixed", attribute: chosen.attribute, value: value.trim() } });
    toast.success(`${plural(matched.length, "offer")} filled in the draft`, {
      description: "Submit the draft for approval from the Rules tab. Nothing changes in the channel until it's approved.",
      action: { label: "Open draft", onClick: () => navigate(`/feeds/${feed.id}?tab=rules`) },
    });
    setValue("");
    setAttribute("");
  };

  return (
    <Section title="Bulk edit" description="Fill a gap for every offer that has it, in one change. Offers that already have a value keep it.">
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="grid gap-4 border-b border-line p-5 md:grid-cols-3">
            <div>
              <label htmlFor="bulk-feed" className="mb-1.5 block font-medium text-ink">
                Feed
              </label>
              <Select
                value={feed.id}
                onValueChange={(v) => {
                  setFeedId(v);
                  setAttribute("");
                }}
              >
                <SelectTrigger id="bulk-feed" className="w-full bg-surface">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {feeds.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-ink-2">
                {ruleset.status === "draft" ? "Working from the draft" : `Working from rules version ${ruleset.version}`}
              </p>
            </div>
            <div>
              <label htmlFor="bulk-attr" className="mb-1.5 block font-medium text-ink">
                Offers where this is empty
              </label>
              <Select value={chosen?.attribute ?? ""} onValueChange={setAttribute} disabled={gaps.length === 0}>
                <SelectTrigger id="bulk-attr" className="w-full bg-surface">
                  <SelectValue placeholder="No gaps in this feed" />
                </SelectTrigger>
                <SelectContent>
                  {gaps.map((g) => (
                    <SelectItem key={g.attribute} value={g.attribute}>
                      {g.attribute} <span className="text-ink-2">({num(g.missing)})</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label htmlFor="bulk-value" className="mb-1.5 block font-medium text-ink">
                Set it to
              </label>
              <Input
                id="bulk-value"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={chosen?.attribute === "brand" ? "Harbour Classics" : "A value for every match"}
                className="bg-surface"
                disabled={!chosen || pending}
              />
            </div>
          </div>

          {chosen ? (
            <>
              <p className="px-5 pt-4 text-ink">
                {plural(matched.length, "offer")} in {feed.name} {matched.length === 1 ? "has" : "have"} no{" "}
                <code className="font-mono text-xs">{chosen.attribute}</code>. The first few:
              </p>
              <ul className="divide-y divide-line px-5 py-2">
                {matched.slice(0, 5).map((o) => (
                  <li key={o.key} className="grid gap-1 py-2 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
                    <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                    <span className="text-ink">{o.name}</span>
                    <span className={value ? "text-ink" : "text-ink-2"}>{value ? `Becomes "${value}"` : "Stays empty"}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="px-5 py-4 text-ink-2">Every offer in this feed has a value for each attribute most offers have.</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
            <p className="max-w-[70ch] text-xs text-ink-2">
              {pending
                ? "A rule change for this feed is waiting for approval. Bulk edits can be added once it's decided."
                : "Adds a rule that sets this value when the other rules give none. It goes into the draft for approval."}
            </p>
            <Button type="submit" disabled={!chosen || !value.trim() || pending}>
              Add to the draft
            </Button>
          </div>
        </form>
      </Panel>
    </Section>
  );
}
