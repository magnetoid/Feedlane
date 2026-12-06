import { SettingsLink } from "@/components/settings-dialog";
import { ChevronDown, Download, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ISSUE_FIRST_SEEN, JANUS_PROPOSALS, type JanusProposal } from "@/data/rulesets";
import { effectivePlugin } from "@/domain/effective";
import {
  describeRule,
  diffBuilds,
  insertRule,
  sameRule,
  type BuiltOffer,
  type FeedBuild,
  type IssueCode,
  type IssueGroup,
  type Rule,
} from "@/domain/rules";
import { openRuleset, publishedRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { downloadCsv, fileSlug } from "@/lib/csv";
import { num, plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor } from "@/state/builds";
import { useStore } from "@/state/store";
import { Panel } from "./page";
import { SeverityPill } from "./status";

/** What to show for an affected offer, so the cause is visible without opening it. */
export function exampleValue(code: IssueCode, attribute: string, o: BuiltOffer): string {
  const v = o.variant;
  switch (code) {
    case "image_small":
      return `${v.imageSize[0]} × ${v.imageSize[1]} px`;
    case "sale_no_dates":
      return `${o.values.sale_price?.value}, no sale dates`;
    case "description_short":
      return `${(o.values[attribute]?.value ?? "").length} characters`;
    case "match_title":
      return `Walmart item: ${v.walmartMatchTitle}`;
    case "condition_unset":
      return "Empty in the shop, so the feed sends “new”";
    case "brand_empty":
      return v.fields.publisher ? `Empty; publisher is ${v.fields.publisher}` : "Empty";
    case "gtin_missing":
      return v.fields.isbn ? `Empty; book metadata has ISBN ${v.fields.isbn}` : "Empty; no ISBN in book metadata";
    case "pages_missing":
      return v.fields.legacyPages ? `Empty; older pages field has ${v.fields.legacyPages}` : "Empty in both page fields";
    default:
      return o.values[attribute]?.value || "Empty";
  }
}

/** Why an offer still has the issue once the suggested rule is in. */
function stillFlaggedReason(code: IssueCode, attribute: string, o: BuiltOffer): string {
  const v = o.variant.fields;
  if (code === "gtin_missing" && v.isbn) return `Still empty: ISBN ${v.isbn} fails the check-digit test`;
  if (code === "gtin_missing") return "Still empty: no ISBN in book metadata";
  if (code === "pages_missing") return "Still empty: no page count in either field";
  return `Still flagged: ${exampleValue(code, attribute, o)}`;
}

export function IssueCard({
  group,
  feed,
  build,
  showFeed = true,
}: {
  group: IssueGroup;
  feed: Feed;
  build: FeedBuild;
  showFeed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const firstSeen = ISSUE_FIRST_SEEN[`${feed.id}:${group.code}`];
  const examples = group.offerKeys.slice(0, 5).map((k) => build.byKey.get(k)!);
  const proposal = JANUS_PROPOSALS.find((p) => p.feedId === feed.id && p.code === group.code);
  const anchor = `${feed.id}-${group.code}`.replace(/[^a-z0-9-]/gi, "-");

  return (
    <Panel>
      <div id={anchor} className="scroll-mt-20 p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 gap-y-3">
          <div className="max-w-[70ch] min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <SeverityPill severity={group.severity} />
              <h3 className="text-[0.95rem] font-semibold text-ink">{group.title}</h3>
            </div>
            <p className="mt-2 text-ink-2">{group.detail}</p>
          </div>
          <div className="text-right">
            <div className="tabular text-lg font-semibold text-ink">{plural(group.offerKeys.length, "offer")}</div>
            {firstSeen && <div className="text-xs text-ink-2">first seen {timeAgo(firstSeen)}</div>}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
          {showFeed && (
            <Link to={`/feeds/${feed.id}`} className="text-ink underline-offset-4 hover:underline">
              {feed.name}
            </Link>
          )}
          <span>
            Field <code className="font-mono text-ink">{group.attribute}</code>
          </span>
          {group.code === "match_title" && (
            <Link to={`/feeds/${feed.id}?tab=connector`} className="text-brand underline-offset-4 hover:underline">
              Review these matches
            </Link>
          )}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-brand underline-offset-4 hover:underline"
            onClick={() =>
              downloadCsv(`${fileSlug(feed.name, group.title)}.csv`, [
                ["SKU", "Product", "Field", "In the feed", "Status", "Product page"],
                ...group.offerKeys.map((k) => {
                  const o = build.byKey.get(k)!;
                  return [o.sku, o.name, group.attribute, exampleValue(group.code, group.attribute, o), o.status, o.variant.fields.permalink];
                }),
              ])
            }
          >
            <Download className="size-3.5" aria-hidden />
            Download all {num(group.offerKeys.length)} as CSV
          </button>
        </div>

        <Collapsible open={open} onOpenChange={setOpen} className="mt-3">
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="-ml-2 text-ink-2">
              <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
              {open
                ? "Hide affected offers"
                : `Show affected offers (${examples.length} of ${num(group.offerKeys.length)})`}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 divide-y divide-line rounded-md border border-line">
              {examples.map((o) => (
                <li key={o.key} className="grid gap-1 px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                  <span className="text-ink">{o.name}</span>
                  <span className="text-ink-2">{exampleValue(group.code, group.attribute, o)}</span>
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </div>

      {proposal && <JanusBlock proposal={proposal} group={group} feed={feed} build={build} />}
    </Panel>
  );
}

function JanusBlock({ proposal, group, feed, build }: { proposal: JanusProposal; group: IssueGroup; feed: Feed; build: FeedBuild }) {
  const { settings } = useStore();
  const janus = effectivePlugin(settings, feed.shopId, "janus");

  if (janus.status !== "on") {
    return (
      <div className="border-t border-line px-5 py-3 text-xs text-ink-2">
        Janus isn't running for this shop ({janus.reason.toLowerCase()}), so its suggested fix is hidden. You can edit the
        feed's{" "}
        <Link to={`/feeds/${feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
          rules
        </Link>{" "}
        yourself, or turn Janus on in{" "}
        <SettingsLink target={feed.shopId} className="text-brand underline-offset-4 hover:underline">
          Settings
        </SettingsLink>
        .
      </div>
    );
  }
  return <JanusSuggestion proposal={proposal} group={group} feed={feed} build={build} />;
}

function JanusSuggestion({ proposal, group, feed, build }: { proposal: JanusProposal; group: IssueGroup; feed: Feed; build: FeedBuild }) {
  const { rules, applyRules } = useStore();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(false);
  const published = publishedRuleset(rules, feed.id);
  const open = openRuleset(rules, feed.id);

  const simulated = useMemo(
    () => buildFor(feed, insertRule(published.rules, { ...proposal.rule, id: "janus-preview" } as Rule)),
    [feed, published.rules, proposal.rule],
  );
  const diff = useMemo(() => diffBuilds(build, simulated), [build, simulated]);

  const total = group.offerKeys.length;
  const stillFlagged = group.offerKeys.filter((k) => simulated.byKey.get(k)?.issues.some((i) => i.code === group.code));
  const fixed = total - stillFlagged.length;
  if (fixed === 0) return null;

  const inDraft = open?.rules.some((r) => sameRule(r, proposal.rule));
  const otherChanges = diff.changed.filter((c) => !group.offerKeys.includes(c.key)).length;

  const addToDraft = () => {
    applyRules({ type: "draft/addRule", feedId: feed.id, rule: proposal.rule });
    setPreview(false);
    toast.success("Added to the draft rules", {
      description: "Review the draft and submit it for approval. Nothing is published until it's approved.",
      action: { label: "Open draft", onClick: () => navigate(`/feeds/${feed.id}?tab=rules`) },
    });
  };

  return (
    <div className="rounded-b-lg border-t border-brand/20 bg-brand-soft/60 px-5 py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-[72ch] gap-2.5">
          <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-brand" />
          <div>
            <p className="font-medium text-ink">Janus suggests a rule</p>
            <p className="mt-0.5 text-ink-2">
              {proposal.reason} It fixes {num(fixed)} of {num(total)} offers
              {stillFlagged.length ? `; ${num(stillFlagged.length)} still need attention.` : "."}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {inDraft ? (
            <Link to={`/feeds/${feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
              In the draft rules
            </Link>
          ) : (
            <Button size="sm" onClick={() => setPreview(true)}>
              Preview change
            </Button>
          )}
        </div>
      </div>

      <Dialog open={preview} onOpenChange={setPreview}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preview the proposed rule</DialogTitle>
            <DialogDescription>
              Simulated against the current catalog. Adding it changes a draft only; someone with publishing permission
              approves the draft before anything is published.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-line bg-paper px-3 py-2.5">
            <div className="text-xs text-ink-2">
              New rule for <code className="font-mono text-ink">{group.attribute}</code>, tried after the existing ones
            </div>
            <div className="text-ink">{describeRule(proposal.rule)}</div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <Stat label="Offers fixed" value={fixed} />
            <Stat label="Still need attention" value={stillFlagged.length} />
            <Stat label="Other offers changed" value={otherChanges} />
          </div>

          <OfferChanges
            rows={diff.changed
              .filter((c) => group.offerKeys.includes(c.key))
              .slice(0, 4)
              .map((c) => {
                const f = c.fields.find((x) => x.attribute === group.attribute);
                return { key: c.key, name: c.name, sku: c.sku, before: f?.before || "Empty", after: f?.after || "Empty", ok: true };
              })
              .concat(
                stillFlagged.slice(0, 2).map((k) => {
                  const o = build.byKey.get(k)!;
                  return { key: k, name: o.name, sku: o.sku, before: "Empty", after: stillFlaggedReason(group.code, group.attribute, o), ok: false };
                }),
              )}
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setPreview(false)}>
              Close
            </Button>
            <Button onClick={addToDraft} disabled={open?.status === "pending"}>
              Add to draft rules
            </Button>
          </DialogFooter>
          {open?.status === "pending" && (
            <p className="text-right text-xs text-ink-2">
              A rules change for this feed is waiting for approval. Add this once it has been reviewed.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OfferChanges({
  rows,
}: {
  rows: { key: string; name: string; sku: string; before: string; after: string; ok: boolean }[];
}) {
  return (
    <div className="overflow-hidden rounded-md border border-line">
      <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line bg-paper px-3 py-2 text-xs font-medium text-ink-2">
        <span>Offer</span>
        <span>Now</span>
        <span>With the change</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((row) => (
          <li key={row.key} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-3 py-2 [overflow-wrap:anywhere]">
            <span>
              <span className="block text-ink">{row.name}</span>
              <code className="font-mono text-xs text-ink-2">{row.sku}</code>
            </span>
            <span className="text-ink-2">{row.before}</span>
            <span className={row.ok ? "font-medium text-live" : "text-warn"}>{row.after}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-line px-3 py-2">
      <div className="tabular text-lg font-semibold text-ink">{num(value)}</div>
      <div className="text-xs text-ink-2">{label}</div>
    </div>
  );
}
