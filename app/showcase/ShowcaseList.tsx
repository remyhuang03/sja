"use client";

import { ArrowRight, FileText, Plus, UserRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import HistoryMessage from "@/app/history/HistoryMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRequestJSON } from "@/lib/api";
import {
  jsonRequest,
  requestMessage,
  useHistoryResource,
} from "@/lib/history-api";
import {
  type Showcase,
  type ShowcaseSummary,
  showcaseEditorPath,
} from "@/lib/showcase";
import ShowcaseAccess from "./ShowcaseAccess";

export default function ShowcaseList({ reportId }: { reportId?: string }) {
  const showcase = useTranslations("showcase");
  const history = useTranslations("history");
  const format = useFormatter();
  const router = useRouter();
  const request = useRequestJSON();
  const { result, reload } = useHistoryResource<{ items: ShowcaseSummary[] }>(
    "/api/showcases",
  );
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const page = await request<Showcase>(
        "/api/showcases",
        jsonRequest({ title: title.trim() }),
      );
      router.push(showcaseEditorPath(page.id, reportId));
    } catch (error) {
      setError(requestMessage(error, showcase("saveFailed")));
      setBusy(false);
    }
  }

  return (
    <div className="site-container pt-8 pb-16 md:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="max-w-xl space-y-2">
          <h1 className="font-[family-name:var(--font-sja-display)] text-4xl font-semibold tracking-tight sm:text-5xl">
            {showcase("title")}
          </h1>
          <p className="text-muted-foreground text-sm leading-6 sm:text-base">
            {showcase("description")}
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-11 shadow-none">
          <Link href="/account">
            <UserRound aria-hidden /> {history("accountTitle")}
          </Link>
        </Button>
      </header>
      {result.state === "loading" && (
        <HistoryMessage loading title={showcase("loading")} />
      )}
      {result.state === "error" && (
        <ShowcaseAccess
          error={result.error}
          reload={reload}
          returnTo={reportId ? `/showcase?report=${reportId}` : "/showcase"}
        />
      )}
      {result.state === "ready" && (
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <section aria-labelledby="showcase-pages">
            <h2 id="showcase-pages" className="mb-3 text-lg font-semibold">
              {showcase("pages")}
            </h2>
            {reportId && (
              <p className="text-muted-foreground mb-3 text-sm">
                {showcase("attachToPage")}
              </p>
            )}
            {result.data.items.length ? (
              <ul className="divide-border divide-y border-y">
                {result.data.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={showcaseEditorPath(item.id, reportId)}
                      className="group hover:bg-accent/50 flex items-center gap-3 px-2 py-4 focus-visible:-outline-offset-2 sm:px-3"
                    >
                      <FileText
                        className="text-primary size-5 shrink-0"
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="group-hover:text-primary font-semibold [overflow-wrap:anywhere]">
                          {item.title}
                        </p>
                        <p className="text-muted-foreground text-sm">
                          {format.dateTime(new Date(item.updated_at), {
                            dateStyle: "medium",
                          })}
                        </p>
                      </div>
                      <span className="text-muted-foreground text-xs">
                        {showcase(item.published ? "published" : "draft")}
                      </span>
                      <ArrowRight
                        className="text-primary size-4 shrink-0"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <HistoryMessage
                title={showcase("empty")}
                description={showcase("emptyHint")}
              />
            )}
          </section>
          <form
            onSubmit={create}
            className="bg-card min-w-0 space-y-4 border p-5"
          >
            <h2 className="text-lg font-semibold">{showcase("newPage")}</h2>
            <div className="space-y-2">
              <Label htmlFor="new-showcase-title">
                {showcase("projectTitle")}
              </Label>
              <Input
                id="new-showcase-title"
                required
                maxLength={120}
                value={title}
                onChange={(event) => setTitle(event.currentTarget.value)}
                disabled={busy}
              />
            </div>
            {error && (
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={!title.trim() || busy}
              className="min-h-11 shadow-none"
            >
              <Plus aria-hidden /> {showcase(busy ? "saving" : "createDraft")}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
