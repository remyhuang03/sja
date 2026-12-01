"use client";

import { History, LoaderCircle, ScrollText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import CloudSaveAction from "@/app/history/CloudSaveAction";
import { Button } from "@/components/ui/button";
import { useRequestJSON } from "@/lib/api";
import {
  isReportImageURL,
  recordLocalReport,
  updateLocalReportSettings,
} from "@/lib/report-history";
import AnalyzeMenu from "./AnalyzeMenu";
import AnalyzeResult from "./AnalyzeResult";
import {
  type Analysis,
  type ImageSettings,
  type ProjectReport,
  type ReportCategory,
  defaultImageSettings,
} from "./report";

type CompletedAnalysis = Analysis & {
  configurable: boolean;
  settings: ImageSettings;
  localID: string | null;
};

export default function AnalyzeWorkspace({
  openExample,
}: {
  openExample: boolean;
}) {
  const t = useTranslations("ui");
  const historyT = useTranslations("history");
  const locale = useLocale();
  const requestJSON = useRequestJSON();
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CompletedAnalysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resultHeading = useRef<HTMLHeadingElement>(null);

  const [loadInitialExample] = useState(openExample);
  const [example, setExample] = useState<"idle" | "loading" | "error">("idle");
  const exampleRequest = useRef<AbortController | null>(null);

  const loadExample = useCallback(async () => {
    exampleRequest.current?.abort();
    const request = new AbortController();
    exampleRequest.current = request;
    setExample("loading");
    setError("");
    try {
      const response = await fetch("/samples/window-seat.sb3", {
        signal: request.signal,
      });
      if (!response.ok) throw new Error("Example download failed");
      const data = await response.blob();
      if (request.signal.aborted) return;
      setFile(
        new File([data], "window-seat.sb3", {
          type: "application/octet-stream",
        }),
      );
      setExample("idle");
    } catch {
      if (!request.signal.aborted) setExample("error");
    } finally {
      if (exampleRequest.current === request) exampleRequest.current = null;
    }
  }, []);

  useEffect(() => {
    const timer = loadInitialExample
      ? window.setTimeout(() => void loadExample(), 0)
      : undefined;
    return () => {
      window.clearTimeout(timer);
      exampleRequest.current?.abort();
    };
  }, [loadExample, loadInitialExample]);

  async function analyze(event: FormEvent) {
    event.preventDefault();
    if (!file || busy) return;
    setError("");
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("report_theme", "light");
      const response = await requestJSON<{
        status: string;
        token: string;
        report: ProjectReport;
        category_labels?: Record<string, ReportCategory>;
        image_configurable?: boolean;
        save_token?: string;
      }>("/api/v2/analyze", {
        method: "POST",
        body,
        headers: { "X-SJA-Locale": locale },
      });
      if (
        response.status !== "ok" ||
        !response.report ||
        !isReportImageURL(response.token)
      )
        throw new Error(t("analysisFailed"));
      const localID = recordLocalReport({
        title: file.name,
        report: response.report,
        url: response.token,
        category_labels: response.category_labels,
        image_configurable: response.image_configurable,
        save_token: response.save_token,
        settings: defaultImageSettings,
      });
      setResult({
        fileName: file.name,
        file,
        report: response.report,
        imageURL: response.token,
        categories: response.category_labels ?? {},
        configurable: response.image_configurable === true,
        saveToken: response.save_token,
        settings: defaultImageSettings,
        localID,
      });
      requestAnimationFrame(() => resultHeading.current?.focus());
    } catch (error) {
      setError(error instanceof Error ? error.message : t("analysisFailed"));
    } finally {
      setBusy(false);
    }
  }

  const localURL = result?.localID
    ? `/history/local/${result.localID}`
    : undefined;

  return (
    <div className="site-container pt-8 pb-16 md:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b pb-5 md:mb-8">
        <div className="max-w-2xl space-y-2">
          <h1 className="font-[family-name:var(--font-sja-display)] text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("sjaProjectAnalyzer")}
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            {t("analysisPageDescription")}
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/history">
            <History aria-hidden />
            {historyT("title")}
          </Link>
        </Button>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <AnalyzeMenu
          file={file}
          onFileChange={(next) => {
            exampleRequest.current?.abort();
            setExample("idle");
            setFile(next);
            setError("");
          }}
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
            configurable={result.configurable}
            settings={result.settings}
            onSettingsChange={(settings) => {
              if (result.localID)
                updateLocalReportSettings(result.localID, settings);
              setResult({ ...result, settings });
            }}
            actions={
              <>
                {localURL && (
                  <Button asChild variant="outline" size="sm">
                    <Link href={localURL}>
                      <History aria-hidden />
                      {historyT("openLocalReport")}
                    </Link>
                  </Button>
                )}
                <CloudSaveAction
                  saveToken={result.saveToken}
                  title={result.fileName}
                  returnTo={localURL}
                  settings={result.settings}
                />
              </>
            }
          />
        ) : (
          <section
            className="bg-card/60 flex min-h-64 flex-col items-start justify-end border p-5 sm:p-7"
            aria-busy={busy}
          >
            {busy ? (
              <LoaderCircle
                aria-hidden
                className="text-primary mb-4 size-7 motion-safe:animate-spin"
              />
            ) : (
              <ScrollText aria-hidden className="text-primary mb-4 size-7" />
            )}
            <h2 className="text-xl font-semibold tracking-tight">
              {busy ? t("analyzingYourProject") : t("analysisResults")}
            </h2>
            <p className="text-muted-foreground mt-1 max-w-md text-sm">
              {busy
                ? t("pleaseWaitWhileWeProcessYourProjectFile")
                : t("analysisEmptyDescription")}
            </p>
            {!file && (
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                disabled={example === "loading"}
                onClick={() => void loadExample()}
              >
                {example === "loading"
                  ? t("analysisExampleLoading")
                  : t("analysisTryExample")}
              </Button>
            )}
            {example === "error" && (
              <p className="text-destructive mt-2 text-sm" role="alert">
                {t("analysisExampleError")}
              </p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
