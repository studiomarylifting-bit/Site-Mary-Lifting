# Keep-alive do Supabase

Rotina diária que faz **uma leitura mínima** no banco, para o projeto do plano gratuito não ficar sem atividade.
Isolada do resto do site: não cria registros, não altera tabelas, não usa o navegador.

## Como funciona

| Peça | Arquivo |
|---|---|
| Rota protegida `GET /api/maintenance/heartbeat` | `src/app/api/maintenance/heartbeat/route.ts` |
| Autorização (comparação em tempo constante) e consulta com tempo limite | `src/server/maintenance/heartbeat.ts` |
| Agendamento (Vercel Cron) | `vercel.json` |
| `/api/maintenance/` fora do middleware de sessão | `src/middleware.ts` (matcher) |
| Testes | `tests/unit/heartbeat.test.ts` |

- **Autenticação:** `Authorization: Bearer <segredo>`. Aceita `SUPABASE_KEEPALIVE_SECRET` **ou** `CRON_SECRET`
  (a Vercel só envia automaticamente o `CRON_SECRET`). Segredo ausente ou com menos de 16 caracteres = nada é autorizado.
  Sem segredo válido: `401`, sem tocar no banco e sem explicar o motivo.
- **Consulta:** `select slug from service_categories limit 1`, com a service role **só no servidor**, tempo limite de 8 s.
- **Respostas:** `200 {ok, at, durationMs}` · `401` não autorizado · `503 not_configured` (faltam variáveis do Supabase) ·
  `503 db_unavailable` · `504 timeout`. Nada interno do banco vai na resposta.
- **Log (servidor):** uma linha JSON por execução: `{"event":"supabase_heartbeat","at","ok","durationMs","reason","detail"}`.
  Nunca contém segredo nem token. Na Vercel: *Logs* ou *Observability > Schedules > Cron Jobs > View Logs*, filtrando por
  `/api/maintenance/heartbeat`.

## Frequência

`0 11 * * *` = 11:00 UTC = **08:00 de Brasília** (sem horário de verão no Brasil). Na Vercel **Hobby** o cron só pode rodar
**1 vez por dia** e pode disparar **a qualquer momento dentro da hora marcada** (08:00 a 08:59). Não há retentativa se falhar,
e o cron **só roda no deploy de produção**.

## Configuração (uma vez)

1. Gere um valor aleatório de 16+ caracteres (letras e números).
2. Na Vercel, *Settings > Environment Variables* (**Production**), crie com o **mesmo valor**:
   `SUPABASE_KEEPALIVE_SECRET` e `CRON_SECRET`. Nunca com prefixo `NEXT_PUBLIC_`.
3. Confirme que `SUPABASE_SERVICE_ROLE_KEY` e `NEXT_PUBLIC_SUPABASE_URL` já estão definidas.
4. Faça um **redeploy de produção** (o cron e o `CRON_SECRET` são lidos no deploy).
5. Teste à mão: `curl.exe -i -H "Authorization: Bearer SEU_SEGREDO" https://SEU-DOMINIO/api/maintenance/heartbeat`
   (deve dar `200`; sem o cabeçalho, `401`). Em *Schedules > Cron Jobs* dá para ver o job e executá-lo.

### Alternativa (se sair do Vercel Hobby ou quiser redundância)

Um workflow do GitHub Actions com `schedule` diário chamando a mesma rota com `Authorization: Bearer ${{ secrets.SUPABASE_KEEPALIVE_SECRET }}`
(`curl --fail`). Não está incluído para não duplicar a rotina; peça se quiser.

## Isso realmente evita a pausa? (verificado na documentação)

Fonte: [Supabase, Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing) e
[Vercel, Cron Jobs](https://vercel.com/docs/cron-jobs/usage-and-pricing).

- Projetos do plano **Free** são pausados quando têm **pouca atividade de banco em 7 dias**; o Supabase avisa por e-mail
  cerca de uma semana antes. Um projeto pausado pode ser restaurado por até 1 ano.
- A documentação diz que **poucas requisições por dia, ao longo da semana, costumam bastar**, e que fazer chamadas de API ao
  projeto gera atividade. **Não define um limite numérico exato.**
- Conclusão: 1 consulta por dia **provavelmente** conta e é o que a própria documentação indica, mas **o Supabase não
  garante isso** e pode mudar o critério. Se o site tiver tráfego real, as próprias visitas também contam.
- **Limites que o código não resolve:** o critério e as regras do plano são do Supabase; o horário do cron Hobby varia dentro da hora;
  se a Vercel falhar uma entrega, não há nova tentativa (rodadas perdidas são raras, e a janela de 7 dias tolera algumas);
  o plano gratuito tem outras restrições (cotas, sem backups diários etc.).
- **Garantia total:** só o plano Pro do Supabase não pausa por inatividade.
- **Como monitorar:** olhe os logs do cron de vez em quando e fique atento ao e-mail de aviso de pausa do Supabase.
