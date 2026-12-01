"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRequestJSON } from "@/lib/api";
import type { Website } from "@/lib/websites";
import sites from "@/data/nav/sites.json";
import categories from "@/data/nav/cates.json";
import NavSection from "./NavSection";
import { CircleAlert, Search, X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function ResourceDirectory() {
  const content = useTranslations("content");
  const t = useTranslations("ui");
  const request = useRequestJSON();
  const copy = useTranslations("help");
  const [query, setQuery] = useState("");
  const [approved, setApproved] = useState<Website[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const searchInput = useRef<HTMLInputElement>(null);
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
      <div role="search" className="relative w-full max-w-md">
        <Search
          className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
          aria-hidden
        />
        <Input
          ref={searchInput}
          type="search"
          aria-label={copy("resourceSearch")}
          placeholder={copy("resourceSearch")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="bg-card h-11 ps-9 pe-12 shadow-none [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={copy("clearSearch")}
            onClick={() => {
              setQuery("");
              searchInput.current?.focus();
            }}
            className="absolute end-1 top-1/2 -translate-y-1/2"
          >
            <X className="size-4" aria-hidden />
          </Button>
        )}
      </div>
      {error && (
        <Alert role="status">
          <CircleAlert aria-hidden className="size-4" />
          <AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>{t("websiteLoadError")}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRetry((n) => n + 1)}
            >
              {t("refresh")}
            </Button>
          </AlertDescription>
        </Alert>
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
