import { createClient } from '@supabase/supabase-js'

// Gedeelde hulpfuncties voor de API-routes (mappen met _ worden geen route op Vercel).

export const STATUSES = ['Open', 'In behandeling', 'Wacht op klant', 'Opgelost', 'Gesloten']
export const PRIORITIES = ['Laag', 'Normaal', 'Hoog', 'Kritiek']

let client

export function getSupabase() {
  if (client) return client

  // De Supabase-koppeling van Vercel zet deze variabelen automatisch.
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY

  if (!url || !key) {
    throw new Error('SUPABASE_URL of SUPABASE_SERVICE_ROLE_KEY ontbreekt')
  }

  client = createClient(url, key, { auth: { persistSession: false } })
  return client
}

export function readBody(req) {
  try {
    const body = req.body
    if (typeof body === 'string') return JSON.parse(body)
    return body && typeof body === 'object' ? body : {}
  } catch {
    return null
  }
}

export function parseId(value) {
  const id = Number(value)
  return Number.isSafeInteger(id) && id >= 1 ? id : null
}

export function methodNotAllowed(res, allowed) {
  res.setHeader('Allow', allowed.join(', '))
  return res.status(405).json({ error: 'Methode niet toegestaan' })
}

export function dbError(res, err) {
  console.error('Databasefout:', err?.message || err)
  return res.status(500).json({ error: 'Databasefout' })
}
