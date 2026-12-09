# Segurança

| Controle | Implementação |
| --- | --- |
| Autenticação | Supabase Auth; sem senhas no banco da aplicação. Sessão renovada no middleware com `getUser()` (valida o JWT no servidor). |
| Autorização | Papel `admin` lido da tabela `user_roles` via RLS; nunca de metadata ou cookie. Layouts e handlers refazem a checagem; o middleware é só defesa em profundidade. |
| RLS | Ativado nas 12 tabelas de `public`. Grants mínimos para `anon`/`authenticated`. `rate_limit_hit` executável só por `service_role`. |
| Escalada de privilégio | `user_roles` sem grant de escrita para clientes. |
| Dados sensíveis | Ficha só visível à dona e a admins; consentimentos append-only (revogar = nova linha). |
| Validação | Zod no servidor em toda rota; corpo limitado a 64 KB. |
| CSRF | Rotas que alteram estado exigem `Origin` igual ao do site. |
| Anti-abuso | Rate limit por IP com hash salgado (IP nunca em claro), honeypot, tempo mínimo de preenchimento, limite de links. Fail-closed. |
| Open redirect | `safeNextPath` aceita só caminhos internos. |
| Cabeçalhos | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`; `X-Powered-By` removido. |
| Segredos | Somente no servidor. Nenhum `NEXT_PUBLIC_` carrega secret (verificado por varredura). `.env*` ignorado no git. |
| Logs | Sem conteúdo de ficha, texto de mensagens, telefone ou token. |
| Cache | `Cache-Control: private, no-store` em `/admin`, `/conta`, `/api`, `/auth` e telas de login. |
| IP do cliente | Vem de UM cabeçalho escolhido (`RATE_LIMIT_IP_HEADER`) e só é aceito se tiver formato de IP. |
| Limpeza | `purge_rate_limits()` poda janelas antigas (service_role). |
| Verificação | `npm run check:prod` (ambiente), CI (tipos, lint, testes, build, RLS, `npm audit`, varredura de segredos). |

**Decisão sobre CSP:** `script-src` e `style-src` usam `'unsafe-inline'` porque o Next.js injeta scripts inline e um CSP com nonce forçaria renderização dinâmica em todas as páginas. Todo o resto é restrito. Endurecer com nonce é uma melhoria possível.

**Limitações conhecidas:** não houve pentest nem auditoria externa; `npm audit` não pôde ser executado no ambiente de desenvolvimento (sem rede) e roda no CI. Veja [PRODUCAO.md](PRODUCAO.md).

## Conteúdo de terceiros em /avaliacoes (Elfsight)
JavaScript de terceiros não roda na origem do site: o widget vive em um iframe `sandbox` sem `allow-same-origin` (`/widgets/elfsight-reviews.html`), só depois do clique do visitante, com CSP própria e mensagem de altura validada por `event.source`, origem opaca (`"null"`) e formato/limites estritos. Detalhes e pendências de validação: `docs/INTEGRATIONS.md`.
