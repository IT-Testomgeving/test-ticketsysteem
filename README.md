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
- Contracten per klant: type, looptijd, uurtarief, eigen reactie-/oplostijden en werktijden (ook 24/7)
- Strippenkaart per klant: uren bijkopen, saldo van factureerbare uren (mag negatief)
- Maandoverzicht per klant als PDF met logo: urenregels, bedragen en strippenkaart
- Licenties/abonnementen en domeinen per klant; SSL-certificaten worden dagelijks gecontroleerd; pagina "Verloopt binnenkort" (ook garantie)
- Sjablonen voor tickets (met checklist) en vaste teksten voor notities; checklists in tickets
- Overal zoeken met Ctrl+K (tickets, klanten, contactpersonen, apparaten, kennisbank, pagina's) en sneltoetsen (? voor de lijst)
- Agenda: klantbezoeken plannen bij tickets (weekweergave per collega) en een persoonlijke iCal-link voor Outlook
- Microsoft Teams: berichten bij kritieke tickets, (bijna) verlopen SLA en een lege strippenkaart, plus elke werkdag een ochtendsamenvatting
- Donkere modus (volgt Windows/telefoon of zelf kiezen, knop in de kop), compacte weergave en lettergrootte
- "Pak op", 10 seconden ongedaan maken (status, toewijzen, bulk, verwijderen), vastgepinde en recent bekeken tickets
- Kanban-bord: kolommen per status, slepen, rijen per collega (pagina Bord of wisselknop Lijst/Bord)
- Opgeslagen weergaven (filters) voor jezelf of gedeeld met het team
- Timer per persoon, screenshot plakken als bijlage, concepten van notities bewaren
- @collega noemen in notities, belletje met meldingen en desktopmeldingen
- Tickets samenvoegen (dubbel ticket gaat op in het andere, met verwijzing)
- Te installeren als app op pc en telefoon (PWA), menu inklapbaar op de telefoon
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
17. `supabase/16-contracten.sql`
18. `supabase/17-strippenkaart.sql`
19. `supabase/18-verloopdata.sql`
20. `supabase/19-sjablonen-checklists.sql`
21. `supabase/20-agenda.sql`
22. `supabase/21-teams.sql`
23. `supabase/22-weergaven.sql`
24. `supabase/23-timer.sql`
25. `supabase/24-inbox.sql`
26. `supabase/25-documentatie.sql`
27. `supabase/26-projecten.sql`
28. `supabase/27-facturatie.sql`
29. `supabase/28-afwezigheid.sql`
30. `supabase/29-auditlog.sql`
31. `supabase/30-labels.sql`
32. `supabase/31-werkbonnen.sql`

Stand op 24-12-2026: bestanden 1 t/m 32 zijn uitgevoerd in het Supabase-project `supabase-rose-pillar`.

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
| `TEAMS_WEBHOOK_URL` | webhook-URL van een Teams-werkstroom "Post to a channel when a webhook request is received" |

Na het wijzigen van variabelen: in Vercel één keer **Redeploy**, anders worden ze niet gebruikt.

### Dagelijkse taak en back-up instellen

De dagelijkse taak (Vercel Cron, `/api/cron/daily`, elke dag om 4:00 UTC) maakt de
terugkerende tickets aan en schrijft daarna een back-up.

1. De back-uprepository is `IT-Testomgeving/ticketsysteem-backups` (privé). Het
   ticketsysteem weigert te schrijven als die repository openbaar is.
2. Maak op GitHub een token: *Settings → Developer settings → Fine-grained tokens →
   Generate new token*.
   - Resource owner: **IT-Testomgeving**
   - Repository access: *Only select repositories* → **ticketsysteem-backups**
   - Permissions: **Contents: Read and write**, verder niets
   - Moet de organisatie het token goedkeuren, dan gebeurt dat bij de instellingen van
     IT-Testomgeving onder *Personal access tokens*.
3. Zet in Vercel (project `test-ticketsysteem-frontend`, Production) `CRON_SECRET`,
   `BACKUP_GITHUB_REPO` en `BACKUP_GITHUB_TOKEN`, en doe een **Redeploy**.
4. Test: log in als beheerder, ga naar *Instellingen → Dagelijkse taak* en klik op
   **Nu uitvoeren**. Er verschijnt een bestand
   `backups/JJJJ/MM/ticketsysteem-JJJJ-MM-DD.json` in de back-uprepository, en het
   logboek toont "backup: ok".

Een back-up bevat alle tabellen als JSON. De bijlagebestanden zelf staan in Supabase Storage
en zitten er niet in (alleen hun naam, grootte en ticket). Beheerders kunnen onder
Instellingen ook direct een volledige export downloaden.

Verloopt het token, dan staat er in het logboek "backup: fout". Maak dan een nieuw token
en vervang `BACKUP_GITHUB_TOKEN` in Vercel.

### Vercel-projecten

Alleen `test-ticketsysteem-frontend` is aan deze repository gekoppeld. De projecten
`test-ticketsysteem-q6w5`, `test-ticketsysteem-backend` en `test-ticketsysteem-backend-4wll`
zijn op 22-12-2026 losgekoppeld (ze bestaan nog), zodat een push maar één deploy kost.
Branches die beginnen met `feature-`, `fix-`, `release-` of `automatische-` krijgen geen
preview-deploy (zie `frontend/vercel.json`).
