import { displayName, isValid13, PRINT_EDITIONS, SOURCE_FIELDS, type SourceField, type SourceVariant } from "./catalog";
import type { PluginId, Severity } from "./types";

/*
  Feed rules, stored as structured data and applied in an explicit order.

  Which products go in: "only include" rules narrow the catalog, then the first matching
  "exclude" rule removes a product.

  Each attribute: Feedlane tries the attribute's rules top to bottom and uses the first one
  that produces a value. Later rules are fallbacks, so adding "use the ISBN when GTIN is
  empty" is just a second rule under GTIN.
*/

export type ConditionOp = "is" | "is_not" | "contains" | "is_empty" | "is_not_empty";

export interface Condition {
  field: SourceField;
  op: ConditionOp;
  value?: string;
}

interface RuleBase {
  id: string;
  /** Who proposed it, when it didn't come from a person editing rules. */
  origin?: "template" | "janus";
  /** Why the rule is there, as the person who added it put it. Overrides carry one. */
  note?: string;
}

export type EligibilityRule = RuleBase & {
  kind: "exclude" | "include_only";
  when: Condition;
  label: string;
};

export type ValueRule = RuleBase & { attribute: string } & (
    | { kind: "field"; from: SourceField; transform?: "isbn13" | "price" }
    | { kind: "template"; template: string }
    | { kind: "lookup"; from: SourceField; table: Record<string, string> }
    | { kind: "fixed"; value: string; when?: Condition }
  );

export type Rule = EligibilityRule | ValueRule;

/** A rule before it has an id, as Janus proposes it or a form builds it. */
export type NewRule = Rule extends infer R ? (R extends Rule ? Omit<R, "id"> : never) : never;

export const isEligibility = (r: Rule | NewRule): r is EligibilityRule =>
  r.kind === "exclude" || r.kind === "include_only";

/* ---------- Destination specs ---------- */

export interface AttributeSpec {
  name: string;
  required: boolean;
}

export interface DestinationSpec {
  templateName: string;
  attributes: AttributeSpec[];
}

export const SPECS: Partial<Record<PluginId, DestinationSpec>> = {
  "google-merchant": {
    templateName: "Google Merchant Center, books",
    attributes: [
      { name: "id", required: true },
      { name: "title", required: true },
      { name: "description", required: true },
      { name: "link", required: true },
      { name: "image_link", required: true },
      { name: "price", required: true },
      { name: "sale_price", required: false },
      { name: "availability", required: true },
      { name: "gtin", required: false },
      { name: "brand", required: false },
      { name: "condition", required: true },
      { name: "google_product_category", required: false },
      // For ads: labels to split campaigns by, and destinations an offer stays out of.
      { name: "custom_label_0", required: false },
      { name: "custom_label_1", required: false },
      { name: "custom_label_2", required: false },
      { name: "custom_label_3", required: false },
      { name: "custom_label_4", required: false },
      { name: "excluded_destination", required: false },
    ],
  },
  "walmart-us": {
    templateName: "Walmart Marketplace, Books product type",
    attributes: [
      { name: "sku", required: true },
      { name: "productIdentifiers.ISBN", required: true },
      { name: "productName", required: true },
      { name: "numberOfPages", required: true },
      { name: "shortDescription", required: true },
      { name: "price", required: true },
      { name: "quantity", required: true },
      { name: "shipNode", required: true },
    ],
  },
};

export function specFor(destination: PluginId): DestinationSpec {
  const spec = SPECS[destination];
  if (!spec) throw new Error(`No feed spec for ${destination}`);
  return spec;
}

/* ---------- Issue types ---------- */

export interface IssueType {
  severity: Severity;
  title: string;
  detail: string;
}

