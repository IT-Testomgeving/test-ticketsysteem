-- Accountsysteem (alleen Vercel + Supabase). Eenmalig uitvoeren in de Supabase SQL Editor,
-- NA supabase/tickets.sql. Veilig om nogmaals uit te voeren.

-- 1. Profielen: wie mag inloggen en met welke rol.
--    Het account zelf (e-mail, wachtwoord) staat in auth.users van Supabase.
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null unique,
  full_name  text not null default '' check (char_length(full_name) <= 100),
  role       text not null default 'ict' check (role in ('beheerder', 'ict')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Alleen de API (met de service-role-sleutel) kan erbij.
alter table public.profiles enable row level security;

-- 2. Per ticket bijhouden wie het aanmaakte, aan wie het is toegewezen en wie het laatst wijzigde.
alter table public.tickets
  add column if not exists created_by  uuid references public.profiles (id) on delete set null,
  add column if not exists assigned_to uuid references public.profiles (id) on delete set null,
  add column if not exists updated_by  uuid references public.profiles (id) on delete set null,
  add column if not exists updated_at  timestamptz;

create index if not exists tickets_assigned_to_idx on public.tickets (assigned_to);

-- 3. Eerste beheerder.
--    Nodig eerst thijn@ictmyday.nl uit via Authentication -> Users -> Invite user,
--    en voer daarna dit blok uit. Bestaat het account nog niet, dan gebeurt er niets.
insert into public.profiles (id, email, full_name, role)
select id, email, 'Thijn Vennink', 'beheerder'
from auth.users
where lower(email) = 'thijn@ictmyday.nl'
on conflict (id) do update set role = 'beheerder', active = true;
