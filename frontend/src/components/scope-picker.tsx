import { Store } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { effectiveShop } from "@/domain/effective";
import { useStore } from "@/state/store";

/* Which shops every page shows: all of them, or one. Lives in the top bar, beside the page it changes. */
export function ScopePicker() {
  const { settings, scope, setScope } = useStore();
  return (
    <Select value={scope} onValueChange={setScope}>
      <SelectTrigger aria-label="Shops shown" className="h-8 w-auto max-w-[16rem] gap-2 border-line bg-surface font-medium text-ink">
        <Store className="size-4 text-ink-3" aria-hidden />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="start">
        <SelectItem value="all">All shops</SelectItem>
        <SelectSeparator />
        {settings.shops.map((shop) => {
          const eff = effectiveShop(settings, shop.id);
          return (
            <SelectItem key={shop.id} value={shop.id}>
              {shop.name}
              {eff.status !== "on" && <span className="text-ink-2">(paused)</span>}
            </SelectItem>
          );
        })}
      </SelectContent>
    </Select>
  );
}
