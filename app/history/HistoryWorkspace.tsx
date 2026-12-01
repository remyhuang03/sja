"use client";

import {
  ArrowDown,
  ArrowUpRight,
  ChartNoAxesColumnIncreasing,
  Cloud,
  FileChartColumn,
  Laptop,
  LockKeyhole,
  Search,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { formatNames } from "@/app/analyze/report";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useRequestJSON } from "@/lib/api";
import {
  hasStatus,
  requestMessage,
  useHistoryResource,
} from "@/lib/history-api";
import {
  historyPath,
  reportPath,
  type ReportScope,
  signInPath,
} from "@/lib/history-routes";
import {
  clearLocalReports,
  type HistoryReport,
  localHistoryLimit,
  useLocalReports,
} from "@/lib/report-history";
import { cn } from "@/lib/utils";
import DeleteReportButton from "./DeleteReportButton";
import HistoryMessage from "./HistoryMessage";

export default function HistoryWorkspace({ source }: { source: ReportScope }) {
  const history = useTranslations("history");
  const scopes = [
    { id: "local", icon: Laptop, label: history("local") },
    { id: "cloud", icon: Cloud, label: history("cloud") },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-8 pb-16 sm:px-6 sm:pt-14">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl space-y-3">
          <h1 className="text-3xl tracking-tight sm:text-4xl">
            {history("title")}
          </h1>
          <p className="text-muted-foreground text-sm leading-6">
            {history("description")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-10 shadow-none">
            <Link href="/account">
              <UserRound aria-hidden />
              {history("accountTitle")}
            </Link>
          </Button>
          <Button asChild className="min-h-10 shadow-none">
            <Link href="/analyze">
              <ChartNoAxesColumnIncreasing aria-hidden />
              {history("newAnalysis")}
            </Link>
          </Button>
        </div>
      </header>
      <nav
        aria-label={history("storageLocation")}
        className="bg-muted mb-4 grid max-w-md grid-cols-2 gap-1 rounded-lg border p-1"
      >
        {scopes.map(({ id, icon: Icon, label }) => (
          <Link
            key={id}
            href={historyPath(id)}
            scroll={false}
            aria-current={id === source ? "page" : undefined}
            className={cn(
              "focus-visible:ring-ring flex min-h-11 items-center justify-center gap-2 rounded-md px-2 text-center text-sm font-medium focus-visible:ring-2 focus-visible:outline-none",
              id === source
                ? "bg-card text-foreground ring-border ring-1"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon aria-hidden className="size-4 shrink-0" />
            {label}
          </Link>
        ))}
      </nav>
      {source === "local" ? <BrowserReports /> : <CloudReports />}
    </div>
  );
}

function BrowserReports() {
  const history = useTranslations("history");
  const { items, pending, unavailable } = useLocalReports();
  if (pending)
    return <HistoryMessage loading title={history("loadingReports")} />;
  if (unavailable)
    return (
      <HistoryMessage
        title={history("browserUnavailable")}
        description={history("browserUnavailableHint")}
      />
    );

  return (
    <section className="space-y-4" aria-label={history("local")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground max-w-xl text-sm leading-6">
          {history("browserHint", { count: localHistoryLimit })}
        </p>
        {items.length > 0 && (
          <DeleteReportButton
            label={history("clearBrowser")}
            description={history("clearBrowserPrompt")}
            remove={() => {
              if (!clearLocalReports())
                throw new Error(history("deleteFailed"));
            }}
          />
        )}
      </div>
      {items.length ? (
        <ReportList source="local" items={items} />
      ) : (
        <HistoryMessage
          title={history("emptyBrowser")}
          description={history("emptyBrowserHint")}
        />
      )}
    </section>
  );
}

type HistoryPage = { items: HistoryReport[]; next_cursor: string | null };

function CloudReports() {
  const history = useTranslations("history");
  const { result, reload } = useHistoryResource<HistoryPage>("/api/history");
  if (result.state === "loading")
    return <HistoryMessage loading title={history("loadingReports")} />;
  if (result.state === "error") {
    if (hasStatus(result.error, 401))
      return (
        <HistoryMessage
          title={history("cloudNeedsSignIn")}
          description={history("cloudNeedsSignInHint")}
          action={
            <Button asChild className="shadow-none">
              <Link href={signInPath()}>
                <LockKeyhole aria-hidden />
                {history("emailSignIn")}
              </Link>
            </Button>
          }
        />
      );
    return (
      <HistoryMessage
        title={history("loadFailed")}
        description={requestMessage(result.error, history("tryAgain"))}
        action={
          <Button variant="outline" onClick={reload}>
            {history("retry")}
          </Button>
        }
      />
    );
  }

  return (
    <section className="space-y-4" aria-label={history("cloud")}>
      <p className="text-muted-foreground max-w-2xl text-sm leading-6">
        {history("cloudHint")}
      </p>
      {result.data.items.length === 0 ? (
        <HistoryMessage
          title={history("emptyCloud")}
          description={history("emptyCloudHint")}
          action={
            <Button asChild variant="outline">
              <Link href={historyPath()}>{history("viewBrowserReports")}</Link>
            </Button>
          }
        />
      ) : (
        <CloudPages first={result.data} onSessionExpired={reload} />
      )}
    </section>
  );
}

function CloudPages({
  first,
  onSessionExpired,
}: {
  first: HistoryPage;
  onSessionExpired: () => void;
}) {
  const history = useTranslations("history");
  const fetchPage = useRequestJSON();
  const [pages, setPages] = useState<HistoryPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cursor = (pages.at(-1) ?? first).next_cursor;
  const items = [first, ...pages].flatMap((page) => page.items);

  async function loadMore() {
    if (!cursor || busy) return;
    setBusy(true);
    setError("");
    try {
      const page = await fetchPage<HistoryPage>(
        `/api/history?before=${encodeURIComponent(cursor)}`,
        { cache: "no-store" },
      );
      setPages((previous) => [...previous, page]);
    } catch (error) {
      if (hasStatus(error, 401)) onSessionExpired();
      else setError(requestMessage(error, history("loadFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ReportList source="cloud" items={items} />
      {error && (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      )}
      {cursor && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void loadMore()}
        >
          <ArrowDown aria-hidden />
          {history(busy ? "loadingReports" : "loadMore")}
        </Button>
      )}
    </>
  );
}

function ReportList({
  items,
  source,
}: {
  items: HistoryReport[];
  source: ReportScope;
}) {
  const history = useTranslations("history");
  const format = useFormatter();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();
  const visible = needle
    ? items.filter(({ title }) => title.toLocaleLowerCase().includes(needle))
    : items;

  return (
    <Card
      role="region"
      className="overflow-hidden shadow-none"
      aria-label={history("reportList")}
    >
      <div className="bg-muted/40 flex flex-wrap items-center justify-between gap-3 border-b p-3 sm:px-4">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-3 left-3 size-4"
          />
          <Input
            type="search"
            aria-label={history("search")}
            placeholder={history("search")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="bg-card h-10 pl-9 shadow-none"
          />
        </div>
        <p className="text-muted-foreground text-sm tabular-nums" role="status">
          {history("reportCount", { count: visible.length })}
        </p>
      </div>
      {visible.length === 0 ? (
        <p className="text-muted-foreground px-4 py-8 text-sm">
          {history("noMatches")}
        </p>
      ) : (
        <ul className="divide-y">
          {visible.map((item) => {
            const sourceFormat = item.report.format;
            const editor =
              sourceFormat && Object.hasOwn(formatNames, sourceFormat)
                ? formatNames[sourceFormat]
                : sourceFormat;
            return (
              <li key={item.id}>
                <Link
                  href={reportPath(source, item.id)}
                  prefetch={false}
                  className="hover:bg-muted/60 focus-visible:ring-ring group grid min-h-18 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-3 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:px-4"
                >
                  <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-md">
                    <FileChartColumn aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 space-y-1">
                    <span
                      dir="auto"
                      className="block font-medium [overflow-wrap:anywhere] group-hover:underline"
                    >
                      {item.title}
                    </span>
                    <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                      {editor && <span>{editor}</span>}
                      <time dateTime={item.created_at}>
                        {format.dateTime(new Date(item.created_at), {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone,
                        })}
                      </time>
                      <span className="tabular-nums">
                        {history("blockCount", {
                          count: item.report.total_block_count,
                        })}
                      </span>
                    </span>
                  </span>
                  <ArrowUpRight
                    aria-hidden
                    className="text-muted-foreground group-hover:text-primary size-4"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
