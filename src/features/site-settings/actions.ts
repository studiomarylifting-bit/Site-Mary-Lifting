"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/policies/authz";

export interface SettingState {
  ok?: boolean;
  code?: "forbidden" | "unavailable" | "invalid" | "saveFailed";
}

/** Define a origem das avaliações. Só admin; o RLS do banco confere de novo. Valor fora da lista é rejeitado. */
export async function setReviewsSourceAction(_prev: SettingState, formData: FormData): Promise<SettingState> {
  const value = formData.get("source");
  if (value !== "elfsight" && value !== "google") return { code: "invalid" };
  const admin = await requireAdmin();
  if (!admin) return { code: "forbidden" };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { code: "unavailable" };
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: "reviews_source", value, updated_by: admin.id }, { onConflict: "key" });
  if (error) return { code: "saveFailed" };
  revalidatePath("/avaliacoes");
  revalidatePath("/admin/integracoes");
  return { ok: true };
}
