import { notFound } from "next/navigation";
import { isHistoryID } from "@/lib/history-routes";
import HistoryDetail from "../../HistoryDetail";

export default async function Page({
  params,
}: {
  params: Promise<{ source: string; id: string }>;
}) {
  const { source, id } = await params;
  if ((source !== "local" && source !== "cloud") || !isHistoryID(id))
    notFound();
  return <HistoryDetail source={source} id={id} />;
}
