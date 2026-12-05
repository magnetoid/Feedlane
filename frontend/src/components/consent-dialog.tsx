import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/*
  Stand-in for an approval screen on another site: WooCommerce's app approval, Walmart
  Seller Center's solution provider approval. The live product sends the merchant there and
  gets a token back; Feedlane never asks for a password or key. In the sample, approving
  here plays that part.
*/

export function ConsentDialog({
  open,
  onOpenChange,
  title,
  where,
  asks,
  note,
  approveLabel,
  onApprove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Where the live product sends the merchant, in plain words. */
  where: ReactNode;
  /** What Feedlane asks to be allowed to do. */
  asks: string[];
  note?: ReactNode;
  approveLabel: string;
  onApprove: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{where}</DialogDescription>
        </DialogHeader>
        <div className="rounded-md border border-line bg-paper p-4">
          <p className="mb-2 font-medium text-ink">Feedlane asks to</p>
          <ul className="space-y-1.5">
            {asks.map((a) => (
              <li key={a} className="flex gap-2 text-ink">
                <Check className="mt-0.5 size-4 shrink-0 text-live" aria-hidden />
                {a}
              </li>
            ))}
          </ul>
          {note && <p className="mt-3 text-xs text-ink-2">{note}</p>}
        </div>
        <p className="text-xs text-ink-2">This sample can't reach another site, so approving here stands in for that step.</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              onApprove();
              onOpenChange(false);
            }}
          >
            {approveLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
