import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ACTIVITY_KIND, activityLog, type ActivityEvent, type ActivityKind } from "@/domain/activity";
import { downloadCsv } from "@/lib/csv";
import { dateTime, num, timeAgo } from "@/lib/format";
import { ACTOR, useScoped, useStore } from "@/state/store";

/*
  Who did what, newest first. A table where there's room (about 52rem) and a list of short
  entries where there isn't. Workspace-wide changes show whichever shop is picked.
*/

type Filter = "all" | ActivityKind;
const PAGE = 40;

export function ActivityPage() {
  const { settings, rules, channel, runs } = useStore();
  const { shops, scope } = useScoped();
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);

  const all = useMemo(() => activityLog({ settings, rules, channel, runs, you: ACTOR }), [settings, rules, channel, runs]);
  const shopIds = new Set(shops.map((s) => s.id));
  const scoped = all.filter((e) => !e.shopId || shopIds.has(e.shopId));
  const matches = scoped.filter((e) => filter === "all" || e.kind === filter);
  const shown = matches.slice(0, limit);
  const count = (k: ActivityKind) => scoped.filter((e) => e.kind === k).length;
  const kinds = Object.keys(ACTIVITY_KIND) as ActivityKind[];

  const what = (e: ActivityEvent) => (
    <>
      {e.link ? (
        <Link to={e.link} className="text-ink underline-offset-4 hover:underline">
          {e.what}
        </Link>
      ) : (
        e.what
      )}
      {e.detail && <span className="mt-0.5 block text-xs text-ink-2">{e.detail}</span>}
    </>
  );

  return (
    <>
      <PageHeader
        title="Activity"
        description="What people changed: rules, settings, channel actions and decisions on held runs. Runs Feedlane starts itself are in the run history."
        actions={
          <Button
            variant="outline"
            disabled={matches.length === 0}
            onClick={() =>
              downloadCsv("feedlane-activity.csv", [
                ["When", "Who", "Where", "Kind", "What", "Detail"],
                ...matches.map((e) => [e.at, e.actor, e.where, ACTIVITY_KIND[e.kind], e.what, e.detail ?? ""]),
              ])
            }
          >
            <Download />
            Download CSV
          </Button>
        }
      />

      <div className="mb-4">
        <Segmented
          label="Show activity"
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setLimit(PAGE);
          }}
          options={[
            { value: "all", label: `All (${num(scoped.length)})` },
            ...kinds.map((k) => ({ value: k, label: `${ACTIVITY_KIND[k]} (${num(count(k))})` })),
          ]}
        />
      </div>

      {matches.length === 0 ? (
        <EmptyState title={filter === "all" ? "Nothing has been changed yet" : "No activity of this kind"}>
          {scope !== "all" && "Only this shop's activity is shown. Pick All shops to see the rest."}
        </EmptyState>
      ) : (
        <div className="@container">
          <Panel className="hidden overflow-x-auto @min-[52rem]:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Where</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead className="pr-5">What</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((e) => (
                  <TableRow key={e.id} className="align-top">
                    <TableCell className="pl-5 text-ink-2" title={dateTime(e.at)}>
                      {timeAgo(e.at)}
                    </TableCell>
                    <TableCell className="font-medium">{e.actor}</TableCell>
                    <TableCell>{e.where}</TableCell>
                    <TableCell className="text-ink-2">{ACTIVITY_KIND[e.kind]}</TableCell>
                    <TableCell className="max-w-[46ch] pr-5 whitespace-normal">{what(e)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>

          <Panel className="@min-[52rem]:hidden">
            <ul className="divide-y divide-line">
              {shown.map((e) => (
                <li key={e.id} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium text-ink">{e.actor}</span>
                    <span className="shrink-0 text-xs text-ink-2" title={dateTime(e.at)}>
                      {timeAgo(e.at)}
                    </span>
                  </div>
                  <p className="mt-0.5">{what(e)}</p>
                  <p className="mt-1 text-xs text-ink-2">
                    {ACTIVITY_KIND[e.kind]}, {e.where}
                  </p>
                </li>
              ))}
            </ul>
          </Panel>

          {matches.length > shown.length && (
            <div className="mt-3 flex items-center gap-3 text-xs text-ink-2">
              <span className="tabular">
                {num(shown.length)} of {num(matches.length)}
              </span>
              <Button variant="outline" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
                Show more
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
