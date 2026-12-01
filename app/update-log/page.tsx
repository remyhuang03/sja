import { useTranslations } from "next-intl";
import ModernVersionItem from "./ModernVersionItem";
import logData from "@/data/update-log/log.json";

export default function Page() {
  const t = useTranslations("ui");
  const content = useTranslations("content");

  const log = logData as {
    version: string;
    date: string;
    update: (string | [string, string])[];
  }[];
  return (
    <div className="site-container py-12 sm:py-16">
      {/* Header */}
      <div className="mb-8">
        <h1 className="mb-3 font-serif text-4xl font-medium tracking-tight sm:text-5xl">
          {t("changelog")}
        </h1>
        <p className="text-muted-foreground">
          {t("recentFeaturesAndImprovementsInSjaPlus")}
        </p>
      </div>

      {/* Timeline */}
      <div className="max-w-5xl">
        <div className="space-y-6">
          {log.map((version) => (
            <ModernVersionItem
              key={version.version}
              version={version.version}
              date={version.date}
              update={version.update.map((item) =>
                Array.isArray(item)
                  ? [item[0], content(item[1])]
                  : content(item),
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
