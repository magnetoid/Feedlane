import type { Effective, Feed, FeedCounts } from "@/domain/types";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
  The lane: a feed's catalog drawn as a road that narrows from what's in the shop to what's
  published. Its width at each stage is the share of source items still in the feed, so the
  drop-offs are visible at a glance. The dashed lane markings run once when it appears.
*/

interface Stage {
  label: string;
  count: number;
  note?: string;
}

function stagesFor(feed: Feed, c: FeedCounts): Stage[] {
  const api = feed.delivery === "api";
  const excluded = c.source - c.eligible;
  const invalid = c.eligible - c.valid;
  const pending = c.valid - c.published;
  return [
    { label: "In shop", count: c.source, note: "variants imported" },
    { label: "Eligible", count: c.eligible, note: excluded ? `${num(excluded)} excluded by rules` : "none excluded" },
    { label: "Valid", count: c.valid, note: invalid ? `${num(invalid)} invalid` : "none invalid" },
    {
      label: api ? "Live on Walmart" : "Published",
      count: c.published,
      note: api && pending ? `${num(pending)} processing` : c.warnings ? `${num(c.warnings)} with warnings` : undefined,
    },
  ];
}

const W = 1000;
const H = 40;
const MID = H / 2;
const MAX_HALF = 17;
const MIN_HALF = 3;
// Stage centres sit in the middle of four equal columns so the labels line up underneath.
const CENTERS = [125, 375, 625, 875];

function bandPoints(stages: Stage[], source: number): string {
  const half = stages.map((s) => Math.max(MIN_HALF, (s.count / Math.max(1, source)) * MAX_HALF));
  const top = [[0, MID - half[0]], ...CENTERS.map((x, i) => [x, MID - half[i]]), [W, MID - half[3]]];
  const bottom = [[W, MID + half[3]], ...[...CENTERS].reverse().map((x, i) => [x, MID + half[3 - i]]), [0, MID + half[0]]];
  return [...top, ...bottom].map(([x, y]) => `${x},${y.toFixed(1)}`).join(" ");
}

export function FeedLane({
  feed,
  counts,
  effective,
  className,
}: {
  feed: Feed;
  counts: FeedCounts;
  effective: Effective;
  className?: string;
}) {
  const stages = stagesFor(feed, counts);
  const live = effective.status === "on";

  return (
    <div className={cn("w-full", className)}>
      <div className="grid grid-cols-4 text-center">
        {stages.map((s) => (
          <div key={s.label} className={cn("tabular text-xl font-semibold tracking-[-0.01em]", live ? "text-ink" : "text-ink-3")}>
            {num(s.count)}
          </div>
        ))}
      </div>

      <div className="relative my-2 h-10" aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
          <polygon points={bandPoints(stages, counts.source)} className={live ? "fill-brand" : "fill-line-strong"} />
        </svg>
        <div
          className={cn("absolute inset-x-2 top-1/2 h-[2px] -translate-y-1/2", live && "lane-dashes")}
          style={{
            backgroundImage: `repeating-linear-gradient(90deg, ${live ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.7)"} 0 16px, transparent 16px 28px)`,
          }}
        />
      </div>

      <div className="grid grid-cols-4 text-center">
        {stages.map((s) => (
          <div key={s.label} className="px-1">
            <div className="font-medium text-ink">{s.label}</div>
            {s.note && <div className="text-xs text-ink-2">{s.note}</div>}
          </div>
        ))}
      </div>

      <p className="sr-only">
        {stages.map((s) => `${s.label}: ${num(s.count)}${s.note ? ` (${s.note})` : ""}`).join(". ")}
      </p>
    </div>
  );
}
