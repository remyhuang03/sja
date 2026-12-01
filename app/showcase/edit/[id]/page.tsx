import { notFound } from "next/navigation";
import { isHistoryID } from "@/lib/history-routes";
import { showcaseReportID } from "@/lib/showcase";
import ShowcaseEditor from "../../ShowcaseEditor";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ report?: string | string[] }>;
}) {
  const [{ id }, { report }] = await Promise.all([params, searchParams]);
  if (!isHistoryID(id)) notFound();
  return <ShowcaseEditor id={id} reportId={showcaseReportID(report)} />;
}
