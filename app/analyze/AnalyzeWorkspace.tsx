"use client";

import { ArrowRight, History, LoaderCircle, ScrollText } from "lucide-react";
import Image from "next/image";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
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
  const submit = useRef<HTMLButtonElement>(null);

  const [loadInitialExample] = useState(openExample);
  const [example, setExample] = useState<"idle" | "loading" | "error">("idle");
  const exampleRequest = useRef<AbortController | null>(null);

  const loadExample = useCallback(async (focusSubmit = false) => {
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
      if (focusSubmit) requestAnimationFrame(() => submit.current?.focus());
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
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("sjaProjectAnalyzer")}
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base">
            {t("analysisPageDescription")}
          </p>
        </div>
        <Button asChild variant="outline" className="h-10">
          <Link href="/history">
            <History aria-hidden />
            {historyT("title")}
          </Link>
        </Button>
      </header>
      <div className="grid items-start gap-5 md:grid-cols-[16rem_minmax(0,1fr)] lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-6">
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
          submitRef={submit}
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
          <Card className="overflow-hidden shadow-sm" aria-busy={busy}>
            <CardContent className="grid items-center gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
              <div>
                <div className="bg-accent text-accent-foreground mb-4 grid size-10 place-items-center rounded-lg">
                  {busy ? (
                    <LoaderCircle
                      aria-hidden
                      className="size-5 motion-safe:animate-spin"
                    />
                  ) : (
                    <ScrollText aria-hidden className="size-5" />
                  )}
                </div>
                <h2 className="text-xl font-semibold tracking-tight">
                  {busy ? t("analyzingYourProject") : t("analysisResults")}
                </h2>
                <CardDescription className="mt-1 max-w-md leading-relaxed">
                  {busy
                    ? t("pleaseWaitWhileWeProcessYourProjectFile")
                    : t("analysisEmptyDescription")}
                </CardDescription>
                {!file && (
                  <Button
                    type="button"
                    variant="secondary"
                    className="mt-4 h-10 max-w-full whitespace-normal"
                    disabled={example === "loading"}
                    onClick={() => void loadExample(true)}
                  >
                    {example === "loading"
                      ? t("analysisExampleLoading")
                      : t("analysisTryExample")}
                    <ArrowRight aria-hidden />
                  </Button>
                )}
                {example === "error" && (
                  <Alert className="mt-3" variant="destructive">
                    <AlertDescription>
                      {t("analysisExampleError")}
                    </AlertDescription>
                  </Alert>
                )}
              </div>
              {!file && (
                <Image
                  src="/samples/window-seat.png"
                  alt=""
                  width={480}
                  height={360}
                  className="hidden aspect-[4/3] h-auto w-full rounded-lg border object-cover [image-rendering:pixelated] lg:block"
                />
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
