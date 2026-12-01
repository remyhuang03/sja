"use client";

import { ArrowRight, CircleAlert, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type FormEvent } from "react";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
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
    <div className="site-container space-y-8 py-9 sm:py-14">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("projectSimilarity")}
        </h1>
        <p className="text-muted-foreground max-w-2xl leading-relaxed text-pretty">
          {t("compareIntro")}
        </p>
      </header>

      <form onSubmit={submit} aria-busy={busy}>
        <Card className="overflow-hidden shadow-none">
          <CardContent className="grid gap-5 p-4 sm:grid-cols-2 sm:p-6">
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
          </CardContent>
          <CardFooter className="bg-muted/40 flex-col items-stretch gap-3 border-t p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <Button
              size="lg"
              className="min-h-11 shrink-0"
              disabled={busy || !original || !compared}
            >
              {busy ? (
                <LoaderCircle
                  aria-hidden
                  className="motion-safe:animate-spin"
                />
              ) : (
                <ArrowRight aria-hidden />
              )}
              {busy ? t("comparing") : t("compareProjects")}
            </Button>
            <p className="text-muted-foreground text-sm">
              {t("compareRetention")}
            </p>
          </CardFooter>
        </Card>
      </form>
      <p className="sr-only" role="status">
        {busy ? t("comparing") : ""}
      </p>

      {error && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden className="size-4" />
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
