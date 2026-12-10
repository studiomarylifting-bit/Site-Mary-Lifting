import type { Metadata } from "next";
import { Container, PageHero } from "@/components/shared/PageHero";
import { ElfsightReviews } from "@/features/reviews/ElfsightReviews";
import { GoogleReviews } from "@/features/reviews/GoogleReviews";
import { getReviewsSource } from "@/features/site-settings/queries";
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
 * A origem das avaliações é escolhida pelo admin (/admin/integracoes): "elfsight" (padrão: widget sob clique, em iframe
 * isolado) ou "google" (Places API no servidor: só nota e total, pois o Google não envia os textos desta ficha).
 */
export default async function ReviewsPage() {
  const [t, source] = await Promise.all([getT(), getReviewsSource()]);
  return (
    <>
      <PageHero eyebrow={t("reviews.eyebrow")} title={t("reviews.title")} lead={t("reviews.lead")} />
      {source === "google" ? (
        <Container className="py-16 md:py-24">
          <GoogleReviews />
        </Container>
      ) : (
        // Mais largo que o contêiner padrão: o widget ocupa a maior parte da tela.
        <div className="mx-auto w-full max-w-[1600px] px-2 py-12 sm:px-4 md:py-20">
          <ElfsightReviews mapsUrl={mapsUrl} />
        </div>
      )}
    </>
  );
}
