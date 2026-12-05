import { Link } from "react-router";
import { DELIVERY_LABEL } from "@/components/feed-card";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { EffectiveState } from "@/components/status";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ISSUES } from "@/data/sample";
import { effectiveFeed } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import { num, timeAgo } from "@/lib/format";
import { useScoped, useStore } from "@/state/store";

export function FeedsPage() {
  const { settings } = useStore();
  const { feeds } = useScoped();

  const issueCounts = (feedId: string) => {
    const issues = ISSUES.filter((i) => i.feedId === feedId);
    const sum = (sev: string) => issues.filter((i) => i.severity === sev).reduce((n, i) => n + i.affected, 0);
    return { errors: sum("error"), warnings: sum("warning") };
  };

  return (
    <>
      <PageHeader
        title="Feeds"
        description="One feed per shop and destination. Open a feed to preview what it sends next to what's in your shop."
      />
      {feeds.length === 0 ? (
        <EmptyState title="No feeds in this shop yet" />
      ) : (
        <Panel className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Feed</TableHead>
                <TableHead>In effect</TableHead>
                <TableHead className="text-right">Published</TableHead>
                <TableHead className="text-right">Offers with errors</TableHead>
                <TableHead className="text-right">With warnings</TableHead>
                <TableHead className="pr-5 text-right">Last generated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {feeds.map((feed) => {
                const counts = issueCounts(feed.id);
                return (
                  <TableRow key={feed.id}>
                    <TableCell className="py-3 pl-5">
                      <Link to={`/feeds/${feed.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                        {feed.name}
                      </Link>
                      <div className="text-xs text-ink-2">
                        {plugin(feed.destination).name}. {DELIVERY_LABEL[feed.delivery]}
                      </div>
                    </TableCell>
                    <TableCell>
                      <EffectiveState effective={effectiveFeed(settings, feed.id)} kind="feed" />
                    </TableCell>
                    <TableCell className="tabular text-right">
                      {num(feed.counts.published)}
                      <span className="text-ink-2"> of {num(feed.counts.eligible)}</span>
                    </TableCell>
                    <TableCell className={`tabular text-right ${counts.errors ? "font-medium text-error" : "text-ink-2"}`}>
                      {num(counts.errors)}
                    </TableCell>
                    <TableCell className={`tabular text-right ${counts.warnings ? "text-warn" : "text-ink-2"}`}>
                      {num(counts.warnings)}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div>{timeAgo(feed.lastGeneratedAt)}</div>
                      <div className="tabular text-xs text-ink-2">version {feed.version}</div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Panel>
      )}
    </>
  );
}