export const ISSUE_TYPES = {
  gtin_missing: {
    severity: "error",
    title: "Print editions missing a GTIN",
    detail: "Google needs a GTIN for books that have an ISBN. These variants have no value in the mapped GTIN field.",
  },
  gtin_invalid: {
    severity: "error",
    title: "GTIN fails the check-digit test",
    detail: "The value isn't a valid 13-digit GTIN. Correct it in the shop.",
  },
  image_small: {
    severity: "error",
    title: "Main image is too small",
    detail: "Google rejects images under 100 × 100 px. Replace the product image in WooCommerce.",
  },
  sale_no_dates: {
    severity: "error",
    title: "Sale price without a sale period",
    detail: "A sale price is set but the sale has no start and end date, so the price on the page and in the feed can disagree.",
  },
  brand_empty: {
    severity: "warning",
    title: "Brand is empty",
    detail: "Channels use brand to match offers. Offers without one are accepted but match less well.",
  },
  description_short: {
    severity: "warning",
    title: "Description is very short",
    detail: "Descriptions under 150 characters tend to perform worse. These are accepted, but thin.",
  },
  condition_unset: {
    severity: "warning",
    title: "Condition not set",
    detail: "The shop has no condition for these, so the feed sends the default. Set it in the shop if any are used.",
  },
  pages_missing: {
    severity: "error",
    title: "Missing required attribute: number of pages",
    detail: "Walmart's Books product type requires a page count for print editions.",
  },
  isbn_missing: {
    severity: "error",
    title: "Missing or invalid ISBN",
    detail: "Walmart matches books by ISBN. These have no valid 13-digit ISBN.",
  },
  match_title: {
    severity: "error",
    title: "Matched catalog item has a different title",
    detail: "The ISBN matches an existing Walmart item whose title differs. Review the match before the offer is attached to it.",
  },
} satisfies Record<string, IssueType>;

export type KnownIssueCode = keyof typeof ISSUE_TYPES;
export type IssueCode = KnownIssueCode | `required:${string}`;

export function issueType(code: IssueCode): IssueType {
  if (code.startsWith("required:")) {
    const attr = code.slice("required:".length);
    return {
      severity: "error",
      title: `Missing required attribute: ${attr}`,
      detail: `The destination requires ${attr}, and no rule produced a value for these offers.`,
    };
  }
  return ISSUE_TYPES[code as KnownIssueCode];
}

/* ---------- Describing rules in plain words ---------- */

const OP_TEXT: Record<ConditionOp, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  is_empty: "is empty",
  is_not_empty: "is not empty",
};

export function describeCondition(c: Condition): string {
  const field = SOURCE_FIELDS[c.field].label;
  return c.op === "is_empty" || c.op === "is_not_empty" ? `${field} ${OP_TEXT[c.op]}` : `${field} ${OP_TEXT[c.op]} "${c.value ?? ""}"`;
}

export function describeRule(rule: Rule | NewRule): string {
  switch (rule.kind) {
    case "exclude":
      return isSkuCondition(rule.when) ? `Leave out SKU ${rule.when.value}` : `Exclude when ${describeCondition(rule.when)}`;
    case "include_only":
      return `Only include when ${describeCondition(rule.when)}`;
    case "field": {
      const f = SOURCE_FIELDS[rule.from];
      const suffix =
        rule.transform === "isbn13" ? ", if it passes the ISBN-13 check" : rule.transform === "price" ? ", with the shop currency" : "";
      return `${f.label} (${f.path})${suffix}`;
    }
    case "template":
      return `Template: ${rule.template}`;
    case "lookup":
      return `${SOURCE_FIELDS[rule.from].label}, translated: ${Object.entries(rule.table)
        .map(([k, v]) => `${k} → ${v}`)
        .join(", ")}`;
    case "fixed":
      if (rule.when && isSkuCondition(rule.when)) return `"${rule.value}" for SKU ${rule.when.value} only`;
      return rule.when ? `"${rule.value}" when ${describeCondition(rule.when)}` : `Always "${rule.value}"`;
  }
}

/* ---------- Overrides ---------- */

/*
  An override changes one offer: a fixed value, or leaving it out, for a single SKU. It's an
  ordinary rule, so it goes through the draft and approval like any other change. A value
  override goes first among its attribute's rules, so it wins over the shop's value.
*/

/** Attributes an override may not change: the offer's identity has to stay stable. */
export const NOT_OVERRIDABLE = new Set(["id", "sku"]);

/**
  Attributes a bulk edit may not fill with one value for every offer: identifiers, links,
  images and prices differ from offer to offer, so one value would be wrong for all but one.
*/
export const NOT_BULK_EDITABLE = new Set([
  ...NOT_OVERRIDABLE,
  "gtin",
  "productIdentifiers.ISBN",
  "link",
  "image_link",
  "price",
  "sale_price",
  "quantity",
]);

const isSkuCondition = (c: Condition) => c.field === "sku" && c.op === "is";

