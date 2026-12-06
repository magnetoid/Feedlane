import { useMemo, useSyncExternalStore } from "react";
import { holdSummary } from "@/components/held-run";
import { shopsInSetup } from "@/domain/setup";
import type { Feed } from "@/domain/types";
import { plural } from "@/lib/format";
import { useChannelResultsMap } from "./channel";
import { useHeldRuns } from "./runs";
import { ACTOR, useScoped, useStore } from "./store";

/*
  What needs someone's attention, worked out from the same state the rest of the dashboard
  shows: held runs, rule changes waiting for approval or sent back, channel problems and shops
  still being set up. Each notice's id changes when what it reports changes, so a newer export
  with a different number of disapprovals comes back as new even after the last one was read.
  Channel notices are keyed by count, not time: the sample's results are timed from page load.
*/

export type NoticeKind = "held" | "approval" | "returned" | "disapprovals" | "walmart" | "setup";

export interface Notice {
  id: string;
  kind: NoticeKind;
  at: string;
  title: string;
  detail: string;
  link: string;
}

export function useNotices(feeds?: Feed[]): Notice[] {
  const { settings, rules } = useStore();
  const scoped = useScoped();
  const list = feeds ?? scoped.feeds;
  const held = useHeldRuns(list);
  const channel = useChannelResultsMap(list);

  return useMemo(() => {
    const ids = new Set(list.map((f) => f.id));
    const feedName = (id: string) => list.find((f) => f.id === id)?.name ?? id;
    const notices: Notice[] = [];

    for (const h of held) {
      notices.push({
        id: `held:${h.run.id}`,
        kind: "held",
        at: h.run.startedAt,
        title: `Run held: ${h.feed.name}`,
        detail: `${holdSummary(h)} Version ${h.live.version} stays live until someone decides.`,
        link: `/feeds/${h.feed.id}?tab=runs`,
      });
    }

    for (const rs of rules.rulesets) {
      if (!ids.has(rs.feedId)) continue;
      if (rs.status === "pending" && rs.submittedAt) {
        notices.push({
          id: `approval:${rs.id}:${rs.submittedAt}`,
          kind: "approval",
          at: rs.submittedAt,
          title: `Rule change waiting for approval: ${feedName(rs.feedId)}`,
          detail: `${rs.submittedBy === ACTOR ? "You" : rs.submittedBy} submitted it${rs.note ? `: ${rs.note}` : "."}`,
          link: "/approvals",
        });
      }
      if (rs.status === "draft" && rs.returned) {
        notices.push({
          id: `returned:${rs.id}:${rs.returned.at}`,
          kind: "returned",
          at: rs.returned.at,
          title: `Rule change sent back: ${feedName(rs.feedId)}`,
          detail: rs.returned.comment ? `${rs.returned.by === ACTOR ? "You" : rs.returned.by}: ${rs.returned.comment}` : "Sent back without a comment.",
          link: `/feeds/${rs.feedId}?tab=rules`,
        });
      }
    }

    for (const f of list) {
      const r = channel.get(f.id);
      if (!r) continue;
      const disapproved = r.counts.disapproved ?? 0;
      const rejected = r.counts.rejected ?? 0;
      if (f.destination === "google-merchant" && disapproved > 0) {
        notices.push({
          id: `disapprovals:${f.id}:${disapproved}`,
          kind: "disapprovals",
          at: r.asOf,
          title: `Google disapproved ${plural(disapproved, "offer")}: ${f.name}`,
          detail: `${plural(r.groups.length, "reason")}, from the Merchant Center export imported then.`,
          link: `/feeds/${f.id}?tab=channel`,
        });
      }
      const unpublished = r.counts.unpublished ?? 0;
      if (f.destination === "walmart-us" && unpublished > 0) {
        notices.push({
          id: `walmart-unpublished:${f.id}:${unpublished}`,
          kind: "walmart",
          at: r.asOf,
          title: `Walmart unpublished ${plural(unpublished, "listing")}: ${f.name}`,
          detail: "They were accepted, but shoppers can't see them. The feed's Walmart results give the reason for each.",
          link: `/feeds/${f.id}?tab=channel`,
        });
      }
      if (f.destination === "walmart-us" && rejected > 0) {
        notices.push({
          id: `walmart:${f.id}:${rejected}`,
          kind: "walmart",
          at: r.asOf,
          title: `Walmart rejected ${plural(rejected, "item")}: ${f.name}`,
          detail: "Fix them and resubmit only those SKUs from the feed's Walmart results.",
          link: `/feeds/${f.id}?tab=channel`,
        });
      }
    }

    const shopIds = new Set(list.map((f) => f.shopId));
    for (const { shop, progress } of shopsInSetup(settings)) {
      if (feeds && !shopIds.has(shop.id)) continue;
      if (!feeds && !scoped.shops.includes(shop)) continue;
      const left = progress.total - progress.done;
      notices.push({
        id: `setup:${shop.id}:${progress.done}`,
        kind: "setup",
        at: shop.addedAt ?? new Date(0).toISOString(),
        title: `Finish setting up ${shop.name}`,
        detail: `${plural(left, "step")} left, such as approving each feed's starting rules.`,
        link: `/shops/${shop.id}/setup`,
      });
    }

    return notices.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [list, held, channel, rules, settings, scoped.shops, feeds]);
}

/* ---------- Which notices have been read, saved in this browser ---------- */

const READ_KEY = "feedlane.notices.read.v1";
const listeners = new Set<() => void>();
let read: Set<string> = load();

function load(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(READ_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

function save(next: Set<string>) {
  read = next;
  localStorage.setItem(READ_KEY, JSON.stringify([...next]));
  for (const l of listeners) l();
}

export function markRead(ids: string[]) {
  if (ids.every((id) => read.has(id))) return;
  save(new Set([...read, ...ids]));
}

/** Forget what was read, as when the sample data is restored. */
export function clearRead() {
  save(new Set());
}

export function useReadNotices(): Set<string> {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => read,
  );
}
