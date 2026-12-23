-- Eén lopende timer per persoon. Uitvoeren na 22-weergaven.sql. Veilig om nogmaals uit te voeren.

create table if not exists public.timers (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  ticket_id  bigint not null references public.tickets (id) on delete cascade,
  started_at timestamptz not null default now()
);

alter table public.timers enable row level security;
