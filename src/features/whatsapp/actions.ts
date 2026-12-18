"use server";

import { randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { getOrkesioEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { RULES, rateLimitStatus } from "@/lib/security/rate-limit";
import { requireAdmin } from "@/server/policies/authz";
import {
  cleanPhone, connectWithPhone, connectWithQr, disconnectInbox, getInboxStatus, resetInbox,
  type InboxCall, type InboxSnapshot,
} from "@/server/integrations/orkesio/inbox";
import { applyConnectionEvent } from "@/server/integrations/orkesio/state";
import type { OrkesioResult } from "@/server/integrations/orkesio/client";
import { connectGuard, rowToState, STATE_COLUMNS, type WhatsappActionResult, type WhatsappErrorCode, type WhatsappState } from "./types";

type Rule = typeof RULES.whatsappConnect;

/** null = liberado; caso contrário, o resultado de erro a devolver. */
async function guard(rule: Rule): Promise<WhatsappActionResult | null> {
  const admin = await requireAdmin();
  if (!admin) return { code: "forbidden" };
  const st = await rateLimitStatus(await headers(), rule, `admin:${admin.id}`);
  if (st === "limited") return { code: "rateLimited" };
  if (st === "unavailable") return { code: "unavailable" };
  return null;
}

function mapFailure(r: Extract<OrkesioResult, { ok: false }>, context: "connect" | "reset" | "other"): WhatsappActionResult {
  if (r.reason === "not_configured") return { code: "notConfigured" };
  if (r.reason === "timeout") return { code: "timeout" };
  if (r.reason === "network") return { code: "network" };
  const s = r.status ?? 0;
  let code: WhatsappErrorCode = "upstream";
  if (s === 401) code = "upstreamAuth";
  else if (s === 403) code = "upstreamForbidden";
  else if (s === 409) code = context === "reset" && r.code === "inbox_not_paired" ? "notPaired" : "conflict";
  else if (s === 429) code = r.code === "inbox_limit_reached" ? "planLimit" : "upstreamRate";
  else if (s === 501) code = "unsupported";
  return { code, retryAfter: r.retryAfter };
}

async function readState(): Promise<WhatsappState | null> {
  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data } = await admin.from("whatsapp_connection").select(STATE_COLUMNS).eq("id", 1).maybeSingle();
  return data ? rowToState(data as Record<string, unknown>) : null;
}

/** Grava um estado obtido por AÇÃO do admin (não vindo de webhook) e devolve o estado salvo. */
async function persist(s: InboxSnapshot): Promise<WhatsappState> {
  const env = getOrkesioEnv();
  const admin = createSupabaseAdminClient();
  if (env && admin) await applyConnectionEvent(admin, `act_${randomUUID()}`, new Date().toISOString(), env.inboxId, s, "local");
  return (await readState()) ?? {
    status: s.status, reason: s.reason, phone: s.phone, inboxName: s.name,
    qrCode: s.qrCode, pairCode: s.pairCode, bannedUntil: s.bannedUntil, updatedAt: new Date().toISOString(),
  };
}

/**
 * Impede conexão duplicada e pareamento inicial de sessão hibernada: usa o estado local (alimentado por webhook). Só se NÃO houver estado conhecido
 * faz UMA consulta pontual à Orkesio. Devolve o estado quando já há conexão ativa.
 */
async function blockIfActive(): Promise<WhatsappActionResult | null> {
  let state = await readState();
  if (!state || state.status === "unknown") {
    const r = await getInboxStatus();
    if (!r.ok) return mapFailure(r, "other");
    state = await persist(r.data);
  }
  const blocked = connectGuard(state, Date.now());
  if (blocked) return { code: blocked, state };
  return null;
}

async function finishConnect(r: InboxCall): Promise<WhatsappActionResult> {
  if (!r.ok) return mapFailure(r, "connect");
  return { ok: true, state: await persist(r.data) };
}

export async function startQrAction(): Promise<WhatsappActionResult> {
  const g = await guard(RULES.whatsappConnect);
  if (g) return g;
  if (!getOrkesioEnv()) return { code: "notConfigured" };
  const blocked = await blockIfActive();
  if (blocked) return blocked;
  return finishConnect(await connectWithQr());
}

export async function startPairAction(phoneInput: string): Promise<WhatsappActionResult> {
  const g = await guard(RULES.whatsappConnect);
  if (g) return g;
  const phone = cleanPhone(String(phoneInput ?? "").slice(0, 40));
  if (!phone) return { code: "invalidPhone" };
  if (!getOrkesioEnv()) return { code: "notConfigured" };
  const blocked = await blockIfActive();
  if (blocked) return blocked;
  return finishConnect(await connectWithPhone(phone));
}

/** Reconecta a sessão JÁ PAREADA (sem QR). O novo estado chega por webhook. */
export async function reconnectAction(): Promise<WhatsappActionResult> {
  const g = await guard(RULES.whatsappConnect);
  if (g) return g;
  if (!getOrkesioEnv()) return { code: "notConfigured" };
  const r = await resetInbox();
  if (!r.ok) return mapFailure(r, "reset");
  if (r.data.outcome === "cooldown") return { code: "cooldown", retryAfter: r.data.retryAfter };
  return { ok: true };
}

/** Logout real: exige `confirm === true` (a tela pede confirmação explícita antes). */
export async function disconnectAction(confirm: boolean): Promise<WhatsappActionResult> {
  if (confirm !== true) return { code: "confirmRequired" };
  const g = await guard(RULES.whatsappConnect);
  if (g) return g;
  if (!getOrkesioEnv()) return { code: "notConfigured" };
  const r = await disconnectInbox();
  if (!r.ok) return mapFailure(r, "other");
  return { ok: true, state: await persist(r.data) };
}

/** Fallback EXCEPCIONAL e manual: uma única consulta de status (o webhook é o mecanismo principal). */
export async function refreshStatusAction(): Promise<WhatsappActionResult> {
  const g = await guard(RULES.whatsappStatus);
  if (g) return g;
  if (!getOrkesioEnv()) return { code: "notConfigured" };
  const r = await getInboxStatus();
  if (!r.ok) return mapFailure(r, "other");
  return { ok: true, state: await persist(r.data) };
}
