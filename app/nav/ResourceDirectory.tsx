"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useRequestJSON } from "@/lib/api";
import type { Website } from "@/lib/websites";
import sites from "@/data/nav/sites.json";
import categories from "@/data/nav/cates.json";
import NavSection from "./NavSection";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ResourceDirectory() {
  const content = useTranslations("content");
  const t = useTranslations("ui");
  const request = useRequestJSON();
  const copy = useTranslations("help");
  const [query, setQuery] = useState("");
  const [approved, setApproved] = useState<Website[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    request<Website[]>("/api/v2/websites")
      .then((rows) => {
        if (active) {
          setApproved(rows);
          setError(false);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [request, retry]);
  const data: Record<string, string[]> = sites;
  const needle = query.trim().toLocaleLowerCase();
  const groups = Object.entries(categories)
    .map(([category, { show }]) => {
      const existing: Website[] = show.map((id) => ({
        id: `seed-${id}`,
        name: data[id][0],
        url: data[id][1],
        category,
        description: "",
        icon_path: `/site-icons/${id}.png`,
      }));
      const known = new Set(existing.map((site) => new URL(site.url).href));
      const items = [
        ...existing,
        ...approved.filter(
          (site) => site.category === category && !known.has(site.url),
        ),
      ].filter((site) =>
        [
          site.name,
          site.description,
          site.url,
          content(`category_${category}`),
        ].some((field) => field.toLocaleLowerCase().includes(needle)),
      );
      return { category, items };
    })
    .filter((group) => group.items.length);
  return (
    <div className="space-y-5">
      <div
        role="search"
        className="border-input bg-card focus-within:border-primary flex w-full max-w-md items-center gap-3 border px-3"
      >
        <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <input
          type="search"
          aria-label={copy("resourceSearch")}
          placeholder={copy("resourceSearch")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="min-w-0 flex-1 bg-transparent py-3 text-sm focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label={copy("clearSearch")}
            onClick={() => setQuery("")}
            className="grid size-8 place-items-center"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
      </div>
      {error && (
        <div
          role="status"
          className="text-muted-foreground flex flex-wrap items-center gap-3 text-sm"
        >
          {t("websiteLoadError")}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRetry((n) => n + 1)}
          >
            {t("refresh")}
          </Button>
        </div>
      )}
      <div className="divide-border divide-y border-b">
        {groups.map(({ category, items }) => (
          <NavSection
            key={category}
            cate={content(`category_${category}`)}
            items={items}
          />
        ))}
        {!groups.length && (
          <p role="status" className="text-muted-foreground py-8">
            {copy("noSites")}
          </p>
        )}
      </div>
    </div>
  );
}
