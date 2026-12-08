# Integrações

## Uazapi (WhatsApp do Studio)
- Destinatário **único**, definido por `UAZAPI_STUDIO_PHONE` (formato `55DDDNUMERO`). O número da cliente nunca é destinatário.
- Requisição implementada: `POST {UAZAPI_BASE_URL}/send/text`, header `token`, corpo `{ number, text }`, conforme a documentação oficial consultada (https://docs.uazapi.com/docs/getting-started).
- **Não validado:** formato da resposta e códigos de erro (a página remete à referência OpenAPI). O cliente depende apenas do status HTTP. **Falta um teste real com uma instância e token**.
- Timeout de 8 s; até 2 tentativas apenas para erros transitórios (rede, timeout, 429, 5xx), nunca para 4xx.
- Idempotência: `notification_events.idempotency_key = "{kind}:{refId}"` único; um segundo disparo não duplica a mensagem.
- Falha de envio nunca derruba o fluxo principal; o status fica registrado (`sent`, `failed`, `skipped`).
- Sem marketing automático. Mensagens em `src/server/integrations/uazapi/messages.ts`.

### Como ligar com dados reais
1. No painel da Uazapi, crie/conecte a instância (use um número dedicado ao Studio). Copie a **URL da instância** e o **token da instância** (não o admintoken).
2. No provedor de hospedagem, defina `UAZAPI_BASE_URL` (https), `UAZAPI_TOKEN` e `UAZAPI_STUDIO_PHONE` (`55DDDNUMERO`) e reimplante.
3. Entre como admin em `/admin/integracoes`: o cartão da Uazapi deve ficar **Configurado**. Clique em **Enviar mensagem de teste**; a mensagem chega no WhatsApp do Studio.
4. Se der erro, a tela diz o motivo (URL, tempo esgotado, erro HTTP). Avisos que falharam podem ser reenviados no mesmo painel (até 10 por vez, com limite de uso).
5. Se a resposta da Uazapi for diferente do esperado (ex.: 200 com erro no corpo), ajuste `src/server/integrations/uazapi/client.ts` (só o status HTTP é lido hoje).

## Google Places API (New)
- Chamada somente no servidor: `GET https://places.googleapis.com/v1/places/{PLACE_ID}` com `X-Goog-Api-Key` e `X-Goog-FieldMask`.
- A API devolve **no máximo 5 avaliações** (as mais relevantes); a página direciona ao Google para ver todas e para escrever uma avaliação.
- Cache de 6 h (data cache do Next). Avaliações **não** são gravadas no nosso banco.
- Estados: não configurado, carregando, vazio, erro (limite, chave inválida, lugar inexistente, rede) e sucesso, com atribuição ao Google.
- Para obter o `GOOGLE_PLACE_ID`: Google Maps Platform → Place ID Finder, buscando o Studio. Restrinja a chave por API (Places API New) e por origem de servidor no Google Cloud.
- **Não validado:** nenhuma chamada real foi feita (faltam chave e Place ID).

## Avaliações do Google (widget Elfsight) — em uso em /avaliacoes
- A página `/avaliacoes` usa o widget da Elfsight (`src/features/reviews/ElfsightReviews.tsx`, ID público do widget no próprio arquivo). Carregamento preguiçoso.
- **Terceiro:** o script e os dados vêm da Elfsight (`elfsightcdn.com`, `*.elfsight.com`), que pode usar cookies/identificadores. Cite a Elfsight na Política de Privacidade (revisão jurídica) e avalie um aviso de cookies.
- A CSP (`next.config.mjs`) libera os domínios da Elfsight, `*.googleusercontent.com` (fotos de perfil) e, **só por causa do widget**, `fonts.googleapis.com`/`fonts.gstatic.com`. Se o widget mostrar algo cortado, abra o console do navegador e veja qual domínio a CSP bloqueou.
- O caminho anterior (Google Places API, `GoogleReviews.tsx`) continua no código, mas **não é mais exibido**. Pode ser removido se o widget ficar definitivo.
