import { insertRule, type NewRule, type Rule } from "./rules";
import type { Run } from "./types";

/*
  Rule versions and approval.

  Each feed has one published ruleset and its earlier versions. Changes happen in a single
  draft per feed. A draft is submitted for approval; someone with publishing permission
  approves it, which publishes it as the next version, or sends it back with a comment.
  Janus can add rules to a draft but never publishes.
*/

export type RulesetStatus = "published" | "superseded" | "draft" | "pending";

export interface Ruleset {
  id: string;
  feedId: string;
  status: RulesetStatus;
  /** Set once published. */
  version?: number;
  rules: Rule[];
  /** The published version a draft started from. */
  basedOn?: number;
  /** Set when a draft restores an earlier version. */
  restoredFrom?: number;
  author: string;
  createdAt: string;
  updatedAt: string;
  note?: string;
  submittedBy?: string;
  submittedAt?: string;
  /** Catalog revision the approval preview was pinned to. */
  catalogRevision?: number;
  approvedBy?: string;
  approvedAt?: string;
  returned?: { by: string; at: string; comment: string };
}

export interface RulesState {
  rulesets: Ruleset[];
  /** Runs that rule approvals started, newest first. */
  runs: Run[];
  seq: number;
}

export type RulesAction =
  | { type: "draft/start"; feedId: string; fromVersion?: number }
  | { type: "draft/update"; feedId: string; rules: Rule[] }
  | { type: "draft/addRule"; feedId: string; rule: NewRule; position?: "first" | "last" }
  | { type: "draft/removeRule"; feedId: string; ruleId: string }
  | { type: "draft/discard"; feedId: string }
  | { type: "draft/submit"; feedId: string; note: string; catalogRevision: number }
  | { type: "draft/withdraw"; feedId: string }
  | { type: "draft/return"; feedId: string; comment: string }
  | { type: "draft/approve"; feedId: string; feedVersion: number; offers: number }
  /** A new feed's starting rules, approved as its first version. */
  | { type: "ruleset/publishFirst"; feedId: string; rules: Rule[]; template: string; offers: number };

export interface RulesMeta {
  at: string;
  actor: string;
}

/* ---------- Lookups ---------- */

export function publishedRuleset(state: RulesState, feedId: string): Ruleset {
  const rs = state.rulesets.find((r) => r.feedId === feedId && r.status === "published");
  if (!rs) throw new Error(`No published rules for ${feedId}`);
  return rs;
}

/** The draft or the change waiting for approval, if there is one. */
export function openRuleset(state: RulesState, feedId: string): Ruleset | undefined {
  return state.rulesets.find((r) => r.feedId === feedId && (r.status === "draft" || r.status === "pending"));
}

export function rulesetHistory(state: RulesState, feedId: string): Ruleset[] {
  const rank = (r: Ruleset) => (r.status === "pending" || r.status === "draft" ? Infinity : (r.version ?? 0));
  return state.rulesets.filter((r) => r.feedId === feedId).sort((a, b) => rank(b) - rank(a));
}

export function rulesetVersion(state: RulesState, feedId: string, version: number): Ruleset | undefined {
  return state.rulesets.find((r) => r.feedId === feedId && r.version === version);
}

/** The published version a rule first appeared in, or nothing if it's only in a draft so far. */
export function ruleSince(state: RulesState, feedId: string, ruleId: string): Ruleset | undefined {
  return state.rulesets
    .filter((r) => r.feedId === feedId && r.version !== undefined && r.rules.some((rule) => rule.id === ruleId))
    .sort((a, b) => a.version! - b.version!)[0];
}

export function pendingRulesets(state: RulesState): Ruleset[] {
  return state.rulesets.filter((r) => r.status === "pending");
}

/* ---------- Changes ---------- */

const replace = (state: RulesState, target: Ruleset, next: Ruleset): RulesState => ({
  ...state,
  rulesets: state.rulesets.map((r) => (r === target ? next : r)),
});

