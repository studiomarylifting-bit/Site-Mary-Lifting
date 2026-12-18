-- Teste da função public.whatsapp_apply_event contra um Postgres DESCARTÁVEL (nunca o do projeto).
-- Pré-requisito: aplicar antes a migração 20261217000001_whatsapp_connection.sql no banco de teste
-- (que precisa ter os papéis anon/authenticated/service_role, public.is_admin() e a publicação supabase_realtime).
-- Uso: psql -v ON_ERROR_STOP=1 -d banco_de_teste -f tests/sql/whatsapp_apply_event.test.sql
-- Cada verificação falha com "raise exception". Tudo roda numa transação revertida no final.
begin;

create or replace function pg_temp.ev(p_id text, p_at timestamptz, p_status text, p_source text default 'webhook', p_phone text default null)
returns text language sql as $$
  select public.whatsapp_apply_event(p_id, p_at, 'inbox_test', 'Studio', p_status, null, p_phone, null, null, null, p_source)
$$;
create or replace function pg_temp.expect(p_label text, p_got text, p_want text)
returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then raise exception 'FALHOU [%]: esperado %, obtido %', p_label, p_want, p_got; end if;
  raise notice 'ok  %', p_label;
end $$;
create or replace function pg_temp.status() returns text language sql as $$ select status from public.whatsapp_connection where id = 1 $$;

delete from public.whatsapp_connection; delete from public.whatsapp_webhook_events;
select pg_temp.expect('primeiro evento aplicado', pg_temp.ev('e1', '2026-12-17 12:00:10+00', 'connected', 'webhook', '5511999999999'), 'applied');
select pg_temp.expect('estado connected', pg_temp.status(), 'connected');

-- 1. status desconhecido nunca sobrescreve (após connected, connecting e disconnected)
select pg_temp.expect('desconhecido após connected: ignorado', pg_temp.ev('u1', '2026-12-17 12:00:11+00', 'algo-novo'), 'ignored');
select pg_temp.expect('  estado preservado connected', pg_temp.status(), 'connected');
select pg_temp.expect('desconhecido (unknown) após connected', pg_temp.ev('u1b', '2026-12-17 12:00:11+00', 'unknown'), 'ignored');
select pg_temp.expect('desconhecido nulo', pg_temp.ev('u1c', '2026-12-17 12:00:11+00', null), 'ignored');
select pg_temp.expect('desconhecido vindo de ação local', pg_temp.ev('act_u', now(), 'xyz', 'local'), 'ignored');
select pg_temp.expect('connecting aplicado', pg_temp.ev('e2', '2026-12-17 12:00:20+00', 'connecting'), 'applied');
select pg_temp.expect('desconhecido após connecting: ignorado', pg_temp.ev('u2', '2026-12-17 12:00:21+00', 'algo-novo'), 'ignored');
select pg_temp.expect('  estado preservado connecting', pg_temp.status(), 'connecting');
select pg_temp.expect('disconnected aplicado', pg_temp.ev('e3', '2026-12-17 12:00:30+00', 'disconnected'), 'applied');
select pg_temp.expect('desconhecido após disconnected: ignorado', pg_temp.ev('u3', '2026-12-17 12:00:31+00', 'algo-novo'), 'ignored');
select pg_temp.expect('  estado preservado disconnected', pg_temp.status(), 'disconnected');
select pg_temp.expect('desconhecido não consome o id (não vira duplicado)', pg_temp.ev('u3', '2026-12-17 12:00:32+00', 'connected'), 'applied');

-- fonte inválida
select pg_temp.expect('fonte inválida ignorada', pg_temp.ev('x1', '2026-12-17 12:00:40+00', 'connected', 'outra'), 'ignored');

-- 2. duplicado, atrasado e igual (webhook x webhook)
select pg_temp.expect('duplicado', pg_temp.ev('u3', '2026-12-17 12:01:00+00', 'disconnected'), 'duplicate');
select pg_temp.expect('  duplicado não altera estado', pg_temp.status(), 'connected');
select pg_temp.expect('evento realmente antigo (webhook mais velho que o último)', pg_temp.ev('old1', '2026-12-17 11:00:00+00', 'disconnected'), 'stale');
select pg_temp.expect('  estado preservado após antigo', pg_temp.status(), 'connected');
select pg_temp.expect('evento com created_at igual ao último é aceito', pg_temp.ev('same1', '2026-12-17 12:00:32+00', 'hibernated'), 'applied');
select pg_temp.expect('  hibernated aplicado', pg_temp.status(), 'hibernated');

-- 3. ação local não avança last_event_at e sempre aplica
do $$
declare v_before timestamptz; v_after timestamptz;
begin
  select last_event_at into v_before from public.whatsapp_connection where id = 1;
  perform pg_temp.expect('ação local aplicada', pg_temp.ev('act_1', now(), 'connecting', 'local'), 'applied');
  select last_event_at into v_after from public.whatsapp_connection where id = 1;
  if v_before is distinct from v_after then raise exception 'FALHOU: ação local alterou last_event_at'; end if;
  raise notice 'ok  ação local não avança last_event_at';
end $$;

-- 4. diferença pequena de relógio após ação local: aceito dentro da tolerância de 30 s
select pg_temp.expect('webhook 10 s "antes" da ação local (skew pequeno): aplicado', pg_temp.ev('skew1', now() - interval '10 seconds', 'connected'), 'applied');
-- como last_event_at só avança com webhook, um webhook anterior ao anterior continua descartado
select pg_temp.expect('webhook mais velho que o último webhook: stale', pg_temp.ev('skew2', '2026-12-17 12:00:00+00', 'disconnected'), 'stale');

-- 5. evento realmente antigo em relação à ação local (> 30 s antes): descartado
delete from public.whatsapp_connection; delete from public.whatsapp_webhook_events;
select pg_temp.expect('ação local inicial', pg_temp.ev('act_2', now(), 'disconnected', 'local'), 'applied');
select pg_temp.expect('webhook 60 s antes da ação local: stale', pg_temp.ev('late1', now() - interval '60 seconds', 'connected'), 'stale');
select pg_temp.expect('  estado local preservado', pg_temp.status(), 'disconnected');
select pg_temp.expect('webhook 20 s antes da ação local: aplicado (tolerância)', pg_temp.ev('late2', now() - interval '20 seconds', 'connecting'), 'applied');
select pg_temp.expect('webhook com relógio da Orkesio adiantado: aplicado', pg_temp.ev('fut1', now() + interval '2 minutes', 'connected'), 'applied');

-- 6. telefone: some em disconnected; é mantido quando um evento não o traz
select pg_temp.expect('connected com telefone', pg_temp.ev('p1', now() + interval '3 minutes', 'connected', 'webhook', '351912345678'), 'applied');
select pg_temp.expect('connecting sem telefone mantém o anterior', pg_temp.ev('p2', now() + interval '4 minutes', 'connecting'), 'applied');
select pg_temp.expect('  telefone mantido', (select phone from public.whatsapp_connection where id = 1), '351912345678');
select pg_temp.expect('disconnected', pg_temp.ev('p3', now() + interval '5 minutes', 'disconnected'), 'applied');
select pg_temp.expect('  telefone limpo', coalesce((select phone from public.whatsapp_connection where id = 1), 'NULO'), 'NULO');

rollback;
