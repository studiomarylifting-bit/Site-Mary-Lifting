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
  const body = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6">${escapeHtml(p)}</p>`).join("");
  const button = cta
    ? `<p style="margin:22px 0 0"><a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#1b1b24;color:#f4f1ec;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">${escapeHtml(cta.label)}</a></p>`
    : "";
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f6f1ec;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#2a2230"><div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px"><h1 style="margin:0 0 18px;font-size:20px">${escapeHtml(title)}</h1>${body}${button}<p style="margin:26px 0 0;font-size:12px;color:#8a8294">Studio Mary Lifting · Embu-Guaçu, SP</p></div></body></html>`;
}

export type StudioNoticeKind = "intake_submitted" | "feedback_new" | "privacy_request_new";

const STUDIO: Record<StudioNoticeKind, { subject: string; line: string; path: string; label: string }> = {
  intake_submitted: { subject: "Nova ficha de atendimento enviada", line: "Uma cliente enviou a ficha de atendimento.", path: "/admin/clientes", label: "Abrir clientes" },
  feedback_new: { subject: "Novo feedback aguardando moderação", line: "Há um feedback novo para você moderar.", path: "/admin/feedback", label: "Abrir feedbacks" },
  privacy_request_new: { subject: "Nova solicitação de privacidade (LGPD)", line: "Chegou uma solicitação de titular de dados. O prazo legal começa a contar agora.", path: "/admin", label: "Abrir painel" },
};

export function buildStudioEmail(kind: StudioNoticeKind, siteUrl: string): EmailContent {
  const c = STUDIO[kind];
  const url = `${siteUrl}${c.path}`;
  return {
    subject: `Mary Lifting · ${c.subject}`,
    html: layout(c.subject, [c.line, "Por segurança, os dados não vão por e-mail: acesse o painel para ver."], { label: c.label, url }),
    text: `${c.subject}\n\n${c.line}\nPor segurança, os dados não vão por e-mail. Acesse o painel: ${url}\n`,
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