/** The SKU a rule applies to, when it's an override for a single offer. */
export function overrideSku(rule: Rule | NewRule): string | undefined {
  if (rule.kind === "exclude" && isSkuCondition(rule.when)) return rule.when.value;
  if (rule.kind === "fixed" && rule.when && isSkuCondition(rule.when)) return rule.when.value;
  return undefined;
}

export const isOverride = (rule: Rule | NewRule) => overrideSku(rule) !== undefined;

export function valueOverride(sku: string, attribute: string, value: string, note?: string): NewRule {
  return { kind: "fixed", attribute, value, when: { field: "sku", op: "is", value: sku }, note: note?.trim() || undefined };
}

export function leaveOut(sku: string, note?: string): NewRule {
  return { kind: "exclude", when: { field: "sku", op: "is", value: sku }, label: `Leave out ${sku}`, note: note?.trim() || undefined };
}

/** What the rules give one variant for one attribute, leaving out the rules in `skip`. */
export function attributeValue(rules: Rule[], attribute: string, v: SourceVariant, currency = "USD", skip?: Set<string>): string {
  for (const r of rules) {
    if (isEligibility(r) || r.attribute !== attribute || skip?.has(r.id)) continue;
    const result = evaluate(r, v, currency);
    if (result) return result.value;
  }
  return "";
}

/* ---------- The engine ---------- */

export type OfferStatus = "valid" | "warning" | "invalid" | "excluded";

export interface AttributeValue {
  value: string;
  /** The rule that produced the value, or the first rule tried when none did. */
  ruleId?: string;
  from?: SourceField;
  sourceValue?: string;
}

export interface OfferIssue {
  code: IssueCode;
  severity: Severity;
  attribute: string;
}

export interface BuiltOffer {
  key: string;
  sku: string;
  name: string;
  variant: SourceVariant;
  status: OfferStatus;
  /** The eligibility rule that kept it out. */
  excludedBy?: string;
  values: Record<string, AttributeValue>;
  issues: OfferIssue[];
}

export interface IssueGroup {
  code: IssueCode;
  severity: Severity;
  title: string;
  detail: string;
  attribute: string;
  offerKeys: string[];
}

export interface BuildCounts {
  source: number;
  eligible: number;
  valid: number;
  invalid: number;
  warnings: number;
}

export interface FeedBuild {
  offers: BuiltOffer[];
  byKey: Map<string, BuiltOffer>;
  counts: BuildCounts;
  issues: IssueGroup[];
  /** How many products each eligibility rule kept out. */
  excludedByRule: Map<string, number>;
  /** How many eligible offers have a value, per attribute. */
  coverage: Map<string, number>;
}

export function matchesCondition(c: Condition, v: SourceVariant): boolean {
  const raw = v.fields[c.field] ?? "";
  const value = (c.value ?? "").toLowerCase();
  switch (c.op) {
    case "is":
      return raw.toLowerCase() === value;
    case "is_not":
      return raw.toLowerCase() !== value;
    case "contains":
      return raw.toLowerCase().includes(value);
    case "is_empty":
      return raw === "";
    case "is_not_empty":
      return raw !== "";
  }
}

const EDITION_CODE: Record<string, string> = {
  Hardback: "hb",
  Paperback: "pb",
  Ebook: "eb",
  Audiobook: "ab",
  "Gift card": "gc",
  Ticket: "tk",
  Subscription: "sub",
};

export const TEMPLATE_TOKENS = ["title", "author", "edition", "edition_code", "slug", "sku", "id"] as const;

function fillTemplate(template: string, v: SourceVariant): string {
  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    if (token === "edition_code") return EDITION_CODE[v.fields.edition] ?? "x";
    if (token in v.fields) return v.fields[token as SourceField];
    return match;
  });
}

function evaluate(rule: ValueRule, v: SourceVariant, currency: string): AttributeValue | null {
  switch (rule.kind) {
    case "field": {
      const raw = v.fields[rule.from];
      if (!raw) return null;
      if (rule.transform === "isbn13" && !isValid13(raw)) return null;
      const value = rule.transform === "price" ? `${raw} ${currency}` : raw;
      return { value, ruleId: rule.id, from: rule.from, sourceValue: raw };
    }
    case "template": {
      const value = fillTemplate(rule.template, v);
      const token = /\{(\w+)\}/.exec(rule.template)?.[1] as SourceField | undefined;
      const from = token && token in v.fields ? token : undefined;
      return value ? { value, ruleId: rule.id, from, sourceValue: from ? v.fields[from] : undefined } : null;
    }
    case "lookup": {
      const raw = v.fields[rule.from];
      const value = rule.table[raw];
      return value ? { value, ruleId: rule.id, from: rule.from, sourceValue: raw } : null;
    }
    case "fixed":
      if (rule.when && !matchesCondition(rule.when, v)) return null;
      return { value: rule.value, ruleId: rule.id };
  }
}

