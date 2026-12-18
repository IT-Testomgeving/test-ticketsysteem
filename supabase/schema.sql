-- Eenmalig uitvoeren in Supabase: SQL Editor > New query > plakken > Run
create table if not exists public.tickets (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  status      text not null default 'Open'
              check (status in ('Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten')),
  priority    text not null default 'Normaal'
              check (priority in ('Laag', 'Normaal', 'Hoog', 'Kritiek')),
  created_at  timestamptz not null default now()
);

-- RLS aan zonder policies: de browser (anon-sleutel) kan niet bij de tabel,
-- alleen de Vercel-functies met de service-role-sleutel.
alter table public.tickets enable row level security;
