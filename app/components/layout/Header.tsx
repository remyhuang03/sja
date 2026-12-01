"use client";

import { ChartNoAxesColumn, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu";
import { cn } from "@/lib/utils";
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
    ["/showcase", workbench("showcaseLink")],
    ["/faq", t("faq")],
  ];

  return (
    <header className="bg-background sticky top-0 z-40 border-b">
      <div className="site-container grid min-h-16 grid-cols-[auto_1fr] items-center lg:grid-cols-[1fr_auto_1fr] lg:gap-6">
        <Link
          href="/"
          aria-label={t("sjaAnalyzer")}
          aria-current={pathname === "/" ? "page" : undefined}
          className="inline-flex min-h-14 w-fit items-center gap-2"
        >
          <span
            className="bg-primary text-primary-foreground grid size-7 place-items-center rounded-md"
            aria-hidden="true"
          >
            <ChartNoAxesColumn className="size-4" strokeWidth={2} />
          </span>
          <span className="text-[1.35rem] leading-none font-bold tracking-tight">
            SJA
          </span>
        </Link>
        <NavigationMenu
          aria-label={workbench("primaryNavigation")}
          className="col-span-2 row-start-2 w-full max-w-none border-t py-1 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:border-0"
        >
          <NavigationMenuList className="grid w-full grid-cols-5 gap-0.5 space-x-0 lg:flex lg:gap-1">
            {links.map(([href, label]) => {
              const active =
                pathname === href || pathname.startsWith(href + "/");
              return (
                <NavigationMenuItem key={href} className="min-w-0">
                  <NavigationMenuLink asChild active={active}>
                    <Link
                      href={href}
                      className={cn(
                        "hover:bg-accent hover:text-accent-foreground flex min-h-10 items-center justify-center rounded-md px-1 text-center text-xs leading-tight font-medium transition-colors lg:px-3 lg:text-sm",
                        active
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {label}
                    </Link>
                  </NavigationMenuLink>
                </NavigationMenuItem>
              );
            })}
          </NavigationMenuList>
        </NavigationMenu>
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-0.5 lg:col-start-3 lg:gap-1">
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
