import { getSupabase } from './supabase.js'
import { isDate } from './time.js'

export const ASSET_TYPES = ['Laptop', 'Desktop', 'Monitor', 'Printer', 'Telefoon', 'Tablet', 'Server', 'Netwerk', 'Overig']
export const ASSET_STATUSES = ['In gebruik', 'Op voorraad', 'In reparatie', 'Afgeschreven']

const TEXT = { brand_model: 120, serial_number: 80, asset_tag: 40, location: 120, notes: 2000 }

export async function parseAsset(body, { partial = false, current = {} } = {}) {
  const b = body || {}
  const out = {}

  for (const [field, max] of Object.entries(TEXT)) {
    if (!(field in b)) continue
    if (b[field] !== null && typeof b[field] !== 'string') return { error: `Ongeldige waarde voor ${field}` }
    const v = (b[field] || '').trim()
    if (v.length > max) return { error: `${field} is te lang` }
    out[field] = v || null
  }
  if (!partial || 'brand_model' in b) {
    if (!out.brand_model) return { error: 'Merk/model is verplicht' }
  }
  if (!partial || 'type' in b) {
    if (!ASSET_TYPES.includes(b.type)) return { error: 'Ongeldig type' }
    out.type = b.type
  }
  if ('status' in b) {
    if (!ASSET_STATUSES.includes(b.status)) return { error: 'Ongeldige status' }
    out.status = b.status
  }
  for (const field of ['purchase_date', 'warranty_until']) {
    if (!(field in b)) continue
    if (b[field] === null || b[field] === '') out[field] = null
    else if (isDate(b[field])) out[field] = b[field]
    else return { error: 'Ongeldige datum' }
  }

  const supabase = getSupabase()
  if ('client_id' in b) {
    if (b.client_id === null || b.client_id === '') out.client_id = null
    else {
      const id = Number(b.client_id)
      const { data } = await supabase.from('clients').select('id').eq('id', id).maybeSingle()
      if (!data) return { error: 'Klant niet gevonden' }
      out.client_id = id
    }
  }
  const clientId = 'client_id' in out ? out.client_id : current.client_id ?? null
  if ('contact_id' in b) {
    if (b.contact_id === null || b.contact_id === '') out.contact_id = null
    else {
      const { data } = await supabase.from('client_contacts').select('id, client_id').eq('id', Number(b.contact_id)).maybeSingle()
      if (!data || data.client_id !== clientId) return { error: 'Gebruiker hoort niet bij deze klant' }
      out.contact_id = data.id
    }
  } else if ('client_id' in out && out.client_id !== (current.client_id ?? null)) {
    out.contact_id = null
  }

  if (out.asset_tag) {
    let q = supabase.from('assets').select('id').eq('asset_tag', out.asset_tag)
    if (current.id) q = q.neq('id', current.id)
    const { data } = await q.maybeSingle()
    if (data) return { error: 'Dit assetnummer is al in gebruik' }
  }

  return { value: out }
}

export function normalizeAsset(a) {
  return {
    ...a,
    purchase_date: a.purchase_date ? String(a.purchase_date).slice(0, 10) : null,
    warranty_until: a.warranty_until ? String(a.warranty_until).slice(0, 10) : null
  }
}

// Apparaten die aan een ticket gekoppeld zijn (tolerant als de tabellen nog ontbreken).
export async function assetsForTicket(ticketId) {
  const supabase = getSupabase()
  const { data: links, error } = await supabase.from('ticket_assets').select('asset_id').eq('ticket_id', ticketId)
  if (error) return []
  const ids = links.map(l => l.asset_id)
  if (!ids.length) return []
  const { data } = await supabase.from('assets').select('*').in('id', ids)
  return (data || []).map(normalizeAsset)
}
