# Feedlane

Publish product catalogs from ecommerce stores to shopping channels. The first release covers WooCommerce to Google Merchant Center and Walmart Marketplace US, with the optional Janus plugin for setup help and feed diagnostics.

## Dashboard

The merchant dashboard lives in [`frontend/`](frontend): React, TypeScript and Vite, with shadcn/ui on Tailwind CSS v4.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # switch, plugin, rules-engine, approval, channel-result, held-run and ad tests
npm run build
```

It runs on sample data until the Django API exists:

- `src/data/sample.ts` holds the sample workspace, shops, feeds and runs. `src/data/catalog.ts` generates each shop's catalog, with known problems planted in it, `src/data/rulesets.ts` holds each feed's rule versions and what Janus would propose, and `src/data/channel.ts` holds what Google and Walmart sent back: Merchant Center issues exports, Google's requests for the hosted file, and Walmart's item results and feed submissions. `src/data/runs.ts` holds a newer outlet import, where 43 products were set to Draft or deleted, so the outlet feed's latest runs are held. `src/data/ads.ts` holds 60 days of Google Ads and Walmart Connect campaign results, split by product, and `src/data/promotions.ts` the Merchant Center promotions on the Google feeds.
- `src/domain/plugins.ts` lists every plugin by type (sources, marketplaces, shopping channels, paid ads, features) with its release stage. Only the first release's plugins are available; the rest can be switched on now and wait, shown as "Waiting", until they're released.
- `src/domain/effective.ts` holds the switch rules: how workspace, shop, plugin and feed settings combine into what's actually in effect, with a reason. The tests in `effective.test.ts` cover the plan's examples.
- `src/domain/rules.ts` is the rules engine. It builds a feed from a catalog and a list of rules, validates it for the destination, groups issues by cause, and compares two builds. Every lane, issue and preview in the dashboard comes from it.
- `src/domain/rulesets.ts` holds rule versions and approval: one draft per feed, submitted, then approved (published as the next version) or sent back with a comment.
- `src/domain/channel.ts` joins a published build with what the channel reported, so generation, delivery and acceptance are tracked separately. Google's statuses come from an imported issues export (offers newer than the export count as pending); Walmart's come from its item results, with resubmissions made here overriding them.
- `src/domain/runs.ts` holds the checks before publishing. A run is held, and the live version stays up, if the import didn't finish, if more than 20% of live offers would drop out, or if more than 5 prices would fall by half or more. Publishing a held run is the reviewed path for a large change that's meant; keeping the live version is for one that isn't.
- `src/domain/ads.ts` adds up ad results by period, campaign and product, flags spend on offers that have a problem now (disapproved, out of stock, failing Feedlane's checks, or leaving with a held run), and reports how a Google feed is set up for ads.
- `src/styles/globals.css` holds the theme tokens every plugin's UI shares, including the two chart series colours, checked with the data-viz palette validator.

Rule changes go through a feed's Rules tab: edit a draft, watch what it changes, submit it, then approve it from Approvals. Janus suggestions on the Issues page add to the same draft.

A feed's Google results or Walmart results tab shows what the channel said about the offers sent. There you can import a newer Merchant Center export, resubmit only the SKUs Walmart rejected, or retry ones that hit a Walmart system error. Problems the channels report also appear on the Issues page, next to Feedlane's own.

A held run shows on the feed's card, the Overview and Run history. Its review, in the feed's Runs tab, shows which check held it, which live offers it would take out and why, and the price and stock changes waiting behind it. From there you publish it as the next version or keep the live one.

Settings › Plugins lists every plugin, filtered by type. Each shop's panel shows the plugins it uses, with the rest under "Show all plugins".

Advertising shows what the campaigns on your feeds spent and sold, for shops with Google Ads or Walmart Connect switched on: totals against the period before, spend and sales by day (as a chart or a table), each campaign, and the products with the most spend, with any problem the offer has now. It also lists the paid-ads plugins not yet on. A Google feed's Ads tab shows which offers can show in Shopping ads and which stay in free listings only, the custom labels its rules set, and its Merchant Center promotions.

Switches, rule changes, imports, resubmissions and decisions on held runs are saved in your browser only. Settings › Restore sample data resets all of them.
