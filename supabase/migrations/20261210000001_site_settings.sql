-- =====================================================================
-- Configurações simples do site editáveis pelo admin (hoje: origem das avaliações).
--
-- ADITIVA e IDEMPOTENTE: cria public.site_settings. Nada existente é alterado ou removido.
-- Sem a tabela (ou sem linha), o site usa o padrão do código ("elfsight"). Leitura pública;
-- escrita só admin (public.is_admin()).
-- =====================================================================
create table if not exists public.site_settings (
  key        text primary key check (key in ('reviews_source')),
  value      text not null check (
    (key = 'reviews_source' and value in ('elfsight', 'google'))
  ),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

drop policy if exists site_settings_read on public.site_settings;
create policy site_settings_read on public.site_settings for select using (true);

drop policy if exists site_settings_admin_insert on public.site_settings;
create policy site_settings_admin_insert on public.site_settings for insert to authenticated
  with check (public.is_admin());
drop policy if exists site_settings_admin_update on public.site_settings;
create policy site_settings_admin_update on public.site_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;
