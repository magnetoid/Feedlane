import { EmptyState, PageHeader, Panel } from "@/components/page";
import { byNewest, RunsTable } from "@/components/runs-table";
import { RUNS } from "@/data/sample";
import { useScoped } from "@/state/store";

export function RunsPage() {
  const { feeds, feedIds } = useScoped();
  const runs = RUNS.filter((r) => feedIds.has(r.feedId)).sort(byNewest);

  return (
    <>
      <PageHeader
        title="Run history"
        description="Each run imports changes, applies your rules, validates and publishes. A held or failed run leaves the last good version live."
      />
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
