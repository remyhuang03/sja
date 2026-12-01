"use client";

import {
  ArrowLeft,
  Cloud,
  Laptop,
  LayoutTemplate,
  LockKeyhole,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import AnalyzeResult from "@/app/analyze/AnalyzeResult";
import { defaultImageSettings, type ImageSettings } from "@/app/analyze/report";
import { Button } from "@/components/ui/button";
import { useRequestJSON } from "@/lib/api";
import {
  hasStatus,
  jsonRequest,
  requestMessage,
  useHistoryResource,
} from "@/lib/history-api";
import {
  historyPath,
  reportPath,
  type ReportScope,
  signInPath,
} from "@/lib/history-routes";
import {
  type HistoryReport,
  isReportImageURL,
  removeLocalReport,
  sameImageSettings,
  updateLocalReportSettings,
  useLocalReports,
} from "@/lib/report-history";
import CloudSaveAction from "./CloudSaveAction";
import DeleteReportButton from "./DeleteReportButton";
import HistoryMessage from "./HistoryMessage";

export default function HistoryDetail({
  source,
  id,
}: {
  source: ReportScope;
  id: string;
}) {
  const history = useTranslations("history");
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-8 pb-16 sm:px-6 sm:pt-14">
      <header className="mb-5 space-y-2 border-b pb-5">
        <Link
          href={historyPath(source)}
          className="text-muted-foreground hover:text-primary inline-flex min-h-9 items-center gap-2 text-sm hover:underline"
        >
          <ArrowLeft aria-hidden className="size-4" />
          {history("title")}
        </Link>
        <h1 className="text-3xl tracking-tight sm:text-4xl">
          {history("reportHeading")}
        </h1>
      </header>
      {source === "local" ? <LocalDetail id={id} /> : <CloudDetail id={id} />}
    </div>
  );
}

function LocalDetail({ id }: { id: string }) {
  const history = useTranslations("history");
  const router = useRouter();
  const { items, pending, unavailable } = useLocalReports();
  if (pending)
    return <HistoryMessage loading title={history("loadingReports")} />;
  if (unavailable)
    return (
      <HistoryMessage
        title={history("browserUnavailable")}
        description={history("browserUnavailableHint")}
      />
    );
  const item = items.find((entry) => entry.id === id);
  if (!item)
    return (
      <HistoryMessage
        title={history("missingReport")}
        description={history("missingBrowserReportHint")}
      />
    );
  function remove() {
    if (!removeLocalReport(id)) throw new Error(history("deleteFailed"));
    router.replace(historyPath());
  }
  return (
    <ReportDetail
      key={id}
      item={item}
      source="local"
      saveToken={item.save_token}
      remove={remove}
    />
  );
}

function CloudDetail({ id }: { id: string }) {
  const history = useTranslations("history");
  const router = useRouter();
  const request = useRequestJSON();
  const endpoint = `/api/history/${encodeURIComponent(id)}`;
  const { result, reload } = useHistoryResource<HistoryReport>(endpoint);
  if (result.state === "loading")
    return <HistoryMessage loading title={history("loadingReports")} />;
  if (result.state === "error") {
    if (hasStatus(result.error, 401))
      return (
        <HistoryMessage
          title={history("cloudNeedsSignIn")}
          description={history("cloudNeedsSignInHint")}
          action={
            <Button asChild>
              <Link href={signInPath(reportPath("cloud", id))}>
                <LockKeyhole aria-hidden />
                {history("emailSignIn")}
              </Link>
            </Button>
          }
        />
      );
    if (hasStatus(result.error, 404))
      return (
        <HistoryMessage
          title={history("missingReport")}
          description={history("missingCloudReportHint")}
        />
      );
    return (
      <HistoryMessage
        title={history("loadFailed")}
        description={requestMessage(result.error, history("tryAgain"))}
        action={
          <Button variant="outline" onClick={reload}>
            {history("retry")}
          </Button>
        }
      />
    );
  }

  async function remove() {
    try {
      await request<void>(endpoint, { method: "DELETE" });
    } catch (error) {
      if (hasStatus(error, 401)) reload();
      if (!hasStatus(error, 404)) throw error;
    }
    router.replace(historyPath("cloud"));
  }

  if (!isReportImageURL(result.data.url))
    return (
      <HistoryMessage
        title={history("missingReport")}
        description={history("missingCloudReportHint")}
      />
    );
  return (
    <ReportDetail key={id} item={result.data} source="cloud" remove={remove} />
  );
}

