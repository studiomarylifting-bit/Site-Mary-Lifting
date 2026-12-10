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
- Chamada somente no servidor: `GET https://places.googleapis.com/v1/places/{PLACE_ID}` com `X-Goog-Api-Key` e `X-Goog-FieldMask` (`rating,userRatingCount,googleMapsUri,reviews`).
- A API devolve **no máximo 5 avaliações** (as mais relevantes); a página direciona ao Google para ver todas e para escrever uma avaliação.
- Cache de 6 h (data cache do Next). Avaliações **não** são gravadas no nosso banco.
- Estados: não configurado, carregando, vazio, erro (limite, chave inválida, lugar inexistente, rede) e sucesso, com atribuição ao Google.
- Para obter o `GOOGLE_PLACE_ID`: Google Maps Platform → Place ID Finder, buscando o Studio. Restrinja a chave por API (Places API New) e por origem de servidor no Google Cloud.
- **Não validado:** nenhuma chamada real foi feita (faltam chave e Place ID).

### Variáveis e teste (avaliações)
- `GOOGLE_MAPS_API_KEY` (só servidor; o nome antigo `GOOGLE_PLACES_API_KEY` ainda funciona) e `GOOGLE_PLACE_ID`.
- No Google Cloud: ative **Places API (New)** e **billing**; em Credenciais, restrinja a chave a "Places API (New)". Restrição por IP não serve na Vercel (IPs dinâmicos): use a restrição por API e um orçamento/alerta de cobrança.
- Teste: defina as variáveis no `.env.local`, rode `npm run dev` e abra `/avaliacoes`; confira em `/admin/integracoes` que o cartão do Google está "Configurado".
- Atribuição: nome e foto do autor com link para o perfil, link "ver no Google" por avaliação e botão para a empresa no Google Maps. Texto exibido exatamente como a API devolve. Foto do autor vem de `*.googleusercontent.com` (liberado na CSP).

> **Atualização (10/12/2026):** a origem das avaliações em `/avaliacoes` é escolhida pelo admin em **/admin/integracoes** ("Elfsight" = padrão, widget sob clique; "Google Places API" = só nota e total, pois o Google não envia os textos desta ficha). A escolha fica em `public.site_settings` (migration `20261210000001_site_settings.sql`, aditiva; sem a tabela o site usa o padrão). A fonte e as cores internas do widget se configuram no painel da Elfsight (o iframe é isolado).

## Avaliações do Google em /avaliacoes: widget da Elfsight, sob demanda e isolado
Decisão: a página mostra um aviso e o botão **“Mostrar avaliações do Google”**. Nada da Elfsight é carregado antes do clique, e a escolha **não é memorizada** (sair da página ou “Ocultar avaliações” destrói o iframe; cada visita pede novo clique).
- **Isolamento:** o widget roda em `/widgets/elfsight-reviews.html` dentro de `<iframe sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox">`, **sem `allow-same-origin`**. Em origem opaca, o script de terceiros não lê cookies, DOM nem rotas do site (cookies de sessão do Supabase incluídos). `allow-popups` + `allow-popups-to-escape-sandbox` existem só para os links do widget (perfil do autor, “ver no Google”) abrirem em nova aba; não adicione outras permissões sem necessidade.
- **Sem scripts duplicados:** cada iframe é uma página nova que roda o `platform.js` uma vez; sair da página o destrói por inteiro. Não há reinicialização manual nem estado global na página.
- **postMessage:** o documento avisa a altura com `{ type: "ml-reviews-frame", v: 1, height }` para a nossa origem (`location.origin`, nunca `*`). O receptor (`src/features/reviews/frame-message.ts`) exige `event.source === iframe.contentWindow` e `event.origin === "null"` (origem opaca), formato exato (3 chaves, objeto simples), altura numérica finita ≥ 40 px e limita a 3000 px.
- **Espaço nunca vazio:** sem sinal do widget em 10 s (bloqueador, rede, limite do plano), aparece explicação, “Tentar novamente” e o botão do Google Maps.
- **CSP:** a regra geral continua estrita (sem Elfsight e sem Google Fonts; só ganhou `'self'` em `frame-src`). **Só** `/widgets/elfsight-reviews.html` tem CSP própria com os domínios documentados pela Elfsight (`elfsightcdn.com`, `*.elfsightcdn.com`, `*.elfsight.com`, fotos em `*.googleusercontent.com`), mais `frame-ancestors 'self'` e `X-Frame-Options: SAMEORIGIN`. `src/middleware.ts` não processa `/widgets/` (sem renovar sessão do Supabase para o iframe).
- **Cookies do Supabase não foram alterados.** Anotação: o app não tem cliente de navegador do Supabase (só servidor), então `HttpOnly` seria compatível hoje, mas é tarefa separada, com teste de login.
- **Google Places:** a integração (`places.ts`, `GoogleReviews.tsx`, variáveis, painel) permanece, sem uso nesta página.

### Validação que só o navegador real com a Elfsight confirma
Verificado em Chromium com o script da Elfsight **simulado**: o iframe em origem opaca recebe `SecurityError` ao usar `localStorage`, `document.cookie` e `window.parent.document`; script e `fetch` para hosts fora da lista são bloqueados pela CSP; a mensagem forjada pela própria página é rejeitada; link `target=_blank` abre nova aba fora do sandbox. **Não verificado com a Elfsight de verdade:**
1. **O widget funciona sem `localStorage`/cookies?** Se o `platform.js` depender deles sem tratar o erro, o widget não aparece (o aviso de falha surge em 10 s). Plano B: hospedar o documento num subdomínio do Studio e usar `allow-same-origin` nele. Plano C: sem iframe, mesma origem, CSP só na página e cookies `HttpOnly` (avaliar compatibilidade).
2. **Domínios realmente usados:** abra `/avaliacoes`, clique, e no DevTools (Network e Console) anote os hosts e as violações de CSP. Depois troque os curingas de `widgetCsp` (`next.config.mjs`) por hosts exatos.
3. **Cookies reais:** DevTools > Application > Cookies: confirme se aparecem `elfsight_viewed_recently` e `__cf_bm`/`_cfuvid`/`cf_clearance` e se há outros; atualize a seção 7 da política com o que realmente aparecer.
4. **Links do widget:** clique em perfil do autor e “ver no Google”: devem abrir em nova aba. Se algum link navegar dentro do iframe, avalie o motivo antes de liberar qualquer permissão.
5. **Fontes:** se o widget pedir Google Fonts, mude a tipografia no editor da Elfsight (não libere o Google Fonts).
6. **Tema escuro e celular:** confira cores e altura do widget; o limite do plano e as regras de exibição do widget ficam no painel da Elfsight.
7. **Produção (Vercel):** repita 1 a 4 no domínio final e confira os cabeçalhos (`curl -I /avaliacoes` sem Elfsight; `curl -I /widgets/elfsight-reviews.html` com CSP própria e `SAMEORIGIN`).
