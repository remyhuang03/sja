import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  GitCompareArrows,
  History,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import newsList from "@/data/news/news-info.json";
import ProjectDisplay from "./components/layout/ProjectDisplay";
import styles from "./home.module.css";

function SampleReport() {
  const t = useTranslations("ui");
  const workbench = useTranslations("workbench");
  const format = useFormatter();
  const title = workbench("sampleTitle");
  const categories = [
    { label: workbench("motion"), count: 3 },
    { label: workbench("control"), count: 3 },
    { label: workbench("events"), count: 2 },
    { label: workbench("looks"), count: 1 },
  ];

  return (
    <Link
      href="/analyze?example=window-seat"
      className="group block min-w-0 rounded-xl"
      aria-label={workbench("openSample", { title })}
    >
      <Card className="group-hover:border-primary/50 overflow-hidden shadow-sm transition-colors">
        <figure>
          <div className={styles.sampleCover}>
            <Image
              src="/samples/window-seat.png"
              width={480}
              height={360}
              alt={workbench("sampleCoverAlt")}
              loading="eager"
              unoptimized
            />
          </div>
          <figcaption className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <div>
              <Badge variant="secondary">{workbench("sampleReport")}</Badge>
              <p className="mt-1 text-lg leading-6 font-semibold">{title}</p>
            </div>
            <span className="text-primary flex shrink-0 items-center gap-1.5 text-xs font-medium">
              {workbench("sampleAction")}
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </span>
          </figcaption>
        </figure>
        <Separator />
        <CardContent className="px-4 py-3 sm:px-5">
          <p className="sr-only">{t("analysisBlockCategories")}</p>
          <dl className={styles.chart}>
            {categories.map(({ label, count }) => (
              <div key={label} className={styles.chartRow}>
                <dt>{label}</dt>
                <dd className={styles.chartValue}>
                  <span className={styles.chartTrack} aria-hidden="true">
                    <span
                      style={{
                        width: (count / categories[0].count) * 100 + "%",
                      }}
                    />
                  </span>
                  <span>{format.number(count)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </Link>
  );
}

function ToolIndex() {
  const t = useTranslations("ui");
  const workbench = useTranslations("workbench");
  const history = useTranslations("history");
  const showcase = useTranslations("showcase");
  const entries = [
    {
      href: "/compare",
      title: workbench("comparisonTitle"),
      description: workbench("comparisonDescription"),
      icon: GitCompareArrows,
    },
    {
      href: "/history",
      title: history("title"),
      description: workbench("historyDescription"),
      icon: History,
    },
    {
      href: "/showcase",
      title: showcase("title"),
      description: showcase("description"),
      icon: BookOpen,
    },
  ];

  return (
    <nav aria-label={t("tools")}>
      <ul className="grid gap-3 md:grid-cols-3">
        {entries.map(({ href, title, description, icon: Icon }) => (
          <li key={href}>
            <Link href={href} className="group block h-full rounded-xl">
              <Card className="group-hover:border-primary/50 flex h-full items-start gap-3 p-4 shadow-none transition-colors lg:p-5">
                <span className="bg-secondary text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                  <Icon aria-hidden="true" className="size-[1.125rem]" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="group-hover:text-primary text-sm leading-6 font-semibold">
                    {title}
                  </h2>
                  <CardDescription className="mt-1 leading-relaxed">
                    {description}
                  </CardDescription>
                </div>
                <ArrowUpRight
                  aria-hidden="true"
                  className="text-primary mt-1 size-4 shrink-0"
                />
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function LatestNews() {
  const t = useTranslations("ui");
  const content = useTranslations("content");

  return (
    <section
      className="grid gap-5 border-t pt-8 md:grid-cols-[1fr_2.1fr] md:gap-10"
      aria-labelledby="news-heading"
    >
      <div>
        <h2
          id="news-heading"
          className="font-[family-name:var(--font-sja-display)] text-2xl font-bold tracking-tight"
        >
          {t("latestNews")}
        </h2>
        <Link
          href="/update-log"
          className="text-primary mt-3 inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline"
        >
          {t("changelog")}{" "}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      <ul className="divide-border divide-y">
        {newsList.map((news) => (
          <li key={news.article}>
            <Link
              href={"/news?a=" + news.article}
              className="group flex items-center gap-5 py-3"
            >
              <div className="min-w-0 flex-1">
                <h3 className="group-hover:text-primary text-base leading-6 font-semibold">
                  {content(news.titleKey)}
                </h3>
                <p className="text-muted-foreground mt-1 text-sm leading-6">
                  {content(news.descriptionKey)}
                </p>
              </div>
              <ArrowUpRight
                className="text-primary size-4 shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  const t = useTranslations("ui");
  const workbench = useTranslations("workbench");

  return (
    <div className="site-container pb-12 md:pb-16">
      <section className={styles.hero} aria-labelledby="home-title">
        <div>
          <h1 id="home-title" className={styles.title}>
            {workbench("headline")}
          </h1>
          <p className="text-muted-foreground mt-5 max-w-md text-base leading-8 text-pretty sm:text-lg">
            {workbench("description")}
          </p>
          <Button asChild size="lg" className="mt-6 h-11 px-5">
            <Link href="/analyze">
              {t("analyzeProject")} <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <p className="text-muted-foreground mt-5 max-w-md text-sm leading-6 text-pretty">
            {t("homeSupportedEditors")}
          </p>
        </div>
        <SampleReport />
      </section>

      <ToolIndex />

      <div className="mt-10 md:mt-14">
        <ProjectDisplay />
        <LatestNews />
      </div>
    </div>
  );
}
