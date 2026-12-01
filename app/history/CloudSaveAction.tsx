"use client";

import { ArrowUpRight, CloudUpload, LogIn } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ImageSettings } from "@/app/analyze/report";
import { useRequestJSON } from "@/lib/api";
import {
  hasStatus,
  jsonRequest,
  requestMessage,
  useAccount,
} from "@/lib/history-api";
import { reportPath, signInPath } from "@/lib/history-routes";
import { type HistoryReport, sameImageSettings } from "@/lib/report-history";

export default function CloudSaveAction({
  saveToken,
  title,
  returnTo,
  settings,
}: {
  saveToken?: string;
  title: string;
  returnTo?: string;
  settings?: ImageSettings;
}) {
  if (!saveToken) return null;
  return (
    <SaveRequest
      key={saveToken}
      saveToken={saveToken}
      title={title}
      returnTo={returnTo}
      settings={settings}
    />
  );
}

function SaveRequest({
  saveToken,
  title,
  returnTo,
  settings,
}: {
  saveToken: string;
  title: string;
  returnTo?: string;
  settings?: ImageSettings;
}) {
  const history = useTranslations("history");
  const request = useRequestJSON();
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{
    id: string;
    email: string;
    settings?: ImageSettings;
  }>();

  async function save(email: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const cleanTitle = Array.from(title.replace(/[\r\n\0]/g, " ").trim())
        .slice(0, 160)
        .join("");
      const item = await request<HistoryReport>(
        "/api/history",
        jsonRequest({
          save_token: saveToken,
          title: cleanTitle || history("defaultReportTitle"),
          settings,
        }),
      );
      setSaved({ id: item.id, email, settings });
    } catch (error) {
      if (hasStatus(error, 401)) account.reload();
      else setError(requestMessage(error, history("saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  const { result } = account;
  if (result.state === "loading")
    return (
      <span className="text-muted-foreground text-xs" role="status">
        {history("checkingAccount")}
      </span>
    );
  if (result.state === "error")
    return (
      <Button variant="ghost" size="sm" onClick={account.reload}>
        {history("retryAccount")}
      </Button>
    );
  if (result.data.available === false && !result.data.email) return null;

  const email = result.data.email;
  const savedCurrent =
    email &&
    saved?.email === email &&
    sameImageSettings(saved.settings, settings)
      ? saved
      : null;
  return (
    <div className="min-w-0 space-y-1.5">
      {savedCurrent ? (
        <Button asChild variant="outline" size="sm" className="shadow-none">
          <Link href={reportPath("cloud", savedCurrent.id)}>
            <ArrowUpRight aria-hidden />
            {history("openSaved")}
          </Link>
        </Button>
      ) : email ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => void save(email)}
          disabled={busy}
          className="shadow-none"
        >
          <CloudUpload aria-hidden />
          {busy ? history("saving") : history("saveToAccount")}
        </Button>
      ) : (
        <Button asChild variant="outline" size="sm" className="shadow-none">
          <Link href={signInPath(returnTo)}>
            <LogIn aria-hidden />
            {history("signInToSave")}
          </Link>
        </Button>
      )}
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : (
        <p className="text-muted-foreground max-w-xs text-xs" role="status">
          {savedCurrent ? history("savedToAccount") : history("saveCopyHint")}
        </p>
      )}
    </div>
  );
}
