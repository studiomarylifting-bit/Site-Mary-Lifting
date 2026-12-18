# WhatsApp (Orkesio) — conexão pelo painel

Esta etapa **só conecta e acompanha o estado** do número. **Não envia mensagens** e **não mexe no formulário de agendamento**.
O legado `UAZAPI_*` (aviso ao Studio) continua como está e não depende disto.

## Como funciona
1. Em **/admin/integracoes → Integração WhatsApp** a administradora informa **qualquer número** (com DDI) e gera o **código de pareamento**, ou gera o **QR Code** (não depende de número).
2. A Orkesio avisa o site por **webhook** (`POST /api/webhooks/orkesio`, público, com assinatura validada). O estado vai para a tabela `whatsapp_connection`.
3. O painel mostra o estado guardado e se atualiza em tempo real (Supabase Realtime, protegido por RLS: só admin lê). Não há polling.
4. Há um botão **Verificar agora** (consulta a Orkesio uma única vez) só como contingência manual.
5. Reconectar usa `POST /inbox/reset`; Desconectar usa `POST /inbox/disconnect` e exige confirmação explícita.

O **Admin Token (`admintoken`) nunca é usado**. O token principal da conta Orkesio também não entra no site.

## 1. Identificar a inbox correta (nada é presumido)
A conta Orkesio é nova; **não assuma** que valores antigos de `UAZAPI_*` servem. No PowerShell (somente leitura):

```
curl.exe -s https://SERVER_URL/access/me -H "token: SEU_TOKEN_PRINCIPAL"
```
Procure em `inboxes[]` a inbox desejada e copie `inbox_id` (e confira `name`/`account`). Sobre o valor de `SERVER_URL`, veja a seção **Pendências documentais**.

## 2. Token de acesso restrito para o site
Confirmado na documentação: `POST /inbox/access` cria um token de acesso (`acesso_<UUID>`) com nível `read`, `send`, `manage` ou `admin`; conexão/QR e webhooks pertencem ao nível `admin`; o token principal da conta é `owner` e **não deve ir para a Vercel**.
**O corpo exato dessa chamada não está confirmado** (ver Pendências documentais): confira na documentação oficial / painel da Orkesio antes de executar. O valor `acesso_...` devolvido será o `ORKESIO_INBOX_TOKEN`; guarde-o na hora.

## 3. Registrar o webhook (uma vez)
Confirmado na documentação: `POST /webhooks` é por inbox (cabeçalhos `token` e `inboxid`), recebe a `url` e os `events` (aqui `inbox.status`), aceita `retries` de 0 a 3, devolve o `secret` (`whsec_...`) **uma única vez** (salve como `ORKESIO_WEBHOOK_SECRET`), a mesma URL atualiza o cadastro e há no máximo 5 por inbox. Use a URL **pública de produção** (`https://SEU-DOMINIO/api/webhooks/orkesio`), nunca previews. Se o domínio mudar, cadastre a nova URL e apague a antiga (`DELETE /webhooks/{id}`).
**O corpo completo (campos obrigatórios/opcionais além dos acima, como `name`) não está confirmado**: ver Pendências documentais.

## 4. Variáveis na Vercel (Production) e redeploy
| Variável | Valor |
|---|---|
| `ORKESIO_BASE_URL` | `https://SERVER_URL` (https; sem barra final) |
| `ORKESIO_INBOX_ID` | `inbox_id` do passo 1 |
| `ORKESIO_INBOX_TOKEN` | `acesso_...` do passo 2 |
| `ORKESIO_WEBHOOK_SECRET` | `whsec_...` do passo 3 |

Nenhuma é `NEXT_PUBLIC_`. Depois, `npm run check:env`.

## 5. Banco
Aplicar `supabase/migrations/20261217000001_whatsapp_connection.sql` no SQL Editor do Supabase (aditiva e idempotente; **não aplicada automaticamente**). Ela cria `whatsapp_connection`, `whatsapp_webhook_events`, a função `whatsapp_apply_event` (deduplica por id e descarta eventos mais antigos que o já aplicado) e adiciona a tabela à publicação `supabase_realtime`.

## Ordenação de eventos e status desconhecido
- **Duas origens:** `webhook` (evento da Orkesio, relógio dela) e `local` (ação do painel / "Verificar agora", relógio do site). Os relógios nunca são comparados diretamente.
- Um evento de webhook é descartado como atrasado se seu `created_at` for **anterior ao último evento de webhook aplicado**, ou **mais de 30 s anterior** à última escrita local (tolerância para diferença de relógio e latência). Igual é aceito.
- Eventos duplicados (mesmo id) respondem 2xx e não são reaplicados.
- **Limites:** `created_at` tem precisão de segundo (eventos do mesmo segundo valem pela ordem de chegada); diferença de relógio maior que 30 s pode aceitar ou descartar um evento indevidamente; um evento real com mais de 30 s de atraso em relação a uma ação local é descartado. Se a Orkesio reenviar um evento mantendo o `created_at` original (não confirmado), a regra acima se aplica a ele.
- **Status não reconhecido** (fora de `disconnected`, `connecting`, `connected`, `hibernated`) é ignorado: o último estado válido é preservado, o endpoint responde 2xx e registra só o texto do status no log (sem QR, código ou telefone). A função SQL também recusa (`ignored`).
- **`hibernated`:** tratado como sessão já pareada. O painel não oferece QR/código; oferece "Reconectar" (manual, `POST /inbox/reset`) e "Desconectar". Nada é reconectado automaticamente, e as ações de QR/código são recusadas nesse estado.

## Segurança
- Webhook: assinatura Standard Webhooks (HMAC-SHA256, `Webhook-Id.Timestamp.corpo`), janela de 5 min, comparação em tempo constante, resposta 401 uniforme, corpo máx. 256 KB. Sem segredo configurado responde 503.
- QR/código de pareamento ficam guardados só enquanto `connecting`, em tabela legível apenas por admin (RLS); são apagados nos demais estados. Nada disso é logado.
- Ações do painel exigem admin e têm limite de taxa.

## Pendências documentais (formatos NÃO confirmados pela Orkesio)
Não trate nada abaixo como validado até existir documentação oficial ou teste real:
- **Corpo do `POST /webhooks`:** além de `url`, `events` e `retries`, não está confirmado quais campos são aceitos ou obrigatórios (por exemplo, `name`).
- **Corpo do `POST /inbox/access`:** não está confirmado o formato do corpo (nomes dos campos para o rótulo e o nível, ex.: `name`, `level`).
- **`SERVER_URL`:** não está confirmado qual é o formato do endereço do servidor nem em que tela do painel da Orkesio ele aparece. Use o endereço que a Orkesio informar para a sua conta.
- Evidência real ainda necessária: uma execução em ambiente de teste contra a Orkesio para validar os três itens acima.

## Outras pendências (não confirmadas na documentação — não foram inventadas)
- Strings exatas de `data.status`/`data.reason` no evento (status desconhecido vira "Sem informação").
- Se `hibernated` e cada rotação de QR (a cada ~20 s) geram evento. Se não gerarem, use **Verificar agora**.
- Nível mínimo de acesso de cada ação; comportamento de `connect` repetido.
- Ordenação de eventos reenviados (usamos `created_at`); IPs de origem do webhook; configuração de webhook pela interface da Orkesio; rotação de segredo.
- **Nada foi testado contra a Orkesio real**: só testes unitários com respostas simuladas.