/* ---------- Trace: how one value came to be ---------- */

export interface TraceStep {
  rule: ValueRule;
  /** "used" gave the value; "skipped" was tried and gave nothing; "unreached" comes after the one that was used. */
  outcome: "used" | "skipped" | "unreached";
  value?: string;
  /** Why a skipped rule gave nothing. */
  reason?: string;
  /** What the rule read from the shop: one field, or each token of a template. */
  reads: { field: SourceField; value: string }[];
}

function readsOf(rule: ValueRule, v: SourceVariant): TraceStep["reads"] {
  if (rule.kind === "field" || rule.kind === "lookup") return [{ field: rule.from, value: v.fields[rule.from] }];
  if (rule.kind === "template") {
    const fields = [...rule.template.matchAll(/\{(\w+)\}/g)].map((m) => (m[1] === "edition_code" ? "edition" : m[1]));
    return [...new Set(fields)].filter((f): f is SourceField => f in v.fields).map((field) => ({ field, value: v.fields[field] }));
  }
  return rule.when ? [{ field: rule.when.field, value: v.fields[rule.when.field] }] : [];
}

function whyNothing(rule: ValueRule, v: SourceVariant): string {
  switch (rule.kind) {
    case "field": {
      const raw = v.fields[rule.from];
      if (!raw) return `${SOURCE_FIELDS[rule.from].label} is empty in the shop`;
      return `"${raw}" fails the ISBN-13 check`;
    }
    case "lookup": {
      const raw = v.fields[rule.from];
      return raw ? `There's no translation for "${raw}"` : `${SOURCE_FIELDS[rule.from].label} is empty in the shop`;
    }
    case "template":
      return "The template came out empty";
    case "fixed":
      return rule.when ? `It only applies when ${describeCondition(rule.when)}` : "It has no value";
  }
}

/** Every rule for one attribute in the order Feedlane tries them, with what each did for this variant. */
export function traceAttribute(rules: Rule[], attribute: string, v: SourceVariant, currency = "USD"): TraceStep[] {
  let used = false;
  const steps: TraceStep[] = [];
  for (const rule of rules) {
    if (isEligibility(rule) || rule.attribute !== attribute) continue;
    const reads = readsOf(rule, v);
    if (used) {
      steps.push({ rule, outcome: "unreached", reads });
      continue;
    }
    const result = evaluate(rule, v, currency);
    if (result) {
      used = true;
      steps.push({ rule, outcome: "used", value: result.value, reads });
    } else {
      steps.push({ rule, outcome: "skipped", reason: whyNothing(rule, v), reads });
    }
  }
  return steps;
}

function validate(destination: PluginId, v: SourceVariant, values: Record<string, AttributeValue>): OfferIssue[] {
  const issues: OfferIssue[] = [];
  const add = (code: IssueCode, attribute: string) => issues.push({ code, severity: issueType(code).severity, attribute });
  const val = (a: string) => values[a]?.value ?? "";
  const spec = specFor(destination);

  if (destination === "google-merchant") {
    for (const a of spec.attributes) if (a.required && !val(a.name)) add(`required:${a.name}`, a.name);
    const gtin = val("gtin");
    if (!gtin && PRINT_EDITIONS.has(v.fields.edition)) add("gtin_missing", "gtin");
    if (gtin && !isValid13(gtin)) add("gtin_invalid", "gtin");
    if (val("image_link") && (v.imageSize[0] < 100 || v.imageSize[1] < 100)) add("image_small", "image_link");
    if (val("sale_price") && !v.hasSaleDates) add("sale_no_dates", "sale_price");
    if (!val("brand")) add("brand_empty", "brand");
    if (val("description") && val("description").length < 150) add("description_short", "description");
    if (!v.fields.condition) add("condition_unset", "condition");
  }

  if (destination === "walmart-us") {
    for (const a of spec.attributes) {
      if (!a.required || val(a.name)) continue;
      if (a.name === "numberOfPages") add("pages_missing", a.name);
      else if (a.name === "productIdentifiers.ISBN") add("isbn_missing", a.name);
      else add(`required:${a.name}`, a.name);
    }
    if (v.walmartMatchTitle && v.walmartMatchTitle !== v.fields.title) add("match_title", "productIdentifiers.ISBN");
    if (val("shortDescription") && val("shortDescription").length < 150) add("description_short", "shortDescription");
  }

  return issues;
}

