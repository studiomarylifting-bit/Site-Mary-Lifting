import type { Metadata } from "next";
import { Container, PageHero } from "@/components/shared/PageHero";
import { ElfsightReviews } from "@/features/reviews/ElfsightReviews";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("reviews.meta.title"), description: t("reviews.meta.description"), alternates: { canonical: "/avaliacoes" } };
}

export default async function ReviewsPage() {
  const t = await getT();
  return (
    <>
      <PageHero eyebrow={t("reviews.eyebrow")} title={t("reviews.title")} lead={t("reviews.lead")} />
      <Container className="py-16 md:py-24">
        <ElfsightReviews label={t("reviews.title")} />
      </Container>
    </>
  );
}
