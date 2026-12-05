import { useMemo } from "react";
import { SNAPSHOTS, type SourceSnapshot } from "@/data/runs";
import { publishedRuleset, type RulesState } from "@/domain/rulesets";
import { assessRun, awaitingDecision, type RunAssessment } from "@/domain/runs";
import type { Feed, Run } from "@/domain/types";
import { buildFor, latestArtifact } from "./builds";
import { useStore } from "./store";

/*
  Held runs waiting for a decision: the run, what it would publish compared with the live
  version, and the version number it would get.
*/

export interface HeldRun {
  feed: Feed;
  run: Run;
  snapshot: SourceSnapshot;
  assessment: RunAssessment;
  live: { version: number; generatedAt: string };
  nextVersion: number;
}

function heldRunFor(feed: Feed, rules: RulesState, runs: Run[]): HeldRun | undefined {
  const run = awaitingDecision(runs, feed.id);
  const snapshot = run?.snapshot ? SNAPSHOTS[run.snapshot] : undefined;
  if (!run || !snapshot) return undefined;
  const ruleset = publishedRuleset(rules, feed.id).rules;
  const live = buildFor(feed, ruleset);
  const next = buildFor({ ...feed, sourceSnapshot: snapshot.id }, ruleset);
  const artifact = latestArtifact(feed, runs);
  return {
    feed,
    run,
    snapshot,
    assessment: assessRun(live, next, feed.destination, snapshot.report),
    live: artifact,
    nextVersion: artifact.version + 1,
  };
}

export function useHeldRun(feed: Feed): HeldRun | undefined {
  const { rules, runs } = useStore();
  return useMemo(() => heldRunFor(feed, rules, runs), [feed, rules, runs]);
}

export function useHeldRuns(feeds: Feed[]): HeldRun[] {
  const { rules, runs } = useStore();
  return useMemo(
    () => feeds.map((f) => heldRunFor(f, rules, runs)).filter((h): h is HeldRun => !!h),
    [feeds, rules, runs],
  );
}
