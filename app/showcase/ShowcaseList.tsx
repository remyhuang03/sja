"use client";

import { ArrowRight, FileText, Plus, UserRound } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import HistoryMessage from "@/app/history/HistoryMessage";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {showcase("title")}
          </h1>
          <p className="text-muted-foreground text-sm leading-6 sm:text-base">
            {showcase("description")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/account">
              <UserRound aria-hidden /> {history("accountTitle")}
            </Link>
          </Button>
          {result.state === "ready" && (
            <Dialog>
              <DialogTrigger asChild>
                <Button className="min-h-11">
                  <Plus aria-hidden /> {showcase("newPage")}
                </Button>
              </DialogTrigger>
              <DialogContent
                className="max-w-[min(26rem,calc(100%-2rem))] rounded-xl"
                showCloseButton={!busy}
                onEscapeKeyDown={(event) => {
                  if (busy) event.preventDefault();
                }}
                onPointerDownOutside={(event) => {
                  if (busy) event.preventDefault();
                }}
              >
                <DialogHeader className="text-start">
                  <DialogTitle>{showcase("newPage")}</DialogTitle>
                  <DialogDescription>{showcase("emptyHint")}</DialogDescription>
                </DialogHeader>
                <form onSubmit={create} className="space-y-4">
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
                    <Alert variant="destructive">
                      <AlertDescription>{error}</AlertDescription>
                    </Alert>
                  )}
                  <DialogFooter>
                    <Button
                      type="submit"
                      disabled={!title.trim() || busy}
                      className="min-h-11"
                    >
                      <Plus aria-hidden />
                      {showcase(busy ? "saving" : "createDraft")}
                    </Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          )}
        </div>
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
        <section aria-labelledby="showcase-pages">
          <h2 id="showcase-pages" className="mb-3 text-lg font-semibold">
            {showcase("pages")}
          </h2>
          {reportId && (
            <Alert role="status" className="bg-accent mb-4">
              <AlertDescription>{showcase("attachToPage")}</AlertDescription>
            </Alert>
          )}
          {result.data.items.length ? (
            <Card className="overflow-hidden shadow-none">
              <ul className="divide-border divide-y">
                {result.data.items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={showcaseEditorPath(item.id, reportId)}
                      className="group hover:bg-accent/60 focus-visible:ring-ring grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-3.5 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset sm:px-4"
                    >
                      <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-lg">
                        <FileText className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="group-hover:text-primary font-semibold [overflow-wrap:anywhere]">
                          {item.title}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Badge
                            variant={item.published ? "secondary" : "outline"}
                          >
                            {showcase(item.published ? "published" : "draft")}
                          </Badge>
                          <time
                            dateTime={item.updated_at}
                            className="text-muted-foreground text-xs"
                          >
                            {format.dateTime(new Date(item.updated_at), {
                              dateStyle: "medium",
                            })}
                          </time>
                        </div>
                      </div>
                      <ArrowRight
                        className="text-primary size-4 shrink-0"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <HistoryMessage
              title={showcase("empty")}
              description={showcase("emptyHint")}
            />
          )}
        </section>
      )}
    </div>
  );
}
