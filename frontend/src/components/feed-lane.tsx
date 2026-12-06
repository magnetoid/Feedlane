import type { ChannelResults } from "@/domain/channel";
import type { Effective, FeedCounts } from "@/domain/types";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
  The lane: a feed's catalog drawn as a road that narrows from what's in the shop to what
  the channel accepted. Its width at each stage is the share of source items still in the
  feed, so the drop-offs are visible at a glance. The band fills and the dashed lane markings
  run once when it appears.
*/

interface Stage {
  label: string;
  count: number;
  note?: string;
}

const joinParts = (parts: (string | false | 0 | undefined)[]) => parts.filter(Boolean).join(", ") || undefined;

function stagesFor(c: FeedCounts, ch: ChannelResults): Stage[] {
  const excluded = c.source - c.eligible;
  const invalid = c.eligible - c.valid;
  const n = (s: keyof ChannelResults["counts"]) => ch.counts[s] ?? 0;
  const head: Stage[] = [
    { label: "In shop", count: c.source, note: "variants imported" },
    { label: "Eligible", count: c.eligible, note: excluded ? `${num(excluded)} excluded by rules` : "none excluded" },
    { label: "Valid", count: c.valid, note: invalid ? `${num(invalid)} invalid` : "none invalid" },
  ];

  if (ch.channel === "walmart") {
    return [
      ...head,
      { label: "Sent to Walmart", count: ch.sent, note: n("processing") ? `${num(n("processing"))} processing` : "all processed" },
      {
        label: "Live on Walmart",
        count: ch.accepted,
        note: joinParts([
          n("rejected") && `${num(n("rejected"))} rejected`,
          n("unpublished") && `${num(n("unpublished"))} unpublished`,
          n("retrying") && `${num(n("retrying"))} retrying`,
          n("accepted") && `${num(n("accepted"))} publishing`,
        ]),
      },
    ];
  }
  return [
    ...head,
    { label: "Published", count: c.published, note: c.warnings ? `${num(c.warnings)} with warnings` : undefined },
    {
      label: "Approved by Google",
      count: ch.accepted,
      note:
        joinParts([n("disapproved") && `${num(n("disapproved"))} disapproved`, n("pending") && `${num(n("pending"))} pending`]) ??
        "all approved",
    },
  ];
}

const W = 1000;
const H = 40;
const MID = H / 2;
const MAX_HALF = 17;
const MIN_HALF = 3;

function bandPoints(stages: Stage[], source: number): string {
  // Stage centres sit in the middle of equal columns so the labels line up underneath.
  const centers = stages.map((_, i) => ((i + 0.5) * W) / stages.length);
  const half = stages.map((s) => Math.max(MIN_HALF, (s.count / Math.max(1, source)) * MAX_HALF));
  const last = stages.length - 1;
  const top = [[0, MID - half[0]], ...centers.map((x, i) => [x, MID - half[i]]), [W, MID - half[last]]];
  const bottom = [[W, MID + half[last]], ...[...centers].reverse().map((x, i) => [x, MID + half[last - i]]), [0, MID + half[0]]];
  return [...top, ...bottom].map(([x, y]) => `${x},${y.toFixed(1)}`).join(" ");
}

export function FeedLane({
  counts,
  channel,
  effective,
  className,
}: {
  counts: FeedCounts;
  channel: ChannelResults;
  effective: Effective;
  className?: string;
}) {
  const stages = stagesFor(counts, channel);
  const live = effective.status === "on";

  return (
    <div className={cn("w-full", className)}>
      <div className="grid grid-cols-5 text-center">
        {stages.map((s) => (
          <div
            key={s.label}
            className={cn("tabular text-base font-semibold tracking-[-0.01em] sm:text-xl", live ? "text-ink" : "text-ink-3")}
          >
            {num(s.count)}
          </div>
        ))}
      </div>

      <div className="relative my-2 h-10" aria-hidden>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className={cn("absolute inset-0 h-full w-full", live && "lane-band")}>
          <polygon points={bandPoints(stages, counts.source)} className={live ? "fill-brand" : "fill-line-strong"} />
        </svg>
        <div
          className={cn("absolute inset-x-2 top-1/2 h-[2px] -translate-y-1/2", live && "lane-dashes")}
          style={{
            backgroundImage: `repeating-linear-gradient(90deg, ${live ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.7)"} 0 16px, transparent 16px 28px)`,
          }}
        />
      </div>

      <div className="grid grid-cols-5 text-center">
        {stages.map((s) => (
          <div key={s.label} className="px-1">
            <div className="text-xs font-medium text-ink sm:text-sm">{s.label}</div>
            {s.note && <div className="text-[0.7rem] leading-snug text-ink-2 sm:text-xs">{s.note}</div>}
          </div>
        ))}
      </div>

      <p className="sr-only">
        {stages.map((s) => `${s.label}: ${num(s.count)}${s.note ? ` (${s.note})` : ""}`).join(". ")}
      </p>
    </div>
  );
}
