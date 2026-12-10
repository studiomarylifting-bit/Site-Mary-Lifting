import type { Metadata } from "next";
import { Container, PageHero } from "@/components/shared/PageHero";
import { GoogleReviews } from "@/features/reviews/GoogleReviews";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("reviews.meta.title"), description: t("reviews.meta.description"), alternates: { canonical: "/avaliacoes" } };
}

/**
 * As avaliações vêm da Google Places API (New), consultada no servidor (src/server/integrations/google/places.ts):
 * a chave GOOGLE_MAPS_API_KEY nunca chega ao navegador e nenhum script de terceiro é carregado.
 * O widget da Elfsight (ElfsightReviews) segue no repositório, mas não é usado nesta página.
 */
export default async function ReviewsPage() {
  const t = await getT();
  return (
    <>
      <PageHero eyebrow={t("reviews.eyebrow")} title={t("reviews.title")} lead={t("reviews.lead")} />
      <Container className="py-16 md:py-24">
        <GoogleReviews />
      </Container>
    </>
  );
}
