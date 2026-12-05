import { plugin } from "./plugins";
import type { AuditEntry, PluginId, SettingsState, ShopPluginChoice } from "./types";

/*
  Every switch in Settings is one of these actions. Applying one bumps the settings
  revision and records who changed what, where, and the previous value.
*/
export type SettingsAction =
  | { type: "workspace/setPaused"; paused: boolean }
  | { type: "workspace/setPluginAllowed"; pluginId: PluginId; allowed: boolean }
  | { type: "workspace/setPluginDefault"; pluginId: PluginId; defaultOn: boolean }
  | { type: "shop/setPaused"; shopId: string; paused: boolean }
  | { type: "shop/setPlugin"; shopId: string; pluginId: PluginId; choice: ShopPluginChoice }
  | { type: "feed/setPaused"; feedId: string; paused: boolean };

export interface ActionMeta {
  at: string;
  actor: string;
}

export const CHOICE_LABEL: Record<ShopPluginChoice, string> = {
  default: "Use workspace default",
  on: "On",
  off: "Off",
};

const onOff = (v: boolean) => (v ? "On" : "Off");
const pausedLabel = (v: boolean) => (v ? "Paused" : "Active");

export function applySettings(state: SettingsState, action: SettingsAction, meta?: ActionMeta): SettingsState {
  const next = structuredClone(state);
  let entry: Omit<AuditEntry, "id" | "at" | "actor" | "revision"> | null = null;

  switch (action.type) {
    case "workspace/setPaused": {
      // A platform suspension can't be lifted from here; only the owner's own pause changes.
      if (next.workspace.paused === action.paused) return state;
      entry = { scope: "Workspace", setting: "Workspace", from: pausedLabel(next.workspace.paused), to: pausedLabel(action.paused) };
      next.workspace.paused = action.paused;
      break;
    }
    case "workspace/setPluginAllowed": {
      const s = next.workspace.plugins[action.pluginId];
      if (s.allowed === action.allowed) return state;
      entry = {
        scope: "Workspace",
        setting: `${plugin(action.pluginId).name} allowed`,
        from: s.allowed ? "Allowed" : "Not allowed",
        to: action.allowed ? "Allowed" : "Not allowed",
      };
      s.allowed = action.allowed;
      break;
    }
    case "workspace/setPluginDefault": {
      const s = next.workspace.plugins[action.pluginId];
      if (s.defaultOn === action.defaultOn) return state;
      entry = {
        scope: "Workspace",
        setting: `${plugin(action.pluginId).name} default for shops`,
        from: onOff(s.defaultOn),
        to: onOff(action.defaultOn),
      };
      s.defaultOn = action.defaultOn;
      break;
    }
    case "shop/setPaused": {
      const shop = next.shops.find((s) => s.id === action.shopId);
      if (!shop || shop.paused === action.paused) return state;
      entry = { scope: shop.name, setting: "Shop", from: pausedLabel(shop.paused), to: pausedLabel(action.paused) };
      shop.paused = action.paused;
      break;
    }
    case "shop/setPlugin": {
      const shop = next.shops.find((s) => s.id === action.shopId);
      if (!shop) return state;
      const prev = shop.plugins[action.pluginId] ?? "default";
      if (prev === action.choice) return state;
      entry = {
        scope: shop.name,
        setting: plugin(action.pluginId).name,
        from: CHOICE_LABEL[prev],
        to: CHOICE_LABEL[action.choice],
      };
      shop.plugins[action.pluginId] = action.choice;
      break;
    }
    case "feed/setPaused": {
      const feed = next.feeds.find((f) => f.id === action.feedId);
      if (!feed || feed.paused === action.paused) return state;
      entry = { scope: feed.name, setting: "Feed", from: pausedLabel(feed.paused), to: pausedLabel(action.paused) };
      feed.paused = action.paused;
      break;
    }
  }

  next.revision = state.revision + 1;
  if (entry && meta) {
    next.audit = [
      { id: `chg-${next.revision}`, at: meta.at, actor: meta.actor, revision: next.revision, ...entry },
      ...next.audit,
    ].slice(0, 50);
  }
  return next;
}
