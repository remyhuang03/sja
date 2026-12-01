import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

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
    <Card className="space-y-3 px-5 py-8 shadow-none sm:px-7">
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
    </Card>
  );
}
