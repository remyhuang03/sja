import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";

export default function ModernFooter() {
  const t = useTranslations("ui");
  const workbench = useTranslations("workbench");
  const showcase = useTranslations("showcase");
  const links = [
    ["/showcase", showcase("title")],
    ["/nav", t("resources")],
    ["/update-log", t("changelog")],
    ["/legal/privacy", t("privacyPolicy")],
    ["/legal/contract", t("termsOfService")],
    ["/project-display-review", t("adminReview")],
  ];

  return (
    <footer className="border-t">
      <div className="site-container flex flex-col gap-4 py-6 sm:flex-row sm:items-baseline sm:justify-between">
        <p className="text-muted-foreground shrink-0 text-sm">
          © 2024–2026 SJA
        </p>
        <nav
          aria-label={workbench("footerNavigation")}
          className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-sm"
        >
          {links.map(([href, label]) => (
            <Link key={href} href={href} className="hover:text-primary py-1">
              {label}
            </Link>
          ))}
          <a
            href="https://github.com/remyhuang03/sja"
            className="hover:text-primary inline-flex items-center gap-1 py-1"
          >
            GitHub <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </a>
        </nav>
      </div>
    </footer>
  );
}