export function buildFeed(catalog: SourceVariant[], rules: Rule[], destination: PluginId, currency = "USD"): FeedBuild {
  const spec = specFor(destination);
  const includes = rules.filter((r): r is EligibilityRule => r.kind === "include_only");
  const excludes = rules.filter((r): r is EligibilityRule => r.kind === "exclude");
  const byAttribute = new Map<string, ValueRule[]>();
  for (const r of rules) {
    if (isEligibility(r)) continue;
    byAttribute.set(r.attribute, [...(byAttribute.get(r.attribute) ?? []), r]);
  }

  const offers: BuiltOffer[] = [];
  const excludedByRule = new Map<string, number>();
  const coverage = new Map<string, number>();
  const groups = new Map<IssueCode, IssueGroup>();
  const counts: BuildCounts = { source: catalog.length, eligible: 0, valid: 0, invalid: 0, warnings: 0 };

  for (const v of catalog) {
    const base = { key: v.key, sku: v.fields.sku, name: displayName(v), variant: v };

    let excludedBy: string | undefined;
    if (includes.length && !includes.some((r) => matchesCondition(r.when, v))) excludedBy = includes[0].id;
    if (!excludedBy) excludedBy = excludes.find((r) => matchesCondition(r.when, v))?.id;
    if (excludedBy) {
      excludedByRule.set(excludedBy, (excludedByRule.get(excludedBy) ?? 0) + 1);
      offers.push({ ...base, status: "excluded", excludedBy, values: {}, issues: [] });
      continue;
    }

    const values: Record<string, AttributeValue> = {};
    for (const a of spec.attributes) {
      const candidates = byAttribute.get(a.name) ?? [];
      let result: AttributeValue | null = null;
      for (const r of candidates) {
        result = evaluate(r, v, currency);
        if (result) break;
      }
      if (!result) {
        const first = candidates[0];
        const from = first && (first.kind === "field" || first.kind === "lookup") ? first.from : undefined;
        result = { value: "", ruleId: first?.id, from, sourceValue: from ? v.fields[from] : undefined };
      } else {
        coverage.set(a.name, (coverage.get(a.name) ?? 0) + 1);
      }
      values[a.name] = result;
    }

    const issues = validate(destination, v, values);
    const status: OfferStatus = issues.some((i) => i.severity === "error")
      ? "invalid"
      : issues.length
        ? "warning"
        : "valid";

    counts.eligible++;
    if (status === "invalid") counts.invalid++;
    else counts.valid++;
    if (status === "warning") counts.warnings++;

    for (const issue of issues) {
      const type = issueType(issue.code);
      const group =
        groups.get(issue.code) ??
        groups
          .set(issue.code, { code: issue.code, ...type, attribute: issue.attribute, offerKeys: [] })
          .get(issue.code)!;
      group.offerKeys.push(v.key);
    }

    offers.push({ ...base, status, values, issues });
  }

  const issues = [...groups.values()].sort(
    (a, b) => Number(b.severity === "error") - Number(a.severity === "error") || b.offerKeys.length - a.offerKeys.length,
  );

  return { offers, byKey: new Map(offers.map((o) => [o.key, o])), counts, issues, excludedByRule, coverage };
}

/* ---------- Comparing two builds ---------- */

export interface OfferChange {
  key: string;
  sku: string;
  name: string;
  before: OfferStatus;
  after: OfferStatus;
  fields: { attribute: string; before: string; after: string }[];
}

export interface BuildDiff {
  counts: { key: keyof BuildCounts; label: string; before: number; after: number }[];
  issues: { code: IssueCode; title: string; severity: Severity; before: number; after: number }[];
  changed: OfferChange[];
}

