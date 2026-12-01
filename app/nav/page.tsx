import { useTranslations } from "next-intl";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import ResourceDirectory from "./ResourceDirectory";

export default function Page() {
  const t = useTranslations("ui");
  return (
    <div className="site-container py-9 sm:py-14">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("sjaResources")}
          </h1>
          <p className="text-muted-foreground mt-3">
            {t("discoverScratchWebsitesAndResources")}
          </p>
        </div>
        <Button asChild variant="outline" className="min-h-10">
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
