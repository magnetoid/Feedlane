# Feedlane

Publish product catalogs from ecommerce stores to shopping channels. The first release covers WooCommerce to Google Merchant Center and Walmart Marketplace US, with the optional Janus plugin for setup help and feed diagnostics.

## Dashboard

The merchant dashboard lives in [`frontend/`](frontend): React, TypeScript and Vite, with shadcn/ui on Tailwind CSS v4.

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # switch-rule tests
npm run build
```

It runs on sample data until the Django API exists:

- `src/data/sample.ts` holds the sample workspace, shops, feeds, issues, runs and offers.
- `src/domain/effective.ts` holds the switch rules: how workspace, shop, plugin and feed settings combine into what's actually in effect, with a reason. The tests in `effective.test.ts` cover the plan's examples.
- `src/styles/globals.css` holds the theme tokens every plugin's UI shares.

Switches you change in the dashboard are saved in your browser only. Settings › Restore sample settings resets them.
