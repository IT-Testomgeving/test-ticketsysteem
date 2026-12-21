# test-ticketsysteem
testomgeving voor ticketsysteem

## Vercel + Supabase

De map `frontend` draait op Vercel; de API staat in `frontend/api` (Vercel-functies)
en gebruikt Supabase (database, inloggen, opslag van bijlagen, realtime).
Op CT 101 draait dezelfde frontend met de Express-backend uit `backend`, zonder login
(daar regelt Nginx de toegang).

### Functies

- Alleen voor ICT: inloggen met e-mail/wachtwoord; rollen beheerder en ICT-medewerker
- Klanten en contactpersonen; elk ticket gaat over een klant
- Opmerkingen, interne notities en activiteitenlog per ticket
- Categorieën en deadlines (SLA) in werktijd ma-vr 8:30-17:00, zonder feestdagen; pauze bij 'Wacht op klant'
- Mijn tickets, filters, sorteren, bulkacties en CSV-export
- Tijdregistratie per ticket (factureerbaar/intern), pagina Uren met totalen en export
- Inventaris per klant met garantiebewaking, gekoppeld aan tickets
- Interne kennisbank met zoeken en suggesties bij tickets
- Terugkerende taken (werkdag/week/maand/jaar) via een dagelijkse Vercel Cron
- Dagelijkse back-up (JSON) naar een aparte privé GitHub-repository, plus export-knop voor beheerders
- Statistieken met grafieken
- Bijlagen (privé-opslag, max. 10 MB)
- Live verversen via Supabase Realtime
- E-mailmeldingen (aan zodra een verzendmethode is ingesteld)

### Database (in deze volgorde uitvoeren in de Supabase SQL Editor)

1. `supabase/tickets.sql`
2. `supabase/accounts.sql`
3. `supabase/02-opmerkingen-activiteit.sql`
4. `supabase/03-categorieen-sla.sql`
5. `supabase/04-bijlagen.sql`
6. `supabase/05-realtime.sql`
7. `supabase/06-medewerkers.sql`
8. `supabase/07-meldingen.sql`
9. `supabase/08-klanten.sql`
10. `supabase/09-sla-pauze-feestdagen.sql`
11. `supabase/10-tevredenheid.sql`
12. `supabase/11-tijdregistratie.sql`
13. `supabase/12-koppelingen.sql`
14. `supabase/13-inventaris.sql`
15. `supabase/14-kennisbank.sql`
16. `supabase/15-terugkerend.sql`

### Omgevingsvariabelen in Vercel

De Supabase-koppeling zet `SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_URL`, de sleutels en
`SUPABASE_SECRET_KEY` zelf. Voor e-mailmeldingen:

| Variabele | Waarde |
|---|---|
| `MAIL_PROVIDER` | `resend` of `smtp` (leeg = uit) |
| `MAIL_FROM` | bijv. `ICTmyday Tickets <tickets@ictmyday.nl>` |
| `RESEND_API_KEY` | bij `resend` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | bij `smtp` (poort 587 standaard) |
| `SITE_URL` | optioneel: adres voor links in e-mails |
| `CRON_SECRET` | lange willekeurige waarde; nodig voor de dagelijkse taak (terugkerende taken, back-up) |
| `BACKUP_GITHUB_REPO` | privé-repository voor de dagelijkse back-up, bijv. `IT-Testomgeving/ticketsysteem-backups` |
| `BACKUP_GITHUB_TOKEN` | fine-grained token met alleen *Contents: read and write* op die repository |
