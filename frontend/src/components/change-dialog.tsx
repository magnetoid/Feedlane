import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { impactOf, type Impact } from "@/domain/effective";
import { plugin } from "@/domain/plugins";
import type { SettingsAction } from "@/domain/reducer";
import type { Effective } from "@/domain/types";
import { useStore } from "@/state/store";
import { StatusPill } from "./status";

/*
  Every switch in the dashboard goes through here. Before a change that stops something
  that's running, we show exactly which shops, plugins and feeds it reaches. Changes that
  only start things apply at once, with a note on what happens next.
*/

export interface ChangeRequest {
  action: SettingsAction;
  title: string;
  confirmLabel: string;
  /** Toast once applied. Use the same verb as the button. */
  done: string;
  description?: string;
}

type Pending = ChangeRequest & { impact: Impact };

const ChangeContext = createContext<((req: ChangeRequest) => void) | null>(null);

const stops = (from: Effective) => from.status === "on";

export function ChangeProvider({ children }: { children: ReactNode }) {
  const { settings, preview, apply } = useStore();
  const [pending, setPending] = useState<Pending | null>(null);

  const request = useCallback(
    (req: ChangeRequest) => {
      const impact = impactOf(settings, preview(req.action));
      const anyStops = [...impact.shops, ...impact.plugins, ...impact.feeds].some((c) => stops(c.from));
      if (anyStops) {
        setPending({ ...req, impact });
        return;
      }
      apply(req.action);
      const resumed = impact.feeds.some((c) => c.to.status === "on");
      const nothing = impact.shops.length + impact.plugins.length + impact.feeds.length === 0;
      toast.success(req.done, {
        description: resumed
          ? "Feedlane checks connections and validates a fresh version before serving each feed again."
          : nothing
            ? "No shop changes right now. It applies to shops that use the workspace default."
            : undefined,
      });
    },
    [settings, preview, apply],
  );

  const confirm = () => {
    if (!pending) return;
    apply(pending.action);
    toast.success(pending.done);
    setPending(null);
  };

  return (
    <ChangeContext.Provider value={request}>
      {children}
      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        {pending && (
          <AlertDialogContent className="sm:max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>{pending.title}</AlertDialogTitle>
              <AlertDialogDescription>
                {pending.description ?? "This change reaches the following. Review it before you apply it."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <ImpactList impact={pending.impact} />
            <p className="text-xs text-ink-2">
              Saved settings, connections, approved rules and history are kept. Channels keep data they have already
              fetched.
              {pending.impact.feeds.some((c) => c.item.destination === "walmart-us") &&
                " Live Walmart offers stay up; retiring them is a separate action."}
            </p>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={confirm}>{pending.confirmLabel}</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </ChangeContext.Provider>
  );
}

function ImpactList({ impact }: { impact: Impact }) {
  const shopIds = new Set(impact.shops.map((c) => c.item.id));
  // A paused shop already implies its plugins; list plugins only for shops that stay up.
  const plugins = impact.plugins.filter((c) => !shopIds.has(c.item.shop.id));

  const groups = [
    { title: "Shops", rows: impact.shops.map((c) => ({ key: c.item.id, name: c.item.name, to: c.to, kind: "shop" as const })) },
    {
      title: "Plugins",
      rows: plugins.map((c) => ({
        key: `${c.item.shop.id}-${c.item.pluginId}`,
        name: `${plugin(c.item.pluginId).name} in ${c.item.shop.name}`,
        to: c.to,
        kind: "plugin" as const,
      })),
    },
    { title: "Feeds", rows: impact.feeds.map((c) => ({ key: c.item.id, name: c.item.name, to: c.to, kind: "feed" as const })) },
  ].filter((g) => g.rows.length > 0);

  return (
    <div className="max-h-72 space-y-4 overflow-y-auto rounded-md border border-line bg-paper p-3">
      {groups.map((g) => (
        <div key={g.title}>
          <h3 className="mb-1.5 text-xs font-semibold text-ink-2">
            {g.title} ({g.rows.length})
          </h3>
          <ul className="space-y-1.5">
            {g.rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-ink">{r.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="hidden text-xs text-ink-2 sm:inline">{r.to.reason}</span>
                  <StatusPill status={r.to.status} kind={r.kind} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function useChange() {
  const request = useContext(ChangeContext);
  if (!request) throw new Error("useChange must be used inside ChangeProvider");
  return request;
}
