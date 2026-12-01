"use client";

import { useMemo, useSyncExternalStore } from "react";
import type {
  ImageSettings,
  ProjectReport,
  ReportCategory,
} from "@/app/analyze/report";
import { isHistoryID } from "@/lib/history-routes";

export type HistoryReport = {
  id: string;
  title: string;
  created_at: string;
  report: ProjectReport;
  url: string;
  category_labels?: Record<string, ReportCategory>;
  image_configurable?: boolean;
  settings?: ImageSettings;
};

type LocalReport = HistoryReport & { save_token?: string };
type NewReport = Omit<LocalReport, "id" | "created_at">;

const historyKey = "sja.report-history.v1";
const changedEvent = "sja-report-history-changed";
export const localHistoryLimit = 30;
const imagePath = /^\/api\/report-img\?stamp=\d+_[a-f0-9-]+\.svg$/;
const reportCounts = [
  "file_size",
  "sprite_count",
  "costume_count",
  "sound_count",
  "valid_paragraph_count",
  "total_paragraph_count",
  "valid_block_count",
  "total_block_count",
] as const;

export function isReportImageURL(url: string) {
  return imagePath.test(url);
}

function readStoredValue() {
  try {
    return window.localStorage.getItem(historyKey) ?? "";
  } catch {
    return null;
  }
}

function isLocalReport(value: unknown): value is LocalReport {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<LocalReport>;
  const report = item.report;
  return (
    typeof item.id === "string" &&
    isHistoryID(item.id) &&
    typeof item.title === "string" &&
    typeof item.created_at === "string" &&
    Number.isFinite(Date.parse(item.created_at)) &&
    typeof item.url === "string" &&
    isReportImageURL(item.url) &&
    (item.save_token === undefined || typeof item.save_token === "string") &&
    !!report &&
    typeof report.core_version === "string" &&
    reportCounts.every(
      (key) => Number.isSafeInteger(report[key]) && report[key] >= 0,
    ) &&
    !!report.category_count &&
    typeof report.category_count === "object"
  );
}

function readReports(snapshot: string | null | undefined): LocalReport[] {
  if (!snapshot) return [];
  try {
    const parsed: unknown = JSON.parse(snapshot);
    return Array.isArray(parsed)
      ? parsed.filter(isLocalReport).map((item) => ({
          ...item,
          settings: readSettings(item.settings),
        }))
      : [];
  } catch {
    return [];
  }
}

function readSettings(value: unknown): ImageSettings | undefined {
  if (!value || typeof value !== "object") return undefined;
  const candidate = value as ImageSettings;
  if (
    !["top12", "top24", "classic", "summary"].includes(candidate.mode) ||
    !["desc", "asc", "none"].includes(candidate.order) ||
    !["light", "dark"].includes(candidate.theme) ||
    (candidate.details !== undefined &&
      !["basic", "extended"].includes(candidate.details))
  )
    return undefined;
  const { mode, order, theme, details } = candidate;
  return { mode, order, theme, details };
}

function writeReports(items: LocalReport[]) {
  try {
    if (items.length === 0) window.localStorage.removeItem(historyKey);
    else window.localStorage.setItem(historyKey, JSON.stringify(items));
    window.dispatchEvent(new Event(changedEvent));
    return true;
  } catch {
    return false;
  }
}

export function recordLocalReport(report: NewReport): string | null {
  if (!isReportImageURL(report.url) || !globalThis.crypto?.randomUUID)
    return null;
  const snapshot = readStoredValue();
  if (snapshot === null) return null;
  const kept = readReports(snapshot);
  const existing = kept.find(({ url }) => url === report.url);
  if (existing) return existing.id;
  const item = {
    ...report,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  return writeReports([item, ...kept.slice(0, localHistoryLimit - 1)])
    ? item.id
    : null;
}

export function removeLocalReport(id: string) {
  const snapshot = readStoredValue();
  return (
    snapshot !== null &&
    writeReports(readReports(snapshot).filter((item) => item.id !== id))
  );
}

export function updateLocalReportSettings(id: string, settings: ImageSettings) {
  const snapshot = readStoredValue();
  if (snapshot === null) return false;
  const items = readReports(snapshot);
  const item = items.find((entry) => entry.id === id);
  if (!item) return false;
  return (
    sameImageSettings(settings, item.settings) ||
    writeReports(
      items.map((entry) => (entry.id === id ? { ...entry, settings } : entry)),
    )
  );
}

export function sameImageSettings(
  a: ImageSettings | undefined,
  b: ImageSettings | undefined,
) {
  return (
    a?.mode === b?.mode &&
    a?.order === b?.order &&
    a?.theme === b?.theme &&
    (a?.details ?? "basic") === (b?.details ?? "basic")
  );
}

export function clearLocalReports() {
  return writeReports([]);
}

function subscribe(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === historyKey || event.key === null) callback();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changedEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changedEvent, callback);
  };
}

export function useLocalReports() {
  const snapshot = useSyncExternalStore(
    subscribe,
    readStoredValue,
    () => undefined,
  );
  return {
    items: useMemo(() => readReports(snapshot), [snapshot]),
    pending: snapshot === undefined,
    unavailable: snapshot === null,
  };
}
