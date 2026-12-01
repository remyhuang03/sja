import { Download, ExternalLink, FileImage, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import ReportSharing from "@/app/share/ReportSharing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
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
      className="scroll-mt-5"
      aria-labelledby="image-preview-heading"
    >
      <Card className="min-w-0 shadow-sm">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 sm:p-5">
          <h3
            id="image-preview-heading"
            className="flex items-center gap-2 text-lg font-semibold"
          >
            <FileImage aria-hidden className="text-primary size-5" />
            {configurable
              ? t("analysisLivePreview")
              : t("analysisPreviewImage")}
          </h3>
          {ready && (
            <Button asChild variant="ghost" size="sm">
              <a href={previewURL} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden />
                {t("analysisOpenImage")}
              </a>
            </Button>
          )}
        </CardHeader>
        <CardContent className="min-w-0 p-4 pt-0 sm:p-5 sm:pt-0">
          <div
            className={
              configurable
                ? "grid min-w-0 gap-4 xl:grid-cols-[11.5rem_minmax(0,1fr)]"
                : undefined
            }
          >
            {configurable && (
              <fieldset className="grid min-w-0 grid-cols-2 content-start gap-x-2 gap-y-3 sm:gap-x-3 xl:grid-cols-1">
                <legend className="sr-only">
                  {t("analysisImageSettings")}
                </legend>
                <p className="text-muted-foreground col-span-full text-xs leading-relaxed">
                  {t("analysisImageSettingsHelp")}
                </p>
                <Option
                  label={t("categoriesToDisplay")}
                  value={selected.mode}
                  onChange={(mode) => changeSettings({ ...selected, mode })}
                  options={[
                    ["top12", t("top12Categories")],
                    ["top24", t("analysisTop24Categories")],
                    ["classic", t("classicCategories")],
                    ["summary", t("analysisSummaryOnly")],
                  ]}
                />
                <Option
                  label={t("categoryOrder")}
                  value={selected.order}
                  disabled={selected.mode === "summary"}
                  onChange={(order) => changeSettings({ ...selected, order })}
                  options={[
                    ["desc", t("descending")],
                    ["asc", t("analysisAscending")],
                    [
                      "none",
                      selected.mode === "classic"
                        ? t("analysisEditorOrder")
                        : t("analysisCategoryIDOrder"),
                    ],
                  ]}
                />
                <Option
                  label={t("analysisImageTheme")}
                  value={selected.theme}
                  onChange={(theme) => changeSettings({ ...selected, theme })}
                  options={[
                    ["light", t("analysisThemeLight")],
                    ["dark", t("analysisThemeDark")],
                  ]}
                />
                <Option
                  label={t("analysisImageDetails")}
                  value={selected.details ?? "basic"}
                  onChange={(details) =>
                    changeSettings({ ...selected, details })
                  }
                  options={[
                    ["basic", t("analysisImageBasicMetrics")],
                    ["extended", t("analysisImageExtendedMetrics")],
                  ]}
                />
              </fieldset>
            )}
            <div
              className="bg-muted/45 focus-visible:outline-ring relative max-h-[28rem] min-h-32 min-w-0 overflow-auto rounded-lg border p-2 focus-visible:outline-2 focus-visible:outline-offset-2 sm:p-4"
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
                      ? "bg-card mx-auto block h-auto w-full max-w-[720px] rounded-md border shadow-sm"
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
          <div className="space-y-3 pt-4">
            <div className="flex flex-wrap gap-2">
              {ready ? (
                <Button
                  asChild
                  className="min-h-10 max-w-full whitespace-normal"
                >
                  <a href={previewURL} download="sja-analysis.svg">
                    <FileImage aria-hidden />
                    {t("analysisDownloadSvg")}
                  </a>
                </Button>
              ) : (
                <Button
                  type="button"
                  disabled
                  className="min-h-10 max-w-full whitespace-normal"
                >
                  <FileImage aria-hidden />
                  {t("analysisDownloadSvg")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                className="min-h-10 max-w-full whitespace-normal"
                onClick={downloadJSON}
              >
                <Download aria-hidden />
                {t("analysisDownloadJson")}
              </Button>
            </div>
            <Separator />
            <ReportSharing
              previewURL={previewURL}
              ready={ready}
              saveToken={result.saveToken}
              cloudID={result.cloudID}
            />
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

function Option<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="block text-xs leading-4">
        {label}
      </Label>
      <Select
        value={value}
        disabled={disabled}
        onValueChange={(value) => {
          const option = options.find(([key]) => key === value);
          if (option) onChange(option[0]);
        }}
      >
        <SelectTrigger
          id={id}
          className="bg-background h-10 gap-1 px-2 [&>svg]:shrink-0"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(([key, label]) => (
            <SelectItem key={key} value={key}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
