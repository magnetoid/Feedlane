import { SettingsLink } from "@/components/settings-dialog";
import { Plus } from "lucide-react";
import { Link } from "react-router";
import { PageHeader, Panel } from "@/components/page";
import { EffectiveState } from "@/components/status";
import { Button } from "@/components/ui/button";
import { effectivePlugin, effectiveShop } from "@/domain/effective";
import { plugin, PLUGINS } from "@/domain/plugins";
import { setupProgress } from "@/domain/setup";
import { num, plural, timeAgo } from "@/lib/format";
import { useScoped, useStore } from "@/state/store";

export function ShopsPage() {
  const { settings } = useStore();
  const { shops } = useScoped();

  return (
    <>
      <PageHeader
        title="Shops"
        description="Each shop has its own source connection, plugins and feeds. Change what runs where in Settings."
        actions={
          <Button asChild>
            <Link to="/shops/new">
              <Plus aria-hidden />
              Add a shop
            </Link>
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {shops.map((shop) => {
          const feeds = settings.feeds.filter((f) => f.shopId === shop.id);
          const setup = setupProgress(settings, shop);
          return (
            <Panel key={shop.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3 border-b border-line p-5">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-ink">{shop.name}</h2>
                  <p className="text-ink-2">
                    {shop.domain}, on {plugin(shop.platform ?? "woocommerce").name}
                  </p>
                </div>
                <EffectiveState effective={effectiveShop(settings, shop.id)} kind="shop" className="justify-end" />
              </div>

              {setup && !setup.complete && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-info-soft px-5 py-3">
                  <p className="text-ink">
                    <span className="font-medium">Setting up:</span>{" "}
                    <span className="tabular">
                      {setup.done} of {setup.total}
                    </span>{" "}
                    steps done.
                    {setup.sections.some((sec) => sec.steps.some((st) => st.kind === "approve" && st.state === "todo")) &&
                      " Feeds start once their rules are approved."}
                  </p>
                  <Button size="sm" asChild>
                    <Link to={`/shops/${shop.id}/setup`}>Continue setup</Link>
                  </Button>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-b border-line p-5 sm:grid-cols-3">
                <Fact label="Catalog" value={`${num(shop.products)} products`} sub={`${num(shop.variants)} variants`} />
                <Fact label="Market" value={shop.market} sub={`${shop.language}, ${shop.currency}`} />
                <Fact label="Last sync" value={timeAgo(shop.lastSyncedAt)} sub={plural(feeds.length, "feed")} />
              </dl>

              <ul className="flex-1 divide-y divide-line">
                {PLUGINS.map((def) => ({ def, eff: effectivePlugin(settings, shop.id, def.id) }))
                  .filter(({ eff }) => eff.status !== "off")
                  .map(({ def, eff }) => (
                    <li key={def.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                      <span className="text-ink">{def.name}</span>
                      <EffectiveState effective={eff} kind="plugin" className="justify-end" />
                    </li>
                  ))}
              </ul>

              <div className="border-t border-line px-5 py-3">
                <p className="mb-1 text-xs text-ink-2">
                  {plural(PLUGINS.filter((def) => effectivePlugin(settings, shop.id, def.id).status === "off").length, "other plugin")}{" "}
                  off for this shop.
                </p>
                <SettingsLink target={shop.id} className="text-brand underline-offset-4 hover:underline">
                  Change plugins for {shop.name}
                </SettingsLink>
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-2">{label}</dt>
      <dd className="font-medium text-ink">{value}</dd>
      {sub && <dd className="text-xs text-ink-2">{sub}</dd>}
    </div>
  );
}
