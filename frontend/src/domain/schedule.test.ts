import { describe, expect, it } from "vitest";
import { initialSettings } from "@/data/sample";
import { applySettings } from "./reducer";
import { nextRunAt, scheduleOption, scheduleOptions } from "./schedule";

const now = Date.parse("2026-12-06T12:00:00Z");
const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString();

describe("feed schedules", () => {
  it("knows every schedule the sample feeds use", () => {
    for (const feed of initialSettings().feeds) expect(scheduleOption(feed)).toBeDefined();
  });

  it("offers timers for hosted files and reconciliation for API feeds", () => {
    expect(scheduleOptions("hosted-xml").every((o) => o.label.startsWith("Every") || o.label === "Once a day")).toBe(true);
    expect(scheduleOptions("api").every((o) => o.label.startsWith("On change"))).toBe(true);
  });

  it("puts the next run one interval after the last", () => {
    const feed = { delivery: "hosted-xml", schedule: "Every 30 minutes" } as const;
    expect(nextRunAt(feed, minutesAgo(6), now)).toBe(new Date(now + 24 * 60_000).toISOString());
  });

  it("skips slots that have passed", () => {
    const feed = { delivery: "hosted-xml", schedule: "Every 30 minutes" } as const;
    expect(nextRunAt(feed, minutesAgo(190), now)).toBe(new Date(now + 20 * 60_000).toISOString());
  });

  it("records a schedule change with the previous value", () => {
    const before = initialSettings();
    const after = applySettings(
      before,
      { type: "feed/setSchedule", feedId: "feed-ib-google", schedule: "Every hour" },
      { at: minutesAgo(0), actor: "You" },
    );
    expect(after.feeds.find((f) => f.id === "feed-ib-google")!.schedule).toBe("Every hour");
    expect(after.audit[0]).toMatchObject({ setting: "Schedule", from: "Every 30 minutes", to: "Every hour" });
    expect(after.revision).toBe(before.revision + 1);
  });

  it("refuses a schedule the feed's delivery doesn't offer", () => {
    const before = initialSettings();
    expect(applySettings(before, { type: "feed/setSchedule", feedId: "feed-ib-google", schedule: "On change, reconciled daily" })).toBe(before);
  });
});
