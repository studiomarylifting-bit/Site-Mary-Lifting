"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { BadgeCheck, CalendarCheck, House, LayoutDashboard, Star, UserRound } from "lucide-react";
import { useT } from "@/i18n/client";
import type { Viewer } from "./SiteHeader";

/** Telas com navegação própria: o dock não aparece lá. */
const SKIP = ["/admin", "/conta"];

/**
 * Dock inferior do celular (some a partir de 1280 px, quando a barra superior completa aparece):
 * os 5 destinos mais usados ao alcance do polegar. O fundo vem com vidro e respeita a área segura do iPhone.
 */
export function MobileDock({ viewer }: { viewer: Viewer }) {
  const t = useT();
  const pathname = usePathname();
  const hidden = SKIP.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  useEffect(() => {
    if (hidden) return;
    document.body.setAttribute("data-dock", "");
    return () => document.body.removeAttribute("data-dock");
  }, [hidden]);

  if (hidden) return null;

  const me =
    viewer === "guest"
      ? { href: "/entrar", label: t("nav.signIn"), Icon: UserRound }
      : viewer === "admin"
        ? { href: "/admin", label: t("nav.admin"), Icon: LayoutDashboard }
        : { href: "/conta", label: t("nav.account"), Icon: UserRound };

  const items = [
    { href: "/", label: t("nav.home"), Icon: House },
    { href: "/catalogo", label: t("nav.catalog"), Icon: BadgeCheck },
    { href: "/avaliacoes", label: t("nav.reviews"), Icon: Star },
    { href: "/agendamento", label: t("nav.booking"), Icon: CalendarCheck },
    me,
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  return (
    <nav
      aria-label={t("nav.mobile")}
      className="dock glass fixed inset-x-3 bottom-3 z-40 rounded-full shadow-lift xl:hidden"
      style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      <ul className="grid grid-cols-5 p-1.5">
        {items.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[0.6875rem] font-medium leading-none transition-colors duration-300 ${
                  active ? "bg-espresso text-ivory" : "text-cocoa hover:text-ink"
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2 : 1.6} aria-hidden />
                <span className="max-w-full truncate px-1">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
