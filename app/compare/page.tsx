"use client";

import { ArrowRight, GitCompareArrows, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useRequestJSON } from "@/lib/api";
import { ComparisonResult, type Comparison } from "./ComparisonResult";

export default function ComparePage() {
  const t = useTranslations("ui");
  const requestJSON = useRequestJSON();
  const [original, setOriginal] = useState<File | null>(null);
  const [compared, setCompared] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Comparison | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (result && resultHeading.current) {
      resultHeading.current.focus({ preventScroll: true });
      resultHeading.current.scrollIntoView({ block: "start" });
    }
  }, [result]);

  function changeFile(setFile: (file: File | null) => void, file: File | null) {
    setFile(file);
    setError("");
    setResult(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!original || !compared || busy) return;
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.append("original", original);
      body.append("compared", compared);
      const response = await requestJSON<{ data: Comparison }>(
        "/api/v2/compare",
        {
          method: "POST",
          body,
        },
      );
      setResult(response.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("comparisonFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-8 sm:py-16">
      <header className="max-w-3xl">
        <div className="bg-primary/10 text-primary mb-4 inline-flex rounded-xl p-2.5">
          <GitCompareArrows className="size-6" aria-hidden="true" />
        </div>
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("projectSimilarity")}
        </h1>
        <p className="text-muted-foreground mt-4 max-w-2xl leading-relaxed text-pretty">
          {t("compareIntro")}
        </p>
      </header>

      <form onSubmit={submit} aria-busy={busy} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FileUploadZone
            title={t("originalProject")}
            file={original}
            disabled={busy}
            onFileChange={(file) => changeFile(setOriginal, file)}
          />
          <FileUploadZone
            title={t("comparisonProject")}
            file={compared}
            disabled={busy}
            onFileChange={(file) => changeFile(setCompared, file)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button size="lg" disabled={busy || !original || !compared}>
            {busy ? (
              <LoaderCircle
                aria-hidden="true"
                className="motion-safe:animate-spin"
              />
            ) : (
              <ArrowRight aria-hidden="true" />
            )}
            {busy ? t("comparing") : t("compareProjects")}
          </Button>
          <p className="text-muted-foreground text-sm">
            {t("compareRetention")}
          </p>
        </div>
      </form>
      <p className="sr-only" role="status">
        {busy ? t("comparing") : ""}
      </p>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {result && original && compared && (
        <ComparisonResult
          data={result}
          headingRef={resultHeading}
          filenames={[original.name, compared.name]}
        />
      )}
    </div>
  );
}
