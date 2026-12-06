import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { registerCatalog } from "@/data/catalog";
import { initialChannel } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { initialSettings, RUNS } from "@/data/sample";
import { applyChannel, confirmedMatches, type ChannelAction, type ChannelState } from "@/domain/channel";
import { applySettings, type SettingsAction } from "@/domain/reducer";
import { applyRules as applyRulesAction, type RulesAction, type RulesState } from "@/domain/rulesets";
import { applyRuns as applyRunsAction, initialRunsState, sourceSnapshotOf, type RunsAction, type RunsState } from "@/domain/runs";
import type { Feed, Run, SettingsState, Shop } from "@/domain/types";

/*
  Browser-side store standing in for the Django API. The settings switches, the rule
  versions and approvals, channel actions (imported exports, Walmart resubmissions),
  decisions on held runs, shops added here and the change history persist in localStorage.
  Feed counts, issues and offers are rebuilt from the sample catalog on each load.
*/

const SETTINGS_KEY = "feedlane.settings.v1";
// v2: the Google template gained ad labels. v3: the sample gained an override. Rules saved
// before a bump start again from the sample.
const RULES_KEY = "feedlane.rules.v3";
const CHANNEL_KEY = "feedlane.channel.v1";
const RUNS_KEY = "feedlane.runs.v1";
const SCOPE_KEY = "feedlane.scope.v1";
export const ACTOR = "You";

type SettingsMsg = { kind: "apply"; action: SettingsAction; at: string } | { kind: "reset" };
type RulesMsg = { kind: "apply"; action: RulesAction; at: string } | { kind: "reset" };
type ChannelMsg = { kind: "apply"; action: ChannelAction; at: string } | { kind: "reset" };
type RunsMsg = { kind: "apply"; action: RunsAction; at: string } | { kind: "reset" };

function settingsReducer(state: SettingsState, msg: SettingsMsg): SettingsState {
  if (msg.kind === "reset") return initialSettings();
  return applySettings(state, msg.action, { at: msg.at, actor: ACTOR });
}

function rulesReducer(state: RulesState, msg: RulesMsg): RulesState {
  if (msg.kind === "reset") return initialRules();
  return applyRulesAction(state, msg.action, { at: msg.at, actor: ACTOR });
}

function channelReducer(state: ChannelState, msg: ChannelMsg): ChannelState {
  if (msg.kind === "reset") return initialChannel();
  return applyChannel(state, msg.action, { at: msg.at, actor: ACTOR });
}

function runsReducer(state: RunsState, msg: RunsMsg): RunsState {
  if (msg.kind === "reset") return initialRunsState();
  return applyRunsAction(state, msg.action, { at: msg.at, actor: ACTOR });
}

type SavedSettings = {
  revision: number;
  workspace: Pick<SettingsState["workspace"], "paused" | "plugins">;
  shops: Pick<Shop, "id" | "paused" | "plugins">[];
  feeds: (Pick<Feed, "id" | "paused"> & Partial<Pick<Feed, "schedule">>)[];
  /** Shops added in the dashboard, and their feeds, saved whole. */
  added?: { shops: Shop[]; feeds: Feed[] };
  audit: SettingsState["audit"];
};

function toSaved(s: SettingsState): SavedSettings {
  const added = s.shops.filter((shop) => shop.addedAt);
  const addedIds = new Set(added.map((shop) => shop.id));
  return {
    revision: s.revision,
    workspace: { paused: s.workspace.paused, plugins: s.workspace.plugins },
    shops: s.shops.filter((shop) => !shop.addedAt).map(({ id, paused, plugins }) => ({ id, paused, plugins })),
    feeds: s.feeds.filter((f) => !addedIds.has(f.shopId)).map(({ id, paused, schedule }) => ({ id, paused, schedule })),
    added: { shops: added, feeds: s.feeds.filter((f) => addedIds.has(f.shopId)) },
    audit: s.audit,
  };
}

/** Shops added here generate their stand-in catalog from the spec they were imported with. */
function registerAddedShops(shops: Shop[]) {
  for (const shop of shops) if (shop.catalog) registerCatalog(shop.id, shop.domain, shop.catalog);
}

function loadSettings(): SettingsState {
  const fresh = initialSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fresh;
    const saved = JSON.parse(raw) as SavedSettings;
    return {
      ...fresh,
      revision: saved.revision,
      audit: saved.audit,
      // Merge plugin by plugin, so plugins added since the settings were saved get their sample values.
      workspace: {
        ...fresh.workspace,
        ...saved.workspace,
        plugins: { ...fresh.workspace.plugins, ...saved.workspace?.plugins },
      },
      shops: [
        ...fresh.shops.map((shop) => {
          const own = saved.shops.find((s) => s.id === shop.id);
          return {
            ...shop,
            ...own,
            plugins: { ...shop.plugins, ...own?.plugins },
          };
        }),
        ...(saved.added?.shops ?? []),
      ],
      feeds: [
        ...fresh.feeds.map((feed) => ({ ...feed, ...saved.feeds.find((f) => f.id === feed.id) })),
        ...(saved.added?.feeds ?? []),
      ],
    };
  } catch {
    return fresh;
  }
}