function ReportDetail({
  item,
  source,
  saveToken,
  remove,
}: {
  item: HistoryReport;
  source: ReportScope;
  saveToken?: string;
  remove: () => Promise<void> | void;
}) {
  const history = useTranslations("history");
  const format = useFormatter();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const local = source === "local";
  const ScopeIcon = local ? Laptop : Cloud;
  const [settings, setSettings] = useState(
    item.settings ?? defaultImageSettings,
  );
  const [storageFailed, setStorageFailed] = useState(false);

  function changeSettings(next: ImageSettings) {
    setSettings(next);
    if (local) setStorageFailed(!updateLocalReportSettings(item.id, next));
  }

  return (
    <div className="space-y-5">
      <section
        className="bg-card flex flex-wrap justify-between gap-4 rounded-lg border p-4 sm:px-5"
        aria-label={history("storageLocation")}
      >
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <ScopeIcon aria-hidden className="text-primary size-4" />
            {history(source)}
          </p>
          <p className="text-muted-foreground text-sm">
            <time dateTime={item.created_at}>
              {format.dateTime(new Date(item.created_at), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone,
              })}
            </time>
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {local ? (
            <CloudSaveAction
              saveToken={saveToken}
              title={item.title}
              returnTo={reportPath("local", item.id)}
              settings={settings}
            />
          ) : (
            <CloudStyleAction item={item} settings={settings} />
          )}
          {!local && (
            <Button asChild variant="outline" className="shadow-none">
              <Link href={`/showcase?report=${encodeURIComponent(item.id)}`}>
                <LayoutTemplate aria-hidden />
                {history("useInShowcase")}
              </Link>
            </Button>
          )}
          <DeleteReportButton
            label={history(local ? "deleteBrowser" : "deleteCloud")}
            description={history(
              local ? "deleteBrowserPrompt" : "deleteCloudPrompt",
            )}
            remove={remove}
          />
        </div>
      </section>
      {storageFailed && (
        <p className="text-destructive text-sm" role="alert">
          {history("styleStorageFailed")}
        </p>
      )}
      <AnalyzeResult
        result={{
          fileName: item.title,
          report: item.report,
          imageURL: item.url,
          categories: item.category_labels ?? {},
          saveToken,
          cloudID: local ? undefined : item.id,
        }}
        configurable={item.image_configurable === true}
        settings={settings}
        onSettingsChange={changeSettings}
      />
    </div>
  );
}

function CloudStyleAction({
  item,
  settings,
}: {
  item: HistoryReport;
  settings: ImageSettings;
}) {
  const history = useTranslations("history");
  const request = useRequestJSON();
  const [saved, setSaved] = useState(item.settings ?? defaultImageSettings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const changed = !sameImageSettings(saved, settings);

  async function saveStyle() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await request(
        `/api/history/${encodeURIComponent(item.id)}`,
        jsonRequest({ settings }, "PATCH"),
      );
      setSaved(settings);
      setMessage(history("styleSaved"));
    } catch (error) {
      setError(requestMessage(error, history("styleSaveFailed")));
    } finally {
      setBusy(false);
    }
  }

  if (!changed && !message) return null;
  return (
    <div className="max-w-xs space-y-1.5">
      {changed && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void saveStyle()}
          className="shadow-none"
        >
          {history(busy ? "saving" : "saveStyle")}
        </Button>
      )}
      {error && changed && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
      {message && !changed && (
        <p className="text-muted-foreground text-xs" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
