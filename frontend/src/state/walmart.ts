import { useMemo } from "react";
import { catalogFor } from "@/data/catalog";
import { sampleItem } from "@/data/walmart";
import type { Feed } from "@/domain/types";
import type { WalmartMatch } from "@/domain/walmart";
import { usePublishedBuild } from "./builds";
import { useStore } from "./store";

/** Products in the feed whose ISBN matched a Walmart item with a different title, with any decision made. */
export function useWalmartMatches(feed: Feed): WalmartMatch[] {
  const { channel } = useStore();
  const build = usePublishedBuild(feed);
  const decisions = channel.matches?.[feed.id];
  return useMemo(() => {
    if (feed.destination !== "walmart-us") return [];
    return catalogFor(feed.shopId).flatMap((variant): WalmartMatch[] => {
      const offer = build.byKey.get(variant.key);
      if (!variant.walmartMatchTitle || !offer || offer.status === "excluded") return [];
      const isbn = offer.values["productIdentifiers.ISBN"]?.value ?? "";
      return [{ key: variant.key, variant, isbn, item: sampleItem(variant), decision: decisions?.[variant.key] }];
    });
  }, [feed.destination, feed.shopId, build, decisions]);
}