export function diffBuilds(before: FeedBuild, after: FeedBuild): BuildDiff {
  const counts = (
    [
      ["eligible", "Eligible"],
      ["valid", "Valid"],
      ["invalid", "Invalid"],
      ["warnings", "With warnings"],
    ] as const
  ).map(([key, label]) => ({ key, label, before: before.counts[key], after: after.counts[key] }));

  const codes = new Set([...before.issues.map((i) => i.code), ...after.issues.map((i) => i.code)]);
  const issues = [...codes]
    .map((code) => {
      const b = before.issues.find((i) => i.code === code)?.offerKeys.length ?? 0;
      const a = after.issues.find((i) => i.code === code)?.offerKeys.length ?? 0;
      const type = issueType(code);
      return { code, title: type.title, severity: type.severity, before: b, after: a };
    })
    .filter((i) => i.before !== i.after);

  const changed: OfferChange[] = [];
  for (const a of after.offers) {
    const b = before.byKey.get(a.key);
    if (!b) continue;
    // An offer entering or leaving the feed changes as a whole, not field by field.
    const inOut = a.status === "excluded" || b.status === "excluded";
    const attrs = inOut ? new Set<string>() : new Set([...Object.keys(b.values), ...Object.keys(a.values)]);
    const fields = [...attrs]
      .map((attribute) => ({ attribute, before: b.values[attribute]?.value ?? "", after: a.values[attribute]?.value ?? "" }))
      .filter((f) => f.before !== f.after);
    if (fields.length || a.status !== b.status) {
      changed.push({ key: a.key, sku: a.sku, name: a.name, before: b.status, after: a.status, fields });
    }
  }

  return { counts, issues, changed };
}

/* ---------- Editing helpers ---------- */

/**
  Insert a rule where it reads naturally: after the last rule of its kind or attribute, or,
  with `first`, before the first one, so it's tried before the others.
*/
export function insertRule(rules: Rule[], rule: Rule, position: "first" | "last" = "last"): Rule[] {
  if (position === "first") {
    const firstIndex = rules.findIndex((r) => slotOf(r) === slotOf(rule));
    if (firstIndex !== -1) return [...rules.slice(0, firstIndex), rule, ...rules.slice(firstIndex)];
  }
  const lastIndex = rules.reduce((last, r, i) => {
    const sameSlot = isEligibility(rule) ? isEligibility(r) : !isEligibility(r) && r.attribute === (rule as ValueRule).attribute;
    return sameSlot ? i : last;
  }, -1);
  if (lastIndex === -1) return isEligibility(rule) ? [rule, ...rules] : [...rules, rule];
  return [...rules.slice(0, lastIndex + 1), rule, ...rules.slice(lastIndex + 1)];
}

/** Rules compete only within a slot: eligibility rules together, value rules per attribute. */
export function slotOf(rule: Rule | NewRule): string {
  return isEligibility(rule) ? "" : (rule as ValueRule).attribute;
}

/** Move a rule one place up or down among the rules in its slot. */
export function moveRule(rules: Rule[], id: string, direction: -1 | 1): Rule[] {
  const i = rules.findIndex((r) => r.id === id);
  if (i === -1) return rules;
  const slot = slotOf(rules[i]);
  let j = i + direction;
  while (j >= 0 && j < rules.length && slotOf(rules[j]) !== slot) j += direction;
  if (j < 0 || j >= rules.length) return rules;
  const next = [...rules];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** True when two rules do the same thing, ignoring ids and who proposed them. */
export function sameRule(a: Rule | NewRule, b: Rule | NewRule): boolean {
  const strip = (r: Rule | NewRule) => {
    const { origin: _origin, ...rest } = r as Rule;
    return JSON.stringify({ ...rest, id: undefined });
  };
  return strip(a) === strip(b);
}

export interface RuleChanges {
  added: Rule[];
  removed: Rule[];
  changed: { before: Rule; after: Rule }[];
  moved: boolean;
}

export function diffRules(before: Rule[], after: Rule[]): RuleChanges {
  const added = after.filter((r) => !before.some((b) => b.id === r.id));
  const removed = before.filter((r) => !after.some((a) => a.id === r.id));
  const changed = after.flatMap((r) => {
    const b = before.find((x) => x.id === r.id);
    return b && JSON.stringify(b) !== JSON.stringify(r) ? [{ before: b, after: r }] : [];
  });
  const kept = (list: Rule[]) => list.filter((r) => before.some((b) => b.id === r.id) && after.some((a) => a.id === r.id)).map((r) => r.id);
  const moved = kept(before).join() !== kept(after).join();
  return { added, removed, changed, moved };
}

export function ruleChangeCount(c: RuleChanges): number {
  return c.added.length + c.removed.length + c.changed.length + (c.moved ? 1 : 0);
}
