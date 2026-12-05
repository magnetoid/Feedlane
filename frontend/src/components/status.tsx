import type { RunStatus, Severity } from "@/data/sample";
import type { Effective, EffectiveStatus } from "@/domain/types";
import { cn } from "@/lib/utils";

/*
  Status pills. Colour always comes with a text label, and each colour means one thing:
  green live, grey paused or off, red blocked or failing, amber warning.
*/

type Kind = "feed" | "shop" | "plugin" | "workspace";

const ON_LABEL: Record<Kind, string> = { feed: "Live", shop: "Active", plugin: "On", workspace: "Active" };

const TONE: Record<EffectiveStatus, string> = {
  on: "bg-live-soft text-live",
  paused: "bg-paused-soft text-paused",
  off: "bg-paused-soft text-ink-2",
  blocked: "bg-error-soft text-error",
};

const OTHER_LABEL: Record<Exclude<EffectiveStatus, "on">, string> = {
  paused: "Paused",
  off: "Off",
  blocked: "Blocked",
};

function Pill({ tone, children, className }: { tone: string; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap",
        tone,
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function StatusPill({ status, kind, className }: { status: EffectiveStatus; kind: Kind; className?: string }) {
  return (
    <Pill tone={TONE[status]} className={className}>
      {status === "on" ? ON_LABEL[kind] : OTHER_LABEL[status]}
    </Pill>
  );
}

/** The effective state with the reason next to it, as Settings shows it. */
export function EffectiveState({
  effective,
  kind,
  className,
}: {
  effective: Effective;
  kind: Kind;
  className?: string;
}) {
  const label = effective.status === "on" ? ON_LABEL[kind] : OTHER_LABEL[effective.status];
  const showReason = effective.reason !== label && effective.reason !== "Active";
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1", className)}>
      <StatusPill status={effective.status} kind={kind} />
      {showReason && <span className="text-xs text-ink-2">{effective.reason}</span>}
    </div>
  );
}

export function SeverityPill({ severity }: { severity: Severity }) {
  return severity === "error" ? (
    <Pill tone="bg-error-soft text-error">Error</Pill>
  ) : (
    <Pill tone="bg-warn-soft text-warn">Warning</Pill>
  );
}

const RUN: Record<RunStatus, { label: string; tone: string }> = {
  published: { label: "Published", tone: "bg-live-soft text-live" },
  "no-change": { label: "No change", tone: "bg-paused-soft text-ink-2" },
  held: { label: "Held", tone: "bg-warn-soft text-warn" },
  failed: { label: "Failed", tone: "bg-error-soft text-error" },
  processing: { label: "Processing", tone: "bg-info-soft text-info" },
};

export function RunPill({ status }: { status: RunStatus }) {
  return <Pill tone={RUN[status].tone}>{RUN[status].label}</Pill>;
}
