"use client";

import { ImageOff, LoaderCircle } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const covers = new WeakMap<File, Blob | null>();

type Cover = { file: File; src: string | null };

export default function ProjectCover({
  file,
  label,
  fallback,
  className,
}: {
  file: File;
  label: string;
  fallback: string;
  className?: string;
}) {
  const [cover, setCover] = useState<Cover>();

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let url: string | null = null;
    const timer = setTimeout(() => controller.abort(), 8000);
    async function loadCover() {
      try {
        let blob = covers.get(file);
        if (blob === undefined) {
          if (!/\.(sb3|cc3|pmp)$/i.test(file.name)) {
            blob = null;
          } else {
            const { renderProjectCover } = await import("@/lib/project-cover");
            blob = await renderProjectCover(file, controller.signal);
          }
          if (!controller.signal.aborted) covers.set(file, blob);
        }
        if (!disposed) {
          url = blob ? URL.createObjectURL(blob) : null;
          setCover({ file, src: url });
        }
      } catch {
        if (!disposed) setCover({ file, src: null });
      } finally {
        clearTimeout(timer);
      }
    }
    void loadCover();
    return () => {
      disposed = true;
      clearTimeout(timer);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const selected = cover?.file === file ? cover : undefined;
  return (
    <div
      className={cn(
        "bg-muted/35 relative grid aspect-[4/3] place-items-center overflow-hidden rounded-xl",
        className,
      )}
    >
      {selected?.src ? (
        <Image
          unoptimized
          fill
          src={selected.src}
          alt={label}
          sizes="(max-width: 640px) 90vw, 480px"
          className="object-contain"
        />
      ) : selected ? (
        <p className="text-muted-foreground flex items-center gap-2 px-3 text-center text-xs">
          <ImageOff aria-hidden className="size-4 shrink-0" /> {fallback}
        </p>
      ) : (
        <LoaderCircle
          aria-label={label}
          role="status"
          className="text-muted-foreground size-5 motion-safe:animate-spin"
        />
      )}
    </div>
  );
}
