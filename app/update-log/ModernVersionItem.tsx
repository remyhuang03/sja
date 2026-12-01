import { useTranslations } from "next-intl";

export default function ModernVersionItem({
  version,
  date,
  update,
}: {
  version: string;
  date: string;
  update: (string | [string, string])[];
}) {
  const ui = useTranslations("ui");
  return (
    <article className="grid gap-4 border-t py-7 sm:grid-cols-[11rem_1fr] sm:gap-8">
      <header>
        <h2 className="font-mono text-lg font-semibold">{version}</h2>
        <time
          className="text-muted-foreground mt-1 block text-sm tabular-nums"
          dateTime={date}
        >
          {date}
        </time>
      </header>
      <ul className="space-y-3">
        {update.map((item, index) => (
          <li
            key={index}
            className="flex items-baseline gap-3 text-sm leading-6"
          >
            {Array.isArray(item) ? (
              <>
                <span className="text-primary shrink-0 font-medium">
                  {ui(`change_${item[0]}`)}
                </span>
                <span>{item[1]}</span>
              </>
            ) : (
              item
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}
