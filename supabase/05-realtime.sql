-- Live verversen: alleen ingelogde, actieve collega's mogen meeluisteren op het
-- privé-kanaal 'tickets'. Uitvoeren na 04-bijlagen.sql. Veilig om nogmaals uit te voeren.

create or replace function public.is_active_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and active
  );
$$;

revoke all on function public.is_active_member() from public;
grant execute on function public.is_active_member() to authenticated;

drop policy if exists "Actieve collega's ontvangen ticketseintjes" on realtime.messages;
create policy "Actieve collega's ontvangen ticketseintjes"
  on realtime.messages
  for select
  to authenticated
  using (realtime.topic() = 'tickets' and public.is_active_member());
