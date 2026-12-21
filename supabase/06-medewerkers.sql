-- Meldportaal: nieuwe rol 'medewerker'. Uitvoeren na 05-realtime.sql.
-- Veilig om nogmaals uit te voeren.

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('beheerder', 'ict', 'medewerker'));
