# Produção: o que falta e como publicar

Estado em 30/11/2026. **Nada foi publicado em produção** e nenhuma migration foi executada por mim no seu Supabase.
Rode `npm run check:prod` com as variáveis do ambiente final: ele lista o que falta (sem mostrar valores) e sai com erro se houver falha.

## 1. Só você pode fazer (bloqueia a publicação)
| # | Item | Como |
|---|---|---|
| 1 | **Banco** | No SQL Editor do Supabase, nesta ordem: `20261121000001_init_schema`, `20261122000001_catalog_storage`, `20261122000002_image_path_filenames`, `20261124000001_site_images`, `20261124000002_catalog_admin`, `20261130000001_hardening`, depois `supabase/seed.sql`. Todas são idempotentes. |
| 2 | **Usuários** | Editar e rodar `supabase/create_users.sql` (admin Marina Silva e um cliente). Trocar as senhas no primeiro acesso. |
| 3 | **Variáveis de ambiente** | No provedor de hospedagem (nunca no git). Lista abaixo. |
| 4 | **Uazapi** | `UAZAPI_BASE_URL`, `UAZAPI_TOKEN` (token da instância), `UAZAPI_STUDIO_PHONE`. Depois abrir `/admin/integracoes` e clicar em **Enviar mensagem de teste**. |
| 5 | **Google Places** | `GOOGLE_MAPS_API_KEY` e `GOOGLE_PLACE_ID`; restringir a chave à "Places API (New)" no Google Cloud. |
| 6 | **Dados legais (LGPD)** | `NEXT_PUBLIC_LEGAL_*`. A página mostra "a definir" enquanto estiver vazio. **Revisão jurídica** de Privacidade, Termos e textos de consentimento (e das traduções). |
| 7 | **Domínio e HTTPS** | Apontar o domínio, definir `NEXT_PUBLIC_SITE_URL=https://seudominio`. |
| 8 | **Supabase Auth** | Authentication > URL Configuration: *Site URL* e *Redirect URLs* (`https://seudominio/auth/callback`). Ativar confirmação de e-mail. Senha mínima 8+ e, se o plano permitir, bloqueio de senhas vazadas. Ligar **CAPTCHA** (Turnstile/hCaptcha) no cadastro. Ativar **MFA (TOTP)** para a conta admin. |
| 9 | **E-mail** | Configurar SMTP próprio (o e-mail padrão do Supabase é só para testes e tem limite baixo) e traduzir os modelos de e-mail. |
| 10 | **Backups** | Confirmar no seu plano do Supabase se há backup diário/PITR restaurável; testar uma restauração. |
| 11 | **Rodar na sua máquina** | `npm ci && npm run verify && npm run test:e2e && npm run test:db && npm audit --omit=dev`. **Nunca foram executados no ambiente onde o código foi escrito** (sem rede). |
| 12 | **Olhar no navegador** | Celular real e desktop, claro e escuro, 4 idiomas; Lighthouse/acessibilidade. Nada foi verificado visualmente. |
| 13 | **Traduções** | Foram feitas por IA: revisão por falante fluente (en/es/it). |
| 14 | **Staging** | Recomendado: um segundo projeto Supabase para testar antes de produção. |

### Variáveis de ambiente
| Variável | Onde | Obrigatória |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | público | sim |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | público (a anon é pública por desenho, protegida por RLS) | sim |
| `SUPABASE_SERVICE_ROLE_KEY` | **só servidor** | sim |
| `RATE_LIMIT_SALT` (32+ caracteres) | só servidor | sim |
| `RATE_LIMIT_IP_HEADER` | só servidor | recomendado |
| `UAZAPI_BASE_URL`, `UAZAPI_TOKEN`, `UAZAPI_STUDIO_PHONE` | só servidor | para os avisos |
| `GOOGLE_MAPS_API_KEY`, `GOOGLE_PLACE_ID` | só servidor | para avaliações |
| `NEXT_PUBLIC_LEGAL_CONTROLLER_NAME/DOCUMENT/PRIVACY_EMAIL` (+ `DPO_NAME`, `RETENTION_INTAKE`) | público por natureza | sim (LGPD) |

## 2. O que já está pronto (feito e testado onde foi possível)
- **Segurança de aplicação:** cabeçalhos (CSP, HSTS, COOP, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), `no-store` nas áreas logadas e APIs, CSRF por `Origin`, validação Zod, limite de corpo, rate limit por IP com hash salgado (falha fechada) e poda automática, honeypot, autorização real no servidor (papel lido do banco) + RLS nas tabelas, `getUser()` no middleware, redirecionamento seguro, resposta genérica (sem enumeração de usuários), service role só em código de servidor.
- **Uploads do admin:** formato verificado pelos bytes (SVG/HTML recusados), 4 MB, caminho validado, RLS e Storage só para admin.
- **Banco:** RLS em todas as tabelas; **90 testes de permissão aprovados** em PostgreSQL descartável (anon, cliente, admin, service_role).
- **Segredos:** nenhum no repositório nem no histórico do git (varredura de chaves/JWT/`.env`); `.env*` ignorados; nenhum `NEXT_PUBLIC_` carrega segredo (conferido por `check:prod` e CI).
- **Uazapi pronta para receber os dados:** variáveis validadas (https obrigatório em produção), cliente com timeout e reenvio só para falhas transitórias, idempotência, mensagens minimizadas, tela `/admin/integracoes` (situação, teste, reenvio, histórico) com limite de uso.
- **Operação:** `GET /api/health` para monitor de uptime; CI no GitHub (tipos, lint, testes, build, banco, `npm audit`, varredura de segredos); Dependabot semanal.

## 3. Riscos conhecidos (aceitos ou a decidir)
- **CSP com `'unsafe-inline'`** em script/estilo (Next injeta scripts inline). Endurecer com *nonce* exige ajustes e teste real em navegador; fica como melhoria.
- **`npm audit` não rodou aqui** (sem rede). O CI roda a cada PR e bloqueia vulnerabilidades altas.
- **Uazapi usa WhatsApp Web (não oficial):** use um número dedicado ao Studio e baixo volume (já é só aviso administrativo) para reduzir risco de bloqueio. A resposta da API nunca foi vista com instância real; o teste do painel valida.
- **IP do cliente:** só vale se o seu proxy sobrescreve o cabeçalho escolhido em `RATE_LIMIT_IP_HEADER`. Sem isso, qualquer um forja o IP e burla os limites.
- **Itens novos do catálogo** aparecem só em português nos outros idiomas.
- **Retenção/exclusão de dados (LGPD)** não é automática: defina o prazo e o processo.
- **Sem pentest nem auditoria externa.**
- **Sem cookies de análise:** só sessão, idioma e tema (essenciais). Se adicionar analytics/pixel, será preciso banner de consentimento.
