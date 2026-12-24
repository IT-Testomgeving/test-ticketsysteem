-- Vrije labels op tickets.
-- Uitvoeren na 29-auditlog.sql. Veilig om nogmaals uit te voeren.

alter table public.tickets add column if not exists labels text[] not null default '{}';
create index if not exists tickets_labels_idx on public.tickets using gin (labels);
