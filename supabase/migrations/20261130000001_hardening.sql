-- =====================================================================
-- Endurecimento para produção. ADITIVA e IDEMPOTENTE (não apaga dados de negócio).
--
--  1) Limpeza da tabela de limites: public.rate_limits ganhava 1 linha por IP (hash) e
--     nunca era podada. purge_rate_limits() remove janelas antigas; o app a chama de vez em
--     quando (e dá para agendar com pg_cron, se quiser). Só service_role executa.
-- =====================================================================
create or replace function public.purge_rate_limits(p_older_than interval default interval '2 days')
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.rate_limits where window_start < now() - p_older_than;
  get diagnostics v_deleted = row_count;
  return v_deleted;
end $$;

revoke all on function public.purge_rate_limits(interval) from public, anon, authenticated;
grant execute on function public.purge_rate_limits(interval) to service_role;

-- Opcional (se a extensão pg_cron estiver ativa no projeto), 1x por dia às 03:30 UTC:
-- select cron.schedule('purge-rate-limits', '30 3 * * *', $$select public.purge_rate_limits()$$);
