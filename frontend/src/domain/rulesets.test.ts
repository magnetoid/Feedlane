import { describe, expect, it } from "vitest";
import { initialRules, JANUS_PROPOSALS } from "@/data/rulesets";
import { applyRules, openRuleset, publishedRuleset, rulesetHistory, type RulesAction, type RulesState } from "./rulesets";

const meta = { at: "2026-12-05T12:00:00.000Z", actor: "You" };
const run = (state: RulesState, ...actions: RulesAction[]) => actions.reduce((s, a) => applyRules(s, a, meta), state);
const FEED = "feed-ib-google";
const gtinRule = JANUS_PROPOSALS.find((p) => p.code === "gtin_missing")!.rule;

describe("drafts", () => {
  it("starts a draft from the published rules", () => {
    const s = run(initialRules(), { type: "draft/start", feedId: FEED });
    const draft = openRuleset(s, FEED)!;
    expect(draft).toMatchObject({ status: "draft", basedOn: 3, author: "You" });
    expect(draft.rules).toEqual(publishedRuleset(s, FEED).rules);
  });

  it("keeps one draft per feed", () => {
    const s = run(initialRules(), { type: "draft/start", feedId: FEED }, { type: "draft/start", feedId: FEED });
    expect(s.rulesets.filter((r) => r.feedId === FEED && r.status === "draft")).toHaveLength(1);
  });

  it("a Janus rule starts a draft if there isn't one, and never publishes", () => {
    const s = run(initialRules(), { type: "draft/addRule", feedId: FEED, rule: gtinRule });
    expect(openRuleset(s, FEED)?.rules.some((r) => r.origin === "janus")).toBe(true);
    expect(publishedRuleset(s, FEED).version).toBe(3);
  });

  it("restoring an earlier version starts a draft with its rules", () => {
    const s = run(initialRules(), { type: "draft/start", feedId: FEED, fromVersion: 1 });
    const draft = openRuleset(s, FEED)!;
    expect(draft.restoredFrom).toBe(1);
    expect(draft.basedOn).toBe(3);
    expect(draft.rules.some((r) => r.kind === "exclude")).toBe(false);
  });

  it("discards a draft", () => {
    const s = run(initialRules(), { type: "draft/start", feedId: FEED }, { type: "draft/discard", feedId: FEED });
    expect(openRuleset(s, FEED)).toBeUndefined();
  });
});

describe("approval", () => {
  const submitted = () =>
    run(
      initialRules(),
      { type: "draft/addRule", feedId: FEED, rule: gtinRule },
      { type: "draft/submit", feedId: FEED, note: "Use ISBN as GTIN", catalogRevision: 4182 },
    );

  it("a submitted change can't be edited", () => {
    const s = submitted();
    const before = openRuleset(s, FEED)!.rules;
    const after = run(s, { type: "draft/update", feedId: FEED, rules: [] });
    expect(openRuleset(after, FEED)!.rules).toBe(before);
    expect(run(s, { type: "draft/addRule", feedId: FEED, rule: gtinRule })).toBe(s);
  });

  it("approving publishes the next version and supersedes the old one", () => {
    const s = run(submitted(), { type: "draft/approve", feedId: FEED, feedVersion: 213, offers: 1188 });
    const published = publishedRuleset(s, FEED);
    expect(published).toMatchObject({ version: 4, approvedBy: "You", note: "Use ISBN as GTIN", catalogRevision: 4182 });
    expect(rulesetHistory(s, FEED).map((r) => [r.version, r.status])).toEqual([
      [4, "published"],
      [3, "superseded"],
      [2, "superseded"],
      [1, "superseded"],
    ]);
    expect(s.runs[0]).toMatchObject({ feedId: FEED, trigger: "Rule change", version: 213, offers: 1188 });
    expect(openRuleset(s, FEED)).toBeUndefined();
  });

  it("sending back returns it to a draft with the comment", () => {
    const s = run(submitted(), { type: "draft/return", feedId: FEED, comment: "Check the six flagged first" });
    expect(openRuleset(s, FEED)).toMatchObject({ status: "draft", returned: { comment: "Check the six flagged first" } });
    expect(publishedRuleset(s, FEED).version).toBe(3);
  });

  it("withdrawing returns it to a draft without a comment", () => {
    const s = run(submitted(), { type: "draft/withdraw", feedId: FEED });
    expect(openRuleset(s, FEED)).toMatchObject({ status: "draft" });
    expect(openRuleset(s, FEED)?.returned).toBeUndefined();
  });

  it("leaves other feeds alone", () => {
    const before = submitted();
    const s = run(before, { type: "draft/approve", feedId: FEED, feedVersion: 213, offers: 1188 });
    expect(publishedRuleset(s, "feed-ib-walmart")).toBe(publishedRuleset(before, "feed-ib-walmart"));
  });
});
