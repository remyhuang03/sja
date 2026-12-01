import {
  ArrowUpRight,
  ChevronDown,
  FileChartColumn,
  GitCommitVertical,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import markdownStyles from "@/app/components/layout/Markdown.module.css";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  publicShowcaseAPI,
  type Showcase,
  type ShowcaseVersion,
} from "@/lib/showcase";
import { renderShowcaseMarkdown } from "@/lib/showcase-markdown";
import PublicVisit from "./PublicVisit";

export default function PublishedProject({ project }: { project: Showcase }) {
  const copy = useTranslations("showcasePublic");
  const format = useFormatter();
  const url = sharedProjectURL(project.project_url);
  const versions = project.versions ?? [];

  return (
    <article aria-labelledby="published-project-title" className="max-w-4xl">
      <PublicVisit endpoint={`${publicShowcaseAPI(project.id)}/visit`} />
      <Card className="overflow-hidden shadow-none">
        <header className="bg-accent/65 flex flex-wrap items-end justify-between gap-5 border-b p-5 sm:px-8 sm:py-7">
          <div className="min-w-0 flex-1 basis-64 space-y-3">
            <h1
              id="published-project-title"
              dir="auto"
              className="text-3xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-4xl"
            >
              {project.title}
            </h1>
            <p className="text-muted-foreground text-sm">
              {copy("updated", {
                date: format.dateTime(new Date(project.updated_at), {
                  dateStyle: "medium",
                }),
              })}
            </p>
          </div>
          {url && (
            <div className="min-w-0 space-y-1.5">
              <Button asChild size="lg" className="min-h-11">
                <a href={url.href} target="_blank" rel="noreferrer noopener">
                  {copy("openProject")}
                  <ArrowUpRight aria-hidden />
                  <span className="sr-only">{copy("newTab")}</span>
                </a>
              </Button>
              <p
                className="text-muted-foreground min-w-0 text-xs [overflow-wrap:anywhere]"
                dir="ltr"
              >
                {url.hostname}
              </p>
            </div>
          )}
        </header>
        <CardContent className="px-5 py-3 sm:px-8 sm:py-5">
          <ProjectMarkdown body={project.description} />
        </CardContent>
      </Card>
      {versions.length > 0 && <PublishedVersions versions={versions} />}
    </article>
  );
}

function ProjectMarkdown({ body }: { body: string }) {
  return (
    <div
      className={`${markdownStyles.md} max-w-[68ch] [&_pre]:whitespace-pre-wrap`}
      dir="auto"
      dangerouslySetInnerHTML={{ __html: renderShowcaseMarkdown(body) }}
    />
  );
}

function sharedProjectURL(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
      ? url
      : null;
  } catch {
    return null;
  }
}

function PublishedVersions({ versions }: { versions: ShowcaseVersion[] }) {
  const copy = useTranslations("showcasePublic");
  const format = useFormatter();
  return (
    <Card
      role="region"
      className="mt-5 overflow-hidden shadow-none sm:mt-7"
      aria-labelledby="showcase-versions"
    >
      <CardHeader className="border-b p-4 sm:px-6">
        <h2
          id="showcase-versions"
          className="text-lg font-semibold tracking-tight sm:text-xl"
        >
          {copy("versions")}
        </h2>
      </CardHeader>
      <ol className="divide-border divide-y">
        {versions.map((version, index) => (
          <li key={version.id}>
            <details className="group/version" open={index === 0}>
              <summary className="hover:bg-muted/60 focus-visible:outline-ring flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-6 [&::-webkit-details-marker]:hidden">
                <span className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-md">
                  <GitCommitVertical aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 grow">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span
                      className="text-sm font-semibold [overflow-wrap:anywhere]"
                      dir="auto"
                    >
                      {version.version}
                    </span>
                    {index === 0 && (
                      <span className={badgeVariants({ variant: "secondary" })}>
                        {copy("latestVersion")}
                      </span>
                    )}
                  </span>
                  <time
                    dateTime={version.created_at}
                    className="text-muted-foreground text-xs"
                  >
                    {format.dateTime(new Date(version.created_at), {
                      dateStyle: "medium",
                    })}
                  </time>
                </span>
                <ChevronDown
                  aria-hidden
                  className="text-muted-foreground size-4 shrink-0 group-open/version:rotate-180"
                />
              </summary>
              <div className="space-y-4 px-4 pb-4 sm:px-6 sm:ps-[4.25rem]">
                {version.notes && <ProjectMarkdown body={version.notes} />}
                {version.report && version.image_url && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-auto min-h-10 max-w-full text-start [overflow-wrap:anywhere] whitespace-normal"
                    >
                      <a
                        href={version.image_url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <FileChartColumn aria-hidden />
                        {copy("versionReport", { version: version.version })}
                        <ArrowUpRight aria-hidden />
                        <span className="sr-only">{copy("newTab")}</span>
                      </a>
                    </Button>
                    <p className="text-muted-foreground text-xs">
                      {copy("blockCount", {
                        count: version.report.total_block_count,
                      })}
                    </p>
                  </div>
                )}
              </div>
            </details>
          </li>
        ))}
      </ol>
    </Card>
  );
}
