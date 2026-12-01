import {
  ArrowRight,
  ChevronDown,
  FileChartColumn,
  FileInput,
  GitCompareArrows,
  PanelsTopLeft,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";

const topics = [
  {
    id: "files",
    icon: FileInput,
    questions: ["formats", "counts", "cover"],
    href: "/analyze",
    action: "analyze",
  },
  {
    id: "reports",
    icon: FileChartColumn,
    questions: ["share", "history", "retention"],
    href: "/history",
    action: "savedReports",
  },
  {
    id: "guides",
    icon: PanelsTopLeft,
    questions: ["introCard", "updates"],
    href: "/showcase",
    action: "manageGuides",
  },
  {
    id: "comparison",
    icon: GitCompareArrows,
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
    <div className="site-container py-9 sm:py-14">
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          {ui("faq")}
        </h1>
        <p className="text-muted-foreground max-w-prose leading-relaxed">
          {copy("intro")}
        </p>
      </header>
      <div className="grid gap-6 pt-7 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
        <nav aria-label={ui("faq")} className="h-fit md:sticky md:top-24">
          <ul className="bg-muted/60 grid grid-cols-2 gap-1 rounded-xl border p-1.5 md:grid-cols-1">
            {topics.map(({ id, icon: Icon }) => (
              <li key={id} className="min-w-0">
                <Button
                  asChild
                  variant="ghost"
                  className="min-h-10 w-full justify-start px-2 text-start whitespace-normal sm:px-3"
                >
                  <a href={`#${id}`}>
                    <Icon aria-hidden className="text-primary" />
                    {copy(id)}
                  </a>
                </Button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="max-w-3xl min-w-0 space-y-5">
          {topics.map(({ id, icon: Icon, questions, href, action }) => (
            <section
              key={id}
              id={id}
              className="scroll-mt-24"
              aria-labelledby={`heading-${id}`}
            >
              <Card className="shadow-none">
                <CardHeader className="flex-row items-center gap-3 space-y-0 p-4 sm:px-6">
                  <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-md">
                    <Icon aria-hidden className="size-[18px]" />
                  </span>
                  <h2
                    id={`heading-${id}`}
                    className="text-xl font-semibold tracking-tight"
                  >
                    {copy(id)}
                  </h2>
                </CardHeader>
                <CardContent className="divide-y border-y px-4 pb-0 sm:px-6">
                  {questions.map((key, index) => (
                    <details
                      key={key}
                      open={index === 0 || undefined}
                      className="group"
                    >
                      <summary className="hover:text-primary group-open:text-primary flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-sm py-4 text-base font-medium [&::-webkit-details-marker]:hidden">
                        {copy(key + "Q")}
                        <ChevronDown
                          aria-hidden
                          className="size-4 shrink-0 group-open:rotate-180"
                        />
                      </summary>
                      <p className="text-muted-foreground max-w-prose pb-5 text-sm leading-7 wrap-anywhere">
                        {copy(key + "A")}
                      </p>
                    </details>
                  ))}
                </CardContent>
                <CardFooter className="p-2.5 sm:px-4">
                  <Button
                    asChild
                    variant="ghost"
                    className="text-primary min-h-10"
                  >
                    <Link href={href}>
                      {action === "savedReports" || action === "manageGuides"
                        ? copy(action)
                        : ui(action)}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
