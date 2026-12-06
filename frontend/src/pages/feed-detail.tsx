import { Check, Clock, Copy, Download, Search } from "lucide-react";
import { Fragment, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import { useChange } from "@/components/change-dialog";
import { FeedAdsTab } from "@/components/feed-ads";
import { DELIVERY_LABEL, stoppedNote } from "@/components/feed-card";
import { ChannelTab } from "@/components/channel-results";
import { HeldNotice, HeldRunReview, PublishingChecksNote } from "@/components/held-run";
import { OverrideActions } from "@/components/override-actions";
import { FeedLane } from "@/components/feed-lane";
import { IssueCard } from "@/components/issue-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { RulesTab } from "@/components/rules-editor";
import { RunsTable } from "@/components/runs-table";
import { ScheduleDialog } from "@/components/schedule-dialog";
import { Segmented } from "@/components/segmented";
import { EffectiveState, OfferPill } from "@/components/status";
import { VersionsTab } from "@/components/versions";
import { WalmartConnectorTab } from "@/components/walmart-connector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { promotionsFor } from "@/data/promotions";
import { SOURCE_FIELDS } from "@/domain/catalog";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import {
  describeRule,
  issueType,
  isEligibility,
  isOverride,
  specFor,
  traceAttribute,
  type BuiltOffer,
  type OfferStatus,
  type Rule,
  type ValueRule,
} from "@/domain/rules";
import { openRuleset, publishedRuleset, rulesetHistory, ruleSince } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { downloadCsv, fileSlug } from "@/lib/csv";
import { nextRunAt } from "@/domain/schedule";
import { num, timeAgo, timeUntil } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor, feedCounts, latestArtifact, useRuns } from "@/state/builds";
import { useChannelResults } from "@/state/channel";
import { useWalmartMatches } from "@/state/walmart";
import { useHeldRun } from "@/state/runs";
import { ACTOR, useStore } from "@/state/store";

const TABS = ["preview", "rules", "versions", "issues", "channel", "connector", "ads", "runs"] as const;
type Tab = (typeof TABS)[number];

export function FeedDetailPage() {
  const { feedId } = useParams();
  const { settings } = useStore();
  const feed = settings.feeds.find((f) => f.id === feedId);

  if (!feed) {
    return (
      <EmptyState title="This feed doesn't exist">
        <Link to="/feeds" className="text-brand underline-offset-4 hover:underline">
          Back to feeds
        </Link>
      </EmptyState>
    );
  }
  return <FeedDetail feed={feed} />;
}

