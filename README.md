# Feedlane

Publish product catalogs from ecommerce stores to shopping channels. The first release covers WooCommerce to Google Merchant Center and Walmart Marketplace US, with the optional Janus plugin for setup help and feed diagnostics.

## Dashboard

The merchant dashboard lives in [`frontend/`](frontend): React, TypeScript and Vite, with shadcn/ui on Tailwind CSS v4.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # switch, plugin, rules-engine, approval, channel-result, held-run, ad, product, shop-setup, category, override and CSV tests
npm run build
```

It runs on sample data until the Django API exists:

- `src/data/sample.ts` holds the sample workspace, shops, feeds and runs. `src/data/catalog.ts` generates each shop's catalog, with known problems planted in it, `src/data/rulesets.ts` holds each feed's rule versions and what Janus would propose, and `src/data/channel.ts` holds what Google and Walmart sent back: Merchant Center issues exports, Google's requests for the hosted file, and Walmart's item results and feed submissions. `src/data/runs.ts` holds a newer outlet import, where 43 products were set to Draft or deleted, so the outlet feed's latest runs are held. `src/data/ads.ts` holds 60 days of Google Ads and Walmart Connect campaign results, split by product, and `src/data/promotions.ts` the Merchant Center promotions on the Google feeds.
- `src/domain/plugins.ts` lists every plugin by direction and type: inputs (shop platforms and files) and outputs (marketplaces, shopping channels, paid ads), each sorted into kinds such as hosted platforms or books and media, with its release stage. Only the first release's plugins are available; the rest are placeholders that can be switched on now and wait, shown as "Waiting", until they're released.
- `src/domain/effective.ts` holds the switch rules: how workspace, shop, plugin and feed settings combine into what's actually in effect, with a reason. The tests in `effective.test.ts` cover the plan's examples.
- `src/domain/rules.ts` is the rules engine. It builds a feed from a catalog and a list of rules, validates it for the destination, groups issues by cause, and compares two builds. Every lane, issue and preview in the dashboard comes from it.
- `src/domain/rulesets.ts` holds rule versions and approval: one draft per feed, submitted, then approved (published as the next version) or sent back with a comment.
- `src/domain/channel.ts` joins a published build with what the channel reported, so generation, delivery and acceptance are tracked separately. Google's statuses come from an imported issues export (offers newer than the export count as pending); Walmart's come from its item results, with resubmissions made here overriding them.
- `src/domain/runs.ts` holds the checks before publishing. A run is held, and the live version stays up, if the import didn't finish, if more than 20% of live offers would drop out, or if more than 5 prices would fall by half or more. Publishing a held run is the reviewed path for a large change that's meant; keeping the live version is for one that isn't.
- `src/domain/ads.ts` adds up ad results by period, campaign and product, flags spend on offers that have a problem now (disapproved, out of stock, failing Feedlane's checks, or leaving with a held run), and reports how a Google feed is set up for ads. It also sorts each advertised product's last 30 days into a result: top seller (5× return or better with 5 or more orders), low return (under 2× on $15 or more of spend) or steady. Every feed's source carries that result as "Ad results, last 30 days", so a rule can put it in a custom label.
- Overrides are rules too: `valueOverride` and `leaveOut` in `src/domain/rules.ts` build a rule for a single SKU, and a value override goes first among its attribute's rules so it wins.
- `src/state/notices.ts` works out what needs attention (held runs, rule changes waiting or sent back, disapprovals, Walmart rejections, shops being set up) for the inbox and the Alerts preview, and keeps which ones were read in the browser.
- `src/domain/setup.ts` adds a shop: its ids, the feeds it starts with, and what's left to do. A new shop's feeds wait in its setup until their starting rules are approved, then join its feeds as version 1. Shops added here get a generated catalog from `addedShopCatalog` in `src/data/catalog.ts`.
- `src/domain/products.ts` works out where each product stands in each feed of its shop: live, waiting on the channel, a channel problem, failing Feedlane's checks, leaving with a held run, left out by a rule, or stopped because the feed is off.
- `src/data/previews.ts` holds the sample data for the preview pages: stock sync settings and locations, alert rules and the team. `src/domain/categories.ts` groups a shop's catalog by category and edition and reads the Google category each feed's rules give it today.
- `src/styles/globals.css` holds the theme tokens every plugin's UI shares, including the two chart series colours, checked with the data-viz palette validator.

Rule changes go through a feed's Rules tab: edit a draft, watch what it changes, submit it, then approve it from Approvals. Janus suggestions on the Issues page add to the same draft.

A feed's Google results or Walmart results tab shows what the channel said about the offers sent. There you can import a newer Merchant Center export, resubmit only the SKUs Walmart rejected, or retry ones that hit a Walmart system error. Problems the channels report also appear on the Issues page, next to Feedlane's own.

A held run shows on the feed's card, the Overview and Run history. Its review, in the feed's Runs tab, shows which check held it, which live offers it would take out and why, and the price and stock changes waiting behind it. From there you publish it as the next version or keep the live one.

Settings › Plugins lists every plugin as input or output, grouped by type and kind, with a search by name, kind or market. Each shop's panel shows the plugins it uses, with the rest under "Show all plugins".

Shops › Add a shop connects a store, imports its products and picks a market and destinations, then opens a checklist of what's left: approve each feed's starting rules (which publishes version 1), add the Google feed URL in Merchant Center, and authorise the Walmart seller account. The store and Seller Center approvals are stand-ins for the other site's own screen: Feedlane never asks for a password or key. Until setup is done, the shop shows on Overview, Shops and Approvals with how far it has got.

Products lists every product once, with where it stands in each channel, its price, stock and ad spend. Views narrow it to products that need attention, are out of stock or are advertised, and a search finds one by name, SKU, ISBN or author. Opening a product shows why it's in each state, links to it in each feed, and its ad results.

Advertising shows what the campaigns on your feeds spent and sold, for shops with Google Ads or Walmart Connect switched on: totals against the period before, spend and sales by day (as a chart or a table), each campaign, and the products with the most spend, with each one's result and any problem the offer has now. It also lists the paid-ads plugins not yet on. A Google feed's Ads tab shows which offers can show in Shopping ads and which stay in free listings only, the custom labels its rules set, and its Merchant Center promotions. While Google Ads is on, it also offers a rule that labels products by their ad results. The rule goes into the draft like any other rule change and takes effect once it's approved.

An offer in a feed's preview can be changed without touching the shop: override one value, or leave the offer out. Each change goes into the feed's rules draft and reaches the channel only once approved. Overrides lists every override with what the rules would give without it, and removes one through the draft too. Its bulk edit fills an attribute for every offer the rules leave empty, such as a brand for the 41 offers without one.

Search (⌘K, or Ctrl K) jumps to any page, shop, feed or feed tab, product by name, SKU, ISBN or author, or issue. The bell next to it lists what needs attention in the shops in view, newest first; opening one marks it read.

Products, a feed's preview and each issue download as CSV, with the filters in use.

The sidebar's Previews group shows features that aren't released yet, on the sample data. Each page says so at the top, and nothing on it changes a feed or is saved.

- Stock and price sync: when each feed's prices and stock reach the channel, what's waiting to go out, a buffer per SKU and what happens at zero stock, and the stock locations each channel sells from.
- Category mapping: each shop category mapped once to Google's product categories and Walmart's product types, starting from what each feed's rules set today.
- Alerts: which events send an email or Slack alert, and the alerts the sample would have sent from its held runs and channel results.

Team, under Workspace, shows who's in the workspace, which shops each person can see, and what each role can do, including what Janus may and may not do. Settings › Plugins also lists the catalog tools (category mapping, translations, title tests) and operations features (stock and price sync, alerts, order import, repricing) as features, with their release stage.

Switches, rule changes, imports, resubmissions, decisions on held runs and shops added here are saved in your browser only. Settings › Restore sample data resets all of them.
