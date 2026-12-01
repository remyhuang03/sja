"use client";

import { ChartColumn, LoaderCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useRef, useState } from "react";
import { useRequestJSON } from "@/lib/api";
import AnalyzeMenu from "./AnalyzeMenu";
import AnalyzeResult from "./AnalyzeResult";
import type {
  Analysis,
  ImageSettings,
  ProjectReport,
  ReportCategory,
} from "./report";

export default function Page() {
  const t = useTranslations("ui");
  const locale = useLocale();
  const requestJSON = useRequestJSON();
  const [file, setFile] = useState<File | null>(null);
  const [settings, setSettings] = useState<ImageSettings>({
    mode: "top12",
    order: "desc",
    theme: "dark",
  });
  const [result, setResult] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resultHeading = useRef<HTMLHeadingElement>(null);

  async function analyze(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setError("");
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("is_sort", settings.order);
      body.append("is_high_rank_cate", settings.mode);
      body.append("report_theme", settings.theme);
      const response = await requestJSON<{
        status: string;
        token: string;
        report: ProjectReport;
        category_labels?: Record<string, ReportCategory>;
      }>("/api/v2/analyze", {
        method: "POST",
        body,
        headers: { "X-SJA-Locale": locale },
      });
      if (response.status !== "ok" || !response.report || !response.token)
        throw new Error(t("analysisFailed"));
      const imageURL = new URL(response.token, window.location.origin);
      if (imageURL.origin !== window.location.origin)
        throw new Error(t("analysisFailed"));
      setResult({
        fileName: file.name,
        report: response.report,
        imageURL: imageURL.href,
        categories: response.category_labels ?? {},
      });
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch (error) {
      setError(error instanceof Error ? error.message : t("analysisFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-9 pb-16 sm:px-6 md:pt-14">
      <header className="mb-7 max-w-2xl space-y-3 md:mb-9">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {t("sjaProjectAnalyzer")}
        </h1>
        <p className="text-muted-foreground">{t("analysisPageDescription")}</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
        <AnalyzeMenu
          file={file}
          onFileChange={(next) => {
            setFile(next);
            setError("");
          }}
          settings={settings}
          onSettingsChange={setSettings}
          error={error}
          busy={busy}
          onSubmit={analyze}
        />
        <p className="sr-only" role="status">
          {busy
            ? t("analyzingYourProject")
            : result
              ? t("analysisComplete")
              : ""}
        </p>
        {result ? (
          <AnalyzeResult
            key={result.imageURL}
            result={result}
            headingRef={resultHeading}
          />
        ) : (
          <section className="border-input bg-muted/25 flex min-h-80 flex-col items-center justify-center rounded-xl border border-dashed px-5 py-10 text-center">
            <span className="bg-primary/10 text-primary mb-4 grid size-12 place-items-center rounded-2xl">
              {busy ? (
                <LoaderCircle
                  aria-hidden
                  className="size-6 motion-safe:animate-spin"
                />
              ) : (
                <ChartColumn aria-hidden className="size-6" />
              )}
            </span>
            <h2 className="text-lg font-semibold">
              {busy ? t("analyzingYourProject") : t("analysisResults")}
            </h2>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              {busy
                ? t("pleaseWaitWhileWeProcessYourProjectFile")
                : t("analysisEmptyDescription")}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
