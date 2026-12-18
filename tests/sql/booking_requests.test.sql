-- Teste da migração 20261218000001_booking_requests.sql em um Postgres DESCARTÁVEL (nunca o do projeto).
-- Pré-requisito: o esquema base (init_schema) e a migração de agendamento já aplicados no banco de teste.
-- Uso: psql -v ON_ERROR_STOP=1 -d banco_de_teste -f tests/sql/booking_requests.test.sql
-- Tudo roda numa transação revertida no final; cada verificação falha com "raise exception".
begin;

create or replace function pg_temp.fails(p_sql text) returns boolean language plpgsql as $$
begin execute p_sql; return false; exception when others then return true; end $$;
create or replace function pg_temp.expect(p_label text, p_ok boolean) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FALHOU [%]', p_label; end if;
  raise notice 'ok  %', p_label;
end $$;

insert into public.service_categories (slug, position, index_label, title, tagline, declared_option_count) values ('cat-t', 1, '01', 'Cat', 't', 0) on conflict do nothing;
insert into public.services (slug, category_slug, position, name, description, price_cents) values ('svc-t', 'cat-t', 1, 'Serviço T', 'd', 100) on conflict do nothing;

insert into public.booking_requests (name, email, phone, procedure_slug, preferred_date, period, contact_consent, consent_text_version)
values ('Maria Silva', 'maria@exemplo.com', '5511999999999', 'svc-t', current_date + 3, 'morning', true, 'v1');
select pg_temp.expect('protocolo AGD-AAAA-NNNNNN gerado',
  (select protocol ~ '^AGD-[0-9]{4}-[0-9]{6}$' and status = 'received' from public.booking_requests limit 1));

select pg_temp.expect('consentimento obrigatório', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','5511999999999',false,'v1')$q$));
select pg_temp.expect('telefone fora do padrão recusado', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','11999','t','v1')$q$));
select pg_temp.expect('período inválido recusado', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,period,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','5511999999999','madrugada',true,'v1')$q$));
select pg_temp.expect('status inválido recusado', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,status,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','5511999999999','x',true,'v1')$q$));
select pg_temp.expect('observações > 1000 recusadas', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,notes,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','5511999999999',repeat('x',1001),true,'v1')$q$));
select pg_temp.expect('procedimento inexistente recusado (FK)', pg_temp.fails($q$insert into public.booking_requests (name,email,phone,procedure_slug,contact_consent,consent_text_version) values ('Ana Souza','a@b.co','5511999999999','nao-existe',true,'v1')$q$));

-- Apagar o serviço não apaga o pedido (set null)
delete from public.services where slug = 'svc-t';
select pg_temp.expect('pedido sobrevive à remoção do serviço', (select procedure_slug is null from public.booking_requests limit 1));

-- notification_events: novo tipo aceito, tipos antigos mantidos, lixo recusado
insert into public.notification_events (kind, ref_table, ref_id, idempotency_key) values ('booking_new', 'booking_requests', gen_random_uuid(), 'k1');
insert into public.notification_events (kind, ref_table, ref_id, idempotency_key) values ('sac_new', 'sac_tickets', gen_random_uuid(), 'k2');
select pg_temp.expect('tipo de aviso inválido recusado', pg_temp.fails($q$insert into public.notification_events (kind, ref_table, ref_id, idempotency_key) values ('xyz','t',gen_random_uuid(),'k3')$q$));

-- Privilégios e RLS
select pg_temp.expect('anon não lê', not has_table_privilege('anon', 'public.booking_requests', 'select'));
select pg_temp.expect('authenticated só lê e atualiza (sem insert/delete)',
  has_table_privilege('authenticated', 'public.booking_requests', 'select,update')
  and not has_table_privilege('authenticated', 'public.booking_requests', 'insert')
  and not has_table_privilege('authenticated', 'public.booking_requests', 'delete'));
select pg_temp.expect('RLS ligada', (select relrowsecurity from pg_class where relname = 'booking_requests'));
select pg_temp.expect('2 políticas (select dono/admin, update admin)', (select count(*) = 2 from pg_policies where tablename = 'booking_requests'));

rollback;
