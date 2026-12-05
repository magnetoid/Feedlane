import { useState } from "react";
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
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATALOG_REVISION } from "@/data/catalog";
import { diffBuilds, diffRules, ruleChangeCount, type FeedBuild } from "@/domain/rules";
import type { Ruleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { num, timeAgo } from "@/lib/format";
import { feedCounts, latestArtifact, useRuns } from "@/state/builds";
import { ACTOR, useStore } from "@/state/store";
import { CountChanges, RuleChangesList, ruleChangeSummary } from "./rules-impact";
import { RulesetPill } from "./status";

/*
  The bar above a feed's rules: where the rules stand, and the one or two things you can
  do from there. Published rules are read-only; edits go into a draft; a draft is
  submitted; someone with publishing permission approves it or sends it back.
*/

type OpenDialog = "submit" | "approve" | "return" | "discard" | null;

export function RulesStatusBar({
  feed,
  published,
  open,
  base,
  next,
}: {
  feed: Feed;
  published: Ruleset;
  open?: Ruleset;
  base: FeedBuild;
  next: FeedBuild;
}) {
  const { applyRules } = useStore();
  const runs = useRuns();
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [note, setNote] = useState("");
  const [comment, setComment] = useState("");
  const [triedReturn, setTriedReturn] = useState(false);

  const changes = open ? diffRules(published.rules, open.rules) : undefined;
  const changeCount = changes ? ruleChangeCount(changes) : 0;
  const close = () => setDialog(null);
  const act = (type: "draft/withdraw") => applyRules({ type, feedId: feed.id });

  if (!open) {
    return (
      <Bar>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <RulesetPill status="published" />
            <span className="font-medium text-ink">Version {published.version}</span>
          </div>
          <p className="mt-1 text-ink-2">
            {published.approvedBy && published.approvedAt && (
              <>
                Approved by {published.approvedBy === ACTOR ? "you" : published.approvedBy} {timeAgo(published.approvedAt)}.{" "}
              </>
            )}
            {published.note}
          </p>
          <p className="mt-1 text-xs text-ink-2">Changes go into a draft. The feed keeps using these rules until a draft is approved.</p>
        </div>
        <Button onClick={() => applyRules({ type: "draft/start", feedId: feed.id })}>Edit rules</Button>
      </Bar>
    );
  }

  const startedFrom = open.restoredFrom ? `restoring version ${open.restoredFrom}` : `based on version ${open.basedOn}`;

  if (open.status === "draft") {
    return (
      <>
        <Bar key="draft" tone="draft">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <RulesetPill status="draft" />
              <span className="font-medium text-ink">{ruleChangeSummary(changes!)}</span>
            </div>
            <p className="mt-1 text-ink-2">
              Started by {open.author === ACTOR ? "you" : open.author}, {startedFrom}. Last edited {timeAgo(open.updatedAt)}. The
              feed still uses version {published.version}.
            </p>
            {open.returned && (
              <p className="mt-2 rounded-md border border-warn/30 bg-warn-soft px-3 py-2 text-ink">
                <span className="font-medium">
                  Sent back by {open.returned.by === ACTOR ? "you" : open.returned.by} {timeAgo(open.returned.at)}:
                </span>{" "}
                {open.returned.comment}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDialog("discard")}>
              Discard draft
            </Button>
            <Button
              onClick={() => {
                setNote(open.note ?? "");
                setDialog("submit");
              }}
              disabled={changeCount === 0}
              title={changeCount === 0 ? "Change a rule first" : undefined}
            >
              Submit for approval
            </Button>
          </div>
        </Bar>

        <AlertDialog key="discard" open={dialog === "discard"} onOpenChange={(o) => !o && close()}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Discard this draft?</AlertDialogTitle>
              <AlertDialogDescription>
                {changeCount
                  ? `Its ${changeCount === 1 ? "change is" : `${changeCount} changes are`} deleted, including any Janus added. `
                  : ""}
                The feed keeps using version {published.version}, and earlier versions stay in the history.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep draft</AlertDialogCancel>
              <AlertDialogAction
                className="bg-error text-white hover:bg-error/90"
                onClick={() => {
                  applyRules({ type: "draft/discard", feedId: feed.id });
                  toast.success("Draft discarded");
                }}
              >
                Discard draft
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog key="submit" open={dialog === "submit"} onOpenChange={(o) => !o && close()}>
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Submit for approval</DialogTitle>
              <DialogDescription>
                The approver sees these changes and their effect on today's catalog. Nothing is published until they approve.
              </DialogDescription>
            </DialogHeader>
            <ChangeSummary base={base} next={next} changes={changes!} />
            <div className="space-y-1.5">
              <Label htmlFor="submit-note">Note for the approver</Label>
              <Textarea
                id="submit-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What the change is for, in a sentence"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  applyRules({ type: "draft/submit", feedId: feed.id, note, catalogRevision: CATALOG_REVISION });
                  close();
                  toast.success("Submitted for approval", {
                    description: `It's listed under Approvals. The feed keeps using version ${published.version} until then.`,
                  });
                }}
              >
                Submit for approval
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // Waiting for approval.
  const nextFeedVersion = latestArtifact(feed, runs).version + 1;
  const submitter = open.submittedBy === ACTOR ? "you" : open.submittedBy;

  return (
    <>
      <Bar key="pending" tone="pending">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <RulesetPill status="pending" />
            <span className="font-medium text-ink">{ruleChangeSummary(changes!)}</span>
          </div>
          <p className="mt-1 text-ink-2">
            Submitted by {submitter} {open.submittedAt && timeAgo(open.submittedAt)}, {startedFrom}. Editing is locked until it's
            approved or sent back.
          </p>
          {open.note && <p className="mt-2 border-l-2 border-warn/50 pl-3 text-ink">{open.note}</p>}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            variant="ghost"
            onClick={() => {
              act("draft/withdraw");
              toast.success("Withdrawn", { description: "It's a draft again, so you can keep editing." });
            }}
          >
            Withdraw
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setComment("");
              setTriedReturn(false);
              setDialog("return");
            }}
          >
            Send back
          </Button>
          <Button onClick={() => setDialog("approve")}>Approve and publish</Button>
        </div>
      </Bar>

      <Dialog key="approve" open={dialog === "approve"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Approve and publish rules version {(published.version ?? 0) + 1}?</DialogTitle>
            <DialogDescription>
              Feedlane runs the feed with these rules right away and publishes feed version {nextFeedVersion}. Version{" "}
              {published.version} stays in the history and can be restored.
            </DialogDescription>
          </DialogHeader>
          {open.note && (
            <p className="rounded-md bg-paper px-3 py-2 text-ink">
              <span className="text-ink-2">Note from {submitter}: </span>
              {open.note}
            </p>
          )}
          <ChangeSummary base={base} next={next} changes={changes!} />
          <p className="text-xs text-ink-2">
            Checked against catalog revision {open.catalogRevision ?? CATALOG_REVISION}
            {open.catalogRevision === CATALOG_REVISION ? ", which is still current." : `; the preview above uses revision ${CATALOG_REVISION}.`}{" "}
            In this sample you can approve your own change. In a team workspace, approving needs publishing permission.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                applyRules({
                  type: "draft/approve",
                  feedId: feed.id,
                  feedVersion: nextFeedVersion,
                  offers: feedCounts(feed, next).published,
                });
                close();
                toast.success("Approved and published", {
                  description: `${feed.name} now runs on the new rules. Feed version ${nextFeedVersion} is live.`,
                });
              }}
            >
              Approve and publish
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog key="return" open={dialog === "return"} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Send back with a comment</DialogTitle>
            <DialogDescription>
              It goes back to being a draft. {submitter === "you" ? "You'll" : `${submitter} will`} see your comment above the
              rules.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setTriedReturn(true);
              if (!comment.trim()) return;
              applyRules({ type: "draft/return", feedId: feed.id, comment });
              close();
              toast.success("Sent back", { description: "The comment is shown with the draft." });
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="return-comment">What needs to change</Label>
              <Textarea
                id="return-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                aria-invalid={triedReturn && !comment.trim()}
                aria-describedby="return-comment-error"
                autoFocus
              />
              {triedReturn && !comment.trim() && (
                <p id="return-comment-error" className="text-xs text-error">
                  Add a comment so they know what to change.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Send back</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ChangeSummary({ base, next, changes }: { base: FeedBuild; next: FeedBuild; changes: ReturnType<typeof diffRules> }) {
  const diff = diffBuilds(base, next);
  return (
    <div className="space-y-3">
      <RuleChangesList changes={changes} />
      <CountChanges diff={diff} className="sm:grid-cols-4" />
      {diff.changed.length > 0 && (
        <p className="text-xs text-ink-2">
          {num(diff.changed.length)} {diff.changed.length === 1 ? "offer changes" : "offers change"}. The rules tab lists them.
        </p>
      )}
    </div>
  );
}

function Bar({ tone, children }: { tone?: "draft" | "pending"; children: React.ReactNode }) {
  return (
    <div
      className={
        "flex flex-col gap-4 rounded-lg border px-5 py-4 md:flex-row md:items-start md:justify-between " +
        (tone === "draft"
          ? "border-info/25 bg-info-soft/50"
          : tone === "pending"
            ? "border-warn/30 bg-warn-soft/50"
            : "border-line bg-surface")
      }
    >
      {children}
    </div>
  );
}
