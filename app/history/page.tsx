import HistoryWorkspace from "./HistoryWorkspace";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ source?: string | string[] }>;
}) {
  const { source } = await searchParams;
  return <HistoryWorkspace source={source === "cloud" ? "cloud" : "local"} />;
}
