export type ReportScope = "local" | "cloud";

const historyID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;

export function isHistoryID(id: string) {
  return historyID.test(id);
}

export function historyPath(source: ReportScope = "local") {
  return source === "cloud" ? "/history?source=cloud" : "/history";
}

export function reportPath(source: ReportScope, id: string) {
  return `/history/${source}/${encodeURIComponent(id)}`;
}

export function signInPath(returnTo = historyPath("cloud")) {
  return `/account?returnTo=${encodeURIComponent(returnTo)}`;
}

export function accountReturnPath(value: string | string[] | undefined) {
  if (typeof value !== "string") return historyPath("cloud");
  if (value === historyPath() || value === historyPath("cloud")) return value;
  const match = /^\/history\/(?:local|cloud)\/([^/]+)$/.exec(value);
  if (match && isHistoryID(match[1])) return value;
  const showcase =
    /^\/showcase(?:\/edit\/([^/?#]+))?(?:\?report=([^/?#]+))?(?:#versions)?$/.exec(
      value,
    );
  if (
    showcase &&
    showcase.slice(1).every((id) => id === undefined || isHistoryID(id))
  )
    return value;
  return historyPath("cloud");
}
