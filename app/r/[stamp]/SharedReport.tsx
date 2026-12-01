"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { Download } from "lucide-react";
import { useVisibleVisit } from "@/lib/use-visible-visit";
import { Button } from "@/components/ui/button";

export default function SharedReport({
  stamp,
  url,
}: {
  stamp: string;
  url: string;
}) {
  const ui = useTranslations("ui");
  const copy = useTranslations("sharing");
  const [image, setImage] = useState<{ url: string; loaded: boolean }>();
  const loaded = image?.url === url && image.loaded;
  useVisibleVisit(
    loaded ? "/api/reports/" + encodeURIComponent(stamp) + "/visit" : undefined,
  );
  if (image?.url === url && !image.loaded)
    return <p role="alert">{copy("missing")}</p>;
  return (
    <div className="space-y-4">
      <Image
        src={url}
        unoptimized
        priority
        alt={ui("analysisReport")}
        width={720}
        height={400}
        className="bg-card block h-auto w-full max-w-[720px] border"
        onLoad={() => setImage({ url, loaded: true })}
        onError={() => setImage({ url, loaded: false })}
      />
      {loaded && (
        <Button asChild variant="outline">
          <a href={url} download="sja-report.svg">
            <Download aria-hidden />
            {ui("analysisDownloadSvg")}
          </a>
        </Button>
      )}
    </div>
  );
}
