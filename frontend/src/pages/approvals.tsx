import { Link } from "react-router";
import { EmptyState, PageHeader, Panel, Section } from "@/components/page";
import { impactSummary, ruleChangeSummary } from "@/components/rules-impact";
import { RulesetPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { diffBuilds, diffRules } from "@/domain/rules";
import { publishedRuleset, type Ruleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { dateTime, timeAgo } from "@/lib/format";
import { buildFor } from "@/state/builds";
import { ACTOR, useScoped, useStore } from "@/state/store";

const who = (name?: string) => (name === ACTOR ? "you" : name);

export function ApprovalsPage() {
  const { rules } = useStore();
  const { shops, feeds, feedIds } = useScoped();
  const feedOf = (rs: Ruleset) => feeds.find((f) => f.id === rs.feedId)!;
  const inScope = rules.rulesets.filter((r) => feedIds.has(r.feedId));
  const newFeeds = shops.flatMap((shop) => (shop.setup?.pendingFeeds ?? []).map((feed) => ({ shop, feed })));

  const pending = inScope
    .filter((r) => r.status === "pending")
    .sort((a, b) => Date.parse(a.submittedAt ?? a.updatedAt) - Date.parse(b.submittedAt ?? b.updatedAt));
  const drafts = inScope.filter((r) => r.status === "draft").sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const approved = inScope
    .filter((r) => r.approvedAt)
    .sort((a, b) => Date.parse(b.approvedAt!) - Date.parse(a.approvedAt!))
    .slice(0, 8);

  return (
    <>
      <PageHeader
        title="Approvals"
        description="Rule changes reach a feed only once someone with publishing permission approves them. Janus can add rules to a draft, but never publishes."
      />

      <div className="space-y-10">
        {newFeeds.length > 0 && (
          <Section
            title="New feeds waiting for their starting rules"
            count={newFeeds.length}
            description="Feeds from shops being set up. Each publishes its first version once its starting rules are approved."
          >
            <Panel>
              <ul className="divide-y divide-line">
                {newFeeds.map(({ shop, feed }) => (
                  <li key={feed.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{feed.name}</p>
                      <p className="text-ink-2">Starts from the channel's template. Added {timeAgo(shop.addedAt!)}.</p>
                    </div>
                    <Button size="sm" variant="outline" asChild>
                      <Link to={`/shops/${shop.id}/setup`}>Review on the setup page</Link>
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          </Section>
        )}

        <Section title="Waiting for approval" count={pending.length} description="Oldest first.">
          {pending.length === 0 ? (
            <EmptyState title="Nothing is waiting for approval">
              Submitted rule changes show up here with what they'd change in the feed.
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {pending.map((rs) => (
                <ChangeCard key={rs.id} ruleset={rs} feed={feedOf(rs)} />
              ))}
            </div>
          )}
        </Section>

        <Section title="Drafts in progress" count={drafts.length}>
          {drafts.length === 0 ? (
            <EmptyState title="No drafts open">Open a feed's rules and choose Edit rules to start one.</EmptyState>
          ) : (
            <div className="space-y-3">
              {drafts.map((rs) => (
                <ChangeCard key={rs.id} ruleset={rs} feed={feedOf(rs)} />
              ))}
            </div>
          )}
        </Section>

        <Section title="Recently approved">
          {approved.length === 0 ? (
            <EmptyState title="Nothing approved yet" />
          ) : (
            <Panel>
              <ul className="divide-y divide-line">
                {approved.map((rs) => {
                  const feed = feedOf(rs);
                  return (
                    <li key={rs.id} className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
                      <div className="min-w-0">
                        <Link
                          to={`/feeds/${feed.id}?tab=versions`}
                          className="font-medium text-ink underline-offset-4 hover:underline"
                        >
                          {feed.name}, rules version {rs.version}
                        </Link>
                        {rs.note && <p className="text-ink-2">{rs.note}</p>}
                      </div>
                      <div className="shrink-0 text-xs text-ink-2 sm:text-right" title={dateTime(rs.approvedAt!)}>
                        Approved by {who(rs.approvedBy)} {timeAgo(rs.approvedAt!)}
                        {rs.status === "published" && <span className="block text-live">In use now</span>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </Section>
      </div>
    </>
  );
}

function ChangeCard({ ruleset: rs, feed }: { ruleset: Ruleset; feed: Feed }) {
  const { rules } = useStore();
  const published = publishedRuleset(rules, feed.id);
  const changes = diffRules(published.rules, rs.rules);
  const impact = diffBuilds(buildFor(feed, published.rules), buildFor(feed, rs.rules));
  const fromJanus = changes.added.filter((r) => r.origin === "janus").length;
  const pending = rs.status === "pending";

  return (
    <Panel className="px-5 py-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/feeds/${feed.id}?tab=rules`} className="font-semibold text-ink underline-offset-4 hover:underline">
              {feed.name}
            </Link>
            <RulesetPill status={rs.status} />
          </div>
          {rs.note && <p className="mt-1 text-ink">{rs.note}</p>}
          <p className="mt-1 text-ink-2">
            {ruleChangeSummary(changes)}
            {fromJanus > 0 && `, ${fromJanus} proposed by Janus`}. {impactSummary(impact)}.
          </p>
          <p className="mt-1 text-xs text-ink-2">
            {pending ? (
              <>
                Submitted by {who(rs.submittedBy)} {rs.submittedAt && timeAgo(rs.submittedAt)}
              </>
            ) : (
              <>
                Started by {who(rs.author)} {timeAgo(rs.createdAt)}, last edited {timeAgo(rs.updatedAt)}
              </>
            )}
            {rs.restoredFrom ? `, restoring version ${rs.restoredFrom}` : `, based on version ${rs.basedOn}`}.
          </p>
          {rs.returned && !pending && (
            <p className="mt-2 rounded-md border border-warn/30 bg-warn-soft px-3 py-2 text-ink">
              <span className="font-medium">Sent back by {who(rs.returned.by)}:</span> {rs.returned.comment}
            </p>
          )}
        </div>
        <Button asChild variant={pending ? "default" : "outline"} className="shrink-0">
          <Link to={`/feeds/${feed.id}?tab=rules`}>{pending ? "Review" : "Open draft"}</Link>
        </Button>
      </div>
    </Panel>
  );
}
