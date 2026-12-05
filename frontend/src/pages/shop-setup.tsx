import { Check, Circle, Clock, Copy } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { ConsentDialog } from "@/components/consent-dialog";
import { DELIVERY_LABEL } from "@/components/feed-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { EffectiveState, SeverityPill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { catalogFor } from "@/data/catalog";
import { templateFor } from "@/data/rulesets";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { buildFeed } from "@/domain/rules";
import { publishedRuleset } from "@/domain/rulesets";
import { setupProgress, type SetupStep, type StepState } from "@/domain/setup";
import type { Feed, Shop } from "@/domain/types";
import { num, plural, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ACTOR, useStore } from "@/state/store";

/*
  What's left after adding a shop. Feedlane's own steps (approving each feed's starting
  rules) happen here; steps on other sites (Merchant Center, Seller Center) are explained,
  and marked done by the merchant or by the connection they produce.
*/

const STATE_LABEL: Record<StepState, string> = { done: "Done", todo: "To do", waiting: "Waiting" };

export function ShopSetupPage() {
  const { shopId } = useParams();
  const { settings } = useStore();
  const shop = settings.shops.find((s) => s.id === shopId);
  const progress = shop ? setupProgress(settings, shop) : null;

  if (!shop || !progress)
    return (
      <EmptyState title={shop ? `${shop.name} has no setup to finish` : "There's no shop here"}>
        <Link to="/shops" className="text-brand underline-offset-4 hover:underline">
          Go to shops
        </Link>
      </EmptyState>
    );

  return (
    <>
      <PageHeader
        title={progress.complete ? `${shop.name} is set up` : `Finish setting up ${shop.name}`}
        description={
          progress.complete
            ? "Every feed is approved and connected. The shop runs like your others now."
            : "Feeds start publishing once their starting rules are approved. Steps in Merchant Center and Seller Center happen there; this page tells you what to do and keeps track."
        }
        actions={
          <Button variant="outline" asChild>
            <Link to="/shops">Back to shops</Link>
          </Button>
        }
      >
        <div className="mt-4 max-w-md">
          <p className="mb-1.5 text-ink">
            <span className="tabular font-medium">
              {progress.done} of {progress.total}
            </span>{" "}
            steps done
          </p>
          <div
            role="progressbar"
            aria-label="Setup progress"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            className="h-2 overflow-hidden rounded-full bg-surface ring-1 ring-line"
          >
            <div className="h-full rounded-full bg-live" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
          </div>
        </div>
      </PageHeader>

      <div className="space-y-6">
        {progress.sections.map((section) => (
          <Panel key={section.title}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-ink">
                  {section.feed && settings.feeds.some((f) => f.id === section.feed!.id) ? (
                    <Link to={`/feeds/${section.feed.id}`} className="underline-offset-4 hover:underline">
                      {section.title}
                    </Link>
                  ) : (
                    section.title
                  )}
                </h2>
                <p className="text-ink-2">
                  {section.feed
                    ? `${DELIVERY_LABEL[section.feed.delivery]}, ${section.feed.schedule.toLowerCase()}`
                    : `${shop.domain}, on ${plugin(shop.platform ?? "woocommerce").name}`}
                </p>
              </div>
              {section.feed && <FeedState feed={section.feed} />}
            </div>
            <ol className="divide-y divide-line">
              {section.steps.map((step) => (
                <StepRow key={step.id} shop={shop} step={step} />
              ))}
            </ol>
          </Panel>
        ))}
      </div>
    </>
  );
}

function FeedState({ feed }: { feed: Feed }) {
  const { settings } = useStore();
  const live = settings.feeds.some((f) => f.id === feed.id);
  if (!live) return <span className="text-ink-2">Starts once its rules are approved</span>;
  return <EffectiveState effective={effectiveFeed(settings, feed.id)} kind="feed" className="sm:justify-end" />;
}

const ICON: Record<StepState, typeof Check> = { done: Check, todo: Circle, waiting: Clock };

