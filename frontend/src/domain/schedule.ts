import type { Feed } from "./types";

/*
  How often a feed regenerates. A hosted file is rebuilt on a timer; an API feed sends each
  product change as it happens and re-checks everything on a timer, to catch missed changes.
  A feed stores the option's label, as the API will return it.
*/

export interface ScheduleOption {
  label: string;
  /** Minutes between runs, or between reconciliations for an API feed. */
  minutes: number;
  note: string;
}

const HOSTED: ScheduleOption[] = [
  { label: "Every 15 minutes", minutes: 15, note: "For catalogs where price or stock changes through the day." },
  { label: "Every 30 minutes", minutes: 30, note: "The default. Fresh enough for most shops." },
  { label: "Every hour", minutes: 60, note: "Fewer imports from the shop." },
  { label: "Every 6 hours", minutes: 360, note: "For catalogs that change a few times a day." },
  { label: "Once a day", minutes: 1440, note: "For catalogs that rarely change. Price and stock can be up to a day old." },
];

const API: ScheduleOption[] = [
  { label: "On change, reconciled hourly", minutes: 60, note: "The default. Changes go out as they happen, with a full check every hour." },
  { label: "On change, reconciled every 6 hours", minutes: 360, note: "Changes go out as they happen, with a full check four times a day." },
  { label: "On change, reconciled daily", minutes: 1440, note: "Changes go out as they happen. A missed change can take a day to be caught." },
];

export const scheduleOptions = (delivery: Feed["delivery"]): ScheduleOption[] => (delivery === "api" ? API : HOSTED);

export function scheduleOption(feed: Pick<Feed, "delivery" | "schedule">): ScheduleOption | undefined {
  return scheduleOptions(feed.delivery).find((o) => o.label === feed.schedule);
}

/** When the next timed run is due: the first slot after now, counted from the last run. */
export function nextRunAt(feed: Pick<Feed, "delivery" | "schedule">, lastRunAt: string, now = Date.now()): string | undefined {
  const option = scheduleOption(feed);
  if (!option) return undefined;
  const step = option.minutes * 60_000;
  const last = Date.parse(lastRunAt);
  const slots = Math.max(1, Math.ceil((now - last) / step));
  return new Date(last + slots * step).toISOString();
}
