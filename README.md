# Feedlane

Publish product catalogs from ecommerce stores to shopping channels. The first release covers WooCommerce to Google Merchant Center and Walmart Marketplace US, with the optional Janus plugin for setup help and feed diagnostics.

## Dashboard

The merchant dashboard lives in [`frontend/`](frontend): React, TypeScript and Vite, with shadcn/ui on Tailwind CSS v4.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # switch, rules-engine and approval tests
npm run build
```

It runs on sample data until the Django API exists:

- `src/data/sample.ts` holds the sample workspace, shops, feeds and runs. `src/data/catalog.ts` generates each shop's catalog, with known problems planted in it, and `src/data/rulesets.ts` holds each feed's rule versions and what Janus would propose.
- `src/domain/effective.ts` holds the switch rules: how workspace, shop, plugin and feed settings combine into what's actually in effect, with a reason. The tests in `effective.test.ts` cover the plan's examples.
- `src/domain/rules.ts` is the rules engine. It builds a feed from a catalog and a list of rules, validates it for the destination, groups issues by cause, and compares two builds. Every lane, issue and preview in the dashboard comes from it.
- `src/domain/rulesets.ts` holds rule versions and approval: one draft per feed, submitted, then approved (published as the next version) or sent back with a comment.
- `src/styles/globals.css` holds the theme tokens every plugin's UI shares.

Rule changes go through a feed's Rules tab: edit a draft, watch what it changes, submit it, then approve it from Approvals. Janus suggestions on the Issues page add to the same draft.

Switches and rule changes are saved in your browser only. Settings › Restore sample data resets both.
