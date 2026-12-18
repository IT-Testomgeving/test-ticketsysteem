# ICTmyday Ticketsysteem

React + Tailwind (Vite) als frontend en een Express-API op Supabase, samen gepubliceerd
als één Vercel-project met [Services](https://vercel.com/docs/services) (bèta).

```
vercel.json          services + publieke routes
frontend/            service "frontend" (Vite, React) → /
backend/             service "backend" (Express)      → /api/*
  src/app.js         Express-app (entrypoint voor Vercel)
  src/server.js      alleen lokaal: npm start
supabase/schema.sql  tabel voor Supabase
```

De browser roept `/api/...` aan op hetzelfde domein; Vercel stuurt dat naar de backend.
Er zijn geen bindings nodig: de frontend is een statische site en praat niet server-side met de backend.

## Publiceren op Vercel

1. **Supabase-tabel aanmaken** – Supabase → *SQL Editor* → inhoud van `supabase/schema.sql` → *Run*.
2. **Project** – importeer de repo in Vercel en laat **Root Directory leeg** (de hoofdmap),
   zodat `vercel.json` met de services gevonden wordt.
3. **Omgevingsvariabelen** (Settings → Environment Variables), gebruikt door de backend:
   - `SUPABASE_URL` – Supabase → Project Settings → API → Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` – Supabase → Project Settings → API → `service_role`-sleutel
4. **Deploy** – via Git of `vercel deploy` vanuit de hoofdmap.

Lokaal alles samen draaien: `vercel dev` in de hoofdmap.

De `service_role`-sleutel staat alleen in de backend, nooit in de browser.

> Let op: er is nog geen inlog. Laat Vercel *Deployment Protection* aan of voeg inloggen toe
> voordat het echt openbaar gaat.

## API

| Methode | Pad | Doel |
| --- | --- | --- |
| GET | `/api/tickets` | alle tickets |
| POST | `/api/tickets` | ticket aanmaken |
| PATCH | `/api/tickets/:id` | titel, omschrijving, prioriteit wijzigen |
| PATCH | `/api/tickets/:id/status` | status wijzigen |
| DELETE | `/api/tickets/:id` | ticket verwijderen |
| GET | `/api/health` | check |
