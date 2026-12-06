import { describe, expect, it } from "vitest";
import { initialChannel } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { initialSettings, RUNS } from "@/data/sample";
import { activityLog } from "./activity";
import { applyChannel } from "./channel";
import { applySettings } from "./reducer";
import { applyRules } from "./rulesets";

const at = new Date().toISOString();
const meta = { at, actor: "You" };
const sources = () => ({ settings: initialSettings(), rules: initialRules(), channel: initialChannel(), runs: RUNS, you: "You" });

describe("activity log", () => {
  it("lists the sample's history newest first, with every event attributed", () => {
    const log = activityLog(sources());
    expect(log.length).toBeGreaterThan(4);
    expect(log.every((e) => e.actor && e.where && e.what)).toBe(true);
    const times = log.map((e) => Date.parse(e.at));
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(new Set(log.map((e) => e.id)).size).toBe(log.length);
  });

  it("puts a schedule change and a pause at the top, tied to the feed's shop", () => {
    const s = sources();
    s.settings = applySettings(s.settings, { type: "feed/setSchedule", feedId: "feed-ib-google", schedule: "Every hour" }, meta);
    const top = activityLog(s)[0];
    expect(top).toMatchObject({ kind: "settings", actor: "You", shopId: "shop-ib", where: "Irving Books on Google US" });
    expect(top.what).toBe("Changed schedule from Every 30 minutes to Every hour");
  });

  it("records a draft, its submission and a Walmart resubmission", () => {
    const s = sources();
    s.rules = applyRules(s.rules, { type: "draft/start", feedId: "feed-outlet-google" }, meta);
    s.rules = applyRules(s.rules, { type: "draft/submit", feedId: "feed-outlet-google", note: "Tidy titles", catalogRevision: 1 }, meta);
    s.channel = applyChannel(s.channel, { type: "walmart/resubmit", feedId: "feed-ib-walmart", keys: ["a", "b"], reason: "resubmit" }, meta);
    const whats = activityLog(s)
      .filter((e) => e.at === at)
      .map((e) => e.what);
    expect(whats).toContain("Started a draft of the rules");
    expect(whats).toContain("Submitted a rule change for approval");
    expect(whats).toContain("Resubmitted 2 SKUs to Walmart");
  });
});
