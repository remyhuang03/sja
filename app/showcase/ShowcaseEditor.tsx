"use client";

import { ArrowLeft, ArrowUpRight, Eye, Save } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import markdownStyles from "@/app/components/layout/Markdown.module.css";
import DeleteReportButton from "@/app/history/DeleteReportButton";
import HistoryMessage from "@/app/history/HistoryMessage";
import { AudiencePanel } from "@/app/share/ReportSharing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useRequestJSON } from "@/lib/api";
import {
  jsonRequest,
  requestMessage,
  useHistoryResource,
} from "@/lib/history-api";
import {
  type Showcase,
  publicShowcasePath,
  showcaseEditorPath,
} from "@/lib/showcase";
import { renderShowcaseMarkdown } from "@/lib/showcase-markdown";
import ShowcaseAccess from "./ShowcaseAccess";
import ShowcaseIntroCard from "./ShowcaseIntroCard";
import ShowcaseVersions from "./ShowcaseVersions";

export default function ShowcaseEditor({
  id,
  reportId,
}: {
  id: string;
  reportId?: string;
}) {
  const showcase = useTranslations("showcase");
  const url = `/api/showcases/${encodeURIComponent(id)}`;
  const { result, reload } = useHistoryResource<Showcase>(url);

  return (
    <div className="site-container pt-8 pb-16 md:pt-12">
      <header className="mb-6 space-y-3 border-b pb-5">
        <Link
          href="/showcase"
          className="text-muted-foreground hover:text-primary inline-flex min-h-8 items-center gap-2 text-sm underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> {showcase("title")}
        </Link>
        <h1 className="font-[family-name:var(--font-sja-display)] text-4xl font-semibold tracking-tight sm:text-5xl">
          {showcase("editPage")}
        </h1>
      </header>
      {result.state === "loading" && (
        <HistoryMessage loading title={showcase("loading")} />
      )}
      {result.state === "error" && (
        <ShowcaseAccess
          error={result.error}
          reload={reload}
          returnTo={showcaseEditorPath(id, reportId)}
        />
      )}
      {result.state === "ready" && (
        <Editor key={id} original={result.data} url={url} reportId={reportId} />
      )}
    </div>
  );
}

