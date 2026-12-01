"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { Ref } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ProjectReport = {
  total_block_count: number;
  sprite_count: number;
  total_paragraph_count: number;
};
type Coverage = { matched: number; left: number; right: number };
type Position = { target: string; block_id: string };
type Fragment = {
  opcodes: string[];
  input_count: number;
  occurrences: number;
  left: Position;
  right: Position;
};
type SharedAsset = {
  kind: "costume" | "sound";
  left_name: string;
  right_name: string;
  fingerprint: string;
};
export type Comparison = {
  similarity: number;
  opcode_similarity: number;
  structure_similarity: number;
  left: ProjectReport;
  right: ProjectReport;
  code_coverage?: Coverage;
  asset_similarity?: number | null;
  asset_coverage?: Coverage;
  fragments?: Fragment[];
  shared_assets?: SharedAsset[];
};

function Score({ label, value }: { label: string; value: number | null }) {
  const t = useTranslations("ui");
  const format = useFormatter();
  return (
    <div className="min-w-0 space-y-2">
      <dt className="text-muted-foreground text-sm">{label}</dt>
      <dd className="space-y-2 font-semibold tabular-nums">
        {value === null
          ? t("compareUnavailable")
          : format.number(value, {
              style: "percent",
              maximumFractionDigits: 1,
            })}
        {value !== null && (
          <span
            aria-hidden="true"
            className="bg-primary/15 mt-2 block h-1.5 overflow-hidden rounded-full"
          >
            <span
              className="bg-primary block h-full rounded-full"
              style={{ width: `${value * 100}%` }}
            />
          </span>
        )}
      </dd>
    </div>
  );
}

