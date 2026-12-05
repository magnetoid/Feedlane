import type { PluginDef, PluginId } from "./types";

/*
  The plugin registry. In the product each plugin registers itself with an ID, version,
  category, config schema, dependencies and capabilities; the registry drives Settings.
  These four are the MVP's first-party plugins.
*/
export const PLUGINS: PluginDef[] = [
  {
    id: "woocommerce",
    name: "WooCommerce",
    shortName: "WooCommerce",
    category: "source",
    version: "0.1.0",
    summary: "Imports products and variants through a read-only connection.",
    requires: [],
    connection: { label: "WooCommerce connection" },
  },
  {
    id: "google-merchant",
    name: "Google Merchant Center",
    shortName: "Google",
    category: "destination",
    version: "0.1.0",
    summary: "Publishes a hosted XML feed that Merchant Center fetches on a schedule.",
    requires: ["woocommerce"],
  },
  {
    id: "walmart-us",
    name: "Walmart Marketplace US",
    shortName: "Walmart",
    category: "destination",
    version: "0.1.0",
    summary: "Submits seller-fulfilled listings, prices and inventory through the Walmart API.",
    requires: ["woocommerce"],
    connection: { label: "Walmart seller authorisation" },
  },
  {
    id: "janus",
    name: "Janus",
    shortName: "Janus",
    category: "feature",
    version: "0.1.0",
    summary: "Suggests mappings, explains feed issues and drafts fixes for you to review.",
    requires: ["woocommerce"],
  },
];

export const PLUGIN_IDS = PLUGINS.map((p) => p.id);

export function plugin(id: PluginId): PluginDef {
  const def = PLUGINS.find((p) => p.id === id);
  if (!def) throw new Error(`Unknown plugin: ${id}`);
  return def;
}

export const CATEGORY_LABEL: Record<PluginDef["category"], string> = {
  source: "Source",
  destination: "Destination",
  feature: "Feature",
};
