import type { NotificationKind } from "@/server/integrations/uazapi/messages";

/** Avisos ao Studio que também vão por e-mail (Resend), sempre minimizados. */
export const EMAIL_KINDS: ReadonlySet<NotificationKind> = new Set(["intake_submitted", "feedback_new", "privacy_request_new", "sac_new", "booking_new"]);

/** SAC e agendamento avisam o Studio SÓ por e-mail (decisão do Studio): nunca passam pelo WhatsApp. */
export const EMAIL_ONLY_KINDS: ReadonlySet<NotificationKind> = new Set(["sac_new", "booking_new"]);

export const usesWhatsapp = (kind: NotificationKind): boolean => !EMAIL_ONLY_KINDS.has(kind);
export const usesEmail = (kind: NotificationKind): boolean => EMAIL_KINDS.has(kind);
