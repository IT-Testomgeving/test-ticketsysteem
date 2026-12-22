import crypto from 'node:crypto'
import { getSupabase, parseId } from './supabase.js'

const MAX_HOURS = 24

function isoMoment(value) {
  if (typeof value !== 'string' || !value) return null
  const t = Date.parse(value)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

// Controleert een bezoek. partial = alleen meegestuurde velden; current = bestaand bezoek.
export async function parseVisit(body, { partial = false, current = {} } = {}) {
  const b = body || {}
  const out = {}
  const has = key => !partial || key in b
  if (has('ticket_id')) {
    const id = parseId(b.ticket_id)
    if (!id) return { error: 'Kies een ticket' }
    const { data } = await getSupabase().from('tickets').select('id, client_id').eq('id', id).maybeSingle()
    if (!data) return { error: 'Ticket niet gevonden' }
    out.ticket_id = id
    out.client_id = data.client_id ?? null
  }
  if (has('user_id')) {
    if (typeof b.user_id !== 'string') return { error: 'Kies een collega' }
    const { data } = await getSupabase().from('profiles').select('id, active').eq('id', b.user_id).maybeSingle()
    if (!data || data.active === false) return { error: 'Collega niet gevonden' }
    out.user_id = b.user_id
  }
  for (const key of ['starts_at', 'ends_at']) {
    if (has(key)) {
      const m = isoMoment(b[key])
      if (!m) return { error: key === 'starts_at' ? 'Ongeldig begin' : 'Ongeldig einde' }
      out[key] = m
    }
  }
  const start = out.starts_at ?? current.starts_at
  const end = out.ends_at ?? current.ends_at
  if (start && end) {
    const ms = Date.parse(end) - Date.parse(start)
    if (ms <= 0) return { error: 'Het einde moet na het begin liggen' }
    if (ms > MAX_HOURS * 3600000) return { error: 'Een bezoek duurt maximaal 24 uur' }
  }
  for (const [key, max] of [['location', 300], ['notes', 2000]]) {
    if (key in b) {
      if (b[key] !== null && typeof b[key] !== 'string') return { error: `Ongeldige ${key}` }
      const v = (b[key] || '').trim()
      if (v.length > max) return { error: `${key === 'location' ? 'Locatie' : 'Notitie'} is te lang` }
      out[key] = v || null
    }
  }
  return { value: out }
}

// Andere bezoeken van dezelfde collega die overlappen.
export async function conflictsFor(visit, exceptId) {
  if (!visit.user_id) return []
  const { data } = await getSupabase().from('visits').select('id, ticket_id, starts_at, ends_at')
    .eq('user_id', visit.user_id).lt('starts_at', visit.ends_at).gt('ends_at', visit.starts_at)
  return (data || []).filter(v => v.id !== exceptId)
}

// ---------- iCal ----------

export const hashToken = token => crypto.createHash('sha256').update(token).digest('hex')
export const newToken = () => crypto.randomBytes(24).toString('base64url')

function icsText(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}
const icsTime = iso => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

// Regels langer dan 75 bytes vouwen (RFC 5545).
function fold(line) {
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const parts = []
  let current = ''
  for (const ch of line) {
    if (Buffer.byteLength(current + ch, 'utf8') > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = ''
    }
    current += ch
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function buildIcs({ name, visits, site, now = new Date() }) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ICTmyday//Ticketsysteem//NL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(name)}`, 'X-WR-TIMEZONE:Europe/Amsterdam', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'
  ]
  for (const v of visits) {
    const url = v.ticket_id ? `${site}/#ticket-${v.ticket_id}` : site
    const summary = `Bezoek ${v.client_name || 'klant'}${v.ticket_id ? ` – #${v.ticket_id} ${v.ticket_title || ''}` : ''}`.trim()
    const description = [v.notes, v.contact ? `Contact: ${v.contact}` : null, `Ticket: ${url}`].filter(Boolean).join('\n')
    lines.push(
      'BEGIN:VEVENT',
      `UID:bezoek-${v.id}@ictmyday-tickets`,
      `DTSTAMP:${icsTime(now)}`,
      `DTSTART:${icsTime(v.starts_at)}`,
      `DTEND:${icsTime(v.ends_at)}`,
      `SUMMARY:${icsText(summary)}`,
      ...(v.location ? [`LOCATION:${icsText(v.location)}`] : []),
      `DESCRIPTION:${icsText(description)}`,
      `URL:${url}`,
      ...(v.updated_at || v.created_at ? [`LAST-MODIFIED:${icsTime(v.updated_at || v.created_at)}`] : []),
      'END:VEVENT'
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

// Bezoeken met ticket- en klantgegevens erbij.
export async function enrichVisits(visits) {
  const supabase = getSupabase()
  const ticketIds = [...new Set(visits.map(v => v.ticket_id).filter(Boolean))]
  const clientIds = [...new Set(visits.map(v => v.client_id).filter(Boolean))]
  const [tickets, clients] = await Promise.all([
    ticketIds.length ? supabase.from('tickets').select('id, title, contact_id').in('id', ticketIds) : { data: [] },
    clientIds.length ? supabase.from('clients').select('id, name, address, phone').in('id', clientIds) : { data: [] }
  ])
  const ticketOf = new Map((tickets.data || []).map(t => [t.id, t]))
  const clientOf = new Map((clients.data || []).map(c => [c.id, c]))
  const contactIds = [...new Set((tickets.data || []).map(t => t.contact_id).filter(Boolean))]
  const contacts = contactIds.length ? (await supabase.from('client_contacts').select('id, name, phone').in('id', contactIds)).data || [] : []
  const contactOf = new Map(contacts.map(c => [c.id, c]))
  return visits.map(v => {
    const t = ticketOf.get(v.ticket_id)
    const c = clientOf.get(v.client_id)
    const ct = t?.contact_id ? contactOf.get(t.contact_id) : null
    return {
      ...v,
      ticket_title: t?.title ?? null,
      client_name: c?.name ?? null,
      client_address: c?.address ?? null,
      contact: ct ? `${ct.name}${ct.phone ? ` (${ct.phone})` : ''}` : (c?.phone || null)
    }
  })
}
