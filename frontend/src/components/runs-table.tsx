import { Link } from "react-router";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Run } from "@/data/sample";
import type { Feed } from "@/domain/types";
import { dateTime, duration, num, timeAgo } from "@/lib/format";
import { RunPill } from "./status";

export function RunsTable({ runs, feeds, showFeed = true }: { runs: Run[]; feeds: Feed[]; showFeed?: boolean }) {
  const feedName = (id: string) => feeds.find((f) => f.id === id)?.name ?? id;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-5">Started</TableHead>
          {showFeed && <TableHead>Feed</TableHead>}
          <TableHead>Trigger</TableHead>
          <TableHead>Result</TableHead>
          <TableHead className="text-right">Offers</TableHead>
          <TableHead className="text-right">Version</TableHead>
          <TableHead className="text-right">Took</TableHead>
          <TableHead className="pr-5">Notes</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {runs.map((run) => (
          <TableRow key={run.id}>
            <TableCell className="pl-5 text-ink-2" title={dateTime(run.startedAt)}>
              {timeAgo(run.startedAt)}
            </TableCell>
            {showFeed && (
              <TableCell>
                <Link to={`/feeds/${run.feedId}`} className="text-ink underline-offset-4 hover:underline">
                  {feedName(run.feedId)}
                </Link>
              </TableCell>
            )}
            <TableCell className="text-ink-2">{run.trigger}</TableCell>
            <TableCell>
              <RunPill status={run.status} />
            </TableCell>
            <TableCell className="tabular text-right">{num(run.offers)}</TableCell>
            <TableCell className="tabular text-right text-ink-2">{run.version ?? "none"}</TableCell>
            <TableCell className="tabular text-right text-ink-2">{duration(run.durationSec)}</TableCell>
            <TableCell className="max-w-[36ch] pr-5 whitespace-normal text-ink-2">{run.note}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export const byNewest = (a: Run, b: Run) => Date.parse(b.startedAt) - Date.parse(a.startedAt);