function MatchLocations({
  values,
  blockIds,
}: {
  values: readonly [string, string];
  blockIds?: readonly [string, string];
}) {
  const t = useTranslations("ui");
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {[t("originalProject"), t("comparisonProject")].map((label, index) => (
        <div key={label} className="min-w-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="mt-1 font-medium wrap-anywhere" dir="auto">
            {values[index] || t("compareUnnamed")}
            {blockIds?.[index] && (
              <code
                dir="ltr"
                className="text-muted-foreground mt-1 block font-mono text-xs break-all select-all"
              >
                {blockIds[index]}
              </code>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function FragmentList({ fragments }: { fragments: Fragment[] }) {
  const t = useTranslations("ui");
  if (fragments.length === 0)
    return <p className="text-muted-foreground">{t("compareNoFragments")}</p>;

  return (
    <ul className="divide-border divide-y">
      {fragments.map((fragment, index) => (
        <li key={index} className="space-y-3 py-4 first:pt-0">
          <div className="flex flex-wrap gap-2" dir="ltr">
            {fragment.opcodes.map((opcode, index) => (
              <Badge
                key={index}
                variant="secondary"
                className="min-w-0 font-mono font-medium wrap-anywhere"
              >
                <code>{opcode}</code>
              </Badge>
            ))}
          </div>
          <p className="text-muted-foreground text-sm">
            {t("compareOccurrences", { count: fragment.occurrences })}
            {fragment.input_count > 0 && (
              <> · {t("compareInputCount", { count: fragment.input_count })}</>
            )}
          </p>
          <MatchLocations
            values={[fragment.left.target, fragment.right.target]}
            blockIds={[fragment.left.block_id, fragment.right.block_id]}
          />
        </li>
      ))}
    </ul>
  );
}

function AssetList({
  assets,
  coverage,
}: {
  assets: SharedAsset[];
  coverage?: Coverage;
}) {
  const t = useTranslations("ui");
  return (
    <div className="space-y-4">
      {coverage && (
        <p className="text-muted-foreground text-sm">
          {t("compareAssetCounts", {
            matched: coverage.matched,
            left: coverage.left,
            right: coverage.right,
          })}
        </p>
      )}
      {assets.length === 0 ? (
        <p className="text-muted-foreground">{t("compareNoAssets")}</p>
      ) : (
        <ul className="divide-border divide-y">
          {assets.map((asset) => (
            <li
              key={`${asset.kind}-${asset.fingerprint}`}
              className="space-y-2 py-4 first:pt-0"
            >
              <Badge variant="secondary">
                {asset.kind === "sound"
                  ? t("compareSound")
                  : t("compareCostume")}
              </Badge>
              <MatchLocations values={[asset.left_name, asset.right_name]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ComparisonResult({
  data,
  filenames,
  headingRef,
}: {
  data: Comparison;
  filenames: [string, string];
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("ui");
  const format = useFormatter();
  const coverage = data.code_coverage;
  const hasCode = !coverage || coverage.left + coverage.right > 0;
  const fragments = data.fragments ?? [];
  const assets = data.shared_assets ?? [];
  const perSide = (count: number | undefined, total: number | undefined) =>
    count !== undefined && total
      ? format.number(count / total, {
          style: "percent",
          maximumFractionDigits: 1,
        })
      : "—";

  return (
    <section className="space-y-5" aria-labelledby="comparison-results">
      <div className="space-y-2">
        <h2
          id="comparison-results"
          tabIndex={-1}
          ref={headingRef}
          className="scroll-mt-28 text-2xl tracking-tight focus:outline-none"
        >
          {t("compareResults")}
        </h2>
        <p className="text-muted-foreground text-sm leading-relaxed">
          {t("compareInterpretation")}
        </p>
      </div>
      <Card className="grid overflow-hidden shadow-none lg:grid-cols-[minmax(12rem,1fr)_2.5fr]">
        <div className="bg-primary/8 text-primary border-b p-5 sm:px-6 lg:border-e lg:border-b-0">
          <p className="text-sm font-medium">{t("compareCodeScore")}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">
            {hasCode
              ? format.number(data.similarity, {
                  style: "percent",
                  maximumFractionDigits: 1,
                })
              : t("compareUnavailable")}
          </p>
        </div>
        <dl className="grid gap-4 p-5 sm:grid-cols-3 sm:px-6">
          <Score
            label={t("compareStructure")}
            value={hasCode ? data.structure_similarity : null}
          />
          <Score
            label={t("compareBlockTypes")}
            value={hasCode ? data.opcode_similarity : null}
          />
          <Score
            label={t("compareAssets")}
            value={data.asset_similarity ?? null}
          />
        </dl>
      </Card>

      <Card className="overflow-hidden shadow-none">
        <table className="w-full table-fixed text-start text-sm tabular-nums [&_td]:px-2 sm:[&_td]:px-4 [&_th]:text-start">
          <caption className="sr-only">{t("compareProjectMetrics")}</caption>
          <thead className="bg-muted/40">
            <tr className="text-muted-foreground">
              <th scope="col" className="w-1/3 p-3 font-medium sm:px-5">
                {t("metric")}
              </th>
              {filenames.map((filename, index) => (
                <th
                  scope="col"
                  key={index}
                  className="px-2 py-2 font-medium sm:px-4"
                >
                  {index === 0 ? t("originalProject") : t("comparisonProject")}
                  <span
                    className="text-foreground mt-1 block wrap-anywhere"
                    dir="auto"
                  >
                    {filename}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-border divide-y border-t">
            {coverage && (
              <tr>
                <th scope="row" className="p-3 font-medium sm:px-5">
                  {t("compareCoverage")}
                </th>
                <td className="px-2">
                  {perSide(coverage.matched, coverage.left)}{" "}
                  <span className="text-muted-foreground">
                    ({coverage.matched}/{coverage.left})
                  </span>
                </td>
                <td className="px-2">
                  {perSide(coverage.matched, coverage.right)}{" "}
                  <span className="text-muted-foreground">
                    ({coverage.matched}/{coverage.right})
                  </span>
                </td>
              </tr>
            )}
            {(
              [
                ["total_block_count", t("blocks")],
                ["total_paragraph_count", t("scripts")],
                ["sprite_count", t("sprites")],
              ] as const
            ).map(([key, label]) => (
              <tr key={key}>
                <th scope="row" className="p-3 font-medium sm:px-5">
                  {label}
                </th>
                <td className="px-2">{format.number(data.left[key])}</td>
                <td className="px-2">{format.number(data.right[key])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Card className="shadow-none">
        <Tabs defaultValue="code">
          <CardHeader className="space-y-3 border-b p-4 sm:px-6">
            <h3 className="font-semibold">{t("compareEvidence")}</h3>
            <TabsList
              aria-label={t("compareEvidence")}
              className="h-auto w-fit max-w-full flex-wrap justify-start gap-1 [&_[role=tab]]:min-h-9"
            >
              <TabsTrigger value="code">{t("compareFragments")}</TabsTrigger>
              <TabsTrigger value="assets">{t("compareAssets")}</TabsTrigger>
              <TabsTrigger value="method">{t("compareMethod")}</TabsTrigger>
            </TabsList>
          </CardHeader>
          <CardContent className="p-4 sm:px-6">
            <TabsContent value="code" className="mt-0 space-y-4">
              {fragments.length > 0 && (
                <p className="text-muted-foreground text-sm">
                  {t("compareFragmentHint")}
                </p>
              )}
              <FragmentList fragments={fragments} />
            </TabsContent>
            <TabsContent value="assets" className="mt-0">
              <AssetList assets={assets} coverage={data.asset_coverage} />
            </TabsContent>
            <TabsContent
              value="method"
              className="text-muted-foreground mt-0 max-w-3xl space-y-3 text-sm leading-relaxed"
            >
              <p>{t("compareCodeMethod")}</p>
              <p>{t("compareMediaMethod")}</p>
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>
    </section>
  );
}
