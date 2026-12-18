import { createClient } from '@supabase/supabase-js'

let client

// De service-role-sleutel blijft op de server (Vercel-functies) en komt nooit in de browser.
export function db() {
  if (!client) {
    const url = process.env.SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error('SUPABASE_URL of SUPABASE_SERVICE_ROLE_KEY ontbreekt')
    client = createClient(url, key, { auth: { persistSession: false } })
  }
  return client
}
