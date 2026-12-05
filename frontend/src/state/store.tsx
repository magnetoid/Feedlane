import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import { initialSettings } from "@/data/sample";
import { applySettings, type SettingsAction } from "@/domain/reducer";
import type { Feed, SettingsState, Shop } from "@/domain/types";

/*
  Browser-side store for the settings switches. It stands in for the Django API: the
  switches and change history persist in localStorage, while counts and timestamps come
  fresh from the sample data on each load.
*/

const STORAGE_KEY = "feedlane.settings.v1";
const SCOPE_KEY = "feedlane.scope.v1";
export const ACTOR = "You";

type Msg = { kind: "apply"; action: SettingsAction; at: string } | { kind: "reset" };

function reducer(state: SettingsState, msg: Msg): SettingsState {
  if (msg.kind === "reset") return initialSettings();
  return applySettings(state, msg.action, { at: msg.at, actor: ACTOR });
}

type Saved = {
  revision: number;
  workspace: Pick<SettingsState["workspace"], "paused" | "plugins">;
  shops: Pick<Shop, "id" | "paused" | "plugins">[];
  feeds: Pick<Feed, "id" | "paused">[];
  audit: SettingsState["audit"];
};

function toSaved(s: SettingsState): Saved {
  return {
    revision: s.revision,
    workspace: { paused: s.workspace.paused, plugins: s.workspace.plugins },
    shops: s.shops.map(({ id, paused, plugins }) => ({ id, paused, plugins })),
    feeds: s.feeds.map(({ id, paused }) => ({ id, paused })),
    audit: s.audit,
  };
}

function load(): SettingsState {
  const fresh = initialSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const saved = JSON.parse(raw) as Saved;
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

interface Store {
  settings: SettingsState;
  apply: (action: SettingsAction) => void;
  /** What the settings would be after an action, without applying it. */
  preview: (action: SettingsAction) => SettingsState;
  reset: () => void;
  /** "all" or a shop id; filters the dashboard to one shop. */
  scope: string;
  setScope: (scope: string) => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [settings, dispatch] = useReducer(reducer, undefined, load);
  const [scope, setScopeState] = useState<string>(() => localStorage.getItem(SCOPE_KEY) ?? "all");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaved(settings)));
  }, [settings]);

  const setScope = useCallback((next: string) => {
    setScopeState(next);
    localStorage.setItem(SCOPE_KEY, next);
  }, []);

  const value = useMemo<Store>(
    () => ({
      settings,
      apply: (action) => dispatch({ kind: "apply", action, at: new Date().toISOString() }),
      preview: (action) => applySettings(settings, action),
      reset: () => dispatch({ kind: "reset" }),
      scope: scope === "all" || settings.shops.some((s) => s.id === scope) ? scope : "all",
      setScope,
    }),
    [settings, scope, setScope],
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
