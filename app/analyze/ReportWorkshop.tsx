import { Download, ExternalLink, FileImage, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useState } from "react";
import ReportSharing from "@/app/share/ReportSharing";
import { Button } from "@/components/ui/button";
import {
  type Analysis,
  type ImageSettings,
  defaultImageSettings,
} from "./report";

function variantURL(base: string, settings: ImageSettings) {
  const url = new URL(base, "https://sja.invalid");
  url.searchParams.set("is_high_rank_cate", settings.mode);
  url.searchParams.set(
    "is_sort",
    settings.mode === "summary" ? "desc" : settings.order,
  );
  url.searchParams.set("report_theme", settings.theme);
  url.searchParams.set("report_details", settings.details ?? "basic");
  return base.startsWith("/") ? url.pathname + url.search : url.href;
}

export default function ReportWorkshop({
  result,
  configurable,
  settings,
  initialSettings,
  onSettingsChange,
}: {
  result: Analysis;
  configurable: boolean;
  settings?: ImageSettings;
  initialSettings?: ImageSettings;
  onSettingsChange?: (next: ImageSettings) => void;
}) {
  const t = useTranslations("ui");
  const [ownSettings, setOwnSettings] = useState(
    initialSettings ?? defaultImageSettings,
  );
  const selected = settings ?? ownSettings;
  const [image, setImage] = useState<{
    url: string;
    status: "ready" | "error";
  }>();
  const previewURL = configurable
    ? variantURL(result.imageURL, selected)
    : result.imageURL;
  const status = image?.url === previewURL ? image.status : "loading";
  const ready = status === "ready";

  function changeSettings(next: ImageSettings) {
    if (!settings) setOwnSettings(next);
    onSettingsChange?.(next);
  }

  function downloadJSON() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result.report, null, 2)], {
        type: "application/json",
      }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "sja-analysis.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section
      id="analysis-exports"
      tabIndex={-1}
      className="scroll-mt-28 space-y-4 border-y py-5"
      aria-labelledby="image-preview-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3
          id="image-preview-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <FileImage aria-hidden className="text-primary size-5" />
          {configurable ? t("analysisLivePreview") : t("analysisPreviewImage")}
        </h3>
        {ready && (
          <a
            href={previewURL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary inline-flex min-h-8 items-center gap-1.5 text-sm font-medium underline-offset-3 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <ExternalLink aria-hidden className="size-3.5" />
            {t("analysisOpenImage")}
          </a>
        )}
      </div>
      <div
        className={
          configurable
            ? "grid min-w-0 gap-4 md:grid-cols-[minmax(9rem,0.37fr)_minmax(0,1fr)]"
            : undefined
        }
      >
        {configurable && (
          <fieldset className="grid min-w-0 grid-cols-2 content-start gap-x-2 gap-y-3 border-b pb-4 md:grid-cols-1 md:border-r md:border-b-0 md:pr-4 md:pb-0">
            <legend className="sr-only">{t("analysisImageSettings")}</legend>
            <p className="text-muted-foreground col-span-full text-xs leading-relaxed">
              {t("analysisImageSettingsHelp")}
            </p>
            <Option
              label={t("categoriesToDisplay")}
              value={selected.mode}
              onChange={(mode) => changeSettings({ ...selected, mode })}
            >
              <option value="top12">{t("top12Categories")}</option>
              <option value="top24">{t("analysisTop24Categories")}</option>
              <option value="classic">{t("classicCategories")}</option>
              <option value="summary">{t("analysisSummaryOnly")}</option>
            </Option>
            <Option
              label={t("categoryOrder")}
              value={selected.order}
              disabled={selected.mode === "summary"}
              onChange={(order) => changeSettings({ ...selected, order })}
            >
              <option value="desc">{t("descending")}</option>
              <option value="asc">{t("analysisAscending")}</option>
              <option value="none">
                {selected.mode === "classic"
                  ? t("analysisEditorOrder")
                  : t("analysisCategoryIDOrder")}
              </option>
            </Option>
            <Option
              label={t("analysisImageTheme")}
              value={selected.theme}
              onChange={(theme) => changeSettings({ ...selected, theme })}
            >
              <option value="light">{t("analysisThemeLight")}</option>
              <option value="dark">{t("analysisThemeDark")}</option>
            </Option>
            <Option
              label={t("analysisImageDetails")}
              value={selected.details ?? "basic"}
              onChange={(details) => changeSettings({ ...selected, details })}
            >
              <option value="basic">{t("analysisImageBasicMetrics")}</option>
              <option value="extended">
                {t("analysisImageExtendedMetrics")}
              </option>
            </Option>
          </fieldset>
        )}
        <div
          className="bg-muted/45 focus-visible:outline-ring relative max-h-[28rem] min-h-32 min-w-0 overflow-auto border p-3 focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-4"
          role="region"
          aria-label={t("analysisPreviewImage")}
          aria-busy={status === "loading"}
          tabIndex={0}
        >
          {status === "error" ? (
            <div
              className="grid min-h-24 place-items-center text-center text-sm"
              role="status"
            >
              <p>{t("analysisPreviewError")}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setImage(undefined)}
              >
                {t("analysisPreviewRetry")}
              </Button>
            </div>
          ) : (
            <Image
              key={previewURL}
              unoptimized
              loading="eager"
              src={previewURL}
              alt={t("analysisReport")}
              width={720}
              height={400}
              className={
                ready
                  ? "bg-card mx-auto block h-auto w-full max-w-[720px] border shadow-sm"
                  : "hidden"
              }
              onLoad={() => setImage({ url: previewURL, status: "ready" })}
              onError={() => setImage({ url: previewURL, status: "error" })}
            />
          )}
          {status === "loading" && (
            <div
              className="text-muted-foreground flex min-h-24 items-center justify-center gap-2 text-sm"
              role="status"
            >
              <LoaderCircle
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
              {t("analysisPreviewLoading")}
            </div>
          )}
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {ready ? (
            <Button asChild variant="outline">
              <a href={previewURL} download="sja-analysis.svg">
                <FileImage aria-hidden />
                {t("analysisDownloadSvg")}
              </a>
            </Button>
          ) : (
            <Button type="button" variant="outline" disabled>
              <FileImage aria-hidden />
              {t("analysisDownloadSvg")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={downloadJSON}>
            <Download aria-hidden />
            {t("analysisDownloadJson")}
          </Button>
        </div>
        <ReportSharing
          previewURL={previewURL}
          ready={ready}
          saveToken={result.saveToken}
          cloudID={result.cloudID}
        />
      </div>
    </section>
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
        className="border-input bg-background focus-visible:outline-ring h-10 w-full rounded-md border px-2 text-sm focus-visible:outline-2 disabled:opacity-60"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {children}
      </select>
    </div>
  );
}
