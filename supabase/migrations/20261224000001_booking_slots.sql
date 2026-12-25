-- =====================================================================
-- Horários disponíveis para agendamento (a admin publica; a cliente escolhe no formulário).
--
-- ADITIVA: cria 1 tabela, acrescenta 2 colunas NULÁVEIS em booking_requests e 1 índice único parcial.
-- Nada existente é apagado nem reescrito. Pode rodar de novo (idempotente).
-- * booking_slots: só a admin lê e escreve (RLS). A lista pública de horários livres é montada no servidor
--   (service_role), sem expor quem reservou.
-- * Um horário só pode ter UM pedido ativo: o índice único parcial impede reserva dupla (race) no banco.
--   Pedido cancelado libera o horário.
-- * A janela de 30 dias é aplicada pela API (fuso America/Sao_Paulo), não por constraint.
-- =====================================================================
create table if not exists public.booking_slots (
  id uuid primary key default gen_random_uuid(),
  slot_date date not null,
  slot_time time not null check (extract(second from slot_time) = 0),
  created_at timestamptz not null default now(),
  unique (slot_date, slot_time)
);
create index if not exists booking_slots_date_idx on public.booking_slots (slot_date);

alter table public.booking_slots enable row level security;

drop policy if exists booking_slots_admin_all on public.booking_slots;
create policy booking_slots_admin_all on public.booking_slots for all
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.booking_slots from anon, authenticated;
grant select, insert, delete on public.booking_slots to authenticated;

alter table public.booking_requests add column if not exists slot_id uuid references public.booking_slots(id) on delete set null;
alter table public.booking_requests add column if not exists preferred_time time;

create unique index if not exists booking_requests_slot_active_uniq
  on public.booking_requests (slot_id)
  where slot_id is not null and status <> 'cancelled';
