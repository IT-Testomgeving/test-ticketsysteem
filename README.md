# ICTmyday Ticketsysteem

React + Tailwind (Vite) als frontend en een Express-API op Postgres (Supabase), samen
gepubliceerd als één Vercel-project met [Services](https://vercel.com/docs/services) (bèta).

```
vercel.json          services + publieke routes
frontend/            service "frontend" (Vite, React) → /
backend/             service "backend" (Express)      → /api/*
  src/app.js         Express-app (entrypoint voor Vercel)
  src/db.js          Postgres-verbinding; maakt de tabel zelf aan
  src/server.js      alleen lokaal: npm start
```

De browser roept `/api/...` aan op hetzelfde domein; Vercel stuurt dat naar de backend.

## Publiceren op Vercel

1. **Database koppelen** – in het Vercel-project: *Storage* → *Supabase* (Marketplace) →
   aanmaken of bestaande kiezen → verbinden met dit project. Vercel zet dan `POSTGRES_URL` klaar.
   Eigen database? Zet zelf `POSTGRES_URL` (of `DATABASE_URL`) met de Postgres-verbindings-URL.
2. **Deploy** – opnieuw deployen. De tabel `tickets` wordt bij de eerste aanvraag
   automatisch aangemaakt (met RLS aan); handmatige SQL is niet nodig.
3. Root Directory van het project blijft **leeg** (hoofdmap), zodat `vercel.json` gebruikt wordt.

Lokaal alles samen draaien: `POSTGRES_URL=... vercel dev` in de hoofdmap.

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
