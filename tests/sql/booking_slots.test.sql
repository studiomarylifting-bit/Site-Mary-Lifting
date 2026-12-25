-- Teste da migração 20261224000001_booking_slots.sql em um Postgres DESCARTÁVEL (nunca o do projeto).
-- Pré-requisito: init_schema + 20261218 (booking_requests) + 20261224 já aplicadas.
-- Uso: psql -v ON_ERROR_STOP=1 -d banco_de_teste -f tests/sql/booking_slots.test.sql
begin;
create or replace function pg_temp.fails(p_sql text) returns boolean language plpgsql as $$
begin execute p_sql; return false; exception when others then return true; end $$;
create or replace function pg_temp.expect(p_label text, p_ok boolean) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FALHOU [%]', p_label; end if;
  raise notice 'ok  %', p_label;
end $$;

insert into public.booking_slots (slot_date, slot_time) values (current_date + 2, '09:00'), (current_date + 2, '10:00');
select pg_temp.expect('horário duplicado recusado', pg_temp.fails($q$insert into public.booking_slots (slot_date, slot_time) values (current_date + 2, '09:00')$q$));
select pg_temp.expect('horário com segundos recusado', pg_temp.fails($q$insert into public.booking_slots (slot_date, slot_time) values (current_date + 3, '09:00:30')$q$));

insert into public.booking_requests (name,email,phone,slot_id,preferred_date,preferred_time,period,contact_consent,consent_text_version)
select 'Maria Silva','m@exemplo.com','5511999999999',id,slot_date,slot_time,'morning',true,'v1' from public.booking_slots where slot_time='09:00';
select pg_temp.expect('segundo pedido ativo no mesmo horário recusado', pg_temp.fails($q$
  insert into public.booking_requests (name,email,phone,slot_id,contact_consent,consent_text_version)
  select 'Ana Souza','a@exemplo.com','5511999999999',id,true,'v1' from public.booking_slots where slot_time='09:00'$q$));

update public.booking_requests set status='cancelled' where slot_id is not null;
select pg_temp.expect('horário liberado após cancelamento', not pg_temp.fails($q$
  insert into public.booking_requests (name,email,phone,slot_id,contact_consent,consent_text_version)
  select 'Ana Souza','a@exemplo.com','5511999999999',id,true,'v1' from public.booking_slots where slot_time='09:00'$q$));

delete from public.booking_slots where slot_time='09:00';
select pg_temp.expect('apagar horário não apaga o pedido (set null)',
  (select count(*) from public.booking_requests where slot_id is null and email='a@exemplo.com') = 1);

select pg_temp.expect('anon sem acesso à tabela', not has_table_privilege('anon','public.booking_slots','select'));
select pg_temp.expect('authenticated: select/insert/delete', has_table_privilege('authenticated','public.booking_slots','select') and has_table_privilege('authenticated','public.booking_slots','insert') and has_table_privilege('authenticated','public.booking_slots','delete'));
select pg_temp.expect('authenticated sem update', not has_table_privilege('authenticated','public.booking_slots','update'));
select pg_temp.expect('RLS ativa', (select relrowsecurity from pg_class where oid='public.booking_slots'::regclass));
rollback;
