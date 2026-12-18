# ICTmyday Ticketsysteem

React + Tailwind (Vite) met een API als Vercel-functies en Supabase als database.

```
frontend/            ← Vercel-project (Root Directory)
  src/               React-app
  api/               Vercel-functies (/api/tickets, /api/health)
  vercel.json
supabase/schema.sql  tabel voor Supabase
```

## Publiceren op Vercel

1. **Supabase-tabel aanmaken** – open je Supabase-project, ga naar *SQL Editor*,
   plak de inhoud van `supabase/schema.sql` en klik *Run*.
2. **Project importeren** – in Vercel: *Add New → Project*, kies deze GitHub-repo
   en zet **Root Directory** op `frontend`. Framework wordt automatisch *Vite*.
3. **Omgevingsvariabelen** (Settings → Environment Variables):
   - `SUPABASE_URL` – Supabase → Project Settings → API → Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` – Supabase → Project Settings → API → `service_role`-sleutel

   Gebruik je de Supabase-koppeling uit de Vercel Marketplace, dan worden deze
   automatisch gezet.
4. **Deploy** – na elke push naar GitHub bouwt Vercel opnieuw.

De `service_role`-sleutel staat alleen in de Vercel-functies, nooit in de browser.

> Let op: er is nog geen inlog. Iedereen met de URL kan tickets zien en wijzigen.
> Zet in Vercel *Deployment Protection* aan of voeg inloggen toe voordat het echt live gaat.

## API

| Methode | Pad | Doel |
| --- | --- | --- |
| GET | `/api/tickets` | alle tickets |
| POST | `/api/tickets` | ticket aanmaken |
| PATCH | `/api/tickets/:id` | titel, omschrijving, prioriteit wijzigen |
| PATCH | `/api/tickets/:id/status` | status wijzigen |
| DELETE | `/api/tickets/:id` | ticket verwijderen |
| GET | `/api/health` | check |
