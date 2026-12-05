import { HeldRunReview } from "@/components/held-run";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { RunsTable } from "@/components/runs-table";
import { useRuns } from "@/state/builds";
import { useHeldRuns } from "@/state/runs";
import { useScoped } from "@/state/store";

export function RunsPage() {
  const { feeds, feedIds } = useScoped();
  const runs = useRuns().filter((r) => feedIds.has(r.feedId));
  const held = useHeldRuns(feeds);

  return (
    <>
      <PageHeader
        title="Run history"
        description="Each run imports changes, applies your rules, validates, checks the result against the live version and publishes. A held or failed run leaves the last good version live."
      />
      {held.length > 0 && (
        <div className="mb-6 space-y-4">
          {held.map((h) => (
            <HeldRunReview key={h.run.id} held={h} showFeed />
          ))}
        </div>
      )}
      {runs.length === 0 ? (
        <EmptyState title="No runs yet" />
      ) : (
        <Panel className="overflow-x-auto">
          <RunsTable runs={runs} feeds={feeds} />
        </Panel>
      )}
    </>
  );
}
