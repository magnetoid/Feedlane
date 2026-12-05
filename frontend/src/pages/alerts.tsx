import { useState } from "react";
import { Link } from "react-router";
import { holdSummary } from "@/components/held-run";
import { PageHeader, Panel, Section } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ALERT_RULES, MEMBERS, type AlertChannel } from "@/data/previews";
import { dateTime, plural, timeAgo } from "@/lib/format";
import { useChannelResultsMap } from "@/state/channel";
import { useHeldRuns } from "@/state/runs";
import { useScoped } from "@/state/store";

/*
  Preview of alerts: which events send an alert, where alerts go, and the alerts the current
  sample would have sent, worked out from the same held runs and channel results the rest of
  the dashboard shows.
*/

const CHANNEL_LABEL: Record<AlertChannel, string> = { email: "Email", slack: "Slack" };

interface Sent {
  key: string;
  rule: string;
  at: string;
  title: string;
  detail: string;
  link: string;
}

export function AlertsPage() {
  const { feeds } = useScoped();
  const held = useHeldRuns(feeds);
  const channel = useChannelResultsMap(feeds);
  const [on, setOn] = useState(() => Object.fromEntries(ALERT_RULES.map((r) => [r.id, r.on])));
  const recipients = MEMBERS.filter((m) => !m.invited && (m.role === "owner" || m.role === "publisher")).map((m) =>
    m.you ? "you" : m.name,
  );

  const sent: Sent[] = [
    ...held.map((h) => ({
      key: `held-${h.run.id}`,
      rule: "held",
      at: h.run.startedAt,
      title: `Run held: ${h.feed.name}`,
      detail: `${holdSummary(h)} Version ${h.live.version} stays live until someone decides.`,
      link: `/feeds/${h.feed.id}?tab=runs`,
    })),
    ...feeds.flatMap((f) => {
      const r = channel.get(f.id);
      if (!r) return [];
      if (f.destination === "google-merchant" && (r.counts.disapproved ?? 0) > 0)
        return [
          {
            key: `gd-${f.id}`,
            rule: "disapprovals",
            at: r.asOf,
            title: `Google disapproved ${plural(r.counts.disapproved!, "offer")}: ${f.name}`,
            detail: `${plural(r.groups.length, "reason")}, from the issues export imported then.`,
            link: `/feeds/${f.id}?tab=channel`,
          },
        ];
      if (f.destination === "walmart-us" && (r.counts.rejected ?? 0) > 0)
        return [
          {
            key: `wr-${f.id}`,
            rule: "walmart",
            at: r.asOf,
            title: `Walmart rejected ${plural(r.counts.rejected!, "item")}: ${f.name}`,
            detail: "Fix them and resubmit only those SKUs from the feed's Walmart results.",
            link: `/feeds/${f.id}?tab=channel`,
          },
        ];
      return [];
    }),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <>
      <PageHeader
        title="Alerts"
        description="Hear about what needs you by email or in Slack, instead of finding it on the dashboard."
      />
      <PreviewNote pluginId="alerts" />

      <div className="space-y-10">
        <Section title="What sends an alert">
          <Panel>
            <ul className="divide-y divide-line">
              {ALERT_RULES.map((rule) => (
                <li key={rule.id} className="grid gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_12rem_8rem] md:items-center">
                  <div className="min-w-0">
                    <label htmlFor={`alert-${rule.id}`} className="font-medium text-ink">
                      {rule.title}
                    </label>
                    <p className="max-w-[70ch] text-xs text-ink-2">{rule.detail}</p>
                  </div>
                  <span className="text-ink-2">{rule.channels.map((c) => CHANNEL_LABEL[c]).join(" and ")}</span>
                  <div className="flex items-center gap-2.5 md:justify-end">
                    <Switch
                      id={`alert-${rule.id}`}
                      checked={on[rule.id]}
                      onCheckedChange={(v) => setOn((o) => ({ ...o, [rule.id]: v }))}
                    />
                    <span className="w-6 text-ink-2">{on[rule.id] ? "On" : "Off"}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </Section>

        <Section title="Where alerts go">
          <Panel>
            <ul className="divide-y divide-line">
              <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="font-medium text-ink">Email</p>
                  <p className="text-ink-2">To {recipients.join(" and ")}, the people who can publish.</p>
                </div>
                <Link to="/team" className="text-brand underline-offset-4 hover:underline">
                  See the team
                </Link>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="font-medium text-ink">Slack</p>
                  <p className="text-ink-2">
                    Not connected. Connecting opens Slack, where you approve Feedlane for one channel; there's no key to paste.
                  </p>
                </div>
                <Button variant="outline" disabled>
                  Connect Slack
                </Button>
              </li>
            </ul>
          </Panel>
        </Section>

        <Section
          title="What would have been sent"
          description="Alerts for what's happening in the sample now, newest first. Alerts switched off above are left out."
        >
          <Panel>
            <ul className="divide-y divide-line">
              {sent.filter((s) => on[s.rule]).map((s) => {
                const rule = ALERT_RULES.find((r) => r.id === s.rule)!;
                return (
                  <li key={s.key} className="grid gap-1 px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-4">
                    <span className="text-ink-2" title={dateTime(s.at)}>
                      {timeAgo(s.at)}
                    </span>
                    <div className="min-w-0">
                      <Link to={s.link} className="font-medium text-ink underline-offset-4 hover:underline">
                        {s.title}
                      </Link>
                      <p className="text-ink-2">{s.detail}</p>
                    </div>
                    <span className="text-xs text-ink-2">{rule.channels.map((c) => CHANNEL_LABEL[c]).join(" and ")}</span>
                  </li>
                );
              })}
              {sent.filter((s) => on[s.rule]).length === 0 && <li className="px-5 py-6 text-center text-ink-2">Nothing would have been sent.</li>}
            </ul>
          </Panel>
        </Section>
      </div>
    </>
  );
}
