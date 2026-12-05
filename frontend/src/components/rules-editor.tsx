import { ArrowDown, ArrowUp, Pencil, Plus, Sparkles, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { catalogFor } from "@/data/catalog";
import { SOURCE_FIELD_IDS, SOURCE_FIELDS, type SourceField } from "@/domain/catalog";
import {
  buildFeed,
  describeCondition,
  describeRule,
  diffRules,
  insertRule,
  isEligibility,
  moveRule,
  sameRule,
  slotOf,
  specFor,
  TEMPLATE_TOKENS,
  type AttributeSpec,
  type Condition,
  type ConditionOp,
  type EligibilityRule,
  type FeedBuild,
  type NewRule,
  type Rule,
  type ValueRule,
} from "@/domain/rules";
import { openRuleset, publishedRuleset } from "@/domain/rulesets";
import type { Feed } from "@/domain/types";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildFor, sourceFor } from "@/state/builds";
import { useStore } from "@/state/store";
import { RulesStatusBar } from "./approval-actions";
import { Panel, Section } from "./page";
import { ImpactPanel } from "./rules-impact";
import { Segmented } from "./segmented";

/*
  The rules tab of a feed. Published rules are shown read-only; "Edit rules" opens a
  draft, and every change to the draft rebuilds the feed so the panel on the right shows
  what it does before anyone submits it.
*/

interface Ctx {
  feed: Feed;
  rules: Rule[];
  build: FeedBuild;
  editable: boolean;
  update: (rules: Rule[]) => void;
  mark: (id: string) => "Added" | "Edited" | undefined;
}

export function RulesTab({ feed }: { feed: Feed }) {
  const { rules: state, applyRules } = useStore();
  const published = publishedRuleset(state, feed.id);
  const open = openRuleset(state, feed.id);
  const current = open ?? published;
  const base = buildFor(feed, published.rules);
  const build = buildFor(feed, current.rules);
  const changes = open ? diffRules(published.rules, open.rules) : undefined;

  const ctx: Ctx = {
    feed,
    rules: current.rules,
    build,
    editable: open?.status === "draft",
    update: (rules) => applyRules({ type: "draft/update", feedId: feed.id, rules }),
    mark: (id) =>
      changes?.added.some((r) => r.id === id) ? "Added" : changes?.changed.some((c) => c.after.id === id) ? "Edited" : undefined,
  };

  return (
    <div className="space-y-6">
      <RulesStatusBar feed={feed} published={published} open={open} base={base} next={build} />
      <div className={cn("grid items-start gap-6", open && "xl:grid-cols-[minmax(0,1fr)_23rem]")}>
        <div className="min-w-0 space-y-8">
          <EligibilityRules {...ctx} />
          <AttributeRules {...ctx} />
        </div>
        {open && <ImpactPanel base={base} next={build} baseVersion={published.version!} className="xl:sticky xl:top-16" />}
      </div>
    </div>
  );
}

/* ---------- Which products go in ---------- */

function EligibilityRules(ctx: Ctx) {
  const { rules, build, editable } = ctx;
  const list = rules.filter(isEligibility);
  const [adding, setAdding] = useState(false);

  return (
    <Section
      title="Which products go in"
      description={
        <>
          {num(build.counts.eligible)} of {num(build.counts.source)} variants in the shop go in. Only-include rules narrow the
          catalog first; then the first exclude rule that matches keeps a product out.
        </>
      }
    >
      <Panel>
        {list.length === 0 ? (
          <p className="px-5 py-4 text-ink-2">No rules, so every product in the shop goes in.</p>
        ) : (
          <ol className="divide-y divide-line">
            {list.map((r, i) => (
              <li key={r.id} className="px-5 py-2.5">
                <RuleRow
                  ctx={ctx}
                  rule={r}
                  position={i + 1}
                  first={i === 0}
                  last={i === list.length - 1}
                  title={
                    <>
                      <span className="font-medium">{r.kind === "exclude" ? "Exclude" : "Only include"}</span> {r.label}
                    </>
                  }
                  detail={`When ${describeCondition(r.when)}`}
                  stat={`Keeps out ${num(build.excludedByRule.get(r.id) ?? 0)}`}
                />
              </li>
            ))}
          </ol>
        )}
        {editable && (
          <div className="border-t border-line px-5 py-3">
            {adding ? (
              <AddEligibilityRule ctx={ctx} onDone={() => setAdding(false)} />
            ) : (
              <AddButton onClick={() => setAdding(true)}>Add a rule</AddButton>
            )}
          </div>
        )}
      </Panel>
    </Section>
  );
}

