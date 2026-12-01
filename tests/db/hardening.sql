-- Endurecimento (migration 20261130000001): purge_rate_limits só para service_role.
\set ON_ERROR_STOP off
insert into public.rate_limits(key, window_start, hits) values ('t:velho', now() - interval '5 days', 3), ('t:novo', now(), 1) on conflict do nothing;
select tt.expect('purge: anon NÃO executa', tt.try('anon',null,$q$select public.purge_rate_limits()$q$), 'ERRO:42501');
select tt.expect('purge: authenticated NÃO executa', tt.try('authenticated','00000000-0000-0000-0000-0000000000bb',$q$select public.purge_rate_limits()$q$), 'ERRO:42501');
select tt.expect('purge: service_role executa', tt.try('service_role',null,$q$select public.purge_rate_limits()$q$), 'ok:1');
select tt.expect('purge: apagou só o antigo', (select case when (select count(*) from public.rate_limits where key='t:velho')=0 and (select count(*) from public.rate_limits where key='t:novo')=1 then 'ok:1' else 'ERRO' end), 'ok:1');
