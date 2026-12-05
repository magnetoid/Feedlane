import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { toast } from "sonner";
import { useChange } from "@/components/change-dialog";
import { PageHeader, Panel, Section } from "@/components/page";
import { EffectiveState } from "@/components/status";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { effectiveFeed, effectivePlugin, effectiveShop, workspaceState } from "@/domain/effective";
import { CATEGORY_LABEL, PLUGINS } from "@/domain/plugins";
import { CHOICE_LABEL } from "@/domain/reducer";
import type { PluginDef, Shop, ShopPluginChoice } from "@/domain/types";
import { dateTime, timeAgo } from "@/lib/format";
import { useStore } from "@/state/store";

export function SettingsPage() {
  const { reset } = useStore();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <>
      <PageHeader
        title="Settings"
        description="Switches apply from the workspace down to each shop, its plugins and its feeds. A paused or disallowed level wins over anything switched on below it, and every control shows what is actually in effect."
        actions={
          <Button
            variant="outline"
            onClick={() => {
              reset();
              toast.success("Sample data restored", { description: "Switches, rule versions and drafts are back to the sample." });
            }}
          >
            Restore sample data
          </Button>
        }
      />
      <div className="space-y-10">
        <WorkspaceSection />
        <PluginsSection />
        <ShopsSection />
        <FeedsSection />
        <ChangesSection />
      </div>
    </>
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
      <Panel className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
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
        <div className="flex flex-col items-start gap-2 md:items-end">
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

function PluginsSection() {
  const { settings } = useStore();
  const request = useChange();

  const inUse = (def: PluginDef) =>
    settings.shops.filter((s) => effectivePlugin(settings, s.id, def.id).status === "on").length;

  return (
    <Section
      id="plugins"
      title="Plugins"
      description="Choose which plugins shops in this workspace may use, and what a shop gets when it uses the workspace default."
    >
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
            {PLUGINS.map((def) => {
              const s = settings.workspace.plugins[def.id];
              return (
                <TableRow key={def.id}>
                  <TableCell className="py-3 pl-5 whitespace-normal">
                    <div className="font-medium text-ink">{def.name}</div>
                    <div className="max-w-[46ch] text-xs text-ink-2">
                      {CATEGORY_LABEL[def.category]}. {def.summary}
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
                      <label htmlFor={`allow-${def.id}`} className="text-ink-2">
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
                  <TableCell className="tabular pr-5 text-right text-ink-2">
                    {inUse(def)} of {settings.shops.length} shops
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Panel>
    </Section>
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
          : undefined,
    });

  return (
    <Panel>
      <div id={shop.id} className="flex scroll-mt-20 flex-col gap-3 border-b border-line p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="font-medium text-ink">{shop.name}</p>
          <p className="text-ink-2">
            {shop.domain}, {shop.market}, {shop.currency}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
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
        {PLUGINS.map((def) => {
          const ws = settings.workspace.plugins[def.id];
          const choice = shop.plugins[def.id] ?? "default";
          const conn = def.connection ? (shop.connections[def.id] ?? "missing") : null;
          const selectId = `plugin-${shop.id}-${def.id}`;
          return (
            <li key={def.id} className="grid gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_15rem_minmax(0,1fr)] md:items-center">
              <div className="min-w-0">
                <label htmlFor={selectId} className="font-medium text-ink">
                  {def.name}
                </label>
                <p className="text-xs text-ink-2">
                  {CATEGORY_LABEL[def.category]}
                  {conn && <>, {CONNECTION_LABEL[conn].toLowerCase()}</>}
                </p>
              </div>
              <Select value={choice} disabled={!ws.allowed} onValueChange={(v) => choose(def, v as ShopPluginChoice)}>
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
              <EffectiveState effective={effectivePlugin(settings, shop.id, def.id)} kind="plugin" className="md:justify-end" />
            </li>
          );
        })}
      </ul>
    </Panel>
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
    <Section id="changes" title="Recent changes" description="Every switch change, with who made it and what it was before.">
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
