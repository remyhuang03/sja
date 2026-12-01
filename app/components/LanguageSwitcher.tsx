"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const t = useTranslations("ui");
  return (
    <Select
      value={locale}
      disabled={pending}
      onValueChange={(value) => {
        document.cookie = `sja_locale=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
        startTransition(() => router.refresh());
      }}
    >
      <SelectTrigger
        aria-label={t("language")}
        className="hover:bg-accent h-11 w-auto shrink-0 gap-1.5 border-transparent px-2 shadow-none"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end" className="z-[60] motion-reduce:animate-none">
        <SelectItem value="zh" lang="zh-Hans">
          简体中文
        </SelectItem>
        <SelectItem value="zh-Hant" lang="zh-Hant">
          繁體中文
        </SelectItem>
        <SelectItem value="en" lang="en">
          English
        </SelectItem>
        <SelectItem value="ja" lang="ja">
          日本語
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
