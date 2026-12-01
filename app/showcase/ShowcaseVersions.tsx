"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { defaultImageSettings } from "@/app/analyze/report";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useRequestJSON } from "@/lib/api";
import {
  jsonRequest,
  requestMessage,
  useHistoryResource,
} from "@/lib/history-api";
import type { HistoryReport } from "@/lib/report-history";
import {
  type Showcase,
  type ShowcaseVersion,
  showcaseLatestReportPath,
} from "@/lib/showcase";

type HistoryPage = { items: HistoryReport[]; next_cursor: string | null };

const sourceOptions = [
  { value: "none", label: "notesOnly" },
  { value: "upload", label: "uploadProject" },
  { value: "history", label: "chooseSaved" },
] as const;

type ReportSource = (typeof sourceOptions)[number]["value"];

function SavedReportSelect({
  value,
  initialId,
  disabled,
  onChange,
}: {
  value: string;
  initialId?: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const showcase = useTranslations("showcase");
  const history = useTranslations("history");
  const format = useFormatter();
  const request = useRequestJSON();
  const { result, reload } = useHistoryResource<HistoryPage>("/api/history");
  const [pages, setPages] = useState<HistoryPage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const first = result.state === "ready" ? result.data : null;
  const items = [first, ...pages].flatMap((page) => page?.items ?? []);
  const cursor = (pages.at(-1) ?? first)?.next_cursor;

  async function loadMore() {
    if (!cursor || busy) return;
    setBusy(true);
    setError("");
    try {
      const page = await request<HistoryPage>(
        `/api/history?before=${encodeURIComponent(cursor)}`,
        { cache: "no-store" },
      );
      setPages((current) => [...current, page]);
    } catch (error) {
      setError(requestMessage(error, showcase("loadFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor="showcase-history-report">{showcase("savedReport")}</Label>
      <Select
        value={value || "unselected"}
        onValueChange={(id) => onChange(id === "unselected" ? "" : id)}
        disabled={disabled || result.state !== "ready"}
      >
        <SelectTrigger
          id="showcase-history-report"
          className="h-11 min-w-0 text-start shadow-none"
        >
          <SelectValue
            placeholder={showcase(
              result.state === "loading" ? "loading" : "selectReport",
            )}
          />
        </SelectTrigger>
        <SelectContent className="w-[var(--radix-select-trigger-width)]">
          <SelectItem value="unselected">
            {showcase(result.state === "loading" ? "loading" : "selectReport")}
          </SelectItem>
          {initialId && !items.some((item) => item.id === initialId) && (
            <SelectItem value={initialId}>
              {showcase("linkedReport")}
            </SelectItem>
          )}
          {items.map((item) => (
            <SelectItem
              key={item.id}
              value={item.id}
              className="min-h-9 [&>span:last-child]:truncate"
            >
              {item.title} (
              {format.dateTime(new Date(item.created_at), {
                dateStyle: "short",
              })}
              )
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {result.state === "error" && (
        <Button type="button" variant="ghost" size="sm" onClick={reload}>
          {history("retry")}
        </Button>
      )}
      {result.state === "ready" && items.length === 0 && !initialId && (
        <p className="text-muted-foreground text-xs">
          {showcase("noSavedReports")}
        </p>
      )}
      {cursor && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy || disabled}
          onClick={loadMore}
        >
          {showcase(busy ? "loading" : "moreReports")}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

export default function ShowcaseVersions({
  page,
  reportId,
  onVersion,
}: {
  page: Showcase;
  reportId?: string;
  onVersion: (version: ShowcaseVersion) => void;
}) {
  const showcase = useTranslations("showcase");
  const t = useTranslations("ui");
  const locale = useLocale();
  const format = useFormatter();
  const request = useRequestJSON();
  const [source, setSource] = useState<ReportSource>(
    reportId ? "history" : "none",
  );
  const [historyId, setHistoryId] = useState(reportId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [receipt, setReceipt] = useState<{ file: File; token: string }>();
  const [version, setVersion] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"analyze" | "attach" | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const canAttach =
    version.trim() &&
    (source === "none" || (source === "history" ? historyId : file));

  async function attach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canAttach || busy) return;
    setBusy("attach");
    setError("");
    setMessage("");
    try {
      let sourceData: {
        history_id?: string;
        save_token?: string;
        settings?: typeof defaultImageSettings;
      } = {};
      if (source === "history") {
        sourceData = { history_id: historyId };
      } else if (source === "upload") {
        if (!file) return;
        let token = receipt?.file === file ? receipt.token : undefined;
        if (!token) {
          setBusy("analyze");
          const data = new FormData();
          data.append("file", file);
          data.append("report_theme", defaultImageSettings.theme);
          const analyzed = await request<{
            status: string;
            save_token?: string;
          }>("/api/v2/analyze", {
            method: "POST",
            body: data,
            headers: { "X-SJA-Locale": locale },
          });
          if (analyzed.status !== "ok" || !analyzed.save_token)
            throw new Error(showcase("noReportReceipt"));
          token = analyzed.save_token;
          setReceipt({ file, token });
        }
        sourceData = { save_token: token, settings: defaultImageSettings };
      }
      setBusy("attach");
      const result = await request<ShowcaseVersion>(
        `/api/showcases/${encodeURIComponent(page.id)}/versions`,
        jsonRequest({
          version: version.trim(),
          notes: notes.trim(),
          ...sourceData,
        }),
      );
      onVersion(result);
      setVersion("");
      setNotes("");
      setFile(null);
      setReceipt(undefined);
      setMessage(showcase("versionAdded"));
    } catch (error) {
      setError(requestMessage(error, showcase("saveFailed")));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card
      id="versions"
      role="region"
      className="min-w-0 shadow-none"
      aria-labelledby="showcase-version-heading"
    >
      <CardHeader className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="showcase-version-heading"
            className="text-lg font-semibold tracking-tight"
          >
            {showcase("versions")}
          </h2>
          {page.published &&
            page.versions.some((version) => version.image_url) && (
              <Button asChild variant="outline" size="sm" className="min-h-9">
                <a href={showcaseLatestReportPath(page.id)}>
                  {showcase("latestReport")}
                  <ArrowUpRight aria-hidden />
                </a>
              </Button>
            )}
        </div>
        <p className="text-muted-foreground text-sm">
          {showcase("versionHint")}
        </p>
      </CardHeader>
      <CardContent className="space-y-5 px-4 pb-4 sm:px-6 sm:pb-6">
        {page.versions.length > 0 && (
          <ol className="divide-border divide-y rounded-lg border">
            {page.versions.map((entry, index) => (
              <li key={entry.id} className="grid gap-1 px-3 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="font-medium [overflow-wrap:anywhere]">
                      {entry.version}
                    </span>
                    {index === 0 && (
                      <Badge variant="secondary">{showcase("latest")}</Badge>
                    )}
                  </div>
                  <time
                    dateTime={entry.created_at}
                    className="text-muted-foreground text-xs"
                  >
                    {format.dateTime(new Date(entry.created_at), {
                      dateStyle: "medium",
                    })}
                  </time>
                </div>
                {entry.notes && (
                  <p className="text-muted-foreground text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
                    {entry.notes}
                  </p>
                )}
                {entry.image_url && (
                  <Button
                    asChild
                    variant="link"
                    size="sm"
                    className="min-h-9 w-fit px-0"
                  >
                    <a href={entry.image_url}>{showcase("openReport")}</a>
                  </Button>
                )}
              </li>
            ))}
          </ol>
        )}
        <form
          onSubmit={attach}
          className="bg-background min-w-0 rounded-lg border p-3 sm:p-4"
        >
          <fieldset disabled={Boolean(busy)} className="min-w-0 space-y-4">
            <legend className="float-start mb-3 w-full text-base font-semibold">
              {showcase("newVersion")}
            </legend>
            <div className="clear-both space-y-2">
              <Label htmlFor="showcase-version-label">
                {showcase("versionLabel")}
              </Label>
              <Input
                id="showcase-version-label"
                maxLength={40}
                autoComplete="off"
                required
                placeholder="1.0"
                value={version}
                onChange={(event) => setVersion(event.currentTarget.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="showcase-version-notes">
                {showcase("versionNotes")}
              </Label>
              <Textarea
                id="showcase-version-notes"
                maxLength={1000}
                rows={3}
                value={notes}
                onChange={(event) => setNotes(event.currentTarget.value)}
              />
            </div>
            <div className="space-y-2">
              <p id="showcase-version-source" className="text-sm font-medium">
                {showcase("reportSource")}
              </p>
              <RadioGroup
                aria-labelledby="showcase-version-source"
                value={source}
                disabled={Boolean(busy)}
                onValueChange={(value) => {
                  const option = sourceOptions.find(
                    (option) => option.value === value,
                  );
                  if (option) setSource(option.value);
                }}
                className="sm:grid-cols-3"
              >
                {sourceOptions.map(({ value, label }) => (
                  <div
                    key={value}
                    data-selected={source === value}
                    className="bg-card hover:bg-accent data-[selected=true]:border-primary/60 data-[selected=true]:bg-accent flex items-center gap-2 rounded-md border ps-3"
                  >
                    <RadioGroupItem
                      id={`showcase-source-${value}`}
                      value={value}
                      className="shrink-0"
                    />
                    <Label
                      htmlFor={`showcase-source-${value}`}
                      className="flex min-h-11 flex-1 cursor-pointer items-center py-2 pe-2"
                    >
                      {showcase(label)}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </div>
            {source === "upload" ? (
              <FileUploadZone
                file={file}
                onFileChange={setFile}
                disabled={Boolean(busy)}
              />
            ) : source === "history" ? (
              <SavedReportSelect
                value={historyId}
                initialId={reportId}
                disabled={Boolean(busy)}
                onChange={setHistoryId}
              />
            ) : null}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {message && (
              <p role="status" className="text-primary text-sm">
                {message}
              </p>
            )}
            <Button
              type="submit"
              disabled={Boolean(busy) || !canAttach}
              className="min-h-11 shadow-none"
            >
              <Plus aria-hidden />{" "}
              {busy === "analyze"
                ? t("analyzing")
                : showcase(busy ? "saving" : "attachVersion")}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
