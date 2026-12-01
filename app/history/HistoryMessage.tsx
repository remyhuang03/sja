import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";

export default function HistoryMessage({
  title,
  description,
  action,
  loading,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  loading?: boolean;
}) {
  return (
    <section className="bg-card space-y-3 rounded-lg border px-5 py-8 sm:px-7">
      <h2
        className="flex items-center gap-2 text-base font-semibold"
        role={loading ? "status" : undefined}
      >
        {loading && (
          <LoaderCircle
            aria-hidden
            className="text-primary size-4 shrink-0 motion-safe:animate-spin"
          />
        )}
        {title}
      </h2>
      {description && (
        <p className="text-muted-foreground max-w-xl text-sm">{description}</p>
      )}
      {action && <div>{action}</div>}
    </section>
  );
}
