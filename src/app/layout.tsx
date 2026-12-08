import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ScrollEffects } from "@/components/layout/ScrollEffects";
import { SiteHeader, type Viewer } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { getSiteUrl } from "@/lib/env";
import { I18nProvider } from "@/i18n/client";
import { localeMeta } from "@/i18n/config";
import { dictionary } from "@/i18n/messages";
import { getT } from "@/i18n/server";
import { getSiteImages } from "@/features/site-images/queries";
import { getSessionUser, isAdminUser } from "@/server/policies/authz";
import { themeInitScript } from "@/components/layout/theme-script";
import { studio } from "@/lib/studio";
import "./globals.css";

// Fontes hospedadas por nós (pacotes @fontsource, subconjunto latino: cobre pt/es/it).
// Não dependem de baixar nada do Google no build e o visitante não faz requisição a terceiros.
const display = localFont({
  src: [
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2", weight: "500", style: "italic" },
    { path: "../../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-italic.woff2", weight: "600", style: "italic" },
  ],
  variable: "--font-cormorant",
  display: "swap",
  fallback: ["Georgia", "serif"],
});
const sans = localFont({
  src: [
    { path: "../../node_modules/@fontsource/jost/files/jost-latin-300-normal.woff2", weight: "300", style: "normal" },
    { path: "../../node_modules/@fontsource/jost/files/jost-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/jost/files/jost-latin-500-normal.woff2", weight: "500", style: "normal" },
  ],
  variable: "--font-jost",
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
    openGraph: { type: "website", locale: localeMeta[t.locale].og, siteName: studio.fullName, images: [{ url: images.heroPhoto }] },
    robots: { index: true, follow: true },
    // Favicon que acompanha o tema do navegador (aba clara ou escura).
    icons: {
      icon: [
        { url: images.faviconLight, media: "(prefers-color-scheme: light)" },
        { url: images.faviconDark, media: "(prefers-color-scheme: dark)" },
      ],
    },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf6f0" },
    { media: "(prefers-color-scheme: dark)", color: "#16100d" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [t, images, user] = await Promise.all([getT(), getSiteImages(), getSessionUser()]);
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
        </I18nProvider>
      </body>
    </html>
  );
}