function Editor({
  original,
  url,
  reportId,
}: {
  original: Showcase;
  url: string;
  reportId?: string;
}) {
  const showcase = useTranslations("showcase");
  const request = useRequestJSON();
  const router = useRouter();
  const [page, setPage] = useState(original);
  const [title, setTitle] = useState(original.title);
  const [description, setDescription] = useState(original.description);
  const [projectURL, setProjectURL] = useState(original.project_url);
  const [tab, setTab] = useState("write");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const dirty =
    title !== page.title ||
    description !== page.description ||
    projectURL !== page.project_url;

  async function persist(published?: boolean) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const fields =
        published === false
          ? { published }
          : {
              title: title.trim(),
              description: description.trim(),
              project_url: projectURL.trim(),
              published,
            };
      const saved = await request<Showcase>(url, jsonRequest(fields, "PATCH"));
      setPage((previous) => ({ ...saved, versions: previous.versions }));
      if (published !== false) {
        setTitle(saved.title);
        setDescription(saved.description);
        setProjectURL(saved.project_url);
      }
      setMessage(
        showcase(
          published === true
            ? "published"
            : published === false
              ? "unpublished"
              : "saved",
        ),
      );
    } catch (error) {
      setError(requestMessage(error, showcase("saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const publishing = submitter?.getAttribute("value") === "publish";
    if (title.trim() && (!publishing || description.trim()))
      void persist(publishing ? true : undefined);
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <form onSubmit={save} className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-[family-name:var(--font-sja-display)] text-2xl font-semibold">
            {showcase("pageContent")}
          </h2>
          <p className="text-muted-foreground text-sm">
            {showcase(page.published ? "published" : "draft")}
          </p>
        </div>
        <fieldset className="min-w-0 space-y-4" disabled={busy}>
          <div className="space-y-2">
            <Label htmlFor="showcase-project-title">
              {showcase("projectTitle")}
            </Label>
            <Input
              id="showcase-project-title"
              required
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="showcase-project-url">
              {showcase("communityLink")}
            </Label>
            <Input
              id="showcase-project-url"
              type="url"
              placeholder="https://"
              maxLength={2000}
              value={projectURL}
              onChange={(event) => setProjectURL(event.currentTarget.value)}
              aria-describedby="showcase-url-hint"
            />
            <p id="showcase-url-hint" className="text-muted-foreground text-xs">
              {showcase("communityLinkHint")}
            </p>
          </div>
          <div className="space-y-2">
            {tab === "write" ? (
              <Label htmlFor="showcase-description">{showcase("body")}</Label>
            ) : (
              <p className="text-sm font-medium">{showcase("body")}</p>
            )}
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList
                aria-label={showcase("body")}
                className="h-auto rounded-sm border bg-transparent p-0.5"
              >
                <TabsTrigger value="write" className="min-h-9">
                  {showcase("write")}
                </TabsTrigger>
                <TabsTrigger value="preview" className="min-h-9">
                  {showcase("preview")}
                </TabsTrigger>
              </TabsList>
              <TabsContent value="write">
                <Textarea
                  id="showcase-description"
                  value={description}
                  maxLength={12000}
                  onChange={(event) =>
                    setDescription(event.currentTarget.value)
                  }
                  rows={12}
                  className="bg-card min-h-56 resize-y font-mono leading-6 shadow-none"
                  aria-describedby="showcase-markdown-hint"
                />
              </TabsContent>
              <TabsContent
                value="preview"
                className="bg-card min-h-56 border px-4 py-2 sm:px-6"
              >
                {description.trim() ? (
                  <div
                    className={markdownStyles.md}
                    dangerouslySetInnerHTML={{
                      __html: renderShowcaseMarkdown(description),
                    }}
                  />
                ) : (
                  <p className="text-muted-foreground py-4 text-sm">
                    {showcase("previewEmpty")}
                  </p>
                )}
              </TabsContent>
            </Tabs>
            <p
              className="text-muted-foreground text-xs"
              id="showcase-markdown-hint"
            >
              {showcase("markdownHint")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              value="save"
              disabled={!title.trim() || !dirty}
              variant={page.published ? "default" : "outline"}
              className="min-h-11 shadow-none"
            >
              <Save aria-hidden /> {showcase(busy ? "saving" : "saveChanges")}
            </Button>
            {page.published ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => void persist(false)}
                className="min-h-11 shadow-none"
              >
                {showcase("unpublish")}
              </Button>
            ) : (
              <Button
                type="submit"
                value="publish"
                disabled={!title.trim() || !description.trim()}
                className="min-h-11 shadow-none"
              >
                <Eye aria-hidden /> {showcase("publish")}
              </Button>
            )}
            {page.published && (
              <Button asChild variant="ghost" className="min-h-11">
                <Link href={publicShowcasePath(page.id)}>
                  {showcase("openPublic")} <ArrowUpRight aria-hidden />
                </Link>
              </Button>
            )}
          </div>
          {!page.published && !description.trim() && (
            <p className="text-muted-foreground text-xs">
              {showcase("publishHint")}
            </p>
          )}
        </fieldset>
        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="text-primary text-sm" role="status">
            {message}
          </p>
        )}
      </form>
      <aside className="min-w-0 space-y-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ShowcaseIntroCard
          page={page}
          title={title}
          description={description}
          dirty={dirty}
        />
        {page.published && <AudiencePanel showcaseID={page.id} />}
      </aside>
      <ShowcaseVersions
        page={page}
        reportId={reportId}
        onVersion={(entry) =>
          setPage((current) => ({
            ...current,
            versions: [
              entry,
              ...current.versions.filter((prior) => prior.id !== entry.id),
            ],
          }))
        }
      />
      <div className="border-t pt-4 lg:col-span-2">
        <DeleteReportButton
          label={showcase("deletePage")}
          description={showcase("deletePrompt")}
          remove={async () => {
            await request<void>(url, { method: "DELETE" });
            router.replace("/showcase");
          }}
        />
      </div>
    </div>
  );
}
