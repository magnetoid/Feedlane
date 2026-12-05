import type { RunStatus, Severity } from "@/data/sample";
import type { OfferStatus } from "@/domain/rules";
import type { RulesetStatus } from "@/domain/rulesets";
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

const OFFER: Record<OfferStatus, { label: string; tone: string }> = {
  valid: { label: "Valid", tone: "bg-live-soft text-live" },
  warning: { label: "Warning", tone: "bg-warn-soft text-warn" },
  invalid: { label: "Invalid", tone: "bg-error-soft text-error" },
  excluded: { label: "Excluded", tone: "bg-paused-soft text-ink-2" },
};

export function OfferPill({ status }: { status: OfferStatus }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[0.7rem] font-medium", OFFER[status].tone)}>
      {OFFER[status].label}
    </span>
  );
}

const RULESET: Record<RulesetStatus, { label: string; tone: string }> = {
  published: { label: "Published", tone: "bg-live-soft text-live" },
  superseded: { label: "Earlier version", tone: "bg-paused-soft text-ink-2" },
  draft: { label: "Draft", tone: "bg-info-soft text-info" },
  pending: { label: "Waiting for approval", tone: "bg-warn-soft text-warn" },
};

export function RulesetPill({ status, className }: { status: RulesetStatus; className?: string }) {
  return (
    <Pill tone={RULESET[status].tone} className={className}>
      {RULESET[status].label}
    </Pill>
  );
}