/* ---------- Attributes ---------- */

function AttributeRules(ctx: Ctx) {
  const spec = specFor(ctx.feed.destination);
  // How many offers each rule supplied the value for, so fallbacks show their worth.
  const used = useMemo(() => {
    const m = new Map<string, number>();
    for (const o of ctx.build.offers)
      for (const v of Object.values(o.values)) if (v.value && v.ruleId) m.set(v.ruleId, (m.get(v.ruleId) ?? 0) + 1);
    return m;
  }, [ctx.build]);

  return (
    <Section
      title="Attributes"
      description={`${spec.templateName} template. For each attribute Feedlane tries the rules from the top and uses the first one that gives a value, so the rules below the first are fallbacks.`}
    >
      <Panel>
        <div className="divide-y divide-line">
          {spec.attributes.map((a) => (
            <AttributeBlock key={a.name} ctx={ctx} attribute={a} used={used} />
          ))}
        </div>
      </Panel>
    </Section>
  );
}

function AttributeBlock({ ctx, attribute, used }: { ctx: Ctx; attribute: AttributeSpec; used: Map<string, number> }) {
  const [adding, setAdding] = useState(false);
  const list = ctx.rules.filter((r): r is ValueRule => !isEligibility(r) && r.attribute === attribute.name);
  const covered = ctx.build.coverage.get(attribute.name) ?? 0;
  const eligible = ctx.build.counts.eligible;
  const short = attribute.required && covered < eligible;

  return (
    <div id={`attr-${attribute.name}`} className="px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex items-baseline gap-2">
          <code className="font-mono font-medium text-ink">{attribute.name}</code>
          <span className="text-xs text-ink-2">{attribute.required ? "Required" : "Optional"}</span>
        </div>
        <span className={cn("tabular text-xs", short ? "font-medium text-error" : "text-ink-2")}>
          {covered === eligible ? `All ${num(eligible)} have a value` : `${num(covered)} of ${num(eligible)} have a value`}
        </span>
      </div>

      {list.length === 0 ? (
        <p className="mt-2 text-ink-2">No rule, so this stays empty.</p>
      ) : (
        <ol className="mt-2 space-y-0.5">
          {list.map((r, i) => (
            <li key={r.id}>
              <RuleRow
                ctx={ctx}
                rule={r}
                position={i + 1}
                first={i === 0}
                last={i === list.length - 1}
                title={describeRule(r)}
                stat={used.get(r.id) ? `Used for ${num(used.get(r.id)!)}` : "Not used"}
              />
            </li>
          ))}
        </ol>
      )}

      {ctx.editable &&
        (adding ? (
          <AddValueRule ctx={ctx} attribute={attribute.name} onDone={() => setAdding(false)} />
        ) : (
          <AddButton onClick={() => setAdding(true)} className="mt-1">
            {list.length ? "Add a fallback" : "Add a rule"}
          </AddButton>
        ))}
    </div>
  );
}

/* ---------- One rule ---------- */

