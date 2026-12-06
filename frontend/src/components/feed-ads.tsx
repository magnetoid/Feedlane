import { SettingsLink } from "@/components/settings-dialog";
import { useMemo } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { sampleCampaigns } from "@/data/ads";
import { promotionsFor } from "@/data/promotions";
import { AD_LABELS, AD_RESULT_LABEL, AD_RESULT_LIMITS, adReach, periods, roas, totals, type AdResult } from "@/domain/ads";
import { effectivePlugin } from "@/domain/effective";
import { describeRule, insertRule, isEligibility, type Rule, type ValueRule } from "@/domain/rules";
import { openRuleset, publishedRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { dollars, num, plural, shortDate, times } from "@/lib/format";
import { buildFor } from "@/state/builds";
import { useStore } from "@/state/store";
import { Panel, Section } from "./page";
import { PromotionPill } from "./status";
import { Button } from "./ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table";

/*
  A Google feed set up for ads: which offers can show in Shopping ads and which stay in free
  listings only, the custom labels campaigns split bids by, and the feed's Merchant Center
  promotions. Labels and exclusions are ordinary feed rules, edited on the Rules tab.
*/

const isoDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function FeedAdsTab({ feed }: { feed: Feed }) {
  const { settings, rules } = useStore();
  const ruleset = publishedRuleset(rules, feed.id).rules;
  const build = buildFor(feed, ruleset);
  const reach = adReach(build);
  const promotions = promotionsFor(feed.id);
  const rulesFor = (attribute: string) =>
    ruleset.filter((r): r is ValueRule => !isEligibility(r) && r.attribute === attribute);
  const exclusion = rulesFor("excluded_destination");

  const adsOn = effectivePlugin(settings, feed.shopId, "google-ads").status === "on";
  const campaigns = sampleCampaigns().filter((c) => c.feedId === feed.id);
  const spent = totals(campaigns.flatMap((c) => periods(c, 30).current));

  return (
    <div className="space-y-8">
      <Section
        title="Where offers show"
        description="Offers Feedlane sends can show in Shopping ads and free listings. An excluded_destination rule keeps some out of ads."
      >
        <dl className="grid gap-3 sm:grid-cols-3">
          <Tile label="Shopping ads and free listings" value={num(reach.adsAndFree)} note={`of ${plural(reach.sent, "offer")} sent`} />
          <Tile
            label="Free listings only"
            value={num(reach.freeOnly)}
            note={exclusion.length ? exclusion.map((r) => describeRule(r)).join("; ") : "No rule keeps offers out of ads"}
          />
          <Tile label="Not sent" value={num(reach.notSent)} note="Fail Feedlane's checks, so they show nowhere" />
        </dl>
        <p className="mt-3 text-ink-2">
          {adsOn && campaigns.length > 0 ? (
            <>
              Google Ads campaigns on this feed spent {dollars(spent.spend)} in the last 30 days for {dollars(spent.sales)} in sales (
              {times(roas(spent))}).{" "}
              <Link to="/advertising" className="text-brand underline-offset-4 hover:underline">
                Open Advertising
              </Link>
            </>
          ) : (
            <>
              Switch on Google Ads for this shop to see campaign spend next to these offers.{" "}
              <SettingsLink target={feed.shopId} className="text-brand underline-offset-4 hover:underline">
                Change plugins
              </SettingsLink>
            </>
          )}
        </p>
      </Section>

      <Section
        title="Custom labels"
        description="Five labels Google Ads can split campaigns and bids by. Feedlane sets them from your rules, so they stay current with the shop."
        actions={
          <Link to={`/feeds/${feed.id}?tab=rules`} className="shrink-0 text-brand underline-offset-4 hover:underline">
            Edit rules
          </Link>
        }
      >
        {adsOn && campaigns.length > 0 && <AdResultsLabel feed={feed} />}
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Label</TableHead>
                <TableHead>Set by</TableHead>
                <TableHead className="text-right">Offers with a value</TableHead>
                <TableHead className="pr-5">Values</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reach.labels.map((label) => {
                const setBy = rulesFor(label.attribute);
                return (
                  <TableRow key={label.attribute} className="align-top">
                    <TableCell className="pl-5 font-mono text-xs text-ink">{label.attribute}</TableCell>
                    <TableCell className="min-w-56 whitespace-normal text-ink-2">
                      {setBy.length === 0 ? "No rule" : setBy.map((r) => <span key={r.id} className="block">{describeRule(r)}</span>)}
                    </TableCell>
                    <TableCell className="tabular text-right">
                      {label.set === 0 ? <span className="text-ink-3">None</span> : `${num(label.set)} of ${num(reach.sent)}`}
                    </TableCell>
                    <TableCell className="min-w-64 pr-5 whitespace-normal">
                      {label.values.length === 0 ? (
                        <span className="text-ink-2">Free for a split such as margin, season or price band.</span>
                      ) : (
                        <ul className="flex flex-wrap gap-1.5">
                          {label.values.slice(0, 6).map((v) => (
                            <li key={v.value} className="rounded border border-line px-1.5 text-xs text-ink">
                              {v.value} <span className="tabular text-ink-2">{num(v.count)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      </Section>

      <Section title="Promotions" description="Merchant Center promotions on this feed's offers, as Google last reported them.">
        <Panel>
          {promotions.length === 0 ? (
            <p className="p-5 text-ink-2">No promotions on this feed.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Promotion</TableHead>
                  <TableHead>Applies to</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead className="pr-5">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {promotions.map((p) => (
                  <TableRow key={p.id} className="align-top">
                    <TableCell className="min-w-56 pl-5 whitespace-normal">
                      <span className="block font-medium text-ink">{p.title}</span>
                      <span className="block text-xs text-ink-2">
                        <span className="font-mono">{p.id}</span>
                        {p.code ? <>, code {p.code} at checkout</> : ", applies without a code"}
                      </span>
                    </TableCell>
                    <TableCell className="text-ink-2">{p.appliesTo}</TableCell>
                    <TableCell className="text-ink-2">
                      {shortDate(isoDay(p.starts))} to {shortDate(isoDay(p.ends))}
                    </TableCell>
                    <TableCell className="min-w-56 pr-5 whitespace-normal">
                      <PromotionPill status={p.status} />
                      {p.issue && <p className="mt-1 text-xs text-ink-2">{p.issue}</p>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      </Section>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-3.5">
      <dt className="text-ink-2">{label}</dt>
      <dd className="mt-1 text-2xl leading-tight font-semibold tracking-[-0.015em] text-ink">{value}</dd>
      <dd className="mt-1 text-xs text-ink-2">{note}</dd>
    </div>
  );
}

/* ---------- Labelling products by their ad results ---------- */

const usesAdResults = (r: Rule) =>
  isEligibility(r)
    ? r.when.field === "adResults"
    : ((r.kind === "field" || r.kind === "lookup") && r.from === "adResults") || (r.kind === "fixed" && r.when?.field === "adResults");

const ORDER: AdResult[] = ["top-seller", "low-return", "steady"];

/**
 * Offers a rule that copies each product's ad result into the first free custom label, so
 * campaigns can bid more on top sellers and less on low returns. It goes into the draft like
 * any rule change, and is published once approved.
 */
function AdResultsLabel({ feed }: { feed: Feed }) {
  const { rules, applyRules } = useStore();
  const navigate = useNavigate();
  const published = publishedRuleset(rules, feed.id);
  const open = openRuleset(rules, feed.id);

  // The label the draft already uses for it, or else the first label no rule sets yet.
  const drafted = open?.rules.find((r): r is ValueRule => usesAdResults(r) && !isEligibility(r));
  const taken = new Set(
    [...published.rules, ...(open?.rules ?? [])].filter((r): r is ValueRule => !isEligibility(r)).map((r) => r.attribute),
  );
  const attribute = drafted?.attribute ?? AD_LABELS.find((a) => !taken.has(a));
  const rule = attribute ? { kind: "field" as const, attribute, from: "adResults" as const } : undefined;

  // What the label would hold, simulated on the published rules.
  const counts = useMemo(() => {
    if (!attribute) return [];
    const preview: Rule = { id: "ad-results-preview", kind: "field", attribute, from: "adResults" };
    const values = adReach(buildFor(feed, insertRule(published.rules, preview))).labels.find((l) => l.attribute === attribute)!.values;
    return ORDER.map((r) => ({ result: r, count: values.find((v) => v.value === r)?.count ?? 0 }));
  }, [feed, published.rules, attribute]);

  if (published.rules.some(usesAdResults)) return null;

  const inDraft = !!drafted;
  const waiting = open?.status === "pending";
  const { topReturn, topOrders, lowReturn, lowSpend } = AD_RESULT_LIMITS;

  const add = () => {
    if (!rule) return;
    applyRules({ type: "draft/addRule", feedId: feed.id, rule });
    toast.success("Added to the draft rules", {
      description: "Review the draft and submit it for approval. Nothing is published until it's approved.",
      action: { label: "Open draft", onClick: () => navigate(`/feeds/${feed.id}?tab=rules`) },
    });
  };

  return (
    <div className="mb-3 rounded-lg border border-brand/20 bg-brand-soft/60 px-5 py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="max-w-[72ch]">
          <p className="font-medium text-ink">Label products by their ad results</p>
          <p className="mt-0.5 text-ink-2">
            {rule ? (
              <>
                Put each advertised product's result from the last 30 days in{" "}
                <code className="font-mono text-xs text-ink">{rule.attribute}</code>, so campaigns can bid more on top
                sellers and less on low returns. The label follows the results on every run.
              </>
            ) : (
              "Every custom label is in use. Free one on the Rules tab to label products by their ad results."
            )}
          </p>
          {rule && (
            <>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {counts.map((c) => (
                  <li key={c.result} className="rounded border border-brand/20 bg-surface px-1.5 text-xs text-ink">
                    {c.result} <span className="tabular text-ink-2">{num(c.count)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-2">
                {AD_RESULT_LABEL["top-seller"]}: {topReturn}× return or better with {topOrders} or more orders.{" "}
                {AD_RESULT_LABEL["low-return"]}: under {lowReturn}× on ${lowSpend} or more of spend. Products with no
                spend get no label.
              </p>
            </>
          )}
        </div>
        {rule && (
          <div className="shrink-0">
            {inDraft ? (
              <Link to={`/feeds/${feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
                In the draft rules
              </Link>
            ) : waiting ? (
              <p className="max-w-[28ch] text-xs text-ink-2">The draft rules are waiting for approval. Add this once they're decided.</p>
            ) : (
              <Button size="sm" onClick={add}>
                Add to draft rules
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
