-- =====================================================================
-- Pedidos de agendamento (formulário próprio em /agendamento).
--
-- ADITIVA: cria 1 sequência + 1 tabela e AMPLIA (não remove nada) o CHECK de notification_events.kind
-- para aceitar 'booking_new'. Nada existente é apagado nem reescrito.
-- * Insert só pelo servidor (service_role, após validação + rate limit + anti-spam).
-- * Leitura: a própria cliente (se logada) e o admin. Atualização (status): só admin.
-- * O pedido é uma PREFERÊNCIA de data/período; a confirmação vem do Studio. Sem dados de saúde
--   (a ficha de saúde continua separada, em intake_forms).
-- =====================================================================
create sequence if not exists public.booking_protocol_seq start 1;

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  protocol text not null unique
    default ('AGD-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.booking_protocol_seq')::text, 6, '0')),
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) between 5 and 254),
  phone text not null check (phone ~ '^55[0-9]{10,11}$'),
  procedure_slug text references public.services(slug) on delete set null,
  preferred_date date,
  period text check (period is null or period in ('morning', 'afternoon', 'evening')),
  notes text check (notes is null or char_length(notes) <= 1000),
  contact_consent boolean not null check (contact_consent = true),
  consent_text_version text not null,
  status text not null default 'received' check (status in ('received', 'contacted', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists booking_requests_status_idx on public.booking_requests (status, created_at desc);
create index if not exists booking_requests_user_idx on public.booking_requests (user_id, created_at desc);

drop trigger if exists booking_requests_updated on public.booking_requests;
create trigger booking_requests_updated before update on public.booking_requests
  for each row execute function public.set_updated_at();

alter table public.booking_requests enable row level security;

drop policy if exists booking_select on public.booking_requests;
create policy booking_select on public.booking_requests for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists booking_admin_update on public.booking_requests;
create policy booking_admin_update on public.booking_requests for update
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.booking_requests from anon, authenticated;
grant select, update on public.booking_requests to authenticated;

-- Novo tipo de aviso ao Studio (aumenta a lista permitida; não remove nenhum valor).
alter table public.notification_events drop constraint if exists notification_events_kind_check;
alter table public.notification_events add constraint notification_events_kind_check
  check (kind in ('sac_new', 'intake_submitted', 'feedback_new', 'privacy_request_new', 'booking_new'));