function RuleRow({
  ctx,
  rule,
  position,
  first,
  last,
  title,
  detail,
  stat,
}: {
  ctx: Ctx;
  rule: Rule;
  position: number;
  first: boolean;
  last: boolean;
  title: ReactNode;
  detail?: string;
  stat: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const editableText = rule.kind === "template" ? rule.template : rule.kind === "fixed" ? rule.value : undefined;
  const mark = ctx.mark(rule.id);
  const where = isEligibility(rule) ? "" : ` for ${slotOf(rule)}`;

  const save = () => {
    const v = text.trim();
    if (!v || v === editableText) return setEditing(false);
    ctx.update(
      ctx.rules.map((r) =>
        r.id !== rule.id ? r : r.kind === "template" ? { ...r, template: v } : r.kind === "fixed" ? { ...r, value: v } : r,
      ),
    );
    setEditing(false);
  };

  return (
    <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 py-1 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto]">
      <span className="tabular pt-px text-xs text-ink-3">{position}</span>
      <div className="min-w-0">
        {editing ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={rule.kind === "template" ? "Template" : "Value"}
              className="h-8 max-w-md min-w-48 flex-1 font-mono text-[0.8rem]"
              autoFocus
              onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
            />
            <Button type="submit" size="sm">
              Save
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]">
            <span className="text-ink">{title}</span>
            {rule.origin === "janus" && (
              <span className="inline-flex items-center gap-1 text-xs text-brand">
                <Sparkles aria-hidden className="size-3" />
                Proposed by Janus
              </span>
            )}
            {mark && <span className="text-xs font-medium text-info">{mark} in this draft</span>}
          </div>
        )}
        {detail && <div className="text-xs text-ink-2">{detail}</div>}
      </div>

      <div className="col-start-2 flex items-center gap-1 sm:col-start-3 sm:justify-end">
        <span className="tabular mr-1 text-xs whitespace-nowrap text-ink-2">{stat}</span>
        {ctx.editable && !editing && (
          <>
            {editableText !== undefined && (
              <IconButton
                label={`Edit ${rule.kind === "template" ? "template" : "value"}${where}`}
                onClick={() => {
                  setText(editableText);
                  setEditing(true);
                }}
              >
                <Pencil />
              </IconButton>
            )}
            <IconButton label={`Move up${where}`} disabled={first} onClick={() => ctx.update(moveRule(ctx.rules, rule.id, -1))}>
              <ArrowUp />
            </IconButton>
            <IconButton label={`Move down${where}`} disabled={last} onClick={() => ctx.update(moveRule(ctx.rules, rule.id, 1))}>
              <ArrowDown />
            </IconButton>
            <IconButton label={`Remove rule${where}`} onClick={() => ctx.update(ctx.rules.filter((r) => r.id !== rule.id))}>
              <X />
            </IconButton>
          </>
        )}
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="size-7 text-ink-2 hover:text-ink [&_svg]:size-3.5"
    >
      {children}
    </Button>
  );
}

function AddButton({ onClick, children, className }: { onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className={cn("-ml-2 text-brand hover:text-brand-strong", className)}>
      <Plus />
      {children}
    </Button>
  );
}

/* ---------- Adding rules ---------- */

/** The feed built with a candidate rule added, to show what adding it would do. */
function useWithCandidate(feed: Feed, rules: Rule[], candidate: NewRule | null): FeedBuild | null {
  const key = candidate ? JSON.stringify(candidate) : "";
  return useMemo(
    () =>
      candidate
        ? buildFeed(sourceFor(feed), insertRule(rules, { ...candidate, id: "candidate" } as Rule), feed.destination)
        : null,
    // The key stands in for the candidate object, which is rebuilt on every render.
    [feed, rules, key],
  );
}

