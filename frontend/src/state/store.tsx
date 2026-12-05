import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { initialChannel } from "@/data/channel";
import { initialRules } from "@/data/rulesets";
import { initialSettings } from "@/data/sample";
import { applyChannel, type ChannelAction, type ChannelState } from "@/domain/channel";
import { applySettings, type SettingsAction } from "@/domain/reducer";
import { applyRules as applyRulesAction, type RulesAction, type RulesState } from "@/domain/rulesets";
import type { Feed, SettingsState, Shop } from "@/domain/types";

/*
  Browser-side store standing in for the Django API. The settings switches, the rule
  versions and approvals, channel actions (imported exports, Walmart resubmissions) and
  the change history persist in localStorage. Feed counts, issues and offers are rebuilt
  from the sample catalog on each load.
*/

const SETTINGS_KEY = "feedlane.settings.v1";
const RULES_KEY = "feedlane.rules.v1";
const CHANNEL_KEY = "feedlane.channel.v1";
const SCOPE_KEY = "feedlane.scope.v1";
export const ACTOR = "You";

type SettingsMsg = { kind: "apply"; action: SettingsAction; at: string } | { kind: "reset" };
type RulesMsg = { kind: "apply"; action: RulesAction; at: string } | { kind: "reset" };
type ChannelMsg = { kind: "apply"; action: ChannelAction; at: string } | { kind: "reset" };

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

type SavedSettings = {
  revision: number;
  workspace: Pick<SettingsState["workspace"], "paused" | "plugins">;
  shops: Pick<Shop, "id" | "paused" | "plugins">[];
  feeds: Pick<Feed, "id" | "paused">[];
  audit: SettingsState["audit"];
};

function toSaved(s: SettingsState): SavedSettings {
  return {
    revision: s.revision,
    workspace: { paused: s.workspace.paused, plugins: s.workspace.plugins },
    shops: s.shops.map(({ id, paused, plugins }) => ({ id, paused, plugins })),
    feeds: s.feeds.map(({ id, paused }) => ({ id, paused })),
    audit: s.audit,
  };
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
      workspace: { ...fresh.workspace, ...saved.workspace },
      shops: fresh.shops.map((shop) => ({ ...shop, ...saved.shops.find((s) => s.id === shop.id) })),
      feeds: fresh.feeds.map((feed) => ({ ...feed, ...saved.feeds.find((f) => f.id === feed.id) })),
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

interface Store {
  settings: SettingsState;
  apply: (action: SettingsAction) => void;
  /** What the settings would be after an action, without applying it. */
  preview: (action: SettingsAction) => SettingsState;
  rules: RulesState;
  applyRules: (action: RulesAction) => void;
  channel: ChannelState;
  applyChannel: (action: ChannelAction) => void;
  /** Restore the sample settings, rules and channel state. */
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

  const setScope = useCallback((next: string) => {
    setScopeState(next);
    localStorage.setItem(SCOPE_KEY, next);
  }, []);

  const value = useMemo<Store>(
    () => ({
      settings,
      apply: (action) => dispatchSettings({ kind: "apply", action, at: new Date().toISOString() }),
      preview: (action) => applySettings(settings, action),
      rules,
      applyRules: (action) => dispatchRules({ kind: "apply", action, at: new Date().toISOString() }),
      channel,
      applyChannel: (action) => dispatchChannel({ kind: "apply", action, at: new Date().toISOString() }),
      reset: () => {
        dispatchSettings({ kind: "reset" });
        dispatchRules({ kind: "reset" });
        dispatchChannel({ kind: "reset" });
      },
      scope: scope === "all" || settings.shops.some((s) => s.id === scope) ? scope : "all",
      setScope,
    }),
    [settings, rules, channel, scope, setScope],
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
