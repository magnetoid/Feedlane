import { useState } from "react";
import { Link } from "react-router";
import { PageHeader, Panel, Section } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ALERT_RULES, MEMBERS, type AlertChannel } from "@/data/previews";
import { dateTime, timeAgo } from "@/lib/format";
import { useNotices, type NoticeKind } from "@/state/notices";
import { useScoped } from "@/state/store";

/*
  Preview of alerts: which events send an alert, where alerts go, and the alerts the current
  sample would have sent: the same notices as the inbox in the top bar.
*/

const CHANNEL_LABEL: Record<AlertChannel, string> = { email: "Email", slack: "Slack" };

// Which alert each kind of notice would send. Shops being set up get no alert.
const RULE_FOR: Partial<Record<NoticeKind, string>> = {
  held: "held",
  disapprovals: "disapprovals",
  walmart: "walmart",
  approval: "approval",
};

export function AlertsPage() {
  const { feeds } = useScoped();
  const notices = useNotices(feeds);
  const [on, setOn] = useState(() => Object.fromEntries(ALERT_RULES.map((r) => [r.id, r.on])));
  const recipients = MEMBERS.filter((m) => !m.invited && (m.role === "owner" || m.role === "publisher")).map((m) =>
    m.you ? "you" : m.name,
  );
  const sent = notices.flatMap((n) => {
    const rule = RULE_FOR[n.kind];
    return rule && on[rule] ? [{ ...n, rule }] : [];
  });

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
              {sent.map((s) => {
                const rule = ALERT_RULES.find((r) => r.id === s.rule)!;
                return (
                  <li key={s.id} className="grid gap-1 px-5 py-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:gap-4">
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
              {sent.length === 0 && <li className="px-5 py-6 text-center text-ink-2">Nothing would have been sent.</li>}
            </ul>
          </Panel>
        </Section>
      </div>
    </>
  );
}