export function applyRules(state: RulesState, action: RulesAction, meta: RulesMeta): RulesState {
  const open = openRuleset(state, action.feedId);

  switch (action.type) {
    case "draft/start": {
      if (open) return state;
      const published = publishedRuleset(state, action.feedId);
      const source = action.fromVersion !== undefined ? rulesetVersion(state, action.feedId, action.fromVersion) : published;
      if (!source) return state;
      const seq = state.seq + 1;
      const draft: Ruleset = {
        id: `rs-${seq}`,
        feedId: action.feedId,
        status: "draft",
        rules: source.rules,
        basedOn: published.version,
        restoredFrom: source === published ? undefined : source.version,
        author: meta.actor,
        createdAt: meta.at,
        updatedAt: meta.at,
      };
      return { ...state, seq, rulesets: [...state.rulesets, draft] };
    }

    case "draft/update": {
      if (open?.status !== "draft") return state;
      return replace(state, open, { ...open, rules: action.rules, updatedAt: meta.at });
    }

    case "draft/addRule": {
      if (open?.status === "pending") return state;
      const started = open ? state : applyRules(state, { type: "draft/start", feedId: action.feedId }, meta);
      const draft = openRuleset(started, action.feedId)!;
      const seq = started.seq + 1;
      const rule = { ...action.rule, id: `r-${seq}` } as Rule;
      return {
        ...replace(started, draft, { ...draft, rules: insertRule(draft.rules, rule, action.position), updatedAt: meta.at }),
        seq,
      };
    }

    case "draft/removeRule": {
      if (open?.status === "pending") return state;
      const started = open ? state : applyRules(state, { type: "draft/start", feedId: action.feedId }, meta);
      const draft = openRuleset(started, action.feedId)!;
      if (!draft.rules.some((r) => r.id === action.ruleId)) return state;
      return replace(started, draft, { ...draft, rules: draft.rules.filter((r) => r.id !== action.ruleId), updatedAt: meta.at });
    }

    case "draft/discard": {
      if (open?.status !== "draft") return state;
      return { ...state, rulesets: state.rulesets.filter((r) => r !== open) };
    }

    case "draft/submit": {
      if (open?.status !== "draft") return state;
      return replace(state, open, {
        ...open,
        status: "pending",
        note: action.note.trim() || undefined,
        submittedBy: meta.actor,
        submittedAt: meta.at,
        catalogRevision: action.catalogRevision,
        returned: undefined,
      });
    }

    case "draft/withdraw": {
      if (open?.status !== "pending") return state;
      return replace(state, open, { ...open, status: "draft", submittedAt: undefined, submittedBy: undefined });
    }

    case "draft/return": {
      if (open?.status !== "pending") return state;
      return replace(state, open, {
        ...open,
        status: "draft",
        returned: { by: meta.actor, at: meta.at, comment: action.comment.trim() },
      });
    }

    case "ruleset/publishFirst": {
      if (state.rulesets.some((r) => r.feedId === action.feedId)) return state;
      const seq = state.seq + 1;
      const ruleset: Ruleset = {
        id: `rs-${seq}`,
        feedId: action.feedId,
        status: "published",
        version: 1,
        rules: action.rules,
        author: meta.actor,
        createdAt: meta.at,
        updatedAt: meta.at,
        note: `Starting rules from the ${action.template} template.`,
        submittedBy: meta.actor,
        submittedAt: meta.at,
        approvedBy: meta.actor,
        approvedAt: meta.at,
      };
      const run: Run = {
        id: `run-r${seq}`,
        feedId: action.feedId,
        trigger: "Rule change",
        startedAt: meta.at,
        durationSec: 9,
        status: "published",
        version: 1,
        offers: action.offers,
        note: `Approved rules version 1: the ${action.template} template. The feed's first version.`,
      };
      return { seq, runs: [run, ...state.runs], rulesets: [...state.rulesets, ruleset] };
    }

    case "draft/approve": {
      if (open?.status !== "pending") return state;
      const published = publishedRuleset(state, action.feedId);
      const version = Math.max(...state.rulesets.filter((r) => r.feedId === action.feedId).map((r) => r.version ?? 0)) + 1;
      const seq = state.seq + 1;
      const run: Run = {
        id: `run-r${seq}`,
        feedId: action.feedId,
        trigger: "Rule change",
        startedAt: meta.at,
        durationSec: 52,
        status: "published",
        version: action.feedVersion,
        offers: action.offers,
        note: `Approved rules version ${version}${open.note ? `: ${open.note}` : "."}`,
      };
      return {
        seq,
        runs: [run, ...state.runs],
        rulesets: state.rulesets.map((r) => {
          if (r === published) return { ...r, status: "superseded" };
          if (r === open) return { ...r, status: "published", version, approvedBy: meta.actor, approvedAt: meta.at };
          return r;
        }),
      };
    }
  }
}
