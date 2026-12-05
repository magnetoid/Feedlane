# Feedlane

Publish product catalogs from ecommerce stores to shopping channels. The first release covers WooCommerce to Google Merchant Center and Walmart Marketplace US, with the optional Janus plugin for setup help and feed diagnostics.

## Dashboard

The merchant dashboard lives in [`frontend/`](frontend): React, TypeScript and Vite, with shadcn/ui on Tailwind CSS v4.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # switch, rules-engine, approval and channel-result tests
npm run build
```

It runs on sample data until the Django API exists:

- `src/data/sample.ts` holds the sample workspace, shops, feeds and runs. `src/data/catalog.ts` generates each shop's catalog, with known problems planted in it, `src/data/rulesets.ts` holds each feed's rule versions and what Janus would propose, and `src/data/channel.ts` holds what Google and Walmart sent back: Merchant Center issues exports, Google's requests for the hosted file, and Walmart's item results and feed submissions.
- `src/domain/effective.ts` holds the switch rules: how workspace, shop, plugin and feed settings combine into what's actually in effect, with a reason. The tests in `effective.test.ts` cover the plan's examples.
- `src/domain/rules.ts` is the rules engine. It builds a feed from a catalog and a list of rules, validates it for the destination, groups issues by cause, and compares two builds. Every lane, issue and preview in the dashboard comes from it.
- `src/domain/rulesets.ts` holds rule versions and approval: one draft per feed, submitted, then approved (published as the next version) or sent back with a comment.
- `src/domain/channel.ts` joins a published build with what the channel reported, so generation, delivery and acceptance are tracked separately. Google's statuses come from an imported issues export (offers newer than the export count as pending); Walmart's come from its item results, with resubmissions made here overriding them.
- `src/styles/globals.css` holds the theme tokens every plugin's UI shares.

Rule changes go through a feed's Rules tab: edit a draft, watch what it changes, submit it, then approve it from Approvals. Janus suggestions on the Issues page add to the same draft.

A feed's Google results or Walmart results tab shows what the channel said about the offers sent. There you can import a newer Merchant Center export, resubmit only the SKUs Walmart rejected, or retry ones that hit a Walmart system error. Problems the channels report also appear on the Issues page, next to Feedlane's own.

Switches, rule changes, imports and resubmissions are saved in your browser only. Settings › Restore sample data resets all of them.
