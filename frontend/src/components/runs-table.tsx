import { Link } from "react-router";
import { Panel } from "@/components/page";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Run } from "@/data/sample";
import type { Feed } from "@/domain/types";
import { dateTime, duration, num, timeAgo } from "@/lib/format";
import { ACTOR } from "@/state/store";
import { RunPill } from "./status";

/*
  Runs as a table where there's room for it (about 56rem), and as a list of short entries
  where there isn't, so the notes stay readable on a phone. Brings its own panel.
*/
export function RunsTable({ runs, feeds, showFeed = true }: { runs: Run[]; feeds: Feed[]; showFeed?: boolean }) {
  const feedName = (id: string) => feeds.find((f) => f.id === id)?.name ?? id;
  const feedLink = (run: Run) => (
    <Link to={`/feeds/${run.feedId}`} className="text-ink underline-offset-4 hover:underline">
      {feedName(run.feedId)}
    </Link>
  );
  const notes = (run: Run) => (
    <>
      {run.note}
      {run.decision && <span className="mt-0.5 block text-ink">{decisionNote(run.decision)}</span>}
    </>
  );

  return (
    <div className="@container">
      <Panel className="hidden overflow-x-auto @min-[56rem]:block">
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
                {showFeed && <TableCell>{feedLink(run)}</TableCell>}
                <TableCell className="text-ink-2">{run.trigger}</TableCell>
                <TableCell>
                  <RunPill status={run.status} />
                </TableCell>
                <TableCell className="tabular text-right">{num(run.offers)}</TableCell>
                <TableCell className="tabular text-right text-ink-2">{run.version ?? "none"}</TableCell>
                <TableCell className="tabular text-right text-ink-2">{duration(run.durationSec)}</TableCell>
                <TableCell className="max-w-[36ch] pr-5 whitespace-normal text-ink-2">{notes(run)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>

      <Panel className="@min-[56rem]:hidden">
        <ul className="divide-y divide-line">
          {runs.map((run) => (
            <li key={run.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <RunPill status={run.status} />
                <span className="text-xs text-ink-2" title={dateTime(run.startedAt)}>
                  {timeAgo(run.startedAt)}
                </span>
              </div>
              {showFeed && <p className="mt-2 font-medium">{feedLink(run)}</p>}
              <p className="tabular mt-0.5 text-xs text-ink-2">
                {run.trigger}, {num(run.offers)} offers, {run.version ? `version ${run.version}` : "no new version"}, took{" "}
                {duration(run.durationSec)}.
              </p>
              {(run.note || run.decision) && <p className="mt-1.5 text-ink-2">{notes(run)}</p>}
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function decisionNote(d: NonNullable<Run["decision"]>): string {
  const who = d.by === ACTOR ? "You" : d.by;
  return d.decision === "published"
    ? `${who} published it as version ${d.version}, ${timeAgo(d.at)}.`
    : `${who} kept the live version, ${timeAgo(d.at)}.`;
}

export const byNewest = (a: Run, b: Run) => Date.parse(b.startedAt) - Date.parse(a.startedAt);
