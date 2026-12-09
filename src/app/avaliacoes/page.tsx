import type { Metadata } from "next";
import { Container, PageHero } from "@/components/shared/PageHero";
import { ElfsightReviews } from "@/features/reviews/ElfsightReviews";
import { studio } from "@/lib/studio";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("reviews.meta.title"), description: t("reviews.meta.description"), alternates: { canonical: "/avaliacoes" } };
}

// O Place ID é público (não é segredo). Sem ele, o botão usa a busca pelo endereço do Studio.
const placeId = process.env.GOOGLE_PLACE_ID?.trim();
const mapsUrl = placeId ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}` : studio.maps.gps;

/**
 * As avaliações vêm do widget da Elfsight, carregado só depois do clique do visitante e dentro de um iframe isolado
 * (ver ElfsightReviews e docs/INTEGRATIONS.md). A integração com a Google Places API continua no código
 * (src/features/reviews/GoogleReviews.tsx), mas não é usada nesta página.
 */
export default async function ReviewsPage() {
  const t = await getT();
  return (
    <>
      <PageHero eyebrow={t("reviews.eyebrow")} title={t("reviews.title")} lead={t("reviews.lead")} />
      <Container className="py-16 md:py-24">
        <ElfsightReviews mapsUrl={mapsUrl} />
      </Container>
    </>
  );
}