function FormShell({
  title,
  onCancel,
  onSubmit,
  canSubmit,
  preview,
  children,
}: {
  title: string;
  onCancel: () => void;
  onSubmit: () => void;
  canSubmit: boolean;
  preview?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form
      className="mt-2 space-y-3 rounded-md border border-line bg-paper p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      <p className="font-medium text-ink">{title}</p>
      {children}
      {preview && <p className="text-xs text-ink-2">{preview}</p>}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!canSubmit}>
          Add rule
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function AddEligibilityRule({ ctx, onDone }: { ctx: Ctx; onDone: () => void }) {
  const { applyRules } = useStore();
  const [kind, setKind] = useState<EligibilityRule["kind"]>("exclude");
  const [when, setWhen] = useState<Condition>({ field: "category", op: "is", value: "" });
  const [label, setLabel] = useState("");

  const complete = !needsValue(when.op) || !!when.value?.trim();
  const candidate: NewRule | null = complete
    ? { kind, when: { ...when, value: when.value?.trim() }, label: label.trim() || describeCondition(when) }
    : null;
  const after = useWithCandidate(ctx.feed, ctx.rules, candidate);
  const duplicate = candidate && ctx.rules.some((r) => isEligibility(r) && r.kind === kind && JSON.stringify(r.when) === JSON.stringify(candidate.when));

  return (
    <FormShell
      title="New rule for which products go in"
      onCancel={onDone}
      canSubmit={!!candidate && !duplicate}
      onSubmit={() => {
        applyRules({ type: "draft/addRule", feedId: ctx.feed.id, rule: candidate! });
        onDone();
      }}
      preview={
        duplicate
          ? "There's already a rule like this."
          : after &&
            `With it, ${num(after.counts.eligible)} of ${num(after.counts.source)} variants go in (now ${num(ctx.build.counts.eligible)}).`
      }
    >
      <Segmented
        label="Rule type"
        value={kind}
        onChange={setKind}
        options={[
          { value: "exclude", label: "Exclude" },
          { value: "include_only", label: "Only include" },
        ]}
      />
      <ConditionFields shopId={ctx.feed.shopId} value={when} onChange={setWhen} />
      <div className="space-y-1.5">
        <Label htmlFor="elig-label">Name</Label>
        <Input
          id="elig-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={candidate ? describeCondition(when) : "For example, Gift cards"}
          className="max-w-sm bg-surface"
        />
      </div>
    </FormShell>
  );
}

type ValueKind = "field" | "template" | "fixed";
type Transform = "none" | "isbn13" | "price";

function AddValueRule({ ctx, attribute, onDone }: { ctx: Ctx; attribute: string; onDone: () => void }) {
  const { applyRules } = useStore();
  const [kind, setKind] = useState<ValueKind>("field");
  const [from, setFrom] = useState<SourceField>("description");
  const [transform, setTransform] = useState<Transform>("none");
  const [template, setTemplate] = useState("");
  const [value, setValue] = useState("");
  const [onlyWhen, setOnlyWhen] = useState(false);
  const [when, setWhen] = useState<Condition>({ field: "edition", op: "is", value: "" });
  const id = `add-${attribute.replace(/\W/g, "-")}`;

  let candidate: NewRule | null = null;
  if (kind === "field") candidate = transform === "none" ? { kind, attribute, from } : { kind, attribute, from, transform };
  if (kind === "template" && template.trim()) candidate = { kind, attribute, template: template.trim() };
  if (kind === "fixed" && value.trim() && (!onlyWhen || !needsValue(when.op) || when.value?.trim()))
    candidate = onlyWhen ? { kind, attribute, value: value.trim(), when } : { kind, attribute, value: value.trim() };

  const after = useWithCandidate(ctx.feed, ctx.rules, candidate);
  const duplicate = candidate && ctx.rules.some((r) => sameRule(r, candidate));
  const before = ctx.build.coverage.get(attribute) ?? 0;
  const gained = after ? (after.coverage.get(attribute) ?? 0) - before : 0;

  let preview: ReactNode = null;
  if (duplicate) preview = "This attribute already has this rule.";
  else if (after) {
    const invalid =
      after.counts.invalid !== ctx.build.counts.invalid
        ? ` Invalid offers go from ${num(ctx.build.counts.invalid)} to ${num(after.counts.invalid)}.`
        : "";
    preview = `Tried after the rules above. ${
      gained > 0 ? `It fills ${num(gained)} more ${gained === 1 ? "offer" : "offers"}.` : "It wouldn't fill any offers the rules above leave empty."
    }${invalid}`;
  }

  return (
    <FormShell
      title={`New rule for ${attribute}`}
      onCancel={onDone}
      canSubmit={!!candidate && !duplicate}
      onSubmit={() => {
        applyRules({ type: "draft/addRule", feedId: ctx.feed.id, rule: candidate! });
        onDone();
      }}
      preview={preview}
    >
      <Segmented
        label="Value comes from"
        value={kind}
        onChange={setKind}
        options={[
          { value: "field", label: "A shop field" },
          { value: "template", label: "A template" },
          { value: "fixed", label: "A fixed value" },
        ]}
      />

      {kind === "field" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-from`}>Shop field</Label>
            <FieldSelect id={`${id}-from`} value={from} onChange={setFrom} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-transform`}>Use it</Label>
            <Select value={transform} onValueChange={(v) => setTransform(v as Transform)}>
              <SelectTrigger id={`${id}-transform`} className="w-full bg-surface">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">As it is</SelectItem>
                <SelectItem value="isbn13">Only if it passes the ISBN-13 check</SelectItem>
                <SelectItem value="price">As a price, with the shop currency</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {kind === "template" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-template`}>Template</Label>
          <Input
            id={`${id}-template`}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            placeholder="{title} ({edition})"
            className="bg-surface font-mono text-[0.8rem]"
          />
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
            Insert
            {TEMPLATE_TOKENS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTemplate((s) => `${s}{${t}}`)}
                className="rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-ink hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {`{${t}}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {kind === "fixed" && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={`${id}-value`}>Value</Label>
            <Input id={`${id}-value`} value={value} onChange={(e) => setValue(e.target.value)} className="max-w-sm bg-surface" />
          </div>
          <label className="flex items-center gap-2 text-ink">
            <input type="checkbox" checked={onlyWhen} onChange={(e) => setOnlyWhen(e.target.checked)} className="size-4 accent-brand" />
            Only when
          </label>
          {onlyWhen && <ConditionFields shopId={ctx.feed.shopId} value={when} onChange={setWhen} />}
        </div>
      )}
    </FormShell>
  );
}

/* ---------- Conditions ---------- */

const OPS: { value: ConditionOp; label: string }[] = [
  { value: "is", label: "is" },
  { value: "is_not", label: "is not" },
  { value: "contains", label: "contains" },
  { value: "is_empty", label: "is empty" },
  { value: "is_not_empty", label: "is not empty" },
];

const needsValue = (op: ConditionOp) => op !== "is_empty" && op !== "is_not_empty";

/** Values a field takes in the shop, offered as suggestions when there aren't too many. */
function suggestionsFor(shopId: string, field: SourceField): string[] {
  const values = new Set<string>();
  for (const v of catalogFor(shopId)) {
    for (const part of field === "tags" ? v.fields.tags.split(",") : [v.fields[field]]) {
      if (part.trim()) values.add(part.trim());
      if (values.size > 40) return [];
    }
  }
  return [...values].sort();
}

function ConditionFields({ shopId, value, onChange }: { shopId: string; value: Condition; onChange: (c: Condition) => void }) {
  const listId = `values-${value.field}`;
  const suggestions = useMemo(() => suggestionsFor(shopId, value.field), [shopId, value.field]);
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)]">
      <FieldSelect value={value.field} onChange={(field) => onChange({ ...value, field, value: "" })} ariaLabel="Shop field" />
      <Select value={value.op} onValueChange={(op) => onChange({ ...value, op: op as ConditionOp })}>
        <SelectTrigger aria-label="Comparison" className="w-full bg-surface">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {OPS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {needsValue(value.op) && (
        <>
          <Input
            aria-label="Value"
            value={value.value ?? ""}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
            list={suggestions.length ? listId : undefined}
            placeholder={suggestions[0] ? `For example, ${suggestions[0]}` : undefined}
            className="bg-surface"
          />
          {suggestions.length > 0 && (
            <datalist id={listId}>
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
        </>
      )}
    </div>
  );
}

function FieldSelect({
  id,
  value,
  onChange,
  ariaLabel,
}: {
  id?: string;
  value: SourceField;
  onChange: (f: SourceField) => void;
  ariaLabel?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SourceField)}>
      <SelectTrigger id={id} aria-label={ariaLabel} className="w-full bg-surface">
        <SelectValue>{SOURCE_FIELDS[value].label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {SOURCE_FIELD_IDS.map((f) => (
          <SelectItem key={f} value={f}>
            {SOURCE_FIELDS[f].label}
            <span className="font-mono text-xs text-ink-3">{SOURCE_FIELDS[f].path}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
