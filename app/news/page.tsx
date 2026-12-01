import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import news from "@/data/news/news-info.json";
import Markdown from "../components/layout/Markdown";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ a?: string }>;
}) {
  const article = (await searchParams).a;
  const ui = await getTranslations("ui");
  if (!article) {
    const content = await getTranslations("content");
    return (
      <div className="site-container py-12 sm:py-16">
        <h1 className="mb-8 font-serif text-4xl font-medium">
          {ui("latestNews")}
        </h1>
        <ul className="max-w-3xl divide-y border-y">
          {news.map((item) => (
            <li key={item.article}>
              <Link
                href={{ pathname: "/news", query: { a: item.article } }}
                className="group flex items-baseline justify-between gap-4 py-5"
              >
                <div>
                  <h2 className="group-hover:text-primary font-medium">
                    {content(item.titleKey)}
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {content(item.descriptionKey)}
                  </p>
                </div>
                <ArrowUpRight className="size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const articles = await getTranslations("articles");
  if (!/^[a-zA-Z0-9-]+$/.test(article) || !articles.has(article)) notFound();
  return (
    <article className="mx-auto max-w-3xl px-5 py-12">
      <Link
        href="/news"
        className="text-primary mb-6 inline-flex items-center gap-2 text-sm hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        {ui("latestNews")}
      </Link>
      <Markdown mdText={articles.raw(article)} />
    </article>
  );
}
