import type { ChannelState } from "./channel";
import type { RulesState } from "./rulesets";
import type { Run, SettingsState } from "./types";

/*
  Who did what, across the workspace: one list drawn from the records each part of Feedlane
  already keeps. Setting changes come from the settings history, rule changes from the rule
  versions, channel actions from imports and resubmissions, and decisions from held runs.
  Runs Feedlane starts itself aren't here; they're in the run history.
*/

export type ActivityKind = "rules" | "settings" | "channel" | "runs";

export const ACTIVITY_KIND: Record<ActivityKind, string> = {
  rules: "Rules",
  settings: "Settings",
  channel: "Channels",
  runs: "Held runs",
};

export interface ActivityEvent {
  id: string;
  at: string;
  actor: string;
  kind: ActivityKind;
  /** The shop, feed or workspace it happened in, as text. */
  where: string;
  /** Set when it belongs to one shop; workspace-wide events have none. */
  shopId?: string;
  what: string;
  detail?: string;
  link?: string;
}

export interface ActivitySources {
  settings: SettingsState;
  rules: RulesState;
  channel: ChannelState;
  runs: Run[];
  /** Who made the changes recorded without a name: the person signed in. */
  you: string;
}


export function activityLog({ settings, rules, channel, runs, you }: ActivitySources): ActivityEvent[] {
  const feed = (id: string) => settings.feeds.find((f) => f.id === id);
  const events: ActivityEvent[] = [];

  for (const e of settings.audit) {
    const ownFeed = settings.feeds.find((f) => f.name === e.scope);
    const shop = settings.shops.find((s) => s.name === e.scope);
    events.push({
      id: `settings:${e.id}`,
      at: e.at,
      actor: e.actor,
      kind: "settings",
      where: e.scope,
      shopId: ownFeed?.shopId ?? shop?.id,
      what: `Changed ${e.setting === e.scope ? "it" : lowerFirst(e.setting)} from ${e.from} to ${e.to}`,
      detail: `Settings revision ${e.revision}`,
      link: ownFeed ? `/feeds/${ownFeed.id}` : "#settings/changes",
    });
  }

  for (const rs of rules.rulesets) {
    const f = feed(rs.feedId);
    if (!f) continue;
    const base = { kind: "rules" as const, where: f.name, shopId: f.shopId };
    const versions = `/feeds/${f.id}?tab=versions`;
    const open = rs.status === "draft" || rs.status === "pending";

    if (open) {
      events.push({
        ...base,
        id: `rules:${rs.id}:draft`,
        at: rs.createdAt,
        actor: rs.author,
        what: rs.restoredFrom ? `Started a draft that restores rules version ${rs.restoredFrom}` : "Started a draft of the rules",
        link: `/feeds/${f.id}?tab=rules`,
      });
    }
    if (rs.returned) {
      events.push({
        ...base,
        id: `rules:${rs.id}:returned:${rs.returned.at}`,
        at: rs.returned.at,
        actor: rs.returned.by,
        what: "Sent a rule change back",
        detail: rs.returned.comment || undefined,
        link: `/feeds/${f.id}?tab=rules`,
      });
    }
    // Someone who approves their own change did one thing, not two: only the approval is listed.
    if (rs.submittedAt && rs.submittedBy && !(rs.approvedAt && rs.approvedBy === rs.submittedBy)) {
      events.push({
        ...base,
        id: `rules:${rs.id}:submitted:${rs.submittedAt}`,
        at: rs.submittedAt,
        actor: rs.submittedBy,
        what: "Submitted a rule change for approval",
        detail: rs.note,
        link: open ? "/approvals" : versions,
      });
    }
    if (rs.approvedAt && rs.approvedBy && rs.version !== undefined) {
      events.push({
        ...base,
        id: `rules:${rs.id}:approved`,
        at: rs.approvedAt,
        actor: rs.approvedBy,
        what: `Approved and published rules version ${rs.version}`,
        detail: rs.note,
        link: versions,
      });
    }
  }

  for (const [feedId, imp] of Object.entries(channel.imports)) {
    const f = feed(feedId);
    if (!f) continue;
    events.push({
      id: `channel:import:${feedId}:${imp.importedAt}`,
      at: imp.importedAt,
      actor: imp.importedBy,
      kind: "channel",
      where: f.name,
      shopId: f.shopId,
      what: "Imported a Merchant Center issues export",
      link: `/feeds/${f.id}?tab=channel`,
    });
  }

  for (const sub of channel.submissions) {
    const f = feed(sub.feedId);
    if (!f) continue;
    events.push({
      id: `channel:${sub.id}`,
      at: sub.submittedAt,
      actor: you,
      kind: "channel",
      where: f.name,
      shopId: f.shopId,
      what:
        sub.kind === "item_match" && !sub.reason
          ? `Confirmed a Walmart match for ${sub.keys?.join(", ")}`
          : `${sub.reason === "retry" ? "Retried" : "Resubmitted"} ${sub.items} ${sub.items === 1 ? "SKU" : "SKUs"} to Walmart`,
      detail: `Walmart feed ${sub.walmartFeedId}`,
      link: `/feeds/${f.id}?tab=channel`,
    });
  }

  // Confirmed matches are listed above, as the submission each one made.
  for (const [feedId, decisions] of Object.entries(channel.matches ?? {})) {
    const f = feed(feedId);
    if (!f) continue;
    for (const [key, d] of Object.entries(decisions)) {
      if (d.decision !== "rejected") continue;
      events.push({
        id: `channel:match:${feedId}:${key}`,
        at: d.at,
        actor: d.by,
        kind: "channel",
        where: f.name,
        shopId: f.shopId,
        what: `Rejected the Walmart match for ${key}`,
        link: `/feeds/${f.id}?tab=connector`,
      });
    }
  }

  for (const run of runs) {
    const f = feed(run.feedId);
    if (!f || !run.decision) continue;
    events.push({
      id: `runs:${run.id}`,
      at: run.decision.at,
      actor: run.decision.by,
      kind: "runs",
      where: f.name,
      shopId: f.shopId,
      what:
        run.decision.decision === "published"
          ? `Published a held run as version ${run.decision.version}`
          : "Kept the live version after a run was held",
      detail: run.note,
      link: `/feeds/${f.id}?tab=runs`,
    });
  }

  return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Setting names start a sentence in the settings history; here they sit inside one. Product names keep their capital. */
function lowerFirst(setting: string): string {
  return /^(Feed|Shop|Schedule|Workspace)\b/.test(setting) ? setting[0].toLowerCase() + setting.slice(1) : setting;
}
