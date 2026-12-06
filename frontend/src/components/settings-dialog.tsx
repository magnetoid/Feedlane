import { Blocks, Building2, ChevronDown, History, ListTree, Search, Store } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { useChange } from "@/components/change-dialog";
import { Panel, Section } from "@/components/page";
import { Segmented } from "@/components/segmented";
import { EffectiveState, StagePill } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { effectiveFeed, effectivePlugin, effectiveShop, workspaceState } from "@/domain/effective";
import { CATEGORY_GROUPS, CATEGORY_LABEL, DIRECTIONS, type Direction, directionOf, marketsNote, PLUGINS } from "@/domain/plugins";
import { CHOICE_LABEL } from "@/domain/reducer";
import type { PluginDef, Shop, ShopPluginChoice } from "@/domain/types";
import { dateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { clearRead } from "@/state/notices";
import { useStore } from "@/state/store";

/*
  Settings open in a popup over whatever page you're on, so a switch can be changed without
  losing your place. The popup is driven by the address (#settings, #settings/plugins,
  #settings/<shop id>), so links and the back button work.
*/

const SECTIONS = [
  { id: "workspace", label: "Workspace", icon: Building2 },
  { id: "plugins", label: "Plugins", icon: Blocks },
  { id: "shops", label: "Shops", icon: Store },
  { id: "feeds", label: "Feeds", icon: ListTree },
  { id: "changes", label: "Recent changes", icon: History },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

const settingsHash = (target?: string) => (target ? `#settings/${target}` : "#settings");

/* Where a settings address points: null when the popup is closed. */
function readHash(hash: string): { section: SectionId; anchor?: string } | null {
  if (hash !== "#settings" && !hash.startsWith("#settings/")) return null;
  const target = hash.slice("#settings/".length);
  if (!target) return { section: "workspace" };
  const section = SECTIONS.find((s) => s.id === target);
  return section ? { section: section.id } : { section: "shops", anchor: target };
}

/* A link that opens the settings popup on the current page. Target is a section or a shop id. */
export function SettingsLink({ target, className, children }: { target?: string; className?: string; children: ReactNode }) {
  const { pathname, search } = useLocation();
  return (
    <Link to={{ pathname, search, hash: settingsHash(target) }} className={className}>
      {children}
    </Link>
  );
}

export function SettingsDialog() {
  const { reset } = useStore();
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const at = readHash(hash);

  const close = () => navigate({ pathname, search }, { replace: true });
  const go = (section: SectionId) => navigate({ pathname, search, hash: settingsHash(section) }, { replace: true });

  return (
    <Dialog open={at !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="flex h-[min(48rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden bg-paper p-0 sm:max-w-[68rem]">
        <DialogHeader className="shrink-0 gap-1 border-b border-line bg-surface px-5 py-4 pr-14 text-left">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <DialogTitle>Settings</DialogTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                reset();
                clearRead();
                toast.success("Sample data restored", { description: "Switches, rule versions and drafts are back to the sample." });
              }}
            >
              Restore sample data
            </Button>
          </div>
          <DialogDescription className="max-w-[80ch] text-ink-2">
            Switches apply from the workspace down to each shop, its plugins and its feeds. A paused or disallowed level
            wins over anything switched on below it.
          </DialogDescription>
        </DialogHeader>

        {at && (
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            <nav aria-label="Settings sections" className="shrink-0 border-b border-line bg-surface md:w-52 md:border-r md:border-b-0">
              <ul className="flex gap-0.5 overflow-x-auto p-2 md:flex-col md:p-3">
                {SECTIONS.map((s) => {
                  const current = s.id === at.section;
                  return (
                    <li key={s.id} className="shrink-0">
                      <button
                        type="button"
                        aria-current={current ? "page" : undefined}
                        onClick={() => go(s.id)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          current ? "bg-brand-soft font-medium text-brand-strong" : "text-ink-2 hover:bg-hover hover:text-ink",
                        )}
                      >
                        <s.icon className="size-4 shrink-0" aria-hidden />
                        {s.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <SectionBody key={at.section} section={at.section} anchor={at.anchor} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SectionBody({ section, anchor }: { section: SectionId; anchor?: string }) {
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({ block: "start" });
  }, [anchor]);

  return (
    <div className="reveal @container min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-6">
      {section === "workspace" && <WorkspaceSection />}
      {section === "plugins" && <PluginsSection />}
      {section === "shops" && <ShopsSection />}
      {section === "feeds" && <FeedsSection />}
      {section === "changes" && <ChangesSection />}
    </div>
  );
}

/* A labelled on/off switch. The label is always visible next to the colour. */
function ActiveSwitch({
  id,
  active,
  onChange,
  disabled,
  label,
}: {
  id: string;
  active: boolean;
  onChange: (active: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <Switch id={id} checked={active} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
      <label htmlFor={id} className="w-14 text-ink-2 select-none">
        {active ? "Active" : "Paused"}
      </label>
    </div>
  );
}

function WorkspaceSection() {
  const { settings } = useStore();
  const request = useChange();
  const ws = settings.workspace;

  return (
    <Section id="workspace" title="Workspace">
      <Panel className="flex flex-col gap-4 p-5 @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:justify-between">
        <div className="max-w-[60ch]">
          <p className="font-medium text-ink">{ws.name}</p>
          <p className="mt-0.5 text-ink-2">
            Pausing stops every import, feed delivery and Janus action in all shops. Settings, connections and history are
            kept.
          </p>
          {ws.suspended && (
            <p className="mt-2 text-error">Suspended by the platform. Only the platform can lift a suspension.</p>
          )}
        </div>
        <div className="flex flex-col items-start gap-2 @min-[40rem]:items-end">
          <ActiveSwitch
            id="ws-active"
            label="Workspace active"
            active={!ws.paused}
            disabled={ws.suspended}
            onChange={(active) =>
              request(
                active
                  ? {
                      action: { type: "workspace/setPaused", paused: false },
                      title: "Resume workspace?",
                      confirmLabel: "Resume workspace",
                      done: "Workspace resumed",
                    }
                  : {
                      action: { type: "workspace/setPaused", paused: true },
                      title: `Pause the whole ${ws.name} workspace?`,
                      confirmLabel: "Pause workspace",
                      done: "Workspace paused",
                      description: "Every shop and feed below stops. Hosted feed URLs stop serving until you resume.",
                    },
              )
            }
          />
          <EffectiveState effective={workspaceState(ws)} kind="workspace" />
        </div>
      </Panel>
    </Section>
  );
}

type DirectionFilter = "all" | Direction;

const matches = (def: PluginDef, q: string) =>
  !q || [def.name, def.shortName, def.group, def.markets ?? ""].some((t) => t.toLowerCase().includes(q));

function PluginsSection() {
  const [filter, setFilter] = useState<DirectionFilter>("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const countOf = (d: Direction) => PLUGINS.filter((p) => directionOf(p.category) === d).length;
  const directions = DIRECTIONS.filter((d) => filter === "all" || d.direction === filter);
  const found = PLUGINS.filter((def) => matches(def, q) && directions.some((d) => d.categories.includes(def.category)));

  return (
    <Section
      id="plugins"
      title="Plugins"
      description="Choose which plugins shops in this workspace may use, and what a shop gets when it uses the workspace default. Input plugins bring products in; output plugins send them to marketplaces, shopping channels and ad accounts. Plugins that aren't released yet can be switched on now; they start when they're released."
    >
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Plugin direction"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All (${PLUGINS.length})` },
            ...DIRECTIONS.map((d) => ({ value: d.direction, label: `${d.title} (${countOf(d.direction)})` })),
          ]}
        />
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-2" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a plugin, kind or market"
            aria-label="Find a plugin"
            className="bg-surface pl-8"
          />
        </div>
      </div>

      {found.length === 0 && (
        <Panel className="mt-4 px-5 py-6 text-ink-2">
          No plugins match "{query.trim()}"{filter !== "all" && " in this direction"}.{" "}
          <Button variant="link" className="h-auto p-0" onClick={() => (setQuery(""), setFilter("all"))}>
            Show all plugins
          </Button>
        </Panel>
      )}

      <div className="mt-4 space-y-10">
        {directions.map((d) => {
          const defs = found.filter((def) => d.categories.includes(def.category));
          if (!defs.length) return null;
          return (
            <div key={d.direction}>
              <div className="mb-3 border-b border-line pb-2">
                <h3 className="text-[15px] font-semibold text-ink">{d.title}</h3>
                <p className="text-ink-2">{d.description}</p>
              </div>
              <div className="space-y-6">
                {CATEGORY_GROUPS.filter((g) => d.categories.includes(g.category)).map((g) => {
                  const inCategory = defs.filter((def) => def.category === g.category);
                  if (!inCategory.length) return null;
                  return <PluginTable key={g.category} title={g.title} description={g.description} defs={inCategory} />;
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function PluginTable({ title, description, defs }: { title: string; description: string; defs: PluginDef[] }) {
  const { settings } = useStore();
  const request = useChange();
  const inUse = (def: PluginDef) =>
    settings.shops.filter((s) => effectivePlugin(settings, s.id, def.id).status === "on").length;
  const kinds = [...new Set(defs.map((d) => d.group))];

  return (
    <div>
      <h4 className="font-medium text-ink">{title}</h4>
      <p className="mb-2 text-ink-2">{description}</p>
      <Panel className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Plugin</TableHead>
              <TableHead>Allowed in workspace</TableHead>
              <TableHead>Default for shops</TableHead>
              <TableHead className="pr-5 text-right">Running in</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {kinds.flatMap((kind) => [
              kinds.length > 1 && (
                <TableRow key={`kind-${kind}`} className="bg-paper hover:bg-paper">
                  <TableCell colSpan={4} className="py-1.5 pl-5 text-xs font-medium text-ink-2">
                    {kind} <span className="tabular font-normal">({defs.filter((d) => d.group === kind).length})</span>
                  </TableCell>
                </TableRow>
              ),
              ...defs
                .filter((d) => d.group === kind)
                .map((def) => {
                  const s = settings.workspace.plugins[def.id];
                  const markets = marketsNote(def);
                  return (
                    <TableRow key={def.id}>
                      <TableCell className="py-3 pl-5 whitespace-normal">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink">{def.name}</span>
                          <StagePill stage={def.stage} />
                        </div>
                        <div className="max-w-[52ch] text-xs text-ink-2">
                          {def.summary}
                          {markets && <> {markets}</>}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Switch
                            id={`allow-${def.id}`}
                            checked={s.allowed}
                            aria-label={`Allow ${def.name}`}
                            onCheckedChange={(allowed) =>
                              request({
                                action: { type: "workspace/setPluginAllowed", pluginId: def.id, allowed },
                                title: allowed ? `Allow ${def.name}?` : `Stop allowing ${def.name}?`,
                                confirmLabel: allowed ? "Allow" : "Disallow plugin",
                                done: allowed ? `${def.name} allowed` : `${def.name} disallowed`,
                                description: allowed
                                  ? undefined
                                  : "No shop can use it while it's disallowed, whatever the shop chose. Shop choices are kept for when you allow it again.",
                              })
                            }
                          />
                          <label htmlFor={`allow-${def.id}`} className="text-ink-2 whitespace-nowrap">
                            {s.allowed ? "Allowed" : "Not allowed"}
                          </label>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <Switch
                            id={`default-${def.id}`}
                            checked={s.defaultOn}
                            disabled={!s.allowed}
                            aria-label={`${def.name} on by default`}
                            onCheckedChange={(defaultOn) =>
                              request({
                                action: { type: "workspace/setPluginDefault", pluginId: def.id, defaultOn },
                                title: `Turn ${def.name} ${defaultOn ? "on" : "off"} by default?`,
                                confirmLabel: defaultOn ? "Turn on by default" : "Turn off by default",
                                done: `${def.name} is now ${defaultOn ? "on" : "off"} by default`,
                                description: "This applies to shops set to 'Use workspace default'.",
                              })
                            }
                          />
                          <label htmlFor={`default-${def.id}`} className="text-ink-2">
                            {s.defaultOn ? "On" : "Off"}
                          </label>
                        </div>
                      </TableCell>
                      <TableCell className="tabular pr-5 text-right whitespace-nowrap text-ink-2">
                        {inUse(def)} of {settings.shops.length} shops
                      </TableCell>
                    </TableRow>
                  );
                }),
            ])}
          </TableBody>
        </Table>
      </Panel>
    </div>
  );
}

function ShopsSection() {
  const { settings } = useStore();
  return (
    <Section
      id="shops"
      title="Shops"
      description="Pause a shop, or override the workspace default for a plugin in one shop."
    >
      <div className="space-y-4">
        {settings.shops.map((shop) => (
          <ShopSettings key={shop.id} shop={shop} />
        ))}
      </div>
    </Section>
  );
}

const CONNECTION_LABEL = { connected: "Connected", missing: "Not connected", expired: "Connection expired" } as const;

function ShopSettings({ shop }: { shop: Shop }) {
  const { settings } = useStore();
  const request = useChange();
  const [showAll, setShowAll] = useState(false);
  // Plugins the shop runs or has a choice for come first; the rest wait behind "Show all plugins".
  const isUsed = (def: PluginDef) =>
    (shop.plugins[def.id] ?? "default") !== "default" || effectivePlugin(settings, shop.id, def.id).status !== "off";
  const used = PLUGINS.filter(isUsed);
  const rest = PLUGINS.filter((def) => !isUsed(def));

  const choose = (def: PluginDef, choice: ShopPluginChoice) =>
    request({
      action: { type: "shop/setPlugin", shopId: shop.id, pluginId: def.id, choice },
      title:
        choice === "default"
          ? `Use the workspace default for ${def.name} in ${shop.name}?`
          : `Turn ${choice} ${def.name} for ${shop.name}?`,
      confirmLabel: choice === "default" ? "Use workspace default" : `Turn ${choice}`,
      done: `${def.name} in ${shop.name}: ${CHOICE_LABEL[choice]}`,
      description:
        def.id === "janus" && choice !== "on"
          ? "Janus stops suggesting and drafting in this shop. Manual mapping and approved feed schedules keep running."
          : def.stage !== "available" && choice === "on"
            ? `${def.name} isn't released yet. It shows as waiting, and starts for this shop when it's released.`
            : undefined,
    });

  return (
    <Panel>
      <div id={shop.id} className="flex scroll-mt-4 flex-col gap-3 border-b border-line p-5 @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:justify-between">
        <div>
          <p className="font-medium text-ink">{shop.name}</p>
          <p className="text-ink-2">
            {shop.domain}, {shop.market}, {shop.currency}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 @min-[40rem]:items-end">
          <ActiveSwitch
            id={`shop-active-${shop.id}`}
            label={`${shop.name} active`}
            active={!shop.paused}
            onChange={(active) =>
              request(
                active
                  ? {
                      action: { type: "shop/setPaused", shopId: shop.id, paused: false },
                      title: `Resume ${shop.name}?`,
                      confirmLabel: "Resume shop",
                      done: `${shop.name} resumed`,
                    }
                  : {
                      action: { type: "shop/setPaused", shopId: shop.id, paused: true },
                      title: `Pause ${shop.name}?`,
                      confirmLabel: "Pause shop",
                      done: `${shop.name} paused`,
                      description: "Its imports, feed deliveries and Janus actions stop. Other shops keep publishing.",
                    },
              )
            }
          />
          <EffectiveState effective={effectiveShop(settings, shop.id)} kind="shop" />
        </div>
      </div>

      <ul className="divide-y divide-line">
        {used.map((def) => (
          <ShopPluginRow key={def.id} shop={shop} def={def} onChoose={choose} />
        ))}
      </ul>
      <Collapsible open={showAll} onOpenChange={setShowAll} className="border-t border-line">
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="mx-3 my-2 text-ink-2">
            <ChevronDown className={cn("transition-transform", showAll && "rotate-180")} />
            {showAll ? "Hide other plugins" : `Show all plugins (${rest.length} more)`}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          {CATEGORY_GROUPS.map((g) => {
            const defs = rest.filter((d) => d.category === g.category);
            if (!defs.length) return null;
            const dir = DIRECTIONS.find((d) => d.categories.includes(g.category))!;
            return (
              <div key={g.category} className="border-t border-line">
                <h4 className="bg-paper px-5 py-2 text-xs font-medium text-ink-2">
                  {dir.direction === "feature" ? g.title : `${dir.title}: ${g.title.toLowerCase()}`}
                </h4>
                <ul className="divide-y divide-line">
                  {defs.map((def) => (
                    <ShopPluginRow key={def.id} shop={shop} def={def} onChoose={choose} />
                  ))}
                </ul>
              </div>
            );
          })}
        </CollapsibleContent>
      </Collapsible>
    </Panel>
  );
}

function ShopPluginRow({
  shop,
  def,
  onChoose,
}: {
  shop: Shop;
  def: PluginDef;
  onChoose: (def: PluginDef, choice: ShopPluginChoice) => void;
}) {
  const { settings } = useStore();
  const ws = settings.workspace.plugins[def.id];
  const choice = shop.plugins[def.id] ?? "default";
  const conn = def.connection && def.stage === "available" ? (shop.connections[def.id] ?? "missing") : null;
  const selectId = `plugin-${shop.id}-${def.id}`;
  return (
    <li className="grid gap-3 px-5 py-3.5 @min-[40rem]:grid-cols-[minmax(0,1fr)_15rem_minmax(0,1fr)] @min-[40rem]:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={selectId} className="font-medium text-ink">
            {def.name}
          </label>
          <StagePill stage={def.stage} />
        </div>
        <p className="text-xs text-ink-2">
          {CATEGORY_LABEL[def.category]}, {def.group.toLowerCase()}
          {conn && <>, {CONNECTION_LABEL[conn].toLowerCase()}</>}
        </p>
      </div>
      <Select value={choice} disabled={!ws.allowed} onValueChange={(v) => onChoose(def, v as ShopPluginChoice)}>
        <SelectTrigger id={selectId} className="w-full bg-surface">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="default">
            Use workspace default <span className="text-ink-2">({ws.defaultOn ? "on" : "off"})</span>
          </SelectItem>
          <SelectItem value="on">On</SelectItem>
          <SelectItem value="off">Off</SelectItem>
        </SelectContent>
      </Select>
      <EffectiveState effective={effectivePlugin(settings, shop.id, def.id)} kind="plugin" className="@min-[40rem]:justify-end" />
    </li>
  );
}

function FeedsSection() {
  const { settings } = useStore();
  const request = useChange();

  return (
    <Section id="feeds" title="Feeds" description="Pause a single feed inside an active shop and destination.">
      <Panel className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Feed</TableHead>
              <TableHead>Feed switch</TableHead>
              <TableHead className="pr-5">In effect</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {settings.feeds.map((feed) => (
              <TableRow key={feed.id}>
                <TableCell className="py-3 pl-5">
                  <Link to={`/feeds/${feed.id}`} className="font-medium text-ink underline-offset-4 hover:underline">
                    {feed.name}
                  </Link>
                  <div className="text-xs text-ink-2">{feed.schedule}</div>
                </TableCell>
                <TableCell>
                  <ActiveSwitch
                    id={`feed-active-${feed.id}`}
                    label={`${feed.name} active`}
                    active={!feed.paused}
                    onChange={(active) =>
                      request(
                        active
                          ? {
                              action: { type: "feed/setPaused", feedId: feed.id, paused: false },
                              title: `Resume ${feed.name}?`,
                              confirmLabel: "Resume feed",
                              done: `${feed.name} resumed`,
                            }
                          : {
                              action: { type: "feed/setPaused", feedId: feed.id, paused: true },
                              title: `Pause ${feed.name}?`,
                              confirmLabel: "Pause feed",
                              done: `${feed.name} paused`,
                            },
                      )
                    }
                  />
                </TableCell>
                <TableCell className="pr-5">
                  <EffectiveState effective={effectiveFeed(settings, feed.id)} kind="feed" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Panel>
    </Section>
  );
}

function ChangesSection() {
  const { settings } = useStore();
  return (
    <Section
      id="changes"
      title="Recent changes"
      description="Every switch change, with who made it and what it was before."
      actions={
        <Link to="/activity" className="shrink-0 text-brand underline-offset-4 hover:underline">
          All activity
        </Link>
      }
    >
      <Panel className="overflow-x-auto">
        {settings.audit.length === 0 ? (
          <p className="p-5 text-ink-2">No changes yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Where</TableHead>
                <TableHead>Setting</TableHead>
                <TableHead>Change</TableHead>
                <TableHead className="pr-5 text-right">Revision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {settings.audit.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="pl-5 text-ink-2" title={dateTime(e.at)}>
                    {timeAgo(e.at)}
                  </TableCell>
                  <TableCell>{e.actor}</TableCell>
                  <TableCell>{e.scope}</TableCell>
                  <TableCell>{e.setting}</TableCell>
                  <TableCell>
                    <span className="text-ink-2">{e.from}</span>
                    <span className="px-1.5 text-ink-3" aria-label="to">
                      to
                    </span>
                    <span className="font-medium text-ink">{e.to}</span>
                  </TableCell>
                  <TableCell className="tabular pr-5 text-right text-ink-2">{e.revision}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
    </Section>
  );
}
