# E-mail com a Resend

O site já está pronto para enviar e-mail pela [Resend](https://resend.com). **Sem as variáveis abaixo, nada é enviado e o site funciona normalmente.** Basta preencher e fazer um redeploy.

## O que sai por e-mail

| Situação | Quem recebe | Conteúdo |
|---|---|---|
| Novo feedback | Studio (`EMAIL_STUDIO_TO`) | Só o aviso e o link do painel |
| Ficha de atendimento enviada | Studio | Só o aviso e o link do painel (nenhum dado da ficha) |
| Solicitação de privacidade (LGPD) | Studio | Só o aviso e o link do painel |
| Solicitação de privacidade | Quem pediu | Recibo com o tipo do pedido e o prazo legal (não repete o que a pessoa escreveu) |
| Ficha enviada | A cliente | Confirmação, sem nenhum dado da ficha |
| **SAC** | — | **Continua só no WhatsApp**, como combinado |

Os dados de saúde e de clientes **nunca** vão por e-mail. O aviso sempre manda a pessoa ao painel. Um aviso ao Studio sai por WhatsApp **e** por e-mail ao mesmo tempo; se um canal falhar, o outro ainda entrega.

## Variáveis (Vercel → Settings → Environment Variables)

| Variável | Valor | Tipo |
|---|---|---|
| `RESEND_API_KEY` | Resend → API Keys → Create (começa com `re_`) | Secret |
| `EMAIL_FROM` | `Studio Mary Lifting <contato@seudominio.com.br>` | Config |
| `EMAIL_STUDIO_TO` | E-mail(s) que recebem os avisos, separados por vírgula | Config |
| `EMAIL_REPLY_TO` | (opcional) para onde vão as respostas das clientes | Config |

Depois de salvar, faça **Redeploy**.

## Passos na Resend

1. Crie a conta em resend.com.
2. **Domains → Add Domain** com o seu domínio. Crie na Hostinger (Zona DNS) os registros que a Resend mostrar (SPF, DKIM e, se pedido, MX/DMARC) e clique em **Verify**. Sem domínio verificado, a Resend só envia para o seu próprio e-mail de cadastro.
3. **API Keys → Create API Key** (permissão "Sending access"). Copie na hora: ela só aparece uma vez.

## Testar

Entre como admin em `/admin/integracoes`: o cartão "Resend (e-mail)" mostra o que falta, e o botão **Enviar e-mail de teste** manda uma mensagem sem dados de clientes para `EMAIL_STUDIO_TO`. Na sua máquina, `npm run check:env` e `npm run check:prod` também listam o que falta, sem mostrar valores.

## E-mails de login (confirmação de conta e recuperação de senha)

Esses e-mails **são enviados pelo Supabase**, não pelo site. Para saírem pela Resend, configure o SMTP no Supabase (sem código):

Supabase → **Authentication → Emails → SMTP Settings** → ative **Custom SMTP**:

- Host: `smtp.resend.com`
- Port: `465`
- Username: `resend`
- Password: a mesma `RESEND_API_KEY`
- Sender email: um endereço do seu domínio verificado (ex.: `contato@seudominio.com.br`) e o nome "Studio Mary Lifting".

Sem SMTP próprio, o Supabase usa o e-mail padrão, com limite baixo, e o cadastro e a recuperação de senha podem ser barrados.

## Segurança

- A chave fica só no servidor (sem `NEXT_PUBLIC_`). Nada é gravado em log: nem destinatário, nem assunto, nem corpo.
- Falha de e-mail nunca derruba o formulário: o registro já foi salvo.
- Reenvios em até 24 h não duplicam (a Resend recebe uma chave de idempotência por registro).
- O recibo de privacidade só sai depois do limite de uso por IP e do anti-spam, para não virar canal de envio em massa.
