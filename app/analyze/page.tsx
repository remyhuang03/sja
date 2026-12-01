import AnalyzeWorkspace from "./AnalyzeWorkspace";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ example?: string | string[] }>;
}) {
  const { example } = await searchParams;
  return <AnalyzeWorkspace openExample={example === "window-seat"} />;
}
