import { useMemo, useState } from "react";
import { Link } from "react-router";
import { PageHeader, Panel, Section } from "@/components/page";
import { PreviewNote } from "@/components/preview-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { OVERRIDES } from "@/data/previews";
import type { BuiltOffer } from "@/domain/rules";
import type { Feed } from "@/domain/types";
import { dateTime, num, plural, timeAgo, timeUntil } from "@/lib/format";
import { usePublishedBuilds } from "@/state/builds";
import { ACTOR, useScoped } from "@/state/store";

/*
  Preview of bulk edit and overrides. An override changes one value for one offer, on top of
  the rules, and goes through approval like a rule change. Bulk edit sets a value for every
  offer that matches, without writing anything back to the store.
*/

const sent = (o: BuiltOffer) => o.status === "valid" || o.status === "warning";

export function BulkEditPage() {
  const { feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);

  const overrides = OVERRIDES.flatMap((ov) => {
    const feed = feeds.find((f) => f.id === ov.feedId);
    const build = builds.get(ov.feedId);
    if (!feed || !build) return [];
    const offer = build.offers.filter((o) => sent(o) && (!ov.pick.edition || o.variant.fields.edition === ov.pick.edition))[ov.pick.nth];
    if (!offer) return [];
    const fromRules = ov.exclude ? "In the feed" : (offer.values[ov.attribute]?.value ?? "");
    return [{ ov, feed, offer, fromRules, override: ov.exclude ? "Left out of the feed" : ov.value!(fromRules) }];
  });

  return (
    <>
      <PageHeader
        title="Bulk edit and overrides"
        description="Change what a feed sends for chosen offers without touching the store. Overrides sit on top of the rules, and every change goes through approval like a rule change."
      />
      <PreviewNote pluginId="bulk-edit" />

      <div className="space-y-10">
        <Section title={`Overrides in use (${overrides.length})`} description="One value for one offer. An override with an end date stops applying on its own.">
          <Panel className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Offer</TableHead>
                  <TableHead>Attribute</TableHead>
                  <TableHead>From the rules</TableHead>
                  <TableHead>Override</TableHead>
                  <TableHead className="pr-5">Why</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {overrides.map(({ ov, feed, offer, fromRules, override }) => (
                  <TableRow key={ov.id} className="align-top">
                    <TableCell className="py-3 pl-5 whitespace-normal">
                      <div className="max-w-[26ch] font-medium text-ink">{offer.name}</div>
                      <code className="font-mono text-xs text-ink-2">{offer.sku}</code>
                      <div className="text-xs text-ink-2">{feed.name}</div>
                    </TableCell>
                    <TableCell className="py-3">
                      <code className="font-mono text-xs">{ov.attribute}</code>
                    </TableCell>
                    <TableCell className="max-w-[24ch] py-3 whitespace-normal text-ink-2">{fromRules || "(empty)"}</TableCell>
                    <TableCell className="max-w-[24ch] py-3 whitespace-normal text-ink">{override}</TableCell>
                    <TableCell className="max-w-[30ch] py-3 pr-5 whitespace-normal">
                      <div className="text-ink">{ov.reason}</div>
                      <div className="text-xs text-ink-2" title={dateTime(ov.at)}>
                        {ov.by === ACTOR ? "You" : ov.by}, {timeAgo(ov.at)}
                        {ov.until && <>. Ends {timeUntil(ov.until)}</>}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Panel>
        </Section>

        {feeds.length > 0 && <BulkEdit feeds={feeds} />}
      </div>
    </>
  );
}

function BulkEdit({ feeds }: { feeds: Feed[] }) {
  const builds = usePublishedBuilds(feeds);
  const [feedId, setFeedId] = useState(feeds[0].id);
  const feed = feeds.find((f) => f.id === feedId) ?? feeds[0];
  const build = builds.get(feed.id)!;

  // Attributes most offers have but some don't: the gaps worth filling in bulk.
  const gaps = useMemo(() => {
    const eligible = build.counts.eligible;
    return [...build.coverage]
      .filter(([, n]) => n < eligible && n >= eligible / 2)
      .map(([attribute, n]) => ({ attribute, missing: eligible - n }))
      .sort((a, b) => b.missing - a.missing);
  }, [build]);
  const [attribute, setAttribute] = useState<string>("");
  const chosen = gaps.find((g) => g.attribute === attribute) ?? gaps[0];
  const [value, setValue] = useState("");

  const matched = chosen ? build.offers.filter((o) => o.status !== "excluded" && !o.values[chosen.attribute]?.value) : [];

  return (
    <Section title="Bulk edit" description="Fill a gap for every offer that has it, in one change.">
      <Panel>
        <div className="grid gap-4 border-b border-line p-5 md:grid-cols-3">
          <div>
            <label htmlFor="bulk-feed" className="mb-1.5 block font-medium text-ink">
              Feed
            </label>
            <Select
              value={feed.id}
              onValueChange={(v) => {
                setFeedId(v);
                setAttribute("");
              }}
            >
              <SelectTrigger id="bulk-feed" className="w-full bg-surface">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {feeds.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="bulk-attr" className="mb-1.5 block font-medium text-ink">
              Offers where this is empty
            </label>
            <Select value={chosen?.attribute ?? ""} onValueChange={setAttribute} disabled={gaps.length === 0}>
              <SelectTrigger id="bulk-attr" className="w-full bg-surface">
                <SelectValue placeholder="No gaps in this feed" />
              </SelectTrigger>
              <SelectContent>
                {gaps.map((g) => (
                  <SelectItem key={g.attribute} value={g.attribute}>
                    {g.attribute} <span className="text-ink-2">({num(g.missing)})</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="bulk-value" className="mb-1.5 block font-medium text-ink">
              Set it to
            </label>
            <Input
              id="bulk-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={chosen?.attribute === "brand" ? "Harbour Classics" : "A value for every match"}
              className="bg-surface"
              disabled={!chosen}
            />
          </div>
        </div>

        {chosen ? (
          <>
            <p className="px-5 pt-4 text-ink">
              {plural(matched.length, "offer")} in {feed.name} {matched.length === 1 ? "has" : "have"} no{" "}
              <code className="font-mono text-xs">{chosen.attribute}</code>. The first few:
            </p>
            <ul className="divide-y divide-line px-5 py-2">
              {matched.slice(0, 5).map((o) => (
                <li key={o.key} className="grid gap-1 py-2 sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-4">
                  <code className="font-mono text-xs text-ink-2">{o.sku}</code>
                  <span className="text-ink">{o.name}</span>
                  <span className={value ? "text-ink" : "text-ink-2"}>{value ? `Becomes "${value}"` : "Stays empty"}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="px-5 py-4 text-ink-2">Every offer in this feed has a value for each attribute most offers have.</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p className="max-w-[70ch] text-xs text-ink-2">
            Bulk edit comes in a later release. The same change works today as a rule that sets a fixed value when the attribute is
            empty.{" "}
            <Link to={`/feeds/${feed.id}?tab=rules`} className="text-brand underline-offset-4 hover:underline">
              Open the rules
            </Link>
          </p>
          <Button disabled>Add to the rules draft</Button>
        </div>
      </Panel>
    </Section>
  );
}
