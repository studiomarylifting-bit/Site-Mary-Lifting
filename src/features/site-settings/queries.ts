import "server-only";
import { cache } from "react";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export type ReviewsSource = "elfsight" | "google";
export const DEFAULT_REVIEWS_SOURCE: ReviewsSource = "elfsight";

/** Origem das avaliações em /avaliacoes. Qualquer falha (sem Supabase, tabela ausente) cai no padrão. */
export const getReviewsSource = cache(async (): Promise<ReviewsSource> => {
  try {
    const pub = createSupabasePublicClient(60);
    if (!pub) return DEFAULT_REVIEWS_SOURCE;
    const supabase = pub.client;
    const { data, error } = await supabase.from("site_settings").select("value").eq("key", "reviews_source").maybeSingle();
    if (error) return DEFAULT_REVIEWS_SOURCE;
    return data?.value === "google" || data?.value === "elfsight" ? data.value : DEFAULT_REVIEWS_SOURCE;
  } catch {
    return DEFAULT_REVIEWS_SOURCE;
  }
});
