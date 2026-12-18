import { attachDatabasePool } from '@vercel/functions'
import pg from 'pg'

// bigint (ticket-id) als getal teruggeven in plaats van tekst.
pg.types.setTypeParser(pg.types.builtins.INT8, Number)

const SCHEMA = `
  create table if not exists tickets (
    id          bigint generated always as identity primary key,
    title       text not null check (char_length(title) between 1 and 200),
    description text not null default '' check (char_length(description) <= 5000),
    status      text not null default 'Open'
                check (status in ('Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten')),
    priority    text not null default 'Normaal'
                check (priority in ('Laag', 'Normaal', 'Hoog', 'Kritiek')),
    created_at  timestamptz not null default now()
  );
  -- RLS aan zonder policies: de publieke Supabase-API (anon-sleutel) kan niet bij de tabel.
  alter table tickets enable row level security;
`

function connectionConfig() {
  // POSTGRES_URL zet de Supabase-koppeling van Vercel automatisch; DATABASE_URL als alternatief.
  const raw = process.env.POSTGRES_URL || process.env.DATABASE_URL
  if (!raw) throw new Error('POSTGRES_URL (of DATABASE_URL) ontbreekt')

  const url = new URL(raw)
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  // De Supabase-pooler gebruikt een eigen certificaatketen; versleutelen wel, keten niet controleren.
  url.searchParams.delete('sslmode')
  url.searchParams.delete('supa')
  return { connectionString: url.toString(), ssl: local ? false : { rejectUnauthorized: false }, max: 3 }
}

let pool
let ready

function getPool() {
  if (!pool) {
    pool = new pg.Pool(connectionConfig())
    // Sluit ongebruikte verbindingen netjes af voordat Vercel een functie-instantie pauzeert.
    attachDatabasePool(pool)
  }
  return pool
}

// Maakt de tabel één keer per instantie aan; de advisory lock voorkomt dat
// gelijktijdige instanties elkaar in de weg zitten.
function ensureSchema() {
  ready ??= (async () => {
    const client = await getPool().connect()
    try {
      await client.query('begin')
      await client.query('select pg_advisory_xact_lock(724501)')
      await client.query(SCHEMA)
      await client.query('commit')
    } catch (err) {
      await client.query('rollback').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  })().catch(err => {
    ready = undefined
    throw err
  })
  return ready
}

export async function query(text, params) {
  await ensureSchema()
  const { rows } = await getPool().query(text, params)
  return rows
}
