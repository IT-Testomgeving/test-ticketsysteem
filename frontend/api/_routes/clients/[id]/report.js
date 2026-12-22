import { getSupabase, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { fetchContracts } from '../../../_lib/contracts.js'
import { normalizeBundle, bundlePeriod } from '../../../_lib/bundles.js'

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/

// GET /api/clients/:id/report?month=YYYY-MM -> alles voor het maandoverzicht (PDF):
// klant, contract(en) in die maand, urenregels met ticket en collega, strippenkaart.
export default async function handler(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const clientId = parseId(req.query.id)
    if (!clientId) return res.status(400).json({ error: 'Ongeldige klant' })
    const m = MONTH_RE.exec(req.query.month || '')
    if (!m) return res.status(400).json({ error: 'Ongeldige maand (gebruik JJJJ-MM)' })
    const from = `${m[1]}-${m[2]}-01`
    const to = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().slice(0, 10)

    const supabase = getSupabase()
    const { data: client, error: cErr } = await supabase.from('clients').select('*').eq('id', clientId).maybeSingle()
    if (cErr) return dbError(res, cErr)
    if (!client) return res.status(404).json({ error: 'Klant niet gevonden' })

    const { data: tickets, error: tErr } = await supabase.from('tickets').select('id, title').eq('client_id', clientId)
    if (tErr) return dbError(res, tErr)
    const ticketIds = (tickets || []).map(t => t.id)
    const titleOf = new Map((tickets || []).map(t => [t.id, t.title]))

    let entries = []
    if (ticketIds.length) {
      const { data, error } = await supabase.from('time_entries').select('*').in('ticket_id', ticketIds)
      if (error) return dbError(res, error)
      entries = (data || []).map(e => ({ ...e, work_date: String(e.work_date).slice(0, 10) }))
    }
    const { data: profiles } = await supabase.from('profiles').select('id, full_name, email')
    const nameOf = new Map((profiles || []).map(p => [p.id, p.full_name || p.email]))

    const { contracts } = await fetchContracts(clientId)
    const inMonth = contracts
      .filter(c => c.start_date <= to && (!c.end_date || c.end_date >= from))
      .sort((a, b) => (a.start_date < b.start_date ? 1 : -1))

    const { data: bundles, error: bErr } = await supabase.from('hour_bundles').select('*').eq('client_id', clientId)
    if (bErr) console.error('Strippenkaart ophalen mislukt:', bErr.message)

    // Uurtarief per regel: het contract dat op die dag gold.
    const rateOn = date => inMonth.find(c => c.start_date <= date && (!c.end_date || c.end_date >= date))?.hourly_rate ?? null
    const lines = entries
      .filter(e => e.work_date >= from && e.work_date <= to)
      .sort((a, b) => (a.work_date < b.work_date ? -1 : a.work_date > b.work_date ? 1 : a.ticket_id - b.ticket_id || a.id - b.id))
      .map(e => {
        const rate = e.billable ? rateOn(e.work_date) : null
        return {
          id: e.id,
          work_date: e.work_date,
          ticket_id: e.ticket_id,
          ticket_title: titleOf.get(e.ticket_id) || '',
          user_name: nameOf.get(e.user_id) || 'Onbekend',
          description: e.description || '',
          minutes: e.minutes,
          billable: e.billable,
          rate,
          amount: rate === null ? null : Math.round((e.minutes / 60) * rate * 100) / 100
        }
      })

    const billable = lines.filter(l => l.billable).reduce((t, l) => t + l.minutes, 0)
    const total = lines.reduce((t, l) => t + l.minutes, 0)
    const amounts = lines.filter(l => l.amount !== null)
    return res.status(200).json({
      month: `${m[1]}-${m[2]}`,
      from,
      to,
      client: { id: client.id, name: client.name, client_number: client.client_number, address: client.address },
      contracts: inMonth.map(c => ({ id: c.id, name: c.name, type: c.type, hourly_rate: c.hourly_rate, start_date: c.start_date, end_date: c.end_date })),
      lines,
      totals: {
        minutes: total,
        billable_minutes: billable,
        non_billable_minutes: total - billable,
        amount: amounts.length ? Math.round(amounts.reduce((t, l) => t + l.amount, 0) * 100) / 100 : null,
        unpriced_billable_minutes: lines.filter(l => l.billable && l.amount === null).reduce((t, l) => t + l.minutes, 0)
      },
      bundle: bErr ? null : bundlePeriod((bundles || []).map(normalizeBundle), entries, from, to)
    })
  } catch (err) {
    return dbError(res, err)
  }
}
