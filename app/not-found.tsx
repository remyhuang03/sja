import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

export default function NotFound() {
  const ui = useTranslations("ui");
  const copy = useTranslations("help");
  return (
    <div className="site-container py-24">
      <p className="text-muted-foreground mb-3 font-mono text-sm">404</p>
      <h1 className="font-serif text-3xl font-medium sm:text-4xl">
        {ui("thisPageCouldNotBeFound")}
      </h1>
      <Link
        href="/"
        className="text-primary mt-8 inline-flex items-center gap-2 underline underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" /> {copy("homeLink")}
      </Link>
    </div>
  );
}
