import { getSupabase } from './supabase.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDate(value) {
  return typeof value === 'string' && DATE_RE.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value
}

// Controleert een urenregel. partial = alleen meegestuurde velden.
export function parseEntry(body, { partial = false } = {}) {
  const out = {}
  if (!partial || 'work_date' in (body || {})) {
    if (!isDate(body?.work_date)) return { error: 'Ongeldige datum' }
    out.work_date = body.work_date
  }
  if (!partial || 'minutes' in (body || {})) {
    const m = Number(body?.minutes)
    if (!Number.isInteger(m) || m < 1 || m > 1440) return { error: 'Tijd moet tussen 1 minuut en 24 uur liggen' }
    out.minutes = m
  }
  if ('description' in (body || {})) {
    if (body.description !== null && typeof body.description !== 'string') return { error: 'Ongeldige omschrijving' }
    const d = (body.description || '').trim()
    if (d.length > 500) return { error: 'Omschrijving is te lang (max. 500 tekens)' }
    out.description = d || null
  }
  if ('billable' in (body || {})) {
    if (typeof body.billable !== 'boolean') return { error: 'Ongeldige waarde voor factureerbaar' }
    out.billable = body.billable
  }
  return { value: out }
}

// Totaal aantal minuten per ticket (voor de ticketlijst).
export async function minutesPerTicket() {
  const { data, error } = await getSupabase().from('time_entries').select('ticket_id, minutes')
  // Tabel nog niet aangemaakt (SQL nog niet uitgevoerd)? Dan zonder uren verder.
  if (error) {
    console.error('Uren ophalen mislukt:', error.message)
    return new Map()
  }
  const totals = new Map()
  for (const e of data || []) totals.set(e.ticket_id, (totals.get(e.ticket_id) || 0) + e.minutes)
  return totals
}

export function canEditEntry(user, entry) {
  return user.role === 'beheerder' || entry.user_id === user.id
}
