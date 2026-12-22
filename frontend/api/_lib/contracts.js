import { getSupabase, PRIORITIES } from './supabase.js'
import { isDate } from './time.js'
import { loadIsOffDay } from './daysoff.js'
import { dueDateFor, responseDueFor, TIME_ZONE } from './sla.js'

export const CONTRACT_TYPES = ['Beheercontract', 'Strippenkaart', 'Nacalculatie', 'Overig']
export const CONTRACT_HOURS = ['kantoor', '24/7', 'aangepast']
const MAX_MINUTES = 60 * 24 * 60 // 60 dagen

// Datum (YYYY-MM-DD) in Nederlandse tijd voor een moment.
export function dateNL(moment) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(moment))
}

function parseMinutesMap(value, label) {
  if (value === null || value === undefined) return { value: {} }
  if (typeof value !== 'object' || Array.isArray(value)) return { error: `Ongeldige ${label}` }
  const out = {}
  for (const [key, v] of Object.entries(value)) {
    if (!PRIORITIES.includes(key)) return { error: `Ongeldige prioriteit in ${label}` }
    if (v === null || v === '') continue
    if (!Number.isInteger(v) || v < 1 || v > MAX_MINUTES) return { error: `Ongeldige ${label} voor ${key}` }
    out[key] = v
  }
  return { value: out }
}

// Controleert een contract. partial = alleen meegestuurde velden (bij wijzigen).
export function parseContract(body, { partial = false, current = {} } = {}) {
  const b = body || {}
  const out = {}
  const has = key => !partial || key in b

  if (has('name')) {
    const name = typeof b.name === 'string' ? b.name.trim() : ''
    if (!name || name.length > 120) return { error: 'Naam van het contract is verplicht (max. 120 tekens)' }
    out.name = name
  }
  if (has('type')) {
    if (!CONTRACT_TYPES.includes(b.type)) return { error: 'Ongeldig type contract' }
    out.type = b.type
  }
  if (has('start_date')) {
    if (!isDate(b.start_date)) return { error: 'Ongeldige startdatum' }
    out.start_date = b.start_date
  }
  if (has('end_date')) {
    if (b.end_date === null || b.end_date === '' || b.end_date === undefined) out.end_date = null
    else if (!isDate(b.end_date)) return { error: 'Ongeldige einddatum' }
    else out.end_date = b.end_date
  }
  const start = out.start_date ?? current.start_date
  const end = 'end_date' in out ? out.end_date : current.end_date
  if (start && end && end < String(start).slice(0, 10)) return { error: 'Einddatum ligt vóór de startdatum' }

  if (has('hourly_rate')) {
    if (b.hourly_rate === null || b.hourly_rate === '' || b.hourly_rate === undefined) out.hourly_rate = null
    else {
      const rate = Number(b.hourly_rate)
      if (!Number.isFinite(rate) || rate < 0 || rate > 100000) return { error: 'Ongeldig uurtarief' }
      out.hourly_rate = Math.round(rate * 100) / 100
    }
  }
  for (const [key, label] of [['response_minutes', 'reactietijd'], ['resolve_minutes', 'oplostijd']]) {
    if (has(key)) {
      const r = parseMinutesMap(b[key], label)
      if (r.error) return r
      out[key] = r.value
    }
  }
  if (has('hours')) {
    const hours = b.hours ?? 'kantoor'
    if (!CONTRACT_HOURS.includes(hours)) return { error: 'Ongeldige werktijden' }
    out.hours = hours
    if (hours === 'aangepast') {
      const ws = b.work_start, we = b.work_end
      if (!Number.isInteger(ws) || ws < 0 || ws > 1439) return { error: 'Ongeldig begin van de werktijd' }
      if (!Number.isInteger(we) || we < 1 || we > 1440 || we <= ws) return { error: 'Einde van de werktijd moet na het begin liggen' }
      const days = Array.isArray(b.work_days) ? [...new Set(b.work_days)].sort() : []
      if (!days.length || days.some(d => !Number.isInteger(d) || d < 1 || d > 7)) return { error: 'Kies minstens één werkdag' }
      if (typeof (b.holidays_off ?? true) !== 'boolean') return { error: 'Ongeldige waarde voor feestdagen' }
      Object.assign(out, { work_start: ws, work_end: we, work_days: days, holidays_off: b.holidays_off ?? true })
    } else {
      Object.assign(out, { work_start: null, work_end: null, work_days: null, holidays_off: hours === 'kantoor' })
    }
  }
  if (has('notes')) {
    if (b.notes !== null && b.notes !== undefined && typeof b.notes !== 'string') return { error: 'Ongeldige notities' }
    const notes = (b.notes || '').trim()
    if (notes.length > 2000) return { error: 'Notities zijn te lang (max. 2000 tekens)' }
    out.notes = notes || null
  }
  return { value: out }
}

export function normalizeContract(c) {
  return {
    ...c,
    start_date: String(c.start_date).slice(0, 10),
    end_date: c.end_date ? String(c.end_date).slice(0, 10) : null,
    hourly_rate: c.hourly_rate === null || c.hourly_rate === undefined ? null : Number(c.hourly_rate),
    response_minutes: c.response_minutes || {},
    resolve_minutes: c.resolve_minutes || {}
  }
}

// Alle contracten. enabled = false als de tabel nog niet bestaat (SQL 16 nog niet uitgevoerd).
export async function fetchContracts(clientId) {
  let query = getSupabase().from('client_contracts').select('*')
  if (clientId) query = query.eq('client_id', clientId)
  const { data, error } = await query
  if (error) {
    console.error('Contracten ophalen mislukt:', error.message)
    return { contracts: [], enabled: false }
  }
  return { contracts: (data || []).map(normalizeContract), enabled: true }
}

// Het contract dat op een datum geldt (bij overlap: de laatst begonnen).
export function activeContract(contracts, clientId, date) {
  if (!clientId) return null
  return contracts
    .filter(c => c.client_id === clientId && c.start_date <= date && (!c.end_date || c.end_date >= date))
    .sort((a, b) => (a.start_date < b.start_date ? 1 : a.start_date > b.start_date ? -1 : b.id - a.id))[0] || null
}

export async function loadSlaContext(clientId) {
  const [isOffDay, result] = await Promise.all([loadIsOffDay(), fetchContracts(clientId)])
  return { isOffDay, ...result }
}

// Deadlines voor een ticket: contract van de klant op de aanmaakdatum.
// Zonder contracttabel alleen due_at (de andere kolommen bestaan dan nog niet).
export function slaFields(ctx, { client_id, priority, created_at, sla_paused_minutes = 0 }) {
  const contract = activeContract(ctx.contracts, client_id ?? null, dateNL(created_at))
  const due_at = dueDateFor(priority, created_at, { pausedMinutes: sla_paused_minutes, isOffDay: ctx.isOffDay, contract })
  if (!ctx.enabled) return { due_at }
  return {
    due_at,
    contract_id: contract?.id ?? null,
    response_due_at: responseDueFor(priority, created_at, { isOffDay: ctx.isOffDay, contract })
  }
}
