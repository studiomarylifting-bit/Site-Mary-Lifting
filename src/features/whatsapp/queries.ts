import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { rowToState, STATE_COLUMNS, EMPTY_STATE, type WhatsappState } from "./types";

/** Estado atual para a tela (RLS: só admin lê). Sem tabela/linha = "unknown". */
export async function getWhatsappState(): Promise<WhatsappState> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return EMPTY_STATE;
  const { data } = await supabase.from("whatsapp_connection").select(STATE_COLUMNS).eq("id", 1).maybeSingle();
  return rowToState(data as Record<string, unknown> | null);
}
