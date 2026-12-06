import type { SourceVariant } from "./catalog";
import { submissionDone, type MatchDecision, type WalmartSubmission } from "./channel";
import type { FeedBuild } from "./rules";

/*
  What the Walmart connector adds on top of a feed: reviewing which Walmart catalog item a
  product matches, the fields Walmart's item spec requires, and the checks a pilot has to
  pass before stock updates run unattended.
*/

/* ---------- Match review ---------- */

/** A Walmart catalog item found by ISBN. Walmart gives no confidence score, so a person compares them. */
export interface WalmartItem {
  itemId: string;
  title: string;
  brand: string;
  price: string;
}

export interface WalmartMatch {
  key: string;
  variant: SourceVariant;
  isbn: string;
  item: WalmartItem;
  decision?: MatchDecision;
}

export interface MatchRow {
  label: string;
  ours: string;
  theirs: string;
  differs: boolean;
}

export function compareMatch(m: WalmartMatch): MatchRow[] {
  const f = m.variant.fields;
  const row = (label: string, ours: string, theirs: string): MatchRow => ({
    label,
    ours,
    theirs,
    differs: ours.trim().toLowerCase() !== theirs.trim().toLowerCase(),
  });
  return [
    row("Title", f.title, m.item.title),
    row("ISBN", m.isbn, m.isbn),
    row("Brand", f.brand || "Not set", m.item.brand),
    row("Price", `${f.price} USD`, `${m.item.price} USD`),
  ];
}

/* ---------- Item spec ---------- */

export interface SpecChange {
  attribute: string;
  change: string;
  /** Why a variant would fail the newer spec; nothing when it passes. */
  fails: (v: SourceVariant, value: string) => string | undefined;
}

/** Offers Feedlane sends now that a change in the spec would stop. */
export function specImpact(build: FeedBuild, change: SpecChange): { key: string; name: string; why: string }[] {
  return build.offers.flatMap((o) => {
    if (o.status !== "valid" && o.status !== "warning") return [];
    const why = change.fails(o.variant, o.values[change.attribute]?.value ?? "");
    return why ? [{ key: o.key, name: o.name, why }] : [];
  });
}

/* ---------- Pilot checks ---------- */

export interface PilotCheck {
  id: string;
  label: string;
  detail: string;
  /** When the check first passed. */
  passedAt?: string;
}

const CHECKS: (Omit<PilotCheck, "passedAt"> & { passes: (s: WalmartSubmission) => boolean })[] = [
  {
    id: "match",
    label: "An offer on an existing Walmart item",
    detail: "Walmart accepts an offer matched by ISBN.",
    passes: (s) => s.kind === "item_match",
  },
  {
    id: "setup",
    label: "A full item setup",
    detail: "Walmart accepts a new item it didn't have.",
    passes: (s) => s.kind === "item_setup" && !s.reason,
  },
  {
    id: "price",
    label: "A price update",
    detail: "A price changed in the shop reaches Walmart.",
    passes: (s) => s.kind === "price_inventory" && !s.reason,
  },
  {
    id: "inventory",
    label: "An inventory update",
    detail: "Quantities in the shop and on Walmart agree.",
    passes: (s) => s.kind === "inventory",
  },
  {
    id: "corrected",
    label: "A rejected item, fixed and resubmitted",
    detail: "Resubmit a rejected SKU from Walmart results, and Walmart accepts it.",
    passes: (s) => s.kind === "item_setup" && s.reason === "resubmit",
  },
];

export function pilotChecks(submissions: WalmartSubmission[], now: number): PilotCheck[] {
  const accepted = submissions
    .filter((s) => submissionDone(s, now) && (s.result ? s.result.accepted > 0 : true))
    .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  return CHECKS.map(({ passes, ...check }) => ({ ...check, passedAt: accepted.find(passes)?.submittedAt }));
}
