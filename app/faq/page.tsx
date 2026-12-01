import { ArrowRight, ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";

const topics = [
  {
    id: "files",
    questions: ["formats", "counts", "cover"],
    href: "/analyze",
    action: "analyze",
  },
  {
    id: "reports",
    questions: ["share", "history", "retention"],
    href: "/history",
    action: "savedReports",
  },
  {
    id: "guides",
    questions: ["introCard", "updates"],
    href: "/showcase",
    action: "manageGuides",
  },
  {
    id: "comparison",
    questions: ["score", "difference"],
    href: "/compare",
    action: "compare",
  },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const ui = await getTranslations("ui");
  return { title: ui("faq") + " · SJA" };
}

export default async function FAQPage() {
  const copy = await getTranslations("help");
  const ui = await getTranslations("ui");
  return (
    <div className="site-container py-12 sm:py-16">
      <header className="border-b pb-8">
        <h1 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">
          {ui("faq")}
        </h1>
        <p className="text-muted-foreground mt-3 max-w-prose">
          {copy("intro")}
        </p>
      </header>
      <div className="grid gap-10 pt-7 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-16">
        <nav aria-label={ui("faq")} className="h-fit md:sticky md:top-24">
          <ul className="flex flex-wrap gap-x-5 gap-y-2 md:flex-col">
            {topics.map(({ id }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  className="text-primary inline-block py-1 text-sm underline-offset-4 hover:underline"
                >
                  {copy(id)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="max-w-3xl space-y-12">
          {topics.map(({ id, questions, href, action }) => (
            <section
              key={id}
              id={id}
              className="scroll-mt-24"
              aria-labelledby={`heading-${id}`}
            >
              <h2
                id={`heading-${id}`}
                className="mb-3 font-serif text-2xl font-medium"
              >
                {copy(id)}
              </h2>
              <div className="divide-y border-y">
                {questions.map((key, index) => (
                  <details
                    key={key}
                    open={index === 0 || undefined}
                    className="group"
                  >
                    <summary className="hover:text-primary flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-medium [&::-webkit-details-marker]:hidden">
                      {copy(key + "Q")}
                      <ChevronDown
                        aria-hidden
                        className="size-4 shrink-0 group-open:rotate-180"
                      />
                    </summary>
                    <p className="text-muted-foreground max-w-prose pb-5 text-sm leading-7">
                      {copy(key + "A")}
                    </p>
                  </details>
                ))}
              </div>
              <Link
                className="text-primary mt-3 inline-flex items-center gap-2 py-2 text-sm font-medium hover:underline"
                href={href}
              >
                {action === "savedReports" || action === "manageGuides"
                  ? copy(action)
                  : ui(action)}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
