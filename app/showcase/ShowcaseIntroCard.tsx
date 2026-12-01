"use client";

import { Copy, Download, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  type Showcase,
  publicShowcasePath,
  showcaseIntroCardPath,
  showcaseMarkdownLink,
} from "@/lib/showcase";
import { showcaseExcerpt } from "@/lib/showcase-markdown";

export default function ShowcaseIntroCard({
  page,
  title,
  description,
  dirty,
}: {
  page: Showcase;
  title: string;
  description: string;
  dirty: boolean;
}) {
  const showcase = useTranslations("showcase");
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!manual) return;
    input.current?.focus();
    input.current?.select();
  }, [manual]);
  const cardPath = showcaseIntroCardPath(page.id);
  const pagePath = publicShowcasePath(page.id);
  const latest = page.versions[0];
  const previewPath = `${cardPath}?preview=1&revision=${encodeURIComponent(page.updated_at + (latest?.id ?? ""))}`;
  const [failedPreview, setFailedPreview] = useState("");

  async function copy(kind: "markdown" | "link") {
    const origin = location.origin;
    const pageURL = origin + pagePath;
    const value =
      kind === "markdown"
        ? showcaseMarkdownLink(page.title, origin + cardPath, pageURL)
        : pageURL;
    setManual("");
    setStatus("");
    try {
      await navigator.clipboard.writeText(value);
      setStatus(
        showcase(kind === "markdown" ? "markdownCopied" : "linkCopied"),
      );
    } catch {
      setManual(value);
      setStatus(showcase("manualCopy"));
    }
  }

  return (
    <section
      className="min-w-0 space-y-3 border-t pt-5 lg:border-t-0 lg:pt-0"
      aria-labelledby="showcase-card-heading"
    >
      <h2
        id="showcase-card-heading"
        className="font-[family-name:var(--font-sja-display)] text-2xl font-semibold"
      >
        {showcase("introCard")}
      </h2>
      <p className="text-muted-foreground text-sm leading-6">
        {showcase("introCardHint")}
      </p>
      <figure className="@container">
        <figcaption className="sr-only">
          {showcase("liveCardPreview")}
        </figcaption>
        {page.published && !dirty && failedPreview !== previewPath ? (
          <Image
            src={previewPath}
            width={720}
            height={224}
            alt={page.title}
            unoptimized
            className="h-auto w-full"
            onError={() => setFailedPreview(previewPath)}
          />
        ) : (
          <DraftCard page={page} title={title} description={description} />
        )}
      </figure>
      <p className="text-muted-foreground text-xs leading-5">
        {showcase(
          !page.published
            ? "cardPublishHint"
            : dirty
              ? "cardUnsavedHint"
              : "liveCardPreview",
        )}
      </p>
      {page.published && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void copy("markdown")}
            className="min-h-10 shadow-none"
          >
            <Copy aria-hidden /> {showcase("copyCardMarkdown")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => void copy("link")}
            className="min-h-10 shadow-none"
          >
            <Link2 aria-hidden /> {showcase("copyPageLink")}
          </Button>
          <Button asChild variant="ghost" className="min-h-10">
            <a href={previewPath} download="sja-intro-card.svg">
              <Download aria-hidden /> {showcase("downloadCard")}
            </a>
          </Button>
        </div>
      )}
      {status && (
        <p className="text-primary text-xs" role="status">
          {status}
        </p>
      )}
      {manual && (
        <Textarea
          ref={input}
          readOnly
          aria-label={showcase("manualCopy")}
          value={manual}
          rows={3}
        />
      )}
    </section>
  );
}

function DraftCard({
  page,
  title,
  description,
}: {
  page: Showcase;
  title: string;
  description: string;
}) {
  const showcase = useTranslations("showcase");
  const latest = page.versions[0];
  const reportCount = page.versions.filter((version) =>
    Boolean(version.image_url),
  ).length;
  return (
    <div className="relative aspect-[45/14] min-w-0 overflow-hidden rounded-[2.8cqw] border border-[#d9d1c1] bg-[#fffcf4] text-[#171e1a]">
      <span
        aria-hidden="true"
        className="absolute start-[4.16%] top-[10.7%] h-[1.8%] w-[5%] rounded-full bg-[#184f41]"
      />
      <p className="absolute inset-x-[4.16%] top-[16%] truncate text-[3.89cqw] leading-tight font-bold">
        {title.trim() || showcase("projectTitle")}
      </p>
      <p className="absolute inset-x-[4.16%] top-[39%] line-clamp-2 text-[2.36cqw] leading-[1.59] text-[#555b51]">
        {showcaseExcerpt(description)}
      </p>
      {latest && (
        <div className="absolute inset-x-[4.16%] top-[71%] flex min-w-0 items-center justify-between gap-2 border-t border-[#d9d1c1] pt-[2%] text-[2.08cqw] font-semibold text-[#184f41]">
          <span className="min-w-0 truncate">
            {showcase("cardLatestVersion", { version: latest.version })}
          </span>
          {reportCount > 0 && (
            <span className="shrink-0 font-normal text-[#555b51]">
              {showcase("cardReportCount", { count: reportCount })}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
