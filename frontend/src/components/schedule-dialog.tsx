import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { nextRunAt, scheduleOptions } from "@/domain/schedule";
import type { Feed } from "@/domain/types";
import { timeUntil } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useStore } from "@/state/store";

/* Change how often a feed regenerates. The change is recorded like any other setting. */
export function ScheduleDialog({
  feed,
  lastRunAt,
  open,
  onOpenChange,
}: {
  feed: Feed;
  lastRunAt: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { apply } = useStore();
  const options = scheduleOptions(feed.delivery);
  const [chosen, setChosen] = useState(feed.schedule);
  const api = feed.delivery === "api";
  const next = nextRunAt({ delivery: feed.delivery, schedule: chosen }, lastRunAt);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setChosen(feed.schedule);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (chosen !== feed.schedule) {
              apply({ type: "feed/setSchedule", feedId: feed.id, schedule: chosen });
              toast.success("Schedule changed", { description: `${feed.name}: ${chosen.toLowerCase()}.` });
            }
            onOpenChange(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>Change the schedule</DialogTitle>
            <DialogDescription>
              {api
                ? "Product changes go to the channel as they happen. Pick how often Feedlane re-checks the whole catalog for changes it missed."
                : "Pick how often Feedlane imports the catalog and rebuilds the file. The channel fetches the file on its own schedule."}
            </DialogDescription>
          </DialogHeader>

          <fieldset className="space-y-1.5">
            <legend className="sr-only">Schedule</legend>
            {options.map((o) => {
              const checked = o.label === chosen;
              return (
                <label
                  key={o.label}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2.5 transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    checked ? "border-brand bg-brand-soft/60" : "border-line hover:bg-paper",
                  )}
                >
                  <input
                    type="radio"
                    name="schedule"
                    value={o.label}
                    checked={checked}
                    onChange={() => setChosen(o.label)}
                    className="mt-1 accent-brand"
                  />
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">
                      {o.label}
                      {o.label === feed.schedule && <span className="font-normal text-ink-2"> (current)</span>}
                    </span>
                    <span className="block text-xs text-ink-2">{o.note}</span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <p className="text-ink-2">
            {feed.paused
              ? "The feed is paused, so nothing runs until it's resumed."
              : next && `With this schedule, the next ${api ? "full check" : "run"} is due ${timeUntil(next)}.`}
          </p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={chosen === feed.schedule}>
              Save schedule
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
