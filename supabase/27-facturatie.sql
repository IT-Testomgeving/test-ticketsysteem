-- Facturatie: urenregels markeren als gefactureerd (met factuurnummer), zodat ze niet twee keer worden gefactureerd.
-- Uitvoeren na 26-projecten.sql. Veilig om nogmaals uit te voeren.

alter table public.time_entries add column if not exists invoiced_at timestamptz;
alter table public.time_entries add column if not exists invoice_ref text check (invoice_ref is null or char_length(invoice_ref) <= 60);
alter table public.time_entries add column if not exists invoiced_by uuid references public.profiles (id) on delete set null;
create index if not exists time_entries_invoiced_idx on public.time_entries (invoiced_at);