function loadRules(): RulesState {
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (raw) return JSON.parse(raw) as RulesState;
  } catch {
    // fall through to the sample rules
  }
  return initialRules();
}

function loadChannel(): ChannelState {
  try {
    const raw = localStorage.getItem(CHANNEL_KEY);
    if (raw) return JSON.parse(raw) as ChannelState;
  } catch {
    // fall through to the sample state
  }
  return initialChannel();
}

function loadRuns(): RunsState {
  try {
    const raw = localStorage.getItem(RUNS_KEY);
    if (raw) return JSON.parse(raw) as RunsState;
  } catch {
    // fall through to no decisions
  }
  return initialRunsState();
}

/** Every run, newest first: the sample history, runs rule approvals started, and runs started here, with decisions on held runs. */
function mergeRuns(rules: RulesState, runs: RunsState): Run[] {
  return [...runs.runs, ...rules.runs, ...RUNS]
    .map((r) => (runs.decisions[r.id] ? { ...r, decision: runs.decisions[r.id] } : r))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

interface Store {
  settings: SettingsState;
  apply: (action: SettingsAction) => void;
  /** What the settings would be after an action, without applying it. */
  preview: (action: SettingsAction) => SettingsState;
  rules: RulesState;
  applyRules: (action: RulesAction) => void;
  channel: ChannelState;
  applyChannel: (action: ChannelAction) => void;
  /** Every run, newest first. */
  runs: Run[];
  applyRuns: (action: RunsAction) => void;
  /** Restore the sample settings, rules, channel state and run decisions. */
  reset: () => void;
  /** "all" or a shop id; filters the dashboard to one shop. */
  scope: string;
  setScope: (scope: string) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, dispatchSettings] = useReducer(settingsReducer, undefined, loadSettings);
  const [rules, dispatchRules] = useReducer(rulesReducer, undefined, loadRules);
  const [channel, dispatchChannel] = useReducer(channelReducer, undefined, loadChannel);
  const [runsState, dispatchRuns] = useReducer(runsReducer, undefined, loadRuns);
  const [scope, setScopeState] = useState<string>(() => localStorage.getItem(SCOPE_KEY) ?? "all");

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(toSaved(settings)));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(RULES_KEY, JSON.stringify(rules));
  }, [rules]);

  useEffect(() => {
    localStorage.setItem(CHANNEL_KEY, JSON.stringify(channel));
  }, [channel]);

  useEffect(() => {
    localStorage.setItem(RUNS_KEY, JSON.stringify(runsState));
  }, [runsState]);

  registerAddedShops(settings.shops);
  const runs = useMemo(() => mergeRuns(rules, runsState), [rules, runsState]);
  // Each feed builds from the import its latest published version came from.
  const shown = useMemo<SettingsState>(
    () => ({
      ...settings,
      feeds: settings.feeds.map((f) => {
        const sourceSnapshot = sourceSnapshotOf(runs, f.id);
        const confirmed = confirmedMatches(channel, f.id);
        return {
          ...f,
          ...(sourceSnapshot && { sourceSnapshot }),
          ...(confirmed.length > 0 && { confirmedMatches: confirmed }),
        };
      }),
    }),
    [settings, runs, channel],
  );

  const setScope = useCallback((next: string) => {
    setScopeState(next);
    localStorage.setItem(SCOPE_KEY, next);
  }, []);

  const value = useMemo<Store>(
    () => ({
      settings: shown,
      apply: (action) => dispatchSettings({ kind: "apply", action, at: new Date().toISOString() }),
      preview: (action) => applySettings(settings, action),
      rules,
      applyRules: (action) => dispatchRules({ kind: "apply", action, at: new Date().toISOString() }),
      channel,
      applyChannel: (action) => dispatchChannel({ kind: "apply", action, at: new Date().toISOString() }),
      runs,
      applyRuns: (action) => dispatchRuns({ kind: "apply", action, at: new Date().toISOString() }),
      reset: () => {
        dispatchSettings({ kind: "reset" });
        dispatchRules({ kind: "reset" });
        dispatchChannel({ kind: "reset" });
        dispatchRuns({ kind: "reset" });
      },
      scope: scope === "all" || settings.shops.some((s) => s.id === scope) ? scope : "all",
      setScope,
    }),
    [settings, shown, rules, channel, runs, scope, setScope],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore must be used inside StoreProvider");
  return store;
}

/** Shops and feeds within the current scope. */
export function useScoped() {
  const { settings, scope } = useStore();
  const shops = scope === "all" ? settings.shops : settings.shops.filter((s) => s.id === scope);
  const shopIds = new Set(shops.map((s) => s.id));
  const feeds = settings.feeds.filter((f) => shopIds.has(f.shopId));
  return { shops, feeds, feedIds: new Set(feeds.map((f) => f.id)), scope };
}
