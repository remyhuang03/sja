import { useTranslations } from "next-intl";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import ResourceDirectory from "./ResourceDirectory";

export default function Page() {
  const t = useTranslations("ui");
  return (
    <div className="site-container py-12 sm:py-16">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="font-serif text-4xl font-medium tracking-tight sm:text-5xl">
            {t("sjaResources")}
          </h1>
          <p className="text-muted-foreground mt-3">
            {t("discoverScratchWebsitesAndResources")}
          </p>
        </div>
        <Button asChild>
          <Link href="/nav/submit">
            <Plus aria-hidden="true" />
            {t("suggestAWebsite")}
          </Link>
        </Button>
      </div>
      <ResourceDirectory />
    </div>
  );
}
