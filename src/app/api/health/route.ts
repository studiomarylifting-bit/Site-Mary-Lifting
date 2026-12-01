import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Verificação de vida para monitor de uptime/balanceador. Não toca no banco e não expõe nada. */
export function GET() {
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
export const HEAD = GET;
