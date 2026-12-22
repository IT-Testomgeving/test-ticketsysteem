-- Teams-meldingen: onthouden welke SLA-waarschuwing al verstuurd is (geen dubbele berichten).
-- Uitvoeren na 20-agenda.sql. Veilig om nogmaals uit te voeren.

alter table public.tickets
  add column if not exists sla_alert_due   timestamptz,
  add column if not exists sla_alert_level text check (sla_alert_level is null or sla_alert_level in ('bijna', 'verlopen'));
