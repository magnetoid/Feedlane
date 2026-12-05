import { describe, expect, it } from "vitest";
import { catalogFor } from "@/data/catalog";
import { initialRules } from "@/data/rulesets";
import { categoryRows } from "./categories";
import { buildFeed } from "./rules";
import { publishedRuleset } from "./rulesets";

const rules = (feedId: string) => publishedRuleset(initialRules(), feedId).rules;

describe("category mapping preview", () => {
  const ibRules = rules("feed-ib-google");
  const ib = categoryRows(catalogFor("shop-ib"), {
    build: buildFeed(catalogFor("shop-ib"), ibRules, "google-merchant"),
    rules: ibRules,
  });
  const row = (id: string) => ib.find((r) => r.id === id)!;

  it("splits books by edition and counts every variant once", () => {
    expect(ib.reduce((n, r) => n + r.variants, 0)).toBe(catalogFor("shop-ib").length);
    expect(ib.map((r) => r.id)).toContain("Classics/Audiobook");
  });

  it("reads the Google category each edition gets from the feed's rules", () => {
    expect(row("Classics/Hardback").google).toMatchObject({ kind: "mapped", value: "Media > Books > Print Books" });
    expect(row("Classics/Ebook").google).toMatchObject({ kind: "mapped", value: "Media > Books > E-books" });
    expect(row("Classics/Audiobook").google).toMatchObject({ kind: "mapped", value: "Media > Books > Audiobooks" });
  });

  it("names the rule that leaves a category out", () => {
    expect(row("Gift cards/Gift card").google).toEqual({ kind: "excluded", label: "Gift cards" });
    expect(row("Events/Ticket").google).toEqual({ kind: "excluded", label: "Event tickets" });
  });

  it("gives print editions a Walmart product type and explains the rest", () => {
    expect(row("Classics/Paperback").walmart).toEqual({ kind: "mapped", value: "Books" });
    expect(row("Classics/Ebook").walmart.kind).toBe("none");
    expect(row("Subscriptions/Subscription").walmart).toEqual({ kind: "none", why: "Not sold on Walmart" });
  });

  it("shows no Google column for a shop without a Google feed", () => {
    expect(categoryRows(catalogFor("shop-outlet")).every((r) => r.google === null)).toBe(true);
  });
});
