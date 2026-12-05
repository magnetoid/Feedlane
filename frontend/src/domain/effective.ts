import { plugin, PLUGIN_IDS } from "./plugins";
import type { Effective, Feed, PluginId, SettingsState, Shop, Workspace } from "./types";

/*
  Effective state: what actually applies once every level has had its say.

  Order of precedence, from the plan:
    workspace → shop → plugin in the shop → feed.
  A paused parent or a workspace plugin ban wins over an enabled child. Every result carries
  a reason so the UI can show it next to the saved choice.
*/

export const REASONS = {
  active: "Active",
  live: "Live",
  suspended: "Suspended by the platform",
  workspacePaused: "Paused by workspace",
  shopPaused: "Shop paused",
  feedPaused: "Feed paused",
  notAllowed: "Not allowed in this workspace",
  offByDefault: "Off by workspace default",
  offForShop: "Turned off for this shop",
  onByDefault: "On by workspace default",
  onForShop: "Turned on for this shop",
  notReleased: "Coming in a later release",
} as const;

export function workspaceState(ws: Workspace): Effective {
  if (ws.suspended) return { status: "paused", reason: REASONS.suspended };
  if (ws.paused) return { status: "paused", reason: REASONS.workspacePaused };
  return { status: "on", reason: REASONS.active };
}

export function shopState(ws: Workspace, shop: Shop): Effective {
  const parent = workspaceState(ws);
  if (parent.status !== "on") return parent;
  if (shop.paused) return { status: "paused", reason: REASONS.shopPaused };
  return { status: "on", reason: REASONS.active };
}

export function pluginState(ws: Workspace, shop: Shop, id: PluginId, seen: PluginId[] = []): Effective {
  const def = plugin(id);
  const wsSetting = ws.plugins[id];
  const choice = shop.plugins[id] ?? "default";

  // 1. A workspace ban beats anything the shop chose.
  if (!wsSetting.allowed) return { status: "off", reason: REASONS.notAllowed };

  // 2. The shop's own choice, falling back to the workspace default.
  const enabled = choice === "default" ? wsSetting.defaultOn : choice === "on";
  if (!enabled) {
    return { status: "off", reason: choice === "default" ? REASONS.offByDefault : REASONS.offForShop };
  }

  // 3. A paused workspace or shop pauses everything inside it.
  const parent = shopState(ws, shop);
  if (parent.status !== "on") return { status: "paused", reason: parent.reason };

  // 4. Plugins that aren't released yet wait, switched on, for their release.
  if (def.stage !== "available") return { status: "waiting", reason: REASONS.notReleased };

  // 5. Its own connection, if it needs one.
  if (def.connection) {
    const conn = shop.connections[id] ?? "missing";
    if (conn === "missing") return { status: "blocked", reason: `${def.connection.label} required` };
    if (conn === "expired") return { status: "blocked", reason: `${def.connection.label} expired` };
  }

  // 6. Plugins it depends on, such as the source a destination reads from.
  for (const dep of def.requires) {
    if (seen.includes(dep)) continue;
    const depState = pluginState(ws, shop, dep, [...seen, id]);
    if (depState.status === "off") {
      return { status: "blocked", reason: `${plugin(dep).shortName} is off for this shop` };
    }
    if (depState.status !== "on") return { status: "blocked", reason: depState.reason };
  }

  return { status: "on", reason: choice === "default" ? REASONS.onByDefault : REASONS.onForShop };
}

export function feedState(ws: Workspace, shop: Shop, feed: Feed): Effective {
  const dest = pluginState(ws, shop, feed.destination);
  const name = plugin(feed.destination).shortName;

  if (dest.status === "paused") return dest;
  if (dest.status === "off") {
    return {
      status: "off",
      reason: dest.reason === REASONS.notAllowed ? `${name} isn't allowed in this workspace` : `${name} is off for this shop`,
    };
  }
  if (dest.status === "blocked") return dest;
  if (feed.paused) return { status: "paused", reason: REASONS.feedPaused };
  return { status: "on", reason: REASONS.live };
}

/* Convenience lookups over the whole settings state. */

export function shopById(state: SettingsState, shopId: string): Shop {
  const shop = state.shops.find((s) => s.id === shopId);
  if (!shop) throw new Error(`Unknown shop: ${shopId}`);
  return shop;
}

export function effectiveShop(state: SettingsState, shopId: string): Effective {
  return shopState(state.workspace, shopById(state, shopId));
}

export function effectivePlugin(state: SettingsState, shopId: string, id: PluginId): Effective {
  return pluginState(state.workspace, shopById(state, shopId), id);
}

export function effectiveFeed(state: SettingsState, feedId: string): Effective {
  const feed = state.feeds.find((f) => f.id === feedId);
  if (!feed) throw new Error(`Unknown feed: ${feedId}`);
  return feedState(state.workspace, shopById(state, feed.shopId), feed);
}

/*
  Impact of a change: everything whose effective state differs between two settings states.
  Settings shows this before a change is applied, so the merchant sees which shops,
  plugins and feeds it reaches.
*/
export interface Change<T> {
  item: T;
  from: Effective;
  to: Effective;
}

export interface Impact {
  shops: Change<Shop>[];
  plugins: Change<{ shop: Shop; pluginId: PluginId }>[];
  feeds: Change<Feed>[];
}

export function impactOf(before: SettingsState, after: SettingsState): Impact {
  const impact: Impact = { shops: [], plugins: [], feeds: [] };
  const differs = (a: Effective, b: Effective) => a.status !== b.status;

  for (const shop of after.shops) {
    const from = effectiveShop(before, shop.id);
    const to = effectiveShop(after, shop.id);
    if (differs(from, to)) impact.shops.push({ item: shop, from, to });

    for (const pluginId of PLUGIN_IDS) {
      const pFrom = effectivePlugin(before, shop.id, pluginId);
      const pTo = effectivePlugin(after, shop.id, pluginId);
      if (differs(pFrom, pTo)) impact.plugins.push({ item: { shop, pluginId }, from: pFrom, to: pTo });
    }
  }

  for (const feed of after.feeds) {
    const from = effectiveFeed(before, feed.id);
    const to = effectiveFeed(after, feed.id);
    if (differs(from, to)) impact.feeds.push({ item: feed, from, to });
  }

  return impact;
}

export function isEmptyImpact(impact: Impact): boolean {
  return impact.shops.length + impact.plugins.length + impact.feeds.length === 0;
}
