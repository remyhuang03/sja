"use client";

import { ArrowUpRight, Plus } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { defaultImageSettings } from "@/app/analyze/report";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
      <select
        id="showcase-history-report"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        disabled={disabled || result.state !== "ready"}
        className="bg-card border-input block h-10 w-full min-w-0 rounded-md border px-2 text-sm disabled:opacity-70"
      >
        <option value="">
          {showcase(result.state === "loading" ? "loading" : "selectReport")}
        </option>
        {initialId && !items.some((item) => item.id === initialId) && (
          <option value={initialId}>{showcase("linkedReport")}</option>
        )}
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title} (
            {format.dateTime(new Date(item.created_at), { dateStyle: "short" })}
            )
          </option>
        ))}
      </select>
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
  const [source, setSource] = useState<"none" | "history" | "upload">(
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
    <section
      id="versions"
      className="min-w-0 space-y-5 border-t pt-6"
      aria-labelledby="showcase-version-heading"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="showcase-version-heading"
          className="font-[family-name:var(--font-sja-display)] text-2xl font-semibold"
        >
          {showcase("versions")}
        </h2>
        {page.published &&
          page.versions.some((version) => version.image_url) && (
            <a
              href={showcaseLatestReportPath(page.id)}
              className="text-primary inline-flex items-center gap-1 text-sm underline-offset-4 hover:underline"
            >
              {showcase("latestReport")}
              <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
          )}
      </div>
      <p className="text-muted-foreground text-sm">{showcase("versionHint")}</p>
      {page.versions.length > 0 && (
        <ol className="divide-border divide-y border-y">
          {page.versions.map((entry, index) => (
            <li key={entry.id} className="grid gap-1 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium [overflow-wrap:anywhere]">
                  {entry.version}
                  {index === 0 && (
                    <span className="text-primary ms-2 text-xs">
                      {showcase("latest")}
                    </span>
                  )}
                </span>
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
                <a
                  href={entry.image_url}
                  className="text-primary w-fit text-sm underline-offset-4 hover:underline"
                >
                  {showcase("openReport")}
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
      <form onSubmit={attach} className="bg-card min-w-0 border p-4 sm:p-5">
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
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              {showcase("reportSource")}
            </legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="showcase-report-origin"
                  checked={source === "none"}
                  onChange={() => setSource("none")}
                  className="accent-primary"
                />
                {showcase("notesOnly")}
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="showcase-report-origin"
                  checked={source === "upload"}
                  onChange={() => setSource("upload")}
                  className="accent-primary"
                />
                {showcase("uploadProject")}
              </label>
              <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="showcase-report-origin"
                  checked={source === "history"}
                  onChange={() => setSource("history")}
                  className="accent-primary"
                />
                {showcase("chooseSaved")}
              </label>
            </div>
          </fieldset>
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
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="text-primary text-sm">
              {message}
            </p>
          )}
          <Button
            type="submit"
            variant="outline"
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
    </section>
  );
}
