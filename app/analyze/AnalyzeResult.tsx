import {
  AudioLines,
  Boxes,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FileImage,
  Images,
  Layers3,
  Puzzle,
  Workflow,
} from "lucide-react";
import Image from "next/image";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { type Ref, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { type Analysis, formatNames } from "./report";

export default function AnalyzeResult({
  result,
  headingRef,
}: {
  result: Analysis;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("ui");
  const format = useFormatter();
  const { report } = result;
  const source = report.format && (formatNames[report.format] || report.format);
  const extensions = report.extensions ?? [];
  const stats = [
    {
      label: t("blocks"),
      value: report.total_block_count,
      active: report.valid_block_count,
      icon: Boxes,
    },
    {
      label: t("scripts"),
      value: report.total_paragraph_count,
      active: report.valid_paragraph_count,
      icon: Workflow,
    },
    { label: t("sprites"), value: report.sprite_count, icon: Layers3 },
    { label: t("analysisCostumes"), value: report.costume_count, icon: Images },
    { label: t("analysisSounds"), value: report.sound_count, icon: AudioLines },
    ...(report.extra_asset_count
      ? [
          {
            label: t("analysisExtraAssets"),
            value: report.extra_asset_count,
            icon: FileImage,
          },
        ]
      : []),
  ];

  return (
    <section className="min-w-0 space-y-5" aria-labelledby="analysis-title">
      <Card className="overflow-hidden shadow-none">
        <div className="bg-primary/5 border-b px-4 py-4 sm:px-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-primary flex items-center gap-2 text-sm font-medium">
              <Check aria-hidden className="size-4" />
              {t("analysisComplete")}
            </div>
            <Button asChild variant="outline" size="sm">
              <a href="#analysis-exports">
                <Download aria-hidden />
                {t("analysisExports")}
              </a>
            </Button>
          </div>
          <h2
            id="analysis-title"
            ref={headingRef}
            tabIndex={-1}
            className="focus-visible:outline-ring scroll-mt-28 text-xl font-bold [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-2xl"
          >
            {result.fileName}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            {[
              source,
              report.file_size < 1024 * 1024
                ? format.number(report.file_size, {
                    style: "unit",
                    unit: "byte",
                    unitDisplay: "narrow",
                  })
                : t("analysisSize", {
                    size: format.number(report.file_size / (1024 * 1024), {
                      maximumFractionDigits: 2,
                    }),
                  }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="space-y-3 px-4 py-4 sm:px-5">
          <dl className="grid grid-cols-6 gap-2">
            {stats.map(({ label, value, active, icon: Icon }) => (
              <div
                key={label}
                className={cn(
                  "grid content-start gap-1 rounded-lg border px-2.5 py-3 sm:px-3",
                  active !== undefined
                    ? "bg-primary/5 col-span-3"
                    : report.extra_asset_count
                      ? "col-span-3"
                      : "col-span-2",
                )}
              >
                <dt className="text-muted-foreground flex items-start gap-1.5 text-xs font-medium sm:text-sm">
                  <Icon
                    aria-hidden
                    className="text-primary mt-0.5 size-3.5 shrink-0"
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {label}
                  </span>
                </dt>
                <dd className="text-lg font-bold [overflow-wrap:anywhere] tabular-nums sm:text-2xl">
                  {format.number(value)}
                </dd>
                {active !== undefined && (
                  <dd className="text-muted-foreground text-xs">
                    {t("analysisActiveCount", { count: active })}
                  </dd>
                )}
              </div>
            ))}
          </dl>
          <p className="text-muted-foreground text-xs">
            {t("analysisActiveExplanation")}
          </p>
          {extensions.length > 0 && (
            <details className="group border-t pt-2">
              <summary className="focus-visible:outline-ring flex w-fit cursor-pointer list-none items-center gap-2 rounded text-sm font-medium focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                <Puzzle aria-hidden className="text-primary size-4" />
                {t("analysisExtensions", { count: extensions.length })}
                <ChevronDown
                  aria-hidden
                  className="text-muted-foreground size-4 group-open:rotate-180"
                />
              </summary>
              <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                {extensions.map((id) => (
                  <li
                    key={id}
                    className="bg-muted max-w-full rounded px-2 py-1 font-mono text-xs [overflow-wrap:anywhere]"
                  >
                    {Object.hasOwn(result.categories, id) &&
                    result.categories[id].label !== id
                      ? `${result.categories[id].label} (${id})`
                      : id}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </Card>
      <CategoryBreakdown result={result} />
      <Exports result={result} />
    </section>
  );
}

function CategoryBreakdown({ result }: { result: Analysis }) {
  const t = useTranslations("ui");
  const format = useFormatter();
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState("desc");
  const [limit, setLimit] = useState(12);
  const searchId = useId();

  const rows = useMemo(() => {
    const compareNames = new Intl.Collator(locale, { numeric: true }).compare;
    return Object.entries(result.report.category_count)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => {
        const category = Object.hasOwn(result.categories, id)
          ? result.categories[id]
          : undefined;
        return {
          id,
          count,
          label: category?.label ?? id,
          color: category?.color,
        };
      })
      .sort((a, b) => {
        const countDifference =
          order === "desc" ? b.count - a.count : a.count - b.count;
        return (
          (order === "name" ? 0 : countDifference) ||
          compareNames(a.label, b.label)
        );
      });
  }, [result, order, locale]);

  const needle = query.trim().toLocaleLowerCase();
  const filtered = needle
    ? rows.filter(({ id, label }) =>
        `${id} ${label}`.toLocaleLowerCase().includes(needle),
      )
    : rows;

  return (
    <Card className="space-y-3 p-4 shadow-none sm:p-5">
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <ChartNoAxesColumnIncreasing
          aria-hidden
          className="text-primary size-5"
        />
        {t("analysisBlockCategories")}
      </h3>
      {rows.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label htmlFor={searchId} className="sr-only">
            {t("analysisFindCategory")}
          </label>
          <Input
            id={searchId}
            type="search"
            placeholder={t("analysisFindCategory")}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setLimit(12);
            }}
          />
          <select
            aria-label={t("categoryOrder")}
            value={order}
            className="border-input bg-background focus-visible:outline-ring h-9 w-full rounded-md border px-2 text-sm focus-visible:outline-2"
            onChange={(event) => {
              setOrder(event.target.value);
              setLimit(12);
            }}
          >
            <option value="desc">{t("descending")}</option>
            <option value="asc">{t("analysisAscending")}</option>
            <option value="name">{t("analysisByName")}</option>
          </select>
        </div>
      )}
      {filtered.length > 0 ? (
        <ul className="divide-y">
          {filtered.slice(0, limit).map(({ id, count, label, color }) => {
            const share =
              result.report.total_block_count > 0
                ? count / result.report.total_block_count
                : 0;
            return (
              <li key={id} className="grid gap-1.5 py-2.5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span
                    className="font-medium [overflow-wrap:anywhere]"
                    title={id}
                  >
                    {label}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {format.number(count)}{" "}
                    <span className="text-muted-foreground ms-1 text-xs">
                      {format.number(share, {
                        style: "percent",
                        maximumFractionDigits: 1,
                      })}
                    </span>
                  </span>
                </div>
                <div
                  aria-hidden
                  className="bg-muted h-1.5 overflow-hidden rounded-full"
                >
                  <div
                    className="bg-primary h-full rounded-full"
                    style={{ width: `${share * 100}%`, backgroundColor: color }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm" role="status">
          {rows.length
            ? t("analysisNoCategoryMatches")
            : t("analysisNoCategories")}
        </p>
      )}
      {filtered.length > limit && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setLimit(limit + 12)}
        >
          {t("analysisMoreCategories", {
            count: Math.min(12, filtered.length - limit),
          })}
        </Button>
      )}
    </Card>
  );
}

function Exports({ result }: { result: Analysis }) {
  const t = useTranslations("ui");
  const [clickable, setClickable] = useState(false);
  const [message, setMessage] = useState("");
  const checkboxId = useId();

  async function copyMarkdown() {
    const link = clickable ? result.imageURL : window.location.origin;
    try {
      await navigator.clipboard.writeText(
        `[![${t("analysisReport")}](${result.imageURL})](${link})`,
      );
      setMessage(t("markdownCopiedPasteItIntoYourProjectDescription"));
    } catch {
      setMessage(t("couldNotCopyMarkdown"));
    }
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
    <Card
      id="analysis-exports"
      tabIndex={-1}
      className="scroll-mt-28 space-y-3 p-4 shadow-none sm:p-5"
    >
      <h3 className="flex items-center gap-2 text-base font-semibold">
        <Download aria-hidden className="text-primary size-5" />
        {t("analysisExports")}
      </h3>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline" size="sm">
          <a href={result.imageURL} download="sja-analysis.svg">
            <FileImage aria-hidden />
            {t("analysisDownloadSvg")}
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={downloadJSON}
        >
          <Download aria-hidden />
          {t("analysisDownloadJson")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void copyMarkdown()}
        >
          <Copy aria-hidden />
          {t("copyMarkdown")}
        </Button>
      </div>
      <label
        htmlFor={checkboxId}
        className="text-muted-foreground flex w-fit items-start gap-2 text-sm"
      >
        <Checkbox
          className="mt-0.5"
          id={checkboxId}
          checked={clickable}
          onCheckedChange={(checked) => setClickable(checked === true)}
        />
        {t("makeTheReportImageClickableToOpenTheFull")}
      </label>
      <p role="status" className="text-muted-foreground text-sm empty:sr-only">
        {message}
      </p>
      <details className="group border-t pt-2">
        <summary className="focus-visible:outline-ring flex w-fit cursor-pointer list-none items-center gap-2 rounded text-sm font-medium focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
          {t("analysisPreviewImage")}
          <ChevronDown
            aria-hidden
            className="text-muted-foreground size-4 group-open:rotate-180"
          />
        </summary>
        <figure className="mt-2">
          <a
            href={result.imageURL}
            target="_blank"
            rel="noopener noreferrer"
            className="group/image focus-visible:outline-ring block rounded-xl focus-visible:outline-2"
          >
            <Image
              unoptimized
              src={result.imageURL}
              alt={t("analysisReport")}
              width={720}
              height={400}
              className="h-auto w-full rounded-xl"
            />
            <span className="text-primary mt-2 flex w-fit items-center gap-1.5 text-sm font-medium group-hover/image:underline">
              <ExternalLink aria-hidden className="size-3.5" />
              {t("analysisOpenImage")}
            </span>
          </a>
        </figure>
      </details>
    </Card>
  );
}
