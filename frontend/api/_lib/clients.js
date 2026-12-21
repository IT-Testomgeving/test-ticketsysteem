import { getSupabase } from './supabase.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function text(value, max) {
  if (value === undefined) return { skip: true }
  if (value === null) return { value: null }
  if (typeof value !== 'string') return { error: true }
  const trimmed = value.trim()
  if (trimmed.length > max) return { error: true }
  return { value: trimmed || null }
}

// Controleert klantvelden. partial = alleen meegestuurde velden (bij wijzigen).
export function parseClient(body, { partial = false } = {}) {
  const out = {}
  const fields = { name: 120, client_number: 30, email: 254, phone: 40, address: 300, notes: 5000 }

  for (const [field, max] of Object.entries(fields)) {
    const r = text(body?.[field], max)
    if (r.error) return { error: `Ongeldige waarde voor ${field}` }
    if (!r.skip) out[field] = r.value
  }

  if (!partial || 'name' in out) {
    if (!out.name) return { error: 'Naam van de klant is verplicht' }
  }
  if (out.email && !EMAIL_RE.test(out.email)) return { error: 'Ongeldig e-mailadres' }

  if (body && 'active' in body) {
    if (typeof body.active !== 'boolean') return { error: 'Ongeldige waarde voor actief' }
    out.active = body.active
  }

  return { value: out }
}

export function parseContact(body, { partial = false } = {}) {
  const out = {}
  const fields = { name: 120, role: 80, email: 254, phone: 40 }

  for (const [field, max] of Object.entries(fields)) {
    const r = text(body?.[field], max)
    if (r.error) return { error: `Ongeldige waarde voor ${field}` }
    if (!r.skip) out[field] = r.value
  }

  if (!partial || 'name' in out) {
    if (!out.name) return { error: 'Naam van de contactpersoon is verplicht' }
  }
  if (out.email && !EMAIL_RE.test(out.email)) return { error: 'Ongeldig e-mailadres' }

  return { value: out }
}

// Controleert klant + contactpersoon voor een ticket.
// undefined = niet meegestuurd (niets wijzigen), null = leegmaken.
export async function checkTicketClient(clientId, contactId, current = {}) {
  const supabase = getSupabase()
  const result = {}

  if (clientId !== undefined) {
    if (clientId === null || clientId === '') {
      result.client_id = null
    } else {
      const id = Number(clientId)
      if (!Number.isSafeInteger(id) || id < 1) return { error: 'Ongeldige klant' }
      const { data, error } = await supabase.from('clients').select('id, active').eq('id', id).maybeSingle()
      if (error) throw error
      if (!data) return { error: 'Klant niet gevonden' }
      // Een gearchiveerde klant mag blijven staan, maar niet opnieuw gekozen worden.
      if (!data.active && current.client_id !== id) return { error: 'Deze klant is gearchiveerd' }
      result.client_id = id
    }
  }

  const finalClient = 'client_id' in result ? result.client_id : current.client_id ?? null

  if (contactId !== undefined) {
    if (contactId === null || contactId === '') {
      result.contact_id = null
    } else {
      const id = Number(contactId)
      if (!Number.isSafeInteger(id) || id < 1) return { error: 'Ongeldige contactpersoon' }
      const { data, error } = await supabase.from('client_contacts').select('id, client_id').eq('id', id).maybeSingle()
      if (error) throw error
      if (!data || data.client_id !== finalClient) return { error: 'Contactpersoon hoort niet bij deze klant' }
      result.contact_id = id
    }
  } else if ('client_id' in result && result.client_id !== (current.client_id ?? null)) {
    // Andere klant gekozen zonder contactpersoon: oude contactpersoon loskoppelen.
    result.contact_id = null
  }

  return { value: result }
}
