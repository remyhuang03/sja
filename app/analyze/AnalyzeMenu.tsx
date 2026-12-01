import { ChevronDown, FileSliders, LoaderCircle, ScanLine } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { type FormEvent, type ReactNode, useId } from "react";
import FileUploadZone from "@/app/components/FileUploadZone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ImageSettings } from "./report";

type Props = {
  file: File | null;
  onFileChange: (file: File | null) => void;
  settings: ImageSettings;
  onSettingsChange: (settings: ImageSettings) => void;
  onSubmit: (event: FormEvent) => void;
  busy: boolean;
  error: string;
};

export default function AnalyzeMenu({
  file,
  onFileChange,
  settings,
  onSettingsChange,
  onSubmit,
  busy,
  error,
}: Props) {
  const t = useTranslations("ui");

  return (
    <Card className="overflow-hidden shadow-none lg:sticky lg:top-20">
      <form className="space-y-4 p-4 sm:p-5" onSubmit={onSubmit}>
        <FileUploadZone
          file={file}
          onFileChange={onFileChange}
          disabled={busy}
        />
        <details className="group rounded-lg border">
          <summary className="hover:bg-muted/50 focus-visible:outline-ring flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
            <FileSliders aria-hidden className="text-primary size-4" />
            <span className="min-w-0 flex-1">{t("analysisImageSettings")}</span>
            <ChevronDown
              aria-hidden
              className="text-muted-foreground size-4 group-open:rotate-180"
            />
          </summary>
          <fieldset
            disabled={busy}
            className="space-y-3 border-t p-3 disabled:opacity-60"
          >
            <p className="text-muted-foreground text-xs">
              {t("analysisImageSettingsHelp")}
            </p>
            <Option
              label={t("categoriesToDisplay")}
              value={settings.mode}
              onChange={(mode) => onSettingsChange({ ...settings, mode })}
            >
              <option value="top12">{t("top12Categories")}</option>
              <option value="top24">{t("analysisTop24Categories")}</option>
              <option value="classic">{t("classicCategories")}</option>
              <option value="summary">{t("analysisSummaryOnly")}</option>
            </Option>
            <Option
              label={t("categoryOrder")}
              value={settings.order}
              disabled={settings.mode === "summary"}
              onChange={(order) => onSettingsChange({ ...settings, order })}
            >
              <option value="desc">{t("descending")}</option>
              <option value="asc">{t("analysisAscending")}</option>
              <option value="none">
                {settings.mode === "classic"
                  ? t("analysisEditorOrder")
                  : t("analysisByName")}
              </option>
            </Option>
            <Option
              label={t("analysisImageTheme")}
              value={settings.theme}
              onChange={(theme) => onSettingsChange({ ...settings, theme })}
            >
              <option value="dark">{t("analysisThemeDark")}</option>
              <option value="light">{t("analysisThemeLight")}</option>
            </Option>
          </fieldset>
        </details>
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
    </Card>
  );
}

function Option<T extends string>({
  label,
  value,
  children,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  children: ReactNode;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium">
        {label}
      </label>
      <select
        id={id}
        className="border-input bg-background focus-visible:outline-ring h-9 w-full rounded-md border px-2 text-sm focus-visible:outline-2 disabled:opacity-60"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {children}
      </select>
    </div>
  );
}