function StepRow({ shop, step }: { shop: Shop; step: SetupStep }) {
  const Icon = ICON[step.state];
  return (
    <li className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
      <div className="flex min-w-0 gap-3">
        <span
          className={cn(
            "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
            step.state === "done" ? "bg-live-soft text-live" : step.state === "waiting" ? "bg-paused-soft text-ink-2" : "bg-info-soft text-info",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-medium text-ink">
            {step.title} <span className="sr-only">({STATE_LABEL[step.state]})</span>
          </p>
          <StepDetail shop={shop} step={step} />
        </div>
      </div>
      <div className="flex items-center gap-3 md:justify-end md:pl-4">
        <span className={cn("text-xs", step.state === "done" ? "text-live" : "text-ink-2")} aria-hidden>
          {STATE_LABEL[step.state]}
        </span>
        <StepAction shop={shop} step={step} />
      </div>
    </li>
  );
}

function StepDetail({ shop, step }: { shop: Shop; step: SetupStep }) {
  const { rules } = useStore();
  const done = shop.setup?.done[step.id];
  const text = "mt-0.5 max-w-[68ch] text-ink-2";

  switch (step.kind) {
    case "connect":
      return <p className={text}>Connected to {shop.domain}, read-only.</p>;
    case "import":
      return (
        <p className={text}>
          {num(shop.products)} products and {num(shop.variants)} variants imported {timeAgo(shop.lastSyncedAt)}. Changes in the store
          sync as they happen.
        </p>
      );
    case "approve": {
      if (step.live) {
        const rs = publishedRuleset(rules, step.feed!.id);
        return (
          <p className={text}>
            Version {rs.version} approved by {rs.approvedBy === ACTOR ? "you" : rs.approvedBy} {timeAgo(rs.approvedAt!)}. Rule changes from
            here go through approval like any other.
          </p>
        );
      }
      return <StartingRulesSummary shop={shop} feed={step.feed!} className={text} />;
    }
    case "feed-url":
      if (step.state === "waiting") return <p className={text}>{step.waitingOn}</p>;
      if (done)
        return (
          <p className={text}>
            Marked as added by {done.by === ACTOR ? "you" : done.by} {timeAgo(done.at)}. Google's results show on the feed page once it
            has fetched the file.
          </p>
        );
      return (
        <div className={text}>
          <p>
            In Merchant Center, add a product source that fetches a file from a URL on a schedule, and paste this URL. A daily fetch
            is enough to start; Feedlane regenerates the file every 30 minutes.
          </p>
          <FeedUrl url={step.feed!.hostedUrl!} />
        </div>
      );
    case "authorise":
      return step.state === "done" ? (
        <p className={text}>Seller account authorised. Feedlane sends items once the feed's rules are approved.</p>
      ) : (
        <p className={text}>
          Feedlane sends items, prices and stock through Walmart's API on your behalf. An admin on your seller account approves this
          in Seller Center. Until then the feed is blocked.
        </p>
      );
  }
}

function FeedUrl({ url }: { url: string }) {
  return (
    <div className="mt-2 flex max-w-full items-center gap-2 rounded-md border border-line bg-paper py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 truncate font-mono text-xs text-ink" title={url}>
        {url}
      </code>
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          navigator.clipboard.writeText(url).then(
            () => toast.success("Feed URL copied"),
            () => toast.error("Couldn't copy. Select the URL and copy it instead."),
          )
        }
      >
        <Copy aria-hidden />
        Copy
      </Button>
    </div>
  );
}

/** The starting rules run over the imported catalog: what version 1 would publish. */
function useStartingBuild(shop: Shop, feed: Feed) {
  return useMemo(() => {
    const template = templateFor(feed.destination, shop.catalog?.skuPrefix.replace(/-$/, "").toLowerCase() ?? "new");
    const build = buildFeed(catalogFor(shop.id), template.rules, feed.destination, feed.currency);
    return { template, build };
  }, [shop, feed]);
}

function StartingRulesSummary({ shop, feed, className }: { shop: Shop; feed: Feed; className: string }) {
  const { template, build } = useStartingBuild(shop, feed);
  const { source, valid, invalid } = build.counts;
  return (
    <p className={className}>
      Starts from the {template.name} template, {plural(template.rules.length, "rule")}. {num(valid)} of {num(source)} variants pass
      Feedlane's checks{invalid > 0 ? `; ${num(invalid)} need fixing before they can go out` : ""}.
    </p>
  );
}

function StepAction({ shop, step }: { shop: Shop; step: SetupStep }) {
  const { apply } = useStore();
  const [open, setOpen] = useState(false);
  if (step.state !== "todo") {
    if (step.kind === "approve" && step.live)
      return (
        <Button size="sm" variant="outline" asChild>
          <Link to={`/feeds/${step.feed!.id}`}>Open the feed</Link>
        </Button>
      );
    return null;
  }

  switch (step.kind) {
    case "approve":
      return <ApproveStartingRules shop={shop} feed={step.feed!} />;
    case "feed-url":
      return (
        <Button
          size="sm"
          onClick={() => {
            apply({ type: "setup/markDone", shopId: shop.id, stepId: step.id, label: "Feed URL added in Merchant Center" });
            toast.success("Marked as added", { description: "Results show on the feed page after Google's first fetch." });
          }}
        >
          Mark as added
        </Button>
      );
    case "authorise":
      return (
        <>
          <Button size="sm" onClick={() => setOpen(true)}>
            Authorise in Seller Center
          </Button>
          <ConsentDialog
            open={open}
            onOpenChange={setOpen}
            title="Approve Feedlane in Walmart Seller Center"
            where="The live product opens Seller Center, where an admin on your seller account approves Feedlane as a solution provider."
            asks={["Create and update items", "Update prices and inventory", "Read item and feed status"]}
            note="You can remove Feedlane's access in Seller Center at any time. Live items stay up if you do."
            approveLabel="Approve access"
            onApprove={() => {
              apply({ type: "shop/connect", shopId: shop.id, pluginId: "walmart-us" });
              toast.success("Walmart seller account authorised");
            }}
          />
        </>
      );
    default:
      return null;
  }
}

function ApproveStartingRules({ shop, feed }: { shop: Shop; feed: Feed }) {
  const { apply, applyRules } = useStore();
  const [open, setOpen] = useState(false);
  const { template, build } = useStartingBuild(shop, feed);
  const { source, eligible, valid, invalid, warnings } = build.counts;

  const approve = () => {
    applyRules({ type: "ruleset/publishFirst", feedId: feed.id, rules: template.rules, template: template.name, offers: valid });
    apply({ type: "feed/add", feedId: feed.id });
    setOpen(false);
    toast.success(`${feed.name} published`, { description: `Version 1, with ${plural(valid, "offer")}.` });
  };

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Review and approve
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Approve the starting rules for {feed.name}?</DialogTitle>
            <DialogDescription>
              The {template.name} template maps the store's fields to {plugin(feed.destination).shortName}'s, {plural(template.rules.length, "rule")}{" "}
              in all. Approving publishes version 1 of the feed.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-3 rounded-md border border-line p-4 sm:grid-cols-4">
            {[
              ["In shop", source],
              ["Eligible", eligible],
              ["Would go out", valid],
              ["Need fixing", invalid],
            ].map(([label, n]) => (
              <div key={label}>
                <dt className="text-xs text-ink-2">{label}</dt>
                <dd className="tabular text-lg font-semibold text-ink">{num(n as number)}</dd>
              </div>
            ))}
          </dl>
          {build.issues.length > 0 && (
            <div>
              <p className="mb-2 font-medium text-ink">What the checks found</p>
              <ul className="divide-y divide-line rounded-md border border-line">
                {build.issues.map((g) => (
                  <li key={g.code} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 text-ink">{g.title}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tabular text-ink-2">{num(g.offerKeys.length)}</span>
                      <SeverityPill severity={g.severity} />
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-2">
                Offers with errors stay out until they're fixed in the store or by a rule.
                {warnings > 0 && ` ${plural(warnings, "offer")} with warnings go out as they are.`} Both show on the feed's Issues tab.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={approve}>Approve and publish version 1</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
