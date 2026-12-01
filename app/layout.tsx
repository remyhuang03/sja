import { getTranslations, getLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import type { Metadata, Viewport } from "next";

import "./globals.css";

import ThemeProvider from "@/app/components/ThemeProvider";
import Header from "@/app/components/layout/Header";
import ModernFooter from "@/app/components/layout/ModernFooter";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ui");

  return {
    metadataBase: new URL("https://sja.remya.top"),
    title: t("sjaAnalyzer"),
    description: t(
      "analyzeScratchProjectsCompareTheirStructureAndDiscoverUseful",
    ),
    icons: {
      icon: "/meta/main-logo.svg",
      shortcut: "/meta/favicon.ico",
    },
    openGraph: {
      siteName: "SJA",
      images: [
        { url: "/meta/seo-meta.png", width: 1200, height: 630, alt: "SJA" },
      ],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1.0,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const workbench = await getTranslations("workbench");
  return (
    <html lang={locale === "zh" ? "zh-Hans" : locale} suppressHydrationWarning>
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider
          locale={locale}
          messages={messages}
          timeZone="UTC"
        >
          <ThemeProvider>
            <a
              href="#site-content"
              className="bg-primary text-primary-foreground sr-only z-[70] px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
            >
              {workbench("skipLink")}
            </a>
            <Header />
            <main id="site-content" className="relative flex-1" tabIndex={-1}>
              {children}
            </main>
            <ModernFooter />
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
