import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { leaveOut, NOT_OVERRIDABLE, overrideSku, specFor, valueOverride, type BuiltOffer, type NewRule, type Rule } from "@/domain/rules";
import { openRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { useStore } from "@/state/store";

/*
  Change one offer without touching the shop: set one attribute's value, leave the offer out,
  or put back an offer an override left out. Each adds to the feed's rules draft, and nothing
  reaches the channel until the draft is approved.
*/

type Mode = "value" | "leave-out";

export function OverrideActions({ feed, offer, rules }: { feed: Feed; offer: BuiltOffer; rules: Rule[] }) {
  const { rules: state, applyRules } = useStore();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode | null>(null);
  const open = openRuleset(state, feed.id);
  const waiting = open?.status === "pending";

  const done = (title: string) =>
    toast.success(title, {
      description: "Submit the draft for approval from the Rules tab. Nothing changes in the channel until it's approved.",
      action: { label: "Open draft", onClick: () => navigate(`/feeds/${feed.id}?tab=rules`) },
    });

  const excludedByOverride = offer.excludedBy ? rules.find((r) => r.id === offer.excludedBy && overrideSku(r) === offer.sku) : undefined;

  if (waiting) {
    return <p className="text-xs text-ink-2">A rule change is waiting for approval. Overrides can be added once it's decided.</p>;
  }

  if (excludedByOverride) {
    return (
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          applyRules({ type: "draft/removeRule", feedId: feed.id, ruleId: excludedByOverride.id });
          done("Putting it back is in the draft");
        }}
      >
        Put it back in the feed
      </Button>
    );
  }
  if (offer.status === "excluded") return null;

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => setMode("value")}>
        Override a value
      </Button>
      <Button variant="outline" size="sm" onClick={() => setMode("leave-out")}>
        Leave it out
      </Button>
      <OverrideDialog
        mode={mode}
        onClose={() => setMode(null)}
        feed={feed}
        offer={offer}
        onSave={(rule, replaces) => {
          if (replaces) applyRules({ type: "draft/removeRule", feedId: feed.id, ruleId: replaces });
          applyRules({ type: "draft/addRule", feedId: feed.id, rule, position: rule.kind === "fixed" ? "first" : "last" });
          done(rule.kind === "exclude" ? "Leaving it out is in the draft" : "Override added to the draft");
          setMode(null);
        }}
      />
    </div>
  );
}

function OverrideDialog({
  mode,
  onClose,
  feed,
  offer,
  onSave,
}: {
  mode: Mode | null;
  onClose: () => void;
  feed: Feed;
  offer: BuiltOffer;
  onSave: (rule: NewRule, replaces?: string) => void;
}) {
  const { rules: state } = useStore();
  const attributes = specFor(feed.destination).attributes.filter((a) => !NOT_OVERRIDABLE.has(a.name));
  const [attribute, setAttribute] = useState(attributes.find((a) => a.name === "title" || a.name === "productName")?.name ?? attributes[0].name);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const current = offer.values[attribute]?.value ?? "";
  // An override already in the draft for this offer and attribute is replaced, not stacked.
  const draft = openRuleset(state, feed.id);
  const existing = draft?.rules.find((r) => overrideSku(r) === offer.sku && r.kind === "fixed" && r.attribute === attribute);

  const reset = () => {
    setValue("");
    setNote("");
  };

  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          reset();
        }
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === "value" && !value.trim()) return;
            onSave(mode === "value" ? valueOverride(offer.sku, attribute, value.trim(), note) : leaveOut(offer.sku, note), existing?.id);
            reset();
          }}
        >
          <DialogHeader>
            <DialogTitle>{mode === "value" ? "Override a value" : "Leave this offer out"}</DialogTitle>
            <DialogDescription>
              {offer.name}, <code className="font-mono text-xs">{offer.sku}</code>, in {feed.name}.{" "}
              {mode === "value"
                ? "The override wins over the shop's value for this offer only. The shop isn't changed."
                : "The offer stays in the shop and in other feeds. Only this feed stops sending it."}
            </DialogDescription>
          </DialogHeader>

          {mode === "value" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="ov-attribute">Attribute</Label>
                <Select value={attribute} onValueChange={setAttribute}>
                  <SelectTrigger id="ov-attribute" className="w-full bg-surface">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {attributes.map((a) => (
                      <SelectItem key={a.name} value={a.name}>
                        <code className="font-mono text-xs">{a.name}</code>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-ink-2">
                  In the feed now: {current ? <span className="text-ink">{current}</span> : "empty"}
                  {existing && ". This replaces the override for it in the draft."}
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ov-value">New value</Label>
                <Input id="ov-value" value={value} onChange={(e) => setValue(e.target.value)} className="bg-surface" autoFocus required />
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="ov-note">Why (optional)</Label>
            <Textarea
              id="ov-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder={mode === "value" ? "Matches the new cover on the landing page" : "Rights for this edition end this month"}
              className="bg-surface"
            />
            <p className="text-xs text-ink-2">Shown next to the override, so the person approving it knows why it's there.</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mode === "value" && !value.trim()}>
              Add to the draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
