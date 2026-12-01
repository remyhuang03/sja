import { LoaderCircle, ScanLine } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import type { FormEvent } from "react";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type Props = {
  file: File | null;
  onFileChange: (file: File | null) => void;
  onSubmit: (event: FormEvent) => void;
  busy: boolean;
  error: string;
};

export default function AnalyzeMenu({
  file,
  onFileChange,
  onSubmit,
  busy,
  error,
}: Props) {
  const t = useTranslations("ui");

  return (
    <form
      className="space-y-4 border-y py-4 lg:sticky lg:top-24 lg:border-t-0 lg:border-r lg:border-b-0 lg:pt-0 lg:pr-6"
      onSubmit={onSubmit}
    >
      <FileUploadZone file={file} onFileChange={onFileChange} disabled={busy} />
      <Button type="submit" className="h-11 w-full" disabled={busy || !file}>
        {busy ? (
          <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
        ) : (
          <ScanLine aria-hidden />
        )}
        {busy ? t("analyzing") : t("analyzeProject")}
      </Button>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <p className="text-muted-foreground text-xs leading-relaxed">
        {t("analysisRetention")}{" "}
        <Link
          href="/legal/privacy"
          className="font-medium underline underline-offset-2"
        >
          {t("privacyPolicy")}
        </Link>
      </p>
    </form>
  );
}
