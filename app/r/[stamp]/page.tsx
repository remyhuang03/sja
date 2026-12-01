import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import SharedReport from "./SharedReport";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ stamp: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { stamp } = await params;
  if (
    !/^\d{1,20}_[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}\.svg$/.test(
      stamp,
    )
  )
    notFound();
  const copy = await getTranslations("sharing");
  const query = await searchParams;
  const options = new URLSearchParams({ stamp });
  for (const key of [
    "report_theme",
    "is_sort",
    "is_high_rank_cate",
    "report_details",
  ]) {
    if (typeof query[key] === "string") options.set(key, query[key]);
  }
  return (
    <article className="site-container max-w-4xl space-y-6 py-12 sm:py-16">
      <header className="border-b pb-5">
        <h1 className="font-serif text-3xl font-medium sm:text-4xl">
          {copy("publicReport")}
        </h1>
      </header>
      <SharedReport stamp={stamp} url={"/api/report-img?" + options} />
    </article>
  );
}
