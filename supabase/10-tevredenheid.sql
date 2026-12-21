-- Klanttevredenheid per ticket (door ICT vastgelegd na afhandeling).
-- Uitvoeren na 09-sla-pauze-feestdagen.sql. Veilig om nogmaals uit te voeren.

alter table public.tickets
  add column if not exists satisfaction         text,
  add column if not exists satisfaction_comment text,
  add column if not exists satisfaction_at      timestamptz,
  add column if not exists satisfaction_by      uuid references public.profiles (id) on delete set null;

alter table public.tickets drop constraint if exists tickets_satisfaction_check;
alter table public.tickets
  add constraint tickets_satisfaction_check check (satisfaction is null or satisfaction in ('positief', 'negatief'));
alter table public.tickets drop constraint if exists tickets_satisfaction_comment_check;
alter table public.tickets
  add constraint tickets_satisfaction_comment_check check (satisfaction_comment is null or char_length(satisfaction_comment) <= 2000);