function FeedDetail({ feed }: { feed: Feed }) {
  const { settings, rules } = useStore();
  const request = useChange();
  const [params, setParams] = useSearchParams();
  const allRuns = useRuns();

  const requested = params.get("tab");
  const isGoogle = feed.destination === "google-merchant";
  const tab: Tab = TABS.includes(requested as Tab) && (requested !== "ads" || isGoogle) && (requested !== "connector" || !isGoogle) ? (requested as Tab) : "preview";
  const setTab = (next: string) => setParams(next === "preview" ? {} : { tab: next }, { replace: true });

  const shop = settings.shops.find((s) => s.id === feed.shopId)!;
  const eff = effectiveFeed(settings, feed.id);
  const published = publishedRuleset(rules, feed.id);
  const open = openRuleset(rules, feed.id);
  const build = buildFor(feed, published.rules);
  const runs = allRuns.filter((r) => r.feedId === feed.id);
  const artifact = latestArtifact(feed, allRuns);
  const versions = rulesetHistory(rules, feed.id).length;
  const channel = useChannelResults(feed);
  const channelProblems = (channel.counts.disapproved ?? 0) + (channel.counts.rejected ?? 0) + (channel.counts.unpublished ?? 0);
  const matchesToReview = useWalmartMatches(feed).filter((m) => !m.decision).length;
  const held = useHeldRun(feed);
  const promotionProblems = promotionsFor(feed.id).filter((p) => p.status === "disapproved").length;
  const [scheduling, setScheduling] = useState(false);
  const [copied, setCopied] = useState(false);
  const lastRunAt = runs[0]?.startedAt ?? artifact.generatedAt;
  const nextRun = eff.status === "on" ? nextRunAt(feed, lastRunAt) : undefined;

  const togglePause = () =>
    request(
      feed.paused
        ? {
            action: { type: "feed/setPaused", feedId: feed.id, paused: false },
            title: `Resume ${feed.name}?`,
            confirmLabel: "Resume feed",
            done: `${feed.name} resumed`,
          }
        : {
            action: { type: "feed/setPaused", feedId: feed.id, paused: true },
            title: `Pause ${feed.name}?`,
            confirmLabel: "Pause feed",
            done: `${feed.name} paused`,
          },
    );

  const copyUrl = async () => {
    if (!feed.hostedUrl) return;
    try {
      await navigator.clipboard.writeText(feed.hostedUrl);
      toast.success("Feed URL copied");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy the URL. Select it and copy it by hand.");
    }
  };

  return (
    <>
      <PageHeader
        title={feed.name}
        description={
          <>
            {shop.name} to {plugin(feed.destination).name}. {DELIVERY_LABEL[feed.delivery]}, {feed.schedule.toLowerCase()}.
          </>
        }
        actions={
          <>
            {feed.hostedUrl && (
              <Button variant="outline" onClick={copyUrl}>
                {copied ? <Check className="pop text-live" /> : <Copy />}
                {copied ? "Copied" : "Copy feed URL"}
              </Button>
            )}
            <Button variant="outline" onClick={() => setScheduling(true)}>
              <Clock />
              Change schedule
            </Button>
            <Button variant="outline" onClick={togglePause}>
              {feed.paused ? "Resume feed" : "Pause feed"}
            </Button>
          </>
        }
      >
        <div className="mt-3 flex items-start gap-3">
          <EffectiveState effective={eff} kind="feed" className="shrink-0" />
          <span className="min-w-0 pt-px text-ink-2">
            Feed version {artifact.version} generated {timeAgo(artifact.generatedAt)}, on rules version {published.version}.
            {feed.lastFetchedAt && <> Google last requested the file {timeAgo(feed.lastFetchedAt)}.</>}
            {nextRun && (
              <>
                {" "}
                The next {feed.delivery === "api" ? "full check" : "scheduled run"} is due {timeUntil(nextRun)}.
              </>
            )}
          </span>
        </div>
        {feed.hostedUrl && <code className="mt-2 block font-mono text-xs break-all text-ink-2">{feed.hostedUrl}</code>}
        {held && tab !== "runs" && <HeldNotice held={held} className="mt-4" />}
      </PageHeader>
      <ScheduleDialog feed={feed} lastRunAt={lastRunAt} open={scheduling} onOpenChange={setScheduling} />

      <Panel className="p-5">
        <FeedLane counts={feedCounts(feed, build)} channel={channel} effective={eff} />
        {eff.status !== "on" && (
          <p className="mt-4 rounded-md bg-paused-soft px-3 py-2 text-ink-2">
            <span className="font-medium text-ink">{eff.reason}.</span> {stoppedNote(feed)}
          </p>
        )}
      </Panel>

      <Tabs value={tab} onValueChange={setTab} className="mt-8">
        <div className="overflow-x-auto border-b border-line">
          <TabsList variant="line" className="gap-5 p-0 group-data-[orientation=horizontal]/tabs:h-11">
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="rules">
              Rules
              {open && (
                <span
                  className={cn(
                    "rounded px-1.5 text-[0.7rem] font-medium",
                    open.status === "pending" ? "bg-warn-soft text-warn" : "bg-info-soft text-info",
                  )}
                >
                  {open.status === "pending" ? "Waiting" : "Draft"}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="versions">Versions ({versions})</TabsTrigger>
            <TabsTrigger value="issues">Issues ({build.issues.length})</TabsTrigger>
            <TabsTrigger value="channel">
              {channel.channel === "google" ? "Google results" : "Walmart results"}
              {channelProblems > 0 && (
                <span className="tabular rounded bg-error-soft px-1.5 text-[0.7rem] font-medium text-error">
                  {channelProblems}
                  <span className="sr-only"> {channel.channel === "google" ? "disapproved" : "rejected or unpublished"}</span>
                </span>
              )}
            </TabsTrigger>
            {feed.destination === "walmart-us" && (
              <TabsTrigger value="connector">
                Walmart connector
                {matchesToReview > 0 && (
                  <span className="tabular rounded bg-warn-soft px-1.5 text-[0.7rem] font-medium text-warn">
                    {matchesToReview}
                    <span className="sr-only"> {matchesToReview === 1 ? "match" : "matches"} to review</span>
                  </span>
                )}
              </TabsTrigger>
            )}
            {isGoogle && (
              <TabsTrigger value="ads">
                Ads
                {promotionProblems > 0 && (
                  <span className="tabular rounded bg-error-soft px-1.5 text-[0.7rem] font-medium text-error">
                    {promotionProblems}
                    <span className="sr-only"> disapproved {promotionProblems === 1 ? "promotion" : "promotions"}</span>
                  </span>
                )}
              </TabsTrigger>
            )}
            <TabsTrigger value="runs">
              Runs ({runs.length})
              {held && <span className="rounded bg-warn-soft px-1.5 text-[0.7rem] font-medium text-warn">Held</span>}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="preview" className="mt-4">
          <FeedPreview feed={feed} />
        </TabsContent>
        <TabsContent value="rules" className="mt-4">
          <RulesTab feed={feed} />
        </TabsContent>
        <TabsContent value="versions" className="mt-4">
          <VersionsTab feed={feed} />
        </TabsContent>
        <TabsContent value="issues" className="mt-4 space-y-4">
          {build.issues.length === 0 ? (
            <EmptyState title="No issues in this feed" />
          ) : (
            build.issues.map((group) => (
              <IssueCard key={group.code} group={group} feed={feed} build={build} showFeed={false} />
            ))
          )}
        </TabsContent>
        <TabsContent value="channel" className="mt-4">
          <ChannelTab feed={feed} />
        </TabsContent>
        {feed.destination === "walmart-us" && (
          <TabsContent value="connector" className="mt-4">
            <WalmartConnectorTab feed={feed} />
          </TabsContent>
        )}
        {isGoogle && (
          <TabsContent value="ads" className="mt-4">
            <FeedAdsTab feed={feed} />
          </TabsContent>
        )}
        <TabsContent value="runs" className="mt-4 space-y-4">
          {held ? <HeldRunReview held={held} /> : <PublishingChecksNote />}
          {runs.length === 0 ? (
            <EmptyState title="No runs yet" />
          ) : (
            <RunsTable runs={runs} feeds={settings.feeds} showFeed={false} />
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}

/* ---------- Preview: what's in the shop next to what the feed sends ---------- */

type Filter = "all" | OfferStatus;
const PAGE = 40;

function FeedPreview({ feed }: { feed: Feed }) {
  const { rules } = useStore();
  const published = publishedRuleset(rules, feed.id);
  const open = openRuleset(rules, feed.id);
  const [which, setWhich] = useState<"published" | "draft">("published");
  const ruleset = which === "draft" && open ? open : published;
  const build = buildFor(feed, ruleset.rules);

  // A link can open one offer: ?offer=<key> searches for its SKU and selects it.
  const [params] = useSearchParams();
  const linked = params.get("offer") ?? undefined;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState(() => (linked && build.byKey.get(linked)?.sku) ?? "");
  const [limit, setLimit] = useState(PAGE);
  const [selectedKey, setSelectedKey] = useState<string | undefined>(linked);

  const q = query.trim().toLowerCase();
  const matches = build.offers.filter(
    (o) => (filter === "all" || o.status === filter) && (!q || o.name.toLowerCase().includes(q) || o.sku.toLowerCase().includes(q)),
  );
  const shown = matches.slice(0, limit);
  const selected = matches.find((o) => o.key === selectedKey) ?? shown[0];
  const count = (s: OfferStatus) => build.offers.filter((o) => o.status === s).length;
  const resetPaging = () => setLimit(PAGE);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented
            label="Show offers"
            value={filter}
            onChange={(f) => {
              setFilter(f);
              resetPaging();
            }}
            options={[
              { value: "all", label: `All (${num(build.offers.length)})` },
              { value: "invalid", label: `Invalid (${num(count("invalid"))})` },
              { value: "warning", label: `Warnings (${num(count("warning"))})` },
              { value: "excluded", label: `Excluded (${num(count("excluded"))})` },
            ]}
          />
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3" />
            <Input
              type="search"
              aria-label="Search offers by name or SKU"
              placeholder="Name or SKU"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPaging();
              }}
              className="w-56 bg-surface pl-8"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={matches.length === 0}
            onClick={() => {
              const attributes = specFor(feed.destination).attributes.map((a) => a.name);
              const label = ruleset.status === "published" ? `version ${ruleset.version}` : "draft";
              downloadCsv(`${fileSlug(feed.name, label, filter === "all" ? "" : filter)}.csv`, [
                ["Status", ...attributes, "Issues", "Left out by"],
                ...matches.map((o) => {
                  const rule = o.excludedBy ? ruleset.rules.find((r) => r.id === o.excludedBy) : undefined;
                  return [
                    o.status,
                    ...attributes.map((a) => (o.status === "excluded" ? (a === "id" || a === "sku" ? o.sku : "") : (o.values[a]?.value ?? ""))),
                    o.issues.map((i) => issueType(i.code).title).join("; "),
                    rule && isEligibility(rule) ? rule.label : "",
                  ];
                }),
              ]);
            }}
          >
            <Download aria-hidden />
            Download CSV ({num(matches.length)})
          </Button>
        </div>
        {open ? (
          <Segmented
            label="Rules to preview"
            value={which}
            onChange={setWhich}
            options={[
              { value: "published", label: `Published, version ${published.version}` },
              { value: "draft", label: open.status === "pending" ? "Waiting for approval" : "Draft" },
            ]}
          />
        ) : (
          <span className="text-xs text-ink-2">Built from rules version {published.version} and today's catalog</span>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
        <Panel className="h-fit">
          {shown.length === 0 ? (
            <p className="p-4 text-ink-2">No offers match.</p>
          ) : (
            <>
              <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
                {shown.map((o) => {
                  const active = o.key === selected?.key;
                  return (
                    <li key={o.key}>
                      <button
                        type="button"
                        onClick={() => setSelectedKey(o.key)}
                        aria-current={active}
                        className={cn(
                          "flex w-full items-start justify-between gap-2 px-4 py-2.5 text-left transition-[background-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset",
                          active ? "bg-brand-soft shadow-[inset_3px_0_0_var(--brand)]" : "hover:bg-paper",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">{o.name}</span>
                          <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                        </span>
                        <OfferPill status={o.status} />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-ink-2">
                <span className="tabular">
                  {num(shown.length)} of {num(matches.length)}
                </span>
                {matches.length > shown.length && (
                  <Button variant="ghost" size="sm" className="-mr-2 h-7" onClick={() => setLimit((n) => n + PAGE)}>
                    Show more
                  </Button>
                )}
              </div>
            </>
          )}
        </Panel>

        {selected && <OfferDetail offer={selected} feed={feed} rules={ruleset.rules} />}
      </div>
    </div>
  );
}

function OfferDetail({ offer, feed, rules }: { offer: BuiltOffer; feed: Feed; rules: Rule[] }) {
  const spec = specFor(feed.destination);
  const byId = new Map(rules.map((r) => [r.id, r]));
  const excludedBy = offer.excludedBy ? byId.get(offer.excludedBy) : undefined;
  // One attribute's trace is open at a time; it closes when another offer is picked.
  const [traced, setTraced] = useState<{ offer: string; attribute: string }>();
  const openTrace = traced?.offer === offer.key ? traced.attribute : undefined;

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink">{offer.name}</h3>
          <code className="font-mono text-xs text-ink-2">{offer.sku}</code>
        </div>
        <OfferPill status={offer.status} />
        <div className="basis-full">
          <OverrideActions feed={feed} offer={offer} rules={rules} />
        </div>
      </div>

      {offer.status === "excluded" ? (
        <div className="px-5 py-5 text-ink-2">
          <p className="text-ink">Not in this feed.</p>
          {excludedBy && isOverride(excludedBy) ? (
            <p className="mt-1">
              Left out by an override for this offer{excludedBy.note ? `: ${excludedBy.note}` : "."}
            </p>
          ) : excludedBy && isEligibility(excludedBy) && (
            <p className="mt-1">
              Kept out by the rule <span className="font-medium text-ink">{excludedBy.label}</span>:{" "}
              {describeRule(excludedBy).toLowerCase()}.{" "}
              <Link to={`/feeds/${feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
                See the rules
              </Link>
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed text-left">
            <colgroup>
              <col className="w-[22%]" />
              <col className="w-[26%]" />
              <col className="w-[26%]" />
              <col className="w-[26%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-line text-xs text-ink-2">
                <th className="py-2 pr-3 pl-5 font-medium">Attribute</th>
                <th className="px-3 py-2 font-medium">In your shop</th>
                <th className="px-3 py-2 font-medium">In the feed</th>
                <th className="py-2 pr-5 pl-3 font-medium">Comes from</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {spec.attributes.map((a) => {
                const v = offer.values[a.name];
                const issues = offer.issues.filter((i) => i.attribute === a.name);
                const severity = issues.some((i) => i.severity === "error") ? "error" : issues.length ? "warning" : undefined;
                const rule = v?.ruleId ? (byId.get(v.ruleId) as ValueRule | undefined) : undefined;
                const slot = rules.filter((r) => !isEligibility(r) && r.attribute === a.name);
                const fallback = rule && v?.value && slot[0]?.id !== rule.id;
                const tracing = openTrace === a.name;
                return (
                  <Fragment key={a.name}>
                  <tr
                    className={cn("align-top", severity === "error" && "bg-error-soft/50", severity === "warning" && "bg-warn-soft/50")}
                  >
                    <td className="py-2.5 pr-3 pl-5 [overflow-wrap:anywhere]">
                      <code className="font-mono text-[0.8rem] text-ink">{a.name}</code>
                      {a.required && <span className="block text-[0.7rem] text-ink-3">Required</span>}
                    </td>
                    <td className="px-3 py-2.5 [overflow-wrap:anywhere]">
                      {v?.from ? (
                        <>
                          <span className={cn("block", v.sourceValue ? "text-ink" : "text-ink-3")}>{v.sourceValue || "Empty"}</span>
                          <code className="font-mono text-[0.7rem] text-ink-3">{SOURCE_FIELDS[v.from].path}</code>
                        </>
                      ) : (
                        <span className="text-ink-3">Not from the shop</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 [overflow-wrap:anywhere]">
                      {v?.value ? (
                        <span className="text-ink">{v.value}</span>
                      ) : (
                        <span className={cn("font-medium", severity === "error" ? "text-error" : severity ? "text-warn" : "text-ink-3")}>
                          {a.required || severity === "error" ? "Missing" : "Empty"}
                        </span>
                      )}
                      {issues.map((i) => (
                        <span
                          key={i.code}
                          className={cn("mt-0.5 block text-xs", i.severity === "error" ? "text-error" : "text-warn")}
                        >
                          {issueType(i.code).title}
                        </span>
                      ))}
                    </td>
                    <td className="py-2.5 pr-5 pl-3 text-ink-2 [overflow-wrap:anywhere]">
                      {!slot.length
                        ? "No rule for this attribute"
                        : !v?.value
                          ? "No rule gave a value"
                          : rule && (
                              <>
                                {isOverride(rule) ? (
                                  <>
                                    <span className="font-medium text-ink">Override for this offer</span>
                                    {rule.note && <span className="block text-xs">{rule.note}</span>}
                                  </>
                                ) : (
                                  <>
                                    {fallback && <span className="text-ink">Fallback: </span>}
                                    {describeRule(rule)}
                                  </>
                                )}
                                {rule.origin === "janus" && <span className="block text-xs text-brand">Proposed by Janus</span>}
                              </>
                            )}
                      {slot.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={tracing}
                          onClick={() => setTraced(tracing ? undefined : { offer: offer.key, attribute: a.name })}
                          className="mt-1 block rounded-sm text-xs text-brand underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        >
                          {tracing ? "Hide trace" : "Trace this value"}
                        </button>
                      )}
                    </td>
                  </tr>
                  {tracing && (
                    <tr>
                      <td colSpan={4} className="reveal bg-paper/70 px-5 py-4">
                        <ValueTrace feed={feed} offer={offer} attribute={a.name} rules={rules} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/*
  How one value came to be: every rule for the attribute in the order Feedlane tries them,
  what each read from the shop, which one gave the value, and when that rule was approved.
*/
function ValueTrace({ feed, offer, attribute, rules }: { feed: Feed; offer: BuiltOffer; attribute: string; rules: Rule[] }) {
  const { rules: state } = useStore();
  const steps = traceAttribute(rules, attribute, offer.variant, feed.currency);
  const used = steps.find((s) => s.outcome === "used");

  return (
    <div className="max-w-[76ch]">
      <p className="text-ink-2">
        {steps.length === 1 ? "One rule sets" : `${steps.length} rules can set`} <code className="font-mono text-[0.8rem] text-ink">{attribute}</code>
        {steps.length > 1 && ". Feedlane tries them in this order and uses the first that gives a value"}.
        {!used && " None gave a value for this product."}
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((step, i) => {
          const since = ruleSince(state, feed.id, step.rule.id);
          return (
            <li
              key={step.rule.id}
              className={cn(
                "flex gap-3 rounded-md border px-3 py-2.5",
                step.outcome === "used" ? "border-brand/40 bg-surface" : "border-line bg-surface/60",
              )}
            >
              <span className="tabular w-4 shrink-0 text-right text-ink-3">{i + 1}</span>
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <p className={step.outcome === "used" ? "font-medium text-ink" : "text-ink-2"}>
                  {isOverride(step.rule) ? "Override for this offer" : describeRule(step.rule)}
                </p>
                {step.outcome !== "unreached" && step.reads.length > 0 && (
                  <dl className="mt-1.5 grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs">
                    {step.reads.map((r) => (
                      <Fragment key={r.field}>
                        <dt>
                          <code className="font-mono text-ink-3">{SOURCE_FIELDS[r.field].path}</code>
                        </dt>
                        <dd className={r.value ? "text-ink-2" : "text-ink-3"}>{r.value || "Empty"}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
                <p className="mt-1.5 text-xs">
                  {step.outcome === "used" ? (
                    <>
                      <span className="font-medium text-brand-strong">Used.</span> <span className="text-ink-2">It gave</span>{" "}
                      <span className="text-ink">{step.value}</span>
                    </>
                  ) : step.outcome === "skipped" ? (
                    <>
                      <span className="font-medium text-ink">Skipped.</span> <span className="text-ink-2">{step.reason}.</span>
                    </>
                  ) : (
                    <span className="text-ink-3">Not reached. An earlier rule already gave the value.</span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-ink-2">
                  {step.rule.note && <>{step.rule.note} </>}
                  {since ? (
                    <>
                      In the rules since{" "}
                      <Link to={`/feeds/${feed.id}?tab=versions`} className="text-brand underline-offset-4 hover:underline">
                        version {since.version}
                      </Link>
                      {since.approvedBy && since.approvedAt && (
                        <>
                          , approved by {since.approvedBy === ACTOR ? "you" : since.approvedBy} {timeAgo(since.approvedAt)}
                        </>
                      )}
                      .
                    </>
                  ) : (
                    "In the draft. Not published yet."
                  )}
                  {step.rule.origin === "janus" && " Proposed by Janus."}
                  {step.rule.origin === "template" && " From the channel template."}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
