/**
 * Templates dos e-mails. Puros (sem rede) e testáveis.
 * REGRAS: aviso ao Studio é MINIMIZADO (igual ao do WhatsApp: sem ficha, saúde, nome, telefone, e-mail ou texto livre).
 * Recibo ao titular: só o que ele mesmo informou (tipo) e o prazo; nunca o texto dos detalhes.
 * Todo valor interpolado em HTML passa por escapeHtml.
 */
export function escapeHtml(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

function layout(title: string, paragraphs: string[], cta?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.65;color:#4a4252">${escapeHtml(p)}</p>`).join("");
  const button = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px"><tr><td align="center" bgcolor="#1b1b24" style="border-radius:999px"><a href="${escapeHtml(cta.url)}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#f4f1ec;text-decoration:none;border-radius:999px">${escapeHtml(cta.label)}</a></td></tr></table>`
    : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${escapeHtml(title)}</title></head><body style="margin:0;padding:0;background:#f4efe9;-webkit-text-size-adjust:100%"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4efe9"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px"><tr><td align="center" style="padding:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#8c6f5a">Studio Mary Lifting</td></tr><tr><td style="background:#ffffff;border-radius:20px;padding:36px 32px;font-family:Arial,Helvetica,sans-serif;color:#2a2230"><h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;font-weight:700;color:#1b1b24">${escapeHtml(title)}</h1>${body}${button}</td></tr><tr><td align="center" style="padding:20px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6;color:#8a8294">Studio Mary Lifting · Embu-Guaçu, SP<br>Esta é uma mensagem automática. Não responda a este e-mail.</td></tr></table></td></tr></table></body></html>`;
}

export type StudioNoticeKind = "intake_submitted" | "feedback_new" | "privacy_request_new" | "sac_new" | "booking_new";

const STUDIO: Record<StudioNoticeKind, { subject: string; line: string; path: string; label: string }> = {
  intake_submitted: { subject: "Nova ficha de atendimento enviada", line: "Uma cliente enviou a ficha de atendimento.", path: "/admin/clientes", label: "Abrir clientes" },
  feedback_new: { subject: "Novo feedback aguardando moderação", line: "Há um feedback novo para você moderar.", path: "/admin/feedback", label: "Abrir feedbacks" },
  sac_new: { subject: "Nova solicitação de SAC", line: "Chegou uma nova solicitação pelo formulário de SAC.", path: "/admin/sac", label: "Abrir SAC" },
  booking_new: { subject: "Novo pedido de agendamento", line: "Uma cliente enviou um pedido de agendamento.", path: "/admin/agendamentos", label: "Abrir agendamentos" },
  privacy_request_new: { subject: "Nova solicitação de privacidade (LGPD)", line: "Chegou uma solicitação de titular de dados. O prazo legal começa a contar agora.", path: "/admin", label: "Abrir painel" },
};

/** `extra` = só identificadores não sensíveis (protocolo, rótulo do tipo). Nunca nome, contato ou texto livre. */
export function buildStudioEmail(kind: StudioNoticeKind, siteUrl: string, extra: { protocol?: string; typeLabel?: string } = {}): EmailContent {
  const c = STUDIO[kind];
  const url = `${siteUrl}${c.path}`;
  const ids = [extra.protocol ? `Protocolo: ${extra.protocol}` : null, extra.typeLabel ? `Tipo: ${extra.typeLabel}` : null].filter((v): v is string => !!v);
  return {
    subject: `Mary Lifting · ${c.subject}`,
    html: layout(c.subject, [c.line, ...ids, "Por segurança, os dados não vão por e-mail: acesse o painel para ver."], { label: c.label, url }),
    text: `${c.subject}\n\n${c.line}\n${ids.map((l) => `${l}\n`).join("")}Por segurança, os dados não vão por e-mail. Acesse o painel: ${url}\n`,
  };
}

const PRIVACY_TYPES: Record<string, string> = {
  access: "acesso aos dados",
  correction: "correção de dados",
  deletion: "exclusão de dados",
  consent_revocation: "revogação de consentimento",
  export: "exportação de dados",
};

/** Recibo ao titular que pediu algo sobre seus dados. Não repete o texto que ele escreveu. */
export function buildPrivacyReceiptEmail(type: string): EmailContent {
  const label = PRIVACY_TYPES[type] ?? "sua solicitação";
  const lines = [
    `Recebemos o seu pedido de ${label}.`,
    "Vamos analisá-lo e responder neste e-mail dentro do prazo legal (LGPD).",
    "Se você não fez este pedido, ignore esta mensagem.",
  ];
  return {
    subject: "Studio Mary Lifting · Recebemos a sua solicitação de privacidade",
    html: layout("Recebemos a sua solicitação", lines),
    text: `Recebemos a sua solicitação\n\n${lines.join("\n")}\n`,
  };
}

/** Recibo ao pedido de agendamento: só o protocolo e o aviso de que é uma preferência. Nada do que ela escreveu. */
export function buildBookingReceiptEmail(protocol: string): EmailContent {
  const lines = [
    "Recebemos o seu pedido de agendamento. Obrigada!",
    `Protocolo: ${protocol}`,
    "A data e o período são uma preferência: o Studio entra em contato para confirmar o horário.",
    "Se você não fez este pedido, ignore esta mensagem.",
  ];
  return {
    subject: "Studio Mary Lifting · Recebemos o seu pedido de agendamento",
    html: layout("Pedido de agendamento recebido", lines),
    text: `Pedido de agendamento recebido\n\n${lines.join("\n")}\n`,
  };
}

/** Confirmação à cliente de que a ficha chegou. Sem nenhum dado da ficha. */
export function buildIntakeReceiptEmail(): EmailContent {
  const lines = [
    "Recebemos a sua ficha de atendimento. Obrigada!",
    "Suas informações de saúde são tratadas com sigilo e só usadas para o seu atendimento seguro.",
    "Você pode revisar ou corrigir a ficha quando quiser, na sua área do cliente.",
  ];
  return {
    subject: "Studio Mary Lifting · Recebemos a sua ficha",
    html: layout("Ficha recebida", lines),
    text: `Ficha recebida\n\n${lines.join("\n")}\n`,
  };
}

export function buildTestEmail(): EmailContent {
  const lines = ["Se você recebeu esta mensagem, o envio de e-mail pela Resend está funcionando."];
  return { subject: "Mary Lifting · Teste de e-mail", html: layout("Teste de e-mail", lines), text: `${lines[0]}\n` };
}
