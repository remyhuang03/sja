import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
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
    <section className="grid items-baseline gap-3 py-6 md:grid-cols-[11rem_1fr] md:gap-8">
      <h2 className="font-serif text-xl font-medium">{cate}</h2>
      <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => {
          const url = new URL(item.url);
          const internal = ["sja.remya.top", "sjaplus.top"].includes(
            url.hostname,
          );
          return (
            <Link
              key={item.id}
              href={internal ? url.pathname + url.search + url.hash : item.url}
              target={internal ? undefined : "_blank"}
              rel={internal ? undefined : "noopener noreferrer"}
              className="group min-w-0 py-3 underline-offset-4 hover:underline"
            >
              <div className="flex items-center gap-3">
                <SiteIcon key={item.icon_path} src={item.icon_path} />
                <h3 className="group-hover:text-primary min-w-0 flex-1 truncate text-sm font-medium">
                  {item.name}
                </h3>
                {internal ? (
                  <ArrowRight
                    aria-hidden
                    className="text-muted-foreground size-3"
                  />
                ) : (
                  <ArrowUpRight
                    aria-hidden
                    className="text-muted-foreground size-3"
                  />
                )}
              </div>
              {item.description && (
                <p className="text-muted-foreground mt-3 text-sm leading-6">
                  {item.description}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
