import { showcaseReportID } from "@/lib/showcase";
import ShowcaseList from "./ShowcaseList";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ report?: string | string[] }>;
}) {
  const { report } = await searchParams;
  return <ShowcaseList reportId={showcaseReportID(report)} />;
}
