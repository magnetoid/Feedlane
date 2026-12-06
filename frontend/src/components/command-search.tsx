import { CircleAlert, FileText, ListTree, Package, Plus, Search, Store, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { catalogFor } from "@/data/catalog";
import { displayName } from "@/domain/catalog";
import { plugin } from "@/domain/plugins";
import { shopsInSetup } from "@/domain/setup";
import { cn } from "@/lib/utils";
import { usePublishedBuilds } from "@/state/builds";
import { useScoped, useStore } from "@/state/store";
import { NAV, PREVIEWS, WORKSPACE } from "./nav";

/*
  Search everything from one box, opened with ⌘K or Ctrl K: pages, shops, feeds and their
  tabs, products by name, SKU, ISBN or author, and the issues in each feed.
*/

interface Result {
  id: string;
  group: string;
  label: string;
  detail?: string;
  icon: LucideIcon;
  go: () => void;
}

const GROUP_ORDER = ["Pages", "Shops", "Feeds", "Products", "Issues"];
const LIMIT: Record<string, number> = { Pages: 8, Shops: 5, Feeds: 8, Products: 8, Issues: 6 };

const FEED_TABS: { tab: string; label: (destination: string) => string }[] = [
  { tab: "preview", label: () => "Preview" },
  { tab: "rules", label: () => "Rules" },
  { tab: "versions", label: () => "Versions" },
  { tab: "issues", label: () => "Issues" },
  { tab: "channel", label: (d) => (d === "walmart-us" ? "Walmart results" : "Google results") },
  { tab: "ads", label: () => "Ads" },
  { tab: "runs", label: () => "Runs" },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
export const SEARCH_SHORTCUT = isMac ? "⌘K" : "Ctrl K";

export function CommandSearch() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-2 bg-surface px-2.5 text-ink-2 sm:w-56 sm:justify-start"
        onClick={() => setOpen(true)}
        aria-label="Search"
        aria-keyshortcuts={isMac ? "Meta+K" : "Control+K"}
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden sm:inline">Search</span>
        <kbd className="ml-auto hidden rounded border border-line px-1 font-sans text-[0.7rem] text-ink-3 sm:inline">{SEARCH_SHORTCUT}</kbd>
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl" showCloseButton={false}>
          <DialogTitle className="sr-only">Search</DialogTitle>
          <DialogDescription className="sr-only">Search pages, shops, feeds, products and issues.</DialogDescription>
          {open && <SearchBox close={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SearchBox({ close }: { close: () => void }) {
  const navigate = useNavigate();
  const { settings, setScope, scope } = useStore();
  const { shops, feeds } = useScoped();
  const builds = usePublishedBuilds(feeds);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  // Every product in the shops in view, read once per open.
  const products = useMemo(
    () =>
      shops.flatMap((shop) =>
        catalogFor(shop.id).map((v) => ({
          v,
          shop,
          hay: [displayName(v), v.fields.sku, v.fields.isbn, v.fields.gtin, v.fields.author].join(" ").toLowerCase(),
        })),
      ),
    [shops],
  );

  const results = useMemo(() => {
    const go = (to: string) => () => {
      navigate(to);
      close();
    };
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (hay: string) => tokens.every((t) => hay.toLowerCase().includes(t));
    const out: Result[] = [];

    const pages = [
      ...NAV,
      ...PREVIEWS.map((p) => ({ ...p, detail: "Preview" })),
      ...WORKSPACE,
      { to: "/shops/new", label: "Add a shop", icon: Plus },
      { to: "/settings#plugins", label: "Plugins", icon: FileText, detail: "Settings" },
    ];
    for (const p of pages) {
      const detail = "detail" in p ? (p.detail as string) : undefined;
      if (matches(`${p.label} ${detail ?? ""}`)) out.push({ id: `page:${p.to}`, group: "Pages", label: p.label, detail, icon: p.icon, go: go(p.to) });
    }

    for (const shop of settings.shops) {
      if (!matches(`${shop.name} ${shop.domain} shop`)) continue;
      out.push({
        id: `shop:${shop.id}`,
        group: "Shops",
        label: scope === shop.id ? `${shop.name} (showing now)` : `Show only ${shop.name}`,
        detail: shop.domain,
        icon: Store,
        go: () => {
          setScope(shop.id);
          go("/")();
        },
      });
    }
    if (scope !== "all" && matches("all shops show")) {
      out.push({ id: "shop:all", group: "Shops", label: "Show all shops", icon: Store, go: () => (setScope("all"), go("/")()) });
    }
    for (const { shop, progress } of shopsInSetup(settings)) {
      if (!matches(`${shop.name} setup set up finish`)) continue;
      out.push({
        id: `setup:${shop.id}`,
        group: "Shops",
        label: `Finish setting up ${shop.name}`,
        detail: `${progress.done} of ${progress.total} done`,
        icon: Store,
        go: go(`/shops/${shop.id}/setup`),
      });
    }

    // A feed's tabs show only when the query names one, so "outlet rules" goes straight there.
    const tabQuery = (destination: string) =>
      FEED_TABS.filter((t) => tokens.some((tok) => t.label(destination).toLowerCase().startsWith(tok)));
    for (const feed of feeds) {
      const dest = plugin(feed.destination).name;
      if (matches(`${feed.name} ${dest} feed`)) {
        out.push({ id: `feed:${feed.id}`, group: "Feeds", label: feed.name, detail: dest, icon: ListTree, go: go(`/feeds/${feed.id}`) });
      }
      for (const t of tabQuery(feed.destination)) {
        const label = t.label(feed.destination);
        if (!matches(`${feed.name} ${dest} ${label}`)) continue;
        out.push({
          id: `feed:${feed.id}:${t.tab}`,
          group: "Feeds",
          label: `${feed.name}: ${label}`,
          detail: dest,
          icon: ListTree,
          go: go(`/feeds/${feed.id}?tab=${t.tab}`),
        });
      }
    }

    if (query.trim().length >= 2) {
      let n = 0;
      for (const p of products) {
        if (!tokens.every((t) => p.hay.includes(t))) continue;
        out.push({
          id: `product:${p.v.key}`,
          group: "Products",
          label: displayName(p.v),
          detail: `${p.v.fields.sku}${shops.length > 1 ? `, ${p.shop.name}` : ""}`,
          icon: Package,
          go: go(`/products?product=${encodeURIComponent(p.v.key)}`),
        });
        if (++n >= LIMIT.Products) break;
      }

      for (const feed of feeds) {
        for (const issue of builds.get(feed.id)?.issues ?? []) {
          if (!matches(`${issue.title} ${feed.name} issue`)) continue;
          out.push({
            id: `issue:${feed.id}:${issue.code}`,
            group: "Issues",
            label: issue.title,
            detail: `${feed.name}, ${issue.offerKeys.length} ${issue.offerKeys.length === 1 ? "offer" : "offers"}`,
            icon: CircleAlert,
            go: go(`/feeds/${feed.id}?tab=issues`),
          });
        }
      }
    }

    // Keep each group short, in a fixed order.
    return GROUP_ORDER.flatMap((g) => out.filter((r) => r.group === g).slice(0, LIMIT[g]));
  }, [query, settings, shops, feeds, builds, products, scope, setScope, navigate, close]);

  const current = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[current]?.go();
    }
  };

  let index = -1;
  return (
    <div>
      <div className="flex items-center gap-2 border-b border-line px-4">
        <Search className="size-4 shrink-0 text-ink-3" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={results.length ? `search-${current}` : undefined}
          aria-label="Search pages, shops, feeds, products and issues"
          placeholder="Search pages, feeds, products by name, SKU or ISBN"
          className="h-12 w-full bg-transparent text-ink outline-none placeholder:text-ink-3"
        />
      </div>

      <ul ref={listRef} id="search-results" role="listbox" aria-label="Results" className="max-h-[min(60vh,28rem)] overflow-y-auto py-2">
        {results.length === 0 && <li className="px-4 py-6 text-center text-ink-2">Nothing matches "{query.trim()}".</li>}
        {GROUP_ORDER.map((g) => {
          const items = results.filter((r) => r.group === g);
          if (!items.length) return null;
          return (
            <li key={g} role="presentation">
              <div className="px-4 pt-2 pb-1 text-xs font-medium text-ink-3" id={`search-group-${g}`}>
                {g}
              </div>
              <ul role="group" aria-labelledby={`search-group-${g}`}>
                {items.map((r) => {
                  index++;
                  const i = index;
                  const isActive = i === current;
                  return (
                    <li
                      key={r.id}
                      id={`search-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={isActive}
                      onMouseMove={() => setActive(i)}
                      onClick={r.go}
                      className={cn("mx-2 flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2", isActive && "bg-brand-soft")}
                    >
                      <r.icon className="size-4 shrink-0 text-ink-3" aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-ink">{r.label}</span>
                      {r.detail && <span className="shrink-0 truncate text-xs text-ink-2">{r.detail}</span>}
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>

      <p className="border-t border-line px-4 py-2 text-xs text-ink-3">Arrow keys to move, Enter to open, Esc to close</p>
    </div>
  );
}
