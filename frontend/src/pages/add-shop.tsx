import { SettingsLink } from "@/components/settings-dialog";
import { Check } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { ConsentDialog } from "@/components/consent-dialog";
import { PageHeader, Panel } from "@/components/page";
import { StagePill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { addedShopCatalog } from "@/data/catalog";
import { GROUPS, plugin, PLUGINS } from "@/domain/plugins";
import {
  cleanDomain,
  destinationBlock,
  importSpec,
  isDomain,
  marketNamed,
  MARKETS,
  newShop,
  SETUP_DESTINATIONS,
} from "@/domain/setup";
import type { PluginId } from "@/domain/types";
import { num, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

/*
  Adding a shop, in four steps that follow each other: choose the platform, connect the
  store, import its products, choose where they go. The shop is added at the end, with its
  feeds waiting for their first approval on the setup page.
*/

type Step = "platform" | "connect" | "import" | "destinations";

const STEPS: { id: Step; title: string }[] = [
  { id: "platform", title: "Choose the platform" },
  { id: "connect", title: "Connect the store" },
  { id: "import", title: "Import products" },
  { id: "destinations", title: "Choose where products go" },
];

/** What each destination sets up, and what the merchant does outside Feedlane for it. */
const DESTINATION_NOTE: Partial<Record<PluginId, string>> = {
  "google-merchant": "A hosted XML feed, regenerated every 30 minutes. You add its URL in Merchant Center.",
  "walmart-us": "Items, prices and stock sent through Walmart's API. You authorise your seller account in Seller Center.",
};

export function AddShopPage() {
  const { settings, apply } = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("platform");
  const [platform, setPlatform] = useState<PluginId>("woocommerce");
  const [name, setName] = useState("Irving Books Kids");
  const [domain, setDomain] = useState("kids.irvingbooks.example");
  const [connected, setConnected] = useState(false);
  const [imported, setImported] = useState<string | null>(null);
  const [market, setMarket] = useState(MARKETS[0].name);
  const [destinations, setDestinations] = useState<PluginId[]>(["google-merchant"]);

  const spec = useMemo(() => importSpec(name, domain, settings.shops), [name, domain, settings.shops]);
  const catalog = useMemo(() => (connected ? addedShopCatalog(cleanDomain(domain), spec) : []), [connected, domain, spec]);

  const reached = connected ? (imported ? 3 : 2) : 1;
  const index = STEPS.findIndex((s) => s.id === step);

  const add = () => {
    const at = new Date().toISOString();
    const shop = newShop(
      {
        name,
        domain,
        platform,
        market: marketNamed(market),
        destinations,
        catalog: spec,
        variants: catalog.length,
        importedAt: imported ?? at,
      },
      settings.shops,
      at,
    );
    apply({ type: "shop/add", shop });
    toast.success(`${shop.name} added`, { description: "Approve each feed's starting rules to start publishing." });
    navigate(`/shops/${shop.id}/setup`);
  };

  return (
    <>
      <PageHeader
        title="Add a shop"
        description="Connect the store, import its products and choose where they go. Nothing is published until you approve each feed's starting rules."
        actions={
          <Button variant="outline" asChild>
            <Link to="/shops">Cancel</Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Steps">
          <ol className="space-y-1">
            {STEPS.map((s, i) => {
              const done = i < reached && i !== index;
              const current = i === index;
              const canOpen = i <= reached && !current;
              const label = (
                <>
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular",
                      current && "border-brand bg-brand text-white",
                      done && "border-live bg-live-soft text-live",
                      !current && !done && "border-line-strong text-ink-2",
                    )}
                  >
                    {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                  </span>
                  <span className={cn(current ? "font-medium text-ink" : "text-ink-2")}>{s.title}</span>
                  {done && <span className="sr-only">(done)</span>}
                </>
              );
              return (
                <li key={s.id}>
                  {canOpen ? (
                    <button
                      type="button"
                      onClick={() => setStep(s.id)}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-surface focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {label}
                    </button>
                  ) : (
                    <div aria-current={current ? "step" : undefined} className="flex items-center gap-3 px-2 py-2">
                      {label}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="min-w-0">
          {step === "platform" && (
            <PlatformStep
              value={platform}
              onChange={setPlatform}
              onNext={() => setStep(connected ? (imported ? "destinations" : "import") : "connect")}
            />
          )}
          {step === "connect" && (
            <ConnectStep
              platform={platform}
              name={name}
              domain={domain}
              onName={setName}
              onDomain={setDomain}
              connected={connected}
              onConnect={() => {
                setConnected(true);
                setStep("import");
              }}
              onReset={() => {
                setConnected(false);
                setImported(null);
              }}
              onNext={() => setStep(imported ? "destinations" : "import")}
            />
          )}
          {step === "import" && (
            <ImportStep
              domain={cleanDomain(domain)}
              products={spec.products}
              variants={catalog.length}
              done={!!imported}
              onDone={() => setImported(new Date().toISOString())}
              onNext={() => setStep("destinations")}
            />
          )}
          {step === "destinations" && (
            <DestinationsStep
              market={market}
              onMarket={(m) => {
                setMarket(m);
                setDestinations((d) => d.filter((id) => !destinationBlock(id, marketNamed(m))));
              }}
              destinations={destinations}
              onDestinations={setDestinations}
              onAdd={add}
            />
          )}
        </div>
      </div>
    </>
  );
}

function StepPanel({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Panel>
      <div className="border-b border-line p-5">
        <h2 className="text-base font-semibold text-ink">{title}</h2>
        {description && <p className="mt-0.5 max-w-[68ch] text-ink-2">{description}</p>}
      </div>
      <div className="p-5">{children}</div>
      {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-5 py-3">{footer}</div>}
    </Panel>
  );
}

/* ---------- 1. Platform ---------- */

function PlatformStep({ value, onChange, onNext }: { value: PluginId; onChange: (id: PluginId) => void; onNext: () => void }) {
  const { settings } = useStore();
  const blocked = (id: PluginId) =>
    plugin(id).stage !== "available" ? null : settings.workspace.plugins[id].allowed ? null : "Not allowed in this workspace";
  const usable = (id: PluginId) => plugin(id).stage === "available" && !blocked(id);
  const others = PLUGINS.filter((p) => p.category === "source" && p.stage !== "available").length;

  return (
    <StepPanel
      title="Where do the shop's products come from?"
      description={`WooCommerce works today. ${others} more platforms and file imports are on the way; allow them ahead of release in Settings.`}
      footer={
        <Button onClick={onNext} disabled={!usable(value)}>
          Continue
        </Button>
      }
    >
      <fieldset className="space-y-5">
        <legend className="sr-only">Platform</legend>
        {Object.entries(GROUPS.source).map(([kind, ids]) => (
          <div key={kind}>
            <p className="mb-2 text-xs font-medium text-ink-2">{kind}</p>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {ids.map((id) => {
                const def = plugin(id);
                const ok = usable(id);
                const reason = blocked(id);
                return (
                  <label
                    key={id}
                    className={cn(
                      "flex items-start gap-3 rounded-md border px-3 py-2.5",
                      ok ? "cursor-pointer border-line-strong bg-surface hover:border-brand" : "border-line bg-paper text-ink-2",
                      value === id && "border-brand ring-1 ring-brand",
                    )}
                  >
                    <input
                      type="radio"
                      name="platform"
                      value={id}
                      checked={value === id}
                      disabled={!ok}
                      onChange={() => onChange(id)}
                      className="mt-0.5 size-4 accent-brand"
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block", ok ? "font-medium text-ink" : "text-ink-2")}>{def.name}</span>
                      {reason && <span className="block text-xs">{reason}</span>}
                      {def.stage !== "available" && <StagePill stage={def.stage} className="mt-1" />}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </fieldset>
    </StepPanel>
  );
}

/* ---------- 2. Connect ---------- */

function ConnectStep({
  platform,
  name,
  domain,
  onName,
  onDomain,
  connected,
  onConnect,
  onReset,
  onNext,
}: {
  platform: PluginId;
  name: string;
  domain: string;
  onName: (v: string) => void;
  onDomain: (v: string) => void;
  connected: boolean;
  onConnect: () => void;
  onReset: () => void;
  onNext: () => void;
}) {
  const { settings } = useStore();
  const def = plugin(platform);
  const [tried, setTried] = useState(false);
  const [consent, setConsent] = useState(false);
  const clean = cleanDomain(domain);
  const taken = settings.shops.find((s) => s.domain === clean);
  const nameError = !name.trim() ? "Enter the shop's name." : null;
  const domainError = !isDomain(domain)
    ? "Enter the store's address, such as shop.example.com."
    : taken
      ? `${taken.name} already uses this address.`
      : null;

  return (
    <StepPanel
      title={`Connect ${def.name}`}
      description={`Feedlane reads products, variations, prices and stock through ${def.name}'s own API. You approve read-only access in your store's admin; Feedlane never asks for your password.`}
      footer={
        connected ? (
          <Button onClick={onNext}>Continue</Button>
        ) : (
          <Button
            onClick={() => {
              setTried(true);
              if (!nameError && !domainError) setConsent(true);
            }}
          >
            Connect {def.shortName}
          </Button>
        )
      }
    >
      <div className="grid max-w-xl gap-4">
        <Field id="shop-name" label="Shop name" hint="As customers see it. Feed names start with it." error={tried ? nameError : null}>
          <Input id="shop-name" value={name} disabled={connected} onChange={(e) => onName(e.target.value)} className="bg-surface" />
        </Field>
        <Field id="shop-domain" label="Store address" error={tried ? domainError : null}>
          <div className="flex items-center rounded-md border border-input bg-surface focus-within:ring-2 focus-within:ring-ring">
            <span className="pl-3 text-ink-2">https://</span>
            <Input
              id="shop-domain"
              value={domain}
              disabled={connected}
              onChange={(e) => onDomain(e.target.value)}
              className="border-0 bg-transparent pl-0.5 shadow-none focus-visible:ring-0"
              inputMode="url"
              autoComplete="url"
            />
          </div>
        </Field>
        {connected && (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-live-soft px-3 py-2 text-ink">
            <span>
              <Check className="mr-1.5 inline size-4 text-live" aria-hidden />
              Connected to {clean}, read-only.
            </span>
            <Button variant="link" className="h-auto p-0" onClick={onReset}>
              Use a different store
            </Button>
          </p>
        )}
      </div>

      <ConsentDialog
        open={consent}
        onOpenChange={setConsent}
        title={`Approve Feedlane in ${def.name}`}
        where={
          <>
            The live product opens <span className="font-medium text-ink">{clean}/wc-auth</span>, where you sign in as a shop
            manager and approve read-only access.
          </>
        }
        asks={["Read products and variations", "Read categories and tags", "Read prices and stock levels"]}
        note="Read-only access can't change anything in your store. You can revoke it from WooCommerce's REST API settings at any time."
        approveLabel="Approve read-only access"
        onApprove={() => {
          onConnect();
          toast.success(`Connected to ${clean}`);
        }}
      />
    </StepPanel>
  );
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-error" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-ink-2">{hint}</p>
      )}
    </div>
  );
}

/* ---------- 3. Import ---------- */

function ImportStep({
  domain,
  products,
  variants,
  done,
  onDone,
  onNext,
}: {
  domain: string;
  products: number;
  variants: number;
  done: boolean;
  onDone: () => void;
  onNext: () => void;
}) {
  // Read products a page at a time, then their variations, the way the import does.
  const [read, setRead] = useState(done ? products + variants : 0);
  const total = products + variants;

  useEffect(() => {
    if (done) return;
    const timer = setInterval(() => {
      setRead((r) => {
        const next = Math.min(total, r + (r < products ? 10 : 25));
        if (next === total) clearInterval(timer);
        return next;
      });
    }, 140);
    return () => clearInterval(timer);
  }, [done, products, total]);

  useEffect(() => {
    if (!done && read === total) onDone();
  }, [done, read, total, onDone]);

  const finished = done || read === total;
  const phase = read < products ? `Reading products: ${num(read)} of ${num(products)}` : `Reading variations: ${num(read - products)} of ${num(variants)}`;
  const drafts = (products % 4) + 1;

  return (
    <StepPanel
      title="Import products"
      description={`Feedlane imports the published products from ${domain} with their variations, prices and stock. After this it syncs changes as they happen.`}
      footer={
        <Button onClick={onNext} disabled={!finished}>
          Continue
        </Button>
      }
    >
      {!finished ? (
        <div role="status" aria-live="polite">
          <p className="mb-2 text-ink">{phase}</p>
          <div className="h-2 overflow-hidden rounded-full bg-paper" aria-hidden>
            <div className="h-full rounded-full bg-brand" style={{ width: `${(read / total) * 100}%` }} />
          </div>
        </div>
      ) : (
        <div role="status">
          <p className="mb-4 flex items-center gap-2 text-ink">
            <Check className="size-4 text-live" aria-hidden />
            Import finished.
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-ink-2">Products</dt>
              <dd className="tabular text-lg font-semibold text-ink">{num(products)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-2">Variants</dt>
              <dd className="tabular text-lg font-semibold text-ink">{num(variants)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-2">Not imported</dt>
              <dd className="text-ink">
                {plural(drafts, "draft")} and 1 private product
              </dd>
            </div>
          </dl>
          <p className="mt-4 text-xs text-ink-2">
            Drafts and private products stay out until they're published in the store.
          </p>
        </div>
      )}
    </StepPanel>
  );
}

/* ---------- 4. Destinations ---------- */

function DestinationsStep({
  market,
  onMarket,
  destinations,
  onDestinations,
  onAdd,
}: {
  market: string;
  onMarket: (m: string) => void;
  destinations: PluginId[];
  onDestinations: (d: PluginId[]) => void;
  onAdd: () => void;
}) {
  const { settings } = useStore();
  const m = marketNamed(market);
  const planned = PLUGINS.filter((p) => ["marketplace", "channel"].includes(p.category) && p.stage !== "available").length;
  const reasonFor = (id: PluginId) =>
    destinationBlock(id, m) ?? (settings.workspace.plugins[id].allowed ? null : "Not allowed in this workspace");
  const toggle = (id: PluginId, on: boolean) =>
    onDestinations(on ? [...destinations, id] : destinations.filter((d) => d !== id));

  return (
    <StepPanel
      title="Where should the products go?"
      description="Each destination gets its own feed, starting from that channel's template. You review and approve each feed's rules before anything is published."
      footer={
        <>
          {destinations.length === 0 && <span className="text-ink-2">Choose at least one destination.</span>}
          <Button onClick={onAdd} disabled={destinations.length === 0}>
            Add shop
          </Button>
        </>
      }
    >
      <div className="max-w-xs">
        <label htmlFor="market" className="mb-1.5 block font-medium text-ink">
          Market
        </label>
        <Select value={market} onValueChange={onMarket}>
          <SelectTrigger id="market" className="w-full bg-surface">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MARKETS.map((mk) => (
              <SelectItem key={mk.name} value={mk.name}>
                {mk.name} <span className="text-ink-2">({mk.currency})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="mt-1 text-xs text-ink-2">
          Prices go out in {m.currency}; titles and descriptions in {m.language}, as they are in the store.
        </p>
      </div>

      <fieldset className="mt-6">
        <legend className="mb-2 font-medium text-ink">Destinations</legend>
        <div className="grid gap-2 md:grid-cols-2">
          {SETUP_DESTINATIONS.map((id) => {
            const def = plugin(id);
            const reason = reasonFor(id);
            const checked = destinations.includes(id);
            return (
              <label
                key={id}
                className={cn(
                  "flex gap-3 rounded-md border p-3",
                  reason ? "border-line bg-paper" : "cursor-pointer border-line-strong bg-surface hover:border-brand",
                  checked && "border-brand ring-1 ring-brand",
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!!reason}
                  onChange={(e) => toggle(id, e.target.checked)}
                  className="mt-0.5 size-4 accent-brand"
                />
                <span className="min-w-0">
                  <span className={cn("block font-medium", reason ? "text-ink-2" : "text-ink")}>{def.name}</span>
                  <span className="block text-xs text-ink-2">{reason ?? DESTINATION_NOTE[id]}</span>
                </span>
              </label>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-ink-2">
          {planned} more marketplaces and shopping channels are planned.{" "}
          <SettingsLink target="plugins" className="text-brand underline-offset-4 hover:underline">
            See them in Settings
          </SettingsLink>
        </p>
      </fieldset>
    </StepPanel>
  );
}
