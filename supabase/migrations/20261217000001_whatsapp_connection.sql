-- =====================================================================
-- Estado da conexão do WhatsApp (Orkesio), alimentado por webhook `inbox.status`.
--
-- ADITIVA e IDEMPOTENTE: cria 2 tabelas e 1 função novas. Nada existente é alterado ou removido.
-- * whatsapp_connection: UMA linha (id = 1) com o último estado conhecido. Leitura só admin (RLS).
--   qr_code / pair_code são credenciais temporárias de pareamento: o app as apaga quando a conexão
--   conclui, expira ou desconecta. Gravação só pelo servidor (service_role); não há policy de escrita.
-- * whatsapp_webhook_events: ids de eventos já processados (deduplicação). Sem policy = ninguém lê pelo cliente.
-- * whatsapp_apply_event(): aplica um evento de forma ATÔMICA (deduplica + descarta evento mais antigo que
--   o estado atual). Só service_role pode executá-la.
-- * Realtime: a tabela whatsapp_connection entra na publicação supabase_realtime para o painel
--   atualizar sem polling. O Realtime respeita a RLS (só admin recebe).
-- =====================================================================
create table if not exists public.whatsapp_connection (
  id            smallint primary key default 1 check (id = 1),
  inbox_id      text,
  inbox_name    text,
  status        text not null default 'unknown'
                check (status in ('unknown','disconnected','connecting','connected','hibernated')),
  reason        text,
  phone         text,
  qr_code       text,
  pair_code     text,
  banned_until  timestamptz,
  last_event_id text,
  last_event_at timestamptz,
  last_local_at timestamptz,
  updated_at    timestamptz not null default now()
);

create table if not exists public.whatsapp_webhook_events (
  event_id    text primary key,
  received_at timestamptz not null default now()
);
create index if not exists whatsapp_webhook_events_received_idx on public.whatsapp_webhook_events (received_at);

alter table public.whatsapp_connection enable row level security;
alter table public.whatsapp_webhook_events enable row level security;

drop policy if exists whatsapp_connection_admin_read on public.whatsapp_connection;
create policy whatsapp_connection_admin_read on public.whatsapp_connection
  for select to authenticated using (public.is_admin());

revoke all on public.whatsapp_connection from anon, authenticated;
grant select on public.whatsapp_connection to authenticated;
revoke all on public.whatsapp_webhook_events from anon, authenticated;

-- ORDENAÇÃO (estratégia e limites)
--  * Duas fontes: 'webhook' (evento da Orkesio, com created_at DELA) e 'local' (ação do painel / "Verificar agora",
--    estado lido agora pelo servidor do site). Os relógios são diferentes e NUNCA são comparados diretamente.
--  * last_event_at só avança com eventos de webhook: um evento de webhook é "atrasado" se seu created_at for
--    anterior ao último evento de webhook aplicado (mesmo relógio, mesma origem). Igual é aceito.
--  * last_local_at guarda a hora (do site) da última escrita local. Um evento de webhook só é descartado por causa
--    dela se for mais antigo que last_local_at menos 30 s (tolerância para diferença de relógio e latência de entrega).
--  * Limites: eventos reais com mais de 30 s de atraso relativo a uma ação local são descartados (vale o estado
--    local); diferença de relógio maior que 30 s pode descartar/aceitar um evento indevidamente; created_at com
--    precisão de segundo não distingue eventos do mesmo segundo (vale a ordem de chegada). Escrita local não
--    é comparada com webhook mais novo que ela (janela de milissegundos entre a consulta e a gravação).
--  * Status fora da lista conhecida é IGNORADO ('ignored'): nunca sobrescreve um estado válido.
alter table public.whatsapp_connection add column if not exists last_local_at timestamptz;

drop function if exists public.whatsapp_apply_event(text, timestamptz, text, text, text, text, text, text, text, timestamptz);

create or replace function public.whatsapp_apply_event(
  p_event_id   text,
  p_created_at timestamptz,
  p_inbox_id   text,
  p_inbox_name text,
  p_status     text,
  p_reason     text,
  p_phone      text,
  p_qr         text,
  p_pair       text,
  p_banned     timestamptz,
  p_source     text
) returns text
language plpgsql
set search_path = public
as $$
declare
  c_tolerance constant interval := interval '30 seconds';
  v_webhook boolean := (p_source = 'webhook');
  v_last_event timestamptz;
  v_last_local timestamptz;
  v_rows integer;
begin
  if p_source not in ('webhook', 'local') then
    return 'ignored';
  end if;
  if p_status is null or p_status not in ('disconnected', 'connecting', 'connected', 'hibernated') then
    return 'ignored';
  end if;

  if v_webhook then
    insert into public.whatsapp_webhook_events (event_id) values (p_event_id) on conflict do nothing;
    if not found then
      return 'duplicate';
    end if;
    delete from public.whatsapp_webhook_events where received_at < now() - interval '7 days';
  end if;

  -- Garante a linha e a serializa (dois eventos simultâneos não se atropelam).
  insert into public.whatsapp_connection (id) values (1) on conflict (id) do nothing;
  select last_event_at, last_local_at into v_last_event, v_last_local
    from public.whatsapp_connection where id = 1 for update;

  if v_webhook then
    if v_last_event is not null and p_created_at < v_last_event then
      return 'stale';
    end if;
    if v_last_local is not null and p_created_at < v_last_local - c_tolerance then
      return 'stale';
    end if;
  end if;

  update public.whatsapp_connection c set
    inbox_id      = p_inbox_id,
    inbox_name    = coalesce(p_inbox_name, c.inbox_name),
    status        = p_status,
    reason        = p_reason,
    phone         = case when p_status = 'disconnected' then null else coalesce(p_phone, c.phone) end,
    qr_code       = p_qr,
    pair_code     = p_pair,
    banned_until  = p_banned,
    last_event_id = case when v_webhook then p_event_id else c.last_event_id end,
    last_event_at = case when v_webhook then p_created_at else c.last_event_at end,
    last_local_at = case when v_webhook then c.last_local_at else now() end,
    updated_at    = now()
  where c.id = 1;

  get diagnostics v_rows = row_count;
  return case when v_rows > 0 then 'applied' else 'stale' end;
end;
$$;

revoke all on function public.whatsapp_apply_event(text, timestamptz, text, text, text, text, text, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.whatsapp_apply_event(text, timestamptz, text, text, text, text, text, text, text, timestamptz, text) to service_role;

-- Realtime (idempotente): só adiciona a tabela se ainda não estiver na publicação.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'whatsapp_connection'
     ) then
    alter publication supabase_realtime add table public.whatsapp_connection;
  end if;
end;
$$;
