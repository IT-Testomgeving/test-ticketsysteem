import { getSupabase } from './supabase.js'
import { isDate } from './time.js'

const day = value => String(value).slice(0, 10)

export function parseBundle(body) {
  const b = body || {}
  const hours = Number(String(b.hours ?? '').replace(',', '.'))
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 10000) return { error: 'Aantal uren moet tussen 0,25 en 10.000 liggen' }
  const minutes = Math.round(hours * 60)
  if (!isDate(b.purchase_date)) return { error: 'Ongeldige aankoopdatum' }
  let price = null
  if (b.price !== undefined && b.price !== null && b.price !== '') {
    price = Number(String(b.price).replace(',', '.'))
    if (!Number.isFinite(price) || price < 0 || price > 10000000) return { error: 'Ongeldige prijs' }
    price = Math.round(price * 100) / 100
  }
  if (b.notes !== undefined && b.notes !== null && typeof b.notes !== 'string') return { error: 'Ongeldige notitie' }
  const notes = (b.notes || '').trim()
  if (notes.length > 500) return { error: 'Notitie is te lang (max. 500 tekens)' }
  return { value: { minutes, purchase_date: b.purchase_date, price, notes: notes || null } }
}

export const normalizeBundle = b => ({ ...b, purchase_date: day(b.purchase_date), price: b.price === null || b.price === undefined ? null : Number(b.price) })

// Saldo per klant. Telt factureerbare uren op tickets van de klant vanaf de eerste bundel.
// Geeft een Map clientId -> { purchased, used, balance, since, bundles } (alleen klanten met bundels).
export async function bundleSummaries(clientId) {
  const supabase = getSupabase()
  let bq = supabase.from('hour_bundles').select('*')
  if (clientId) bq = bq.eq('client_id', clientId)
  const { data: bundles, error } = await bq
  if (error) {
    console.error('Strippenkaarten ophalen mislukt:', error.message)
    return new Map()
  }
  const result = new Map()
  for (const raw of bundles || []) {
    const b = normalizeBundle(raw)
    if (!result.has(b.client_id)) result.set(b.client_id, { purchased: 0, used: 0, balance: 0, since: b.purchase_date, bundles: [] })
    const s = result.get(b.client_id)
    s.purchased += b.minutes
    if (b.purchase_date < s.since) s.since = b.purchase_date
    s.bundles.push(b)
  }
  if (!result.size) return result

  let tq = supabase.from('tickets').select('id, client_id')
  if (clientId) tq = tq.eq('client_id', clientId)
  const [{ data: tickets, error: tErr }, { data: entries, error: eErr }] = await Promise.all([
    tq,
    supabase.from('time_entries').select('ticket_id, minutes, billable, work_date')
  ])
  if (tErr || eErr) {
    console.error('Verbruik ophalen mislukt:', (tErr || eErr).message)
  } else {
    const clientOf = new Map((tickets || []).map(t => [t.id, t.client_id]))
    for (const e of entries || []) {
      const s = result.get(clientOf.get(e.ticket_id))
      if (s && e.billable && day(e.work_date) >= s.since) s.used += e.minutes
    }
  }
  for (const s of result.values()) {
    s.balance = s.purchased - s.used
    s.bundles.sort((a, b) => (a.purchase_date < b.purchase_date ? 1 : a.purchase_date > b.purchase_date ? -1 : b.id - a.id))
  }
  return result
}

// Strippenkaart over één periode (bijv. een maand): beginsaldo, bijgekocht, verbruikt, eindsaldo.
// entries = alle urenregels op tickets van deze klant (met work_date, minutes, billable).
export function bundlePeriod(bundles, entries, from, to) {
  if (!bundles.length) return null
  const since = bundles.reduce((min, b) => (b.purchase_date < min ? b.purchase_date : min), bundles[0].purchase_date)
  const counted = entries.filter(e => e.billable && day(e.work_date) >= since)
  const sum = (list, key) => list.reduce((total, x) => total + x[key], 0)
  const opening = sum(bundles.filter(b => b.purchase_date < from), 'minutes') - sum(counted.filter(e => day(e.work_date) < from), 'minutes')
  const bought = sum(bundles.filter(b => b.purchase_date >= from && b.purchase_date <= to), 'minutes')
  const used = sum(counted.filter(e => day(e.work_date) >= from && day(e.work_date) <= to), 'minutes')
  return { since, opening, bought, used, closing: opening + bought - used }
}
