"use client";

import { ChartNoAxesColumn, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import LanguageSwitcher from "../LanguageSwitcher";
import ThemeSwitcher from "../ThemeSwitcher";

export default function Header() {
  const t = useTranslations("ui");
  const workbench = useTranslations("workbench");
  const history = useTranslations("history");
  const pathname = usePathname();
  const links = [
    ["/analyze", t("analyze")],
    ["/compare", t("compare")],
    ["/history", workbench("historyLink")],
    ["/faq", t("faq")],
  ];

  return (
    <header className="bg-background sticky top-0 z-40 border-b">
      <div className="site-container grid min-h-16 grid-cols-[auto_1fr] items-center md:grid-cols-[1fr_auto_1fr] md:gap-6">
        <Link
          href="/"
          aria-label={t("sjaAnalyzer")}
          aria-current={pathname === "/" ? "page" : undefined}
          className="inline-flex min-h-14 w-fit items-center gap-2"
        >
          <span
            className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-sm"
            aria-hidden="true"
          >
            <ChartNoAxesColumn className="size-4" strokeWidth={2} />
          </span>
          <span className="font-[family-name:var(--font-sja-display)] text-[1.65rem] leading-none font-bold tracking-tight">
            SJA
          </span>
        </Link>
        <nav
          aria-label={workbench("primaryNavigation")}
          className="col-span-2 row-start-2 flex justify-between gap-1 border-t md:col-span-1 md:col-start-2 md:row-start-1 md:h-full md:justify-center md:gap-6 md:border-t-0"
        >
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={
                pathname === href || pathname.startsWith(href + "/")
                  ? "page"
                  : undefined
              }
              className="text-muted-foreground hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary inline-flex min-h-11 min-w-11 items-center justify-center border-b-2 border-transparent px-1.5 text-sm font-medium whitespace-nowrap md:px-0"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-0.5 md:col-start-3 md:gap-1">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="hover:text-primary size-11"
          >
            <Link
              href="/account"
              aria-label={history("accountTitle")}
              title={history("accountTitle")}
              aria-current={pathname === "/account" ? "page" : undefined}
            >
              <UserRound aria-hidden="true" />
            </Link>
          </Button>
          <ThemeSwitcher />
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}
