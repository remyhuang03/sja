import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { cache } from "react";
import HistoryMessage from "@/app/history/HistoryMessage";
import { Button } from "@/components/ui/button";
import {
  publicShowcaseAPI,
  publicShowcasePath,
  showcaseIntroCardPath,
  type Showcase,
} from "@/lib/showcase";
import { showcaseExcerpt } from "@/lib/showcase-markdown";
import PublishedProject from "./PublishedProject";

type Props = { params: Promise<{ id: string }> };

const publishedProject = cache(
  async (id: string): Promise<Showcase | null | undefined> => {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      return null;
    const backend = process.env.API_INTERNAL_URL || "http://127.0.0.1:8080";
    try {
      const response = await fetch(new URL(publicShowcaseAPI(id), backend), {
        cache: "no-store",
        signal: AbortSignal.timeout(7000),
      });
      if (response.status === 404) return null;
      if (!response.ok) return;
      const project = (await response.json()) as Showcase;
      return project.published ? project : null;
    } catch {
      return;
    }
  },
);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const project = await publishedProject(id);
  if (project === null) notFound();
  if (!project) {
    const copy = await getTranslations("showcasePublic");
    return { title: copy("projectLibrary") };
  }

  const title = project.title;
  const description = Array.from(showcaseExcerpt(project.description))
    .slice(0, 160)
    .join("");
  const page = publicShowcasePath(id);
  const card = showcaseIntroCardPath(id);
  return {
    title,
    description,
    alternates: { canonical: page },
    openGraph: {
      type: "website",
      siteName: "SJA",
      title,
      description,
      url: page,
      images: [{ url: card, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: card, alt: title }],
    },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const project = await publishedProject(id);
  if (project === null) notFound();
  const copy = await getTranslations("showcasePublic");
  return (
    <div className="site-container py-9 sm:py-14">
      <Link
        href="/showcase"
        className="text-muted-foreground hover:text-primary mb-6 inline-flex min-h-10 items-center gap-2 text-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {copy("projectLibrary")}
      </Link>
      {project ? (
        <PublishedProject project={project} />
      ) : (
        <HistoryMessage
          title={copy("loadFailed")}
          action={
            <Button asChild variant="outline">
              <a href={publicShowcasePath(id)}>{copy("retry")}</a>
            </Button>
          }
        />
      )}
    </div>
  );
}
