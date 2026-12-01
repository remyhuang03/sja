"use client";

import {
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  Download,
  Puzzle,
} from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { type ReactNode, type Ref, useId, useMemo, useState } from "react";
import ProjectCover from "@/app/components/ProjectCover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import ReportWorkshop from "./ReportWorkshop";
import { type Analysis, type ImageSettings, formatNames } from "./report";

export default function AnalyzeResult({
  result,
  headingRef,
  configurable = false,
  settings,
  initialSettings,
  onSettingsChange,
  actions,
}: {
  result: Analysis;
  headingRef?: Ref<HTMLHeadingElement>;
  configurable?: boolean;
  settings?: ImageSettings;
  initialSettings?: ImageSettings;
  onSettingsChange?: (next: ImageSettings) => void;
  actions?: ReactNode;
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
    },
    {
      label: t("scripts"),
      value: report.total_paragraph_count,
      active: report.valid_paragraph_count,
    },
    { label: t("sprites"), value: report.sprite_count },
    { label: t("analysisCostumes"), value: report.costume_count },
    { label: t("analysisSounds"), value: report.sound_count },
    ...(report.extra_asset_count
      ? [{ label: t("analysisExtraAssets"), value: report.extra_asset_count }]
      : []),
  ];

  return (
    <section className="min-w-0 space-y-5" aria-labelledby="analysis-title">
      <Card className="min-w-0 shadow-sm">
        <CardHeader
          className={cn(
            "grid items-center gap-4 space-y-0 p-4 sm:p-5",
            result.file && "sm:grid-cols-[minmax(0,1fr)_minmax(9rem,12rem)]",
          )}
        >
          <div className="space-y-2">
            <Badge variant="secondary" className="text-primary w-fit gap-1.5">
              <Check aria-hidden className="size-3.5" />
              {t("analysisComplete")}
            </Badge>
            <h2
              id="analysis-title"
              ref={headingRef}
              tabIndex={-1}
              className="focus-visible:outline-ring scroll-mt-28 text-2xl font-semibold tracking-tight [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-2 sm:text-3xl"
            >
              {result.fileName}
            </h2>
            <p className="text-muted-foreground text-sm">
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
          {result.file && (
            <ProjectCover
              file={result.file}
              label={t("analysisCoverLabel", { name: result.fileName })}
              fallback={t("analysisCoverUnavailable")}
              className="w-full max-w-64 rounded-lg border sm:max-w-none"
            />
          )}
        </CardHeader>
        <CardContent className="space-y-4 p-4 pt-0 sm:p-5 sm:pt-0">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <a href="#analysis-exports">
                <Download aria-hidden /> {t("analysisExports")}
              </a>
            </Button>
            {actions}
          </div>
          <div className="space-y-2">
            <dl className="grid grid-cols-6 gap-2 sm:gap-3">
              {stats.map(({ label, value, active }) => (
                <div
                  key={label}
                  className={cn(
                    "bg-muted/55 grid content-start gap-1 rounded-lg px-2.5 py-2.5 sm:px-3",
                    active !== undefined || report.extra_asset_count
                      ? "col-span-3"
                      : "col-span-2",
                  )}
                >
                  <dt className="text-muted-foreground text-xs font-medium [overflow-wrap:anywhere] sm:text-sm">
                    {label}
                  </dt>
                  <dd
                    className={cn(
                      "font-semibold [overflow-wrap:anywhere] tabular-nums",
                      active !== undefined
                        ? "text-primary text-3xl"
                        : "text-lg",
                    )}
                  >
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
                <summary className="focus-visible:outline-ring flex min-h-8 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                  <Puzzle aria-hidden className="text-primary size-4" />
                  {t("analysisExtensions", { count: extensions.length })}
                  <ChevronDown
                    aria-hidden
                    className="text-muted-foreground size-4 group-open:rotate-180"
                  />
                </summary>
                <ul className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                  {extensions.map((id) => (
                    <li key={id} className="max-w-full">
                      <Badge
                        variant="outline"
                        className="font-mono font-normal [overflow-wrap:anywhere]"
                      >
                        {Object.hasOwn(result.categories, id) &&
                        result.categories[id].label !== id
                          ? `${result.categories[id].label} (${id})`
                          : id}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </CardContent>
      </Card>
      <ReportWorkshop
        result={result}
        configurable={configurable}
        settings={settings}
        initialSettings={initialSettings}
        onSettingsChange={onSettingsChange}
      />
      <CategoryBreakdown result={result} />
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
  const { categories, report } = result;

  const rows = useMemo(() => {
    const compareNames = new Intl.Collator(locale, { numeric: true }).compare;
    return Object.entries(report.category_count)
      .filter(([, count]) => count > 0)
      .map(([id, count]) => {
        const category = Object.hasOwn(categories, id)
          ? categories[id]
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
  }, [report.category_count, categories, order, locale]);

  const needle = query.trim().toLocaleLowerCase();
  const filtered = needle
    ? rows.filter(({ id, label }) =>
        `${id} ${label}`.toLocaleLowerCase().includes(needle),
      )
    : rows;

  return (
    <Card
      role="region"
      className="min-w-0 shadow-sm"
      aria-labelledby="category-breakdown-heading"
    >
      <CardHeader className="p-4 sm:p-5">
        <h3
          id="category-breakdown-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <ChartNoAxesColumnIncreasing
            aria-hidden
            className="text-primary size-5"
          />
          {t("analysisBlockCategories")}
        </h3>
      </CardHeader>
      <CardContent className="space-y-3 p-4 pt-0 sm:p-5 sm:pt-0">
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
            <Select
              value={order}
              onValueChange={(order) => {
                setOrder(order);
                setLimit(12);
              }}
            >
              <SelectTrigger
                className="bg-background sm:min-w-32"
                aria-label={t("analysisBreakdownOrder")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="desc">{t("descending")}</SelectItem>
                <SelectItem value="asc">{t("analysisAscending")}</SelectItem>
                <SelectItem value="name">{t("analysisByName")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        {filtered.length > 0 ? (
          <ul className="divide-y">
            {filtered.slice(0, limit).map(({ id, count, label, color }) => {
              const share =
                report.total_block_count > 0
                  ? count / report.total_block_count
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
                      className="bg-primary h-full"
                      style={{
                        width: `${share * 100}%`,
                        backgroundColor: color,
                      }}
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
      </CardContent>
    </Card>
  );
}
