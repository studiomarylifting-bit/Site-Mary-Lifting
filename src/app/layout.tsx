import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ScrollEffects } from "@/components/layout/ScrollEffects";
import { SiteHeader, type Viewer } from "@/components/layout/SiteHeader";
import { MobileDock } from "@/components/layout/MobileDock";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { getSiteUrl } from "@/lib/env";
import { I18nProvider } from "@/i18n/client";
import { localeMeta } from "@/i18n/config";
import { dictionary } from "@/i18n/messages";
import { getT } from "@/i18n/server";
import { getSiteImages } from "@/features/site-images/queries";
import { getViewerHint, isAdminUser } from "@/server/policies/authz";
import { themeInitScript } from "@/components/layout/theme-script";
import { studio } from "@/lib/studio";
import "./globals.css";

// Fontes do site, hospedadas por nós (pacotes @fontsource, subconjunto latino: cobre pt/es/it).
// Premium sem serifa: Plus Jakarta Sans (títulos e destaques) + Manrope (interface e textos).
// Não baixam nada do Google no build nem no navegador do visitante.
const display = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2", weight: "200 800", style: "normal" }],
  variable: "--font-jakarta",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});
const sans = localFont({
  src: [{ path: "../../node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2", weight: "200 800", style: "normal" }],
  variable: "--font-manrope",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export async function generateMetadata(): Promise<Metadata> {
  const [t, images] = await Promise.all([getT(), getSiteImages()]);
  return {
    metadataBase: new URL(getSiteUrl()),
    title: {
      default: `${studio.name} · ${t("meta.title")}`,
      template: `%s · ${studio.name}`,
    },
    description: t("meta.description"),
    openGraph: { type: "website", locale: localeMeta[t.locale].og, siteName: studio.fullName, ...(images.heroPhoto ? { images: [{ url: images.heroPhoto }] } : {}) },
    robots: { index: true, follow: true },
    // Favicon que acompanha o tema do navegador (aba clara ou escura).
    // Sem ícone cadastrado, o navegador usa o padrão (src/app/icon, se existir) em vez de um arquivo fixo.
    icons: {
      icon: [
        ...(images.faviconLight ? [{ url: images.faviconLight, media: "(prefers-color-scheme: light)" }] : []),
        ...(images.faviconDark ? [{ url: images.faviconDark, media: "(prefers-color-scheme: dark)" }] : []),
      ],
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8f1ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0c10" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [t, images, user] = await Promise.all([getT(), getSiteImages(), getViewerHint()]);
  const locale = t.locale;
  const viewer: Viewer = !user ? "guest" : (await isAdminUser(user.id)) ? "admin" : "client";
  return (
    // suppressHydrationWarning: o script do tema altera data-theme antes da hidratação.
    <html lang={localeMeta[locale].htmlLang} className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <I18nProvider locale={locale} messages={dictionary[locale]}>
          <a href="#conteudo" className="skip-link">{t("skip")}</a>
          <SiteHeader viewer={viewer} brand={{ light: images.logoLight, dark: images.logoDark }} />
          <main id="conteudo" className="flex-1">{children}</main>
          <SiteFooter />
          <ScrollEffects />
          <MobileDock viewer={viewer} />
        </I18nProvider>
      </body>
    </html>
  );
}
