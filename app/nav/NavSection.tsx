import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import type { Website } from "@/lib/websites";
import SiteIcon from "./SiteIcon";

export default function NavSection({
  cate,
  items,
}: {
  cate: string;
  items: Website[];
}) {
  if (!items.length) return null;
  return (
    <section className="space-y-3 py-5 first:pt-0">
      <h2 className="text-lg font-semibold tracking-tight">{cate}</h2>
      <ul className="grid min-w-0 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const url = new URL(item.url);
          const internal = ["sja.remya.top", "sjaplus.top"].includes(
            url.hostname,
          );
          return (
            <li key={item.id} className="min-w-0">
              <Link
                href={
                  internal ? url.pathname + url.search + url.hash : item.url
                }
                target={internal ? undefined : "_blank"}
                rel={internal ? undefined : "noopener noreferrer"}
                className="group block h-full rounded-lg"
              >
                <Card className="group-hover:border-primary/40 group-hover:bg-accent/40 h-full rounded-lg p-3 shadow-none transition-colors">
                  <div className="flex items-center gap-3">
                    <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-md">
                      <SiteIcon key={item.icon_path} src={item.icon_path} />
                    </span>
                    <h3 className="group-hover:text-primary min-w-0 flex-1 text-sm font-medium wrap-anywhere">
                      {item.name}
                    </h3>
                    {internal ? (
                      <ArrowRight
                        aria-hidden
                        className="text-muted-foreground size-3.5 shrink-0"
                      />
                    ) : (
                      <ArrowUpRight
                        aria-hidden
                        className="text-muted-foreground size-3.5 shrink-0"
                      />
                    )}
                  </div>
                  {item.description && (
                    <p className="text-muted-foreground mt-2 text-sm leading-relaxed wrap-anywhere">
                      {item.description}
                    </p>
                  )}
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
