"use client";

import { Check, ChevronDown, Copy, Link2, RefreshCw } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRequestJSON } from "@/lib/api";

type Audience = {
  readers: number;
  embeds: number;
  days: { date: string; readers: number; embeds: number }[];
};
type Access = { saveToken?: string; cloudID?: string; showcaseID?: string };

export function AudiencePanel({ saveToken, cloudID, showcaseID }: Access) {
  const copy = useTranslations("sharing");
  const request = useRequestJSON();
  const format = useFormatter();
  const [stats, setStats] = useState<Audience>();
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const active = useRef(false);

  async function load() {
    if (active.current) return;
    active.current = true;
    setStatus("busy");
    try {
      const data = await request<Audience>("/api/reports/audience", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          showcaseID
            ? { showcase_id: showcaseID }
            : cloudID
              ? { id: cloudID }
              : { save_token: saveToken },
        ),
      });
      setStats(data);
      setStatus("idle");
    } catch {
      setStatus("error");
    } finally {
      active.current = false;
    }
  }

  return (
    <details
      className="group bg-muted/35 rounded-lg border"
      onToggle={(event) => {
        if (event.currentTarget.open && !stats && status === "idle")
          void load();
      }}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
        {copy("audience")}
        <ChevronDown aria-hidden className="size-4 group-open:rotate-180" />
      </summary>
      <div className="space-y-4 px-3 pb-3">
        {stats && (
          <>
            <dl className="flex flex-wrap gap-x-10 gap-y-4">
              {(["readers", "embeds"] as const).map((key) => (
                <div key={key}>
                  <dt className="text-muted-foreground text-xs">
                    {copy(
                      showcaseID && key === "readers" ? "showcaseReaders" : key,
                    )}
                  </dt>
                  <dd className="text-primary mt-1 font-mono text-2xl tabular-nums">
                    {format.number(stats[key])}
                  </dd>
                </div>
              ))}
            </dl>
            <table className="w-full max-w-md text-right text-xs tabular-nums">
              <caption className="pb-2 text-left font-medium">
                {copy("week")}
              </caption>
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="text-left">
                    UTC
                  </th>
                  <th scope="col">{copy("readersShort")}</th>
                  <th scope="col">{copy("embedsShort")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {stats.days
                  .slice(-7)
                  .reverse()
                  .map((day) => (
                    <tr key={day.date}>
                      <th scope="row" className="py-1 text-left font-normal">
                        {day.date}
                      </th>
                      <td>{format.number(day.readers)}</td>
                      <td>{format.number(day.embeds)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
        <p className="text-muted-foreground max-w-prose text-xs leading-5">
          {copy("measurement")}
        </p>
        {status === "error" && (
          <Alert variant="destructive" role="status">
            <AlertDescription>{copy("unavailable")}</AlertDescription>
          </Alert>
        )}
        <Button
          size="sm"
          type="button"
          variant="outline"
          disabled={status === "busy"}
          onClick={() => void load()}
        >
          <RefreshCw aria-hidden />
          {copy(status === "busy" ? "loading" : "refresh")}
        </Button>
      </div>
    </details>
  );
}

export default function ReportSharing({
  previewURL,
  ready,
  saveToken,
  cloudID,
}: { previewURL: string; ready: boolean } & Access) {
  const copy = useTranslations("sharing");
  const ui = useTranslations("ui");
  const [fullImage, setFullImage] = useState(false);
  const [notice, setNotice] = useState<{
    value: string;
    manual: boolean;
    url: string;
  }>();
  const input = useRef<HTMLTextAreaElement>(null);
  const directImageID = useId();
  const fallbackID = useId();

  async function share(asMarkdown: boolean) {
    const image = new URL(previewURL, location.origin);
    const stamp = image.searchParams.get("stamp");
    if (!stamp) return;
    const page = new URL("/r/" + encodeURIComponent(stamp), location.origin);
    page.search = image.search;
    page.searchParams.delete("stamp");
    const embed = new URL(image);
    embed.pathname = "/api/report-embed";
    const text = asMarkdown
      ? `[![${ui("analysisReport")}](${embed.href})](${fullImage ? image.href : page.href})`
      : page.href;
    try {
      await navigator.clipboard.writeText(text);
      setNotice({
        value: copy(asMarkdown ? "copiedMarkdown" : "copiedLink"),
        manual: false,
        url: previewURL,
      });
    } catch {
      setNotice({ value: text, manual: true, url: previewURL });
      requestAnimationFrame(() => {
        input.current?.focus();
        input.current?.select();
      });
    }
  }
  return (
    <section className="space-y-3" aria-label={copy("share")}>
      <h4 className="font-semibold">{copy("share")}</h4>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          className="min-h-10 max-w-full whitespace-normal"
          disabled={!ready}
          onClick={() => void share(false)}
        >
          <Link2 aria-hidden />
          {copy("copyLink")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-10 max-w-full whitespace-normal"
          disabled={!ready}
          onClick={() => void share(true)}
        >
          <Copy aria-hidden />
          {ui("copyMarkdown")}
        </Button>
      </div>
      <div className="flex min-h-8 items-center gap-2">
        <Checkbox
          id={directImageID}
          checked={fullImage}
          onCheckedChange={(checked) => setFullImage(checked === true)}
        />
        <Label
          htmlFor={directImageID}
          className="text-muted-foreground cursor-pointer leading-5"
        >
          {copy("fullImage")}
        </Label>
      </div>
      {notice?.url === previewURL &&
        (notice.manual ? (
          <div className="space-y-1.5">
            <Label htmlFor={fallbackID}>{copy("manual")}</Label>
            <Textarea
              id={fallbackID}
              ref={input}
              readOnly
              value={notice.value}
              className="bg-background font-mono text-xs"
            />
          </div>
        ) : (
          <p
            role="status"
            className="text-primary flex items-center gap-2 text-sm"
          >
            <Check className="size-4" aria-hidden />
            {notice.value}
          </p>
        ))}
      {(cloudID || saveToken) && (
        <AudiencePanel
          key={cloudID ?? saveToken}
          saveToken={saveToken}
          cloudID={cloudID}
        />
      )}
    </section>
  );
}
