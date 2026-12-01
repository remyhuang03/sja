import {
  ArrowUpRight,
  ChevronDown,
  FileChartColumn,
  GitCommitVertical,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import markdownStyles from "@/app/components/layout/Markdown.module.css";
import { Button } from "@/components/ui/button";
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
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5 border-b pb-6 sm:mb-10 sm:pb-8">
        <div className="min-w-0 flex-1 basis-64 space-y-3">
          <h1
            id="published-project-title"
            dir="auto"
            className="font-[family-name:var(--font-sja-display)] text-4xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-5xl"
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
      <ProjectMarkdown body={project.description} />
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
    <section
      className="mt-12 border-t pt-6 sm:mt-16 sm:pt-8"
      aria-labelledby="showcase-versions"
    >
      <h2
        id="showcase-versions"
        className="text-xl font-semibold tracking-tight sm:text-2xl"
      >
        {copy("versions")}
      </h2>
      <ol className="divide-border mt-4 divide-y border-y">
        {versions.map((version, index) => (
          <li key={version.id}>
            <details className="group/version">
              <summary className="hover:bg-muted/40 focus-visible:outline-ring flex min-h-14 cursor-pointer list-none items-center gap-3 px-2 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 [&::-webkit-details-marker]:hidden">
                <GitCommitVertical
                  aria-hidden
                  className="text-primary size-4 shrink-0"
                />
                <span className="min-w-0 grow">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <span
                      className="text-sm font-semibold [overflow-wrap:anywhere]"
                      dir="auto"
                    >
                      {version.version}
                    </span>
                    {index === 0 && (
                      <span className="text-primary text-xs">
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
              <div className="space-y-4 px-3 pb-4 pl-9">
                {version.notes && <ProjectMarkdown body={version.notes} />}
                {version.report && version.image_url && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Button asChild variant="outline" size="sm">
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
    </section>
  );
}
