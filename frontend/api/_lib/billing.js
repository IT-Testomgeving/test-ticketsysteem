// Facturatie: factureerbare uren per maand, met tarief uit het contract en een vinkje "gefactureerd",
// zodat uren nooit twee keer op een factuur komen.
import { getSupabase, readBody, methodNotAllowed, dbError, parseId } from './supabase.js'
import { requireUser } from './auth.js'
import { fetchContracts, activeContract } from './contracts.js'

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/
const MAX_IDS = 2000

export function monthRange(month) {
  const m = MONTH_RE.exec(month || '')
  if (!m) return null
  const from = `${m[1]}-${m[2]}-01`
  const to = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().slice(0, 10)
  return { from, to }
}

const round2 = n => Math.round(n * 100) / 100

// Hoe een regel wordt afgerekend, op basis van het contract op die dag.
export function billingMethod(contract) {
  if (!contract) return 'Geen contract'
  if (contract.type === 'Strippenkaart') return 'Strippenkaart'
  if (contract.hourly_rate !== null && contract.hourly_rate !== undefined) return 'Uurtarief'
  return contract.type
}

export async function billingLines(month) {
  const range = monthRange(month)
  const supabase = getSupabase()
  const { data: entries, error } = await supabase.from('time_entries').select('*')
    .gte('work_date', range.from).lte('work_date', range.to)
  if (error) throw error
  const billable = (entries || []).filter(e => e.billable).map(e => ({ ...e, work_date: String(e.work_date).slice(0, 10) }))
  const ticketIds = [...new Set(billable.map(e => e.ticket_id))]
  const [tickets, clients, profiles, contracts] = await Promise.all([
    ticketIds.length ? supabase.from('tickets').select('id, title, client_id, project_id').in('id', ticketIds) : { data: [] },
    supabase.from('clients').select('id, name, client_number'),
    supabase.from('profiles').select('id, full_name, email'),
    fetchContracts()
  ])
  if (tickets.error) throw tickets.error
  const ticketOf = new Map((tickets.data || []).map(t => [t.id, t]))
  const clientOf = new Map((clients.data || []).map(c => [c.id, c]))
  const nameOf = new Map((profiles.data || []).map(p => [p.id, p.full_name || p.email]))

  return billable
    .map(e => {
      const ticket = ticketOf.get(e.ticket_id) || {}
      const clientId = ticket.client_id ?? null
      const contract = activeContract(contracts.contracts, clientId, e.work_date)
      const method = billingMethod(contract)
      const rate = method === 'Uurtarief' ? contract.hourly_rate : null
      return {
        id: e.id,
        work_date: e.work_date,
        client_id: clientId,
        client_name: clientId ? clientOf.get(clientId)?.name || 'Onbekende klant' : 'Geen klant',
        client_number: clientId ? clientOf.get(clientId)?.client_number || null : null,
        ticket_id: e.ticket_id,
        ticket_title: ticket.title || '',
        user_name: nameOf.get(e.user_id) || 'Onbekend',
        description: e.description || '',
        minutes: e.minutes,
        method,
        contract_name: contract?.name || null,
        rate,
        amount: rate === null ? null : round2((e.minutes / 60) * rate),
        invoiced_at: e.invoiced_at || null,
        invoice_ref: e.invoice_ref || null
      }
    })
    .sort((a, b) => a.client_name.localeCompare(b.client_name, 'nl') || (a.work_date < b.work_date ? -1 : a.work_date > b.work_date ? 1 : a.id - b.id))
}

export function summarize(lines) {
  const map = new Map()
  for (const l of lines) {
    const key = l.client_id ?? 0
    const row = map.get(key) || {
      client_id: l.client_id, client_name: l.client_name, client_number: l.client_number,
      methods: new Set(), minutes: 0, amount: 0, open_minutes: 0, open_amount: 0, open_lines: 0, lines: 0, unpriced_minutes: 0
    }
    row.lines++
    row.minutes += l.minutes
    row.methods.add(l.method)
    if (l.amount !== null) row.amount += l.amount
    else row.unpriced_minutes += l.minutes
    if (!l.invoiced_at) {
      row.open_lines++
      row.open_minutes += l.minutes
      if (l.amount !== null) row.open_amount += l.amount
    }
    map.set(key, row)
  }
  return [...map.values()].map(r => ({ ...r, methods: [...r.methods], amount: round2(r.amount), open_amount: round2(r.open_amount) }))
}

// GET /api/billing?month=YYYY-MM -> regels en overzicht per klant
export async function billing(req, res) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    if (!monthRange(req.query.month)) return res.status(400).json({ error: 'Ongeldige maand (gebruik JJJJ-MM)' })
    const lines = await billingLines(req.query.month)
    return res.status(200).json({ month: req.query.month, lines, clients: summarize(lines) })
  } catch (err) {
    return dbError(res, err)
  }
}

// POST /api/billing/invoice -> regels als gefactureerd markeren (of terugzetten met undo: true)
// { entry_ids: [..] } of { month, client_id } (alle open regels van die klant in die maand), plus invoice_ref.
export async function billingInvoice(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res, { role: 'beheerder' })
    if (!user) return
    const b = readBody(req)
    if (!b) return res.status(400).json({ error: 'Ongeldige JSON' })
    const undo = b.undo === true
    let ref = null
    if (!undo && b.invoice_ref !== undefined && b.invoice_ref !== null && b.invoice_ref !== '') {
      if (typeof b.invoice_ref !== 'string' || b.invoice_ref.trim().length > 60) return res.status(400).json({ error: 'Factuurnummer is te lang (max. 60 tekens)' })
      ref = b.invoice_ref.trim() || null
    }

    let ids
    if (Array.isArray(b.entry_ids)) {
      ids = [...new Set(b.entry_ids.map(parseId))]
      if (!ids.length || ids.includes(null) || ids.length > MAX_IDS) return res.status(400).json({ error: 'Ongeldige urenregels' })
    } else {
      if (!monthRange(b.month)) return res.status(400).json({ error: 'Ongeldige maand (gebruik JJJJ-MM)' })
      const clientId = b.client_id === null ? null : parseId(b.client_id)
      if (b.client_id !== null && !clientId) return res.status(400).json({ error: 'Ongeldige klant' })
      const lines = await billingLines(b.month)
      ids = lines.filter(l => (l.client_id ?? null) === clientId && (undo ? l.invoiced_at : !l.invoiced_at)).map(l => l.id)
      if (!ids.length) return res.status(400).json({ error: undo ? 'Geen gefactureerde regels om terug te zetten' : 'Geen open regels voor deze klant in deze maand' })
    }

    const supabase = getSupabase()
    const { data: rows, error: findError } = await supabase.from('time_entries').select('id, billable, invoiced_at').in('id', ids)
    if (findError) return dbError(res, findError)
    if (rows.length !== ids.length) return res.status(404).json({ error: 'Niet alle urenregels gevonden' })
    if (rows.some(r => !r.billable)) return res.status(400).json({ error: 'Niet-factureerbare uren kun je niet factureren' })
    if (!undo && rows.some(r => r.invoiced_at)) return res.status(409).json({ error: 'Een of meer regels zijn al gefactureerd' })

    const changes = undo
      ? { invoiced_at: null, invoice_ref: null, invoiced_by: null }
      : { invoiced_at: new Date().toISOString(), invoice_ref: ref, invoiced_by: user.id }
    const { data, error } = await supabase.from('time_entries').update(changes).in('id', ids).select('id')
    if (error) return dbError(res, error)
    return res.status(200).json({ count: data.length, message: undo ? `${data.length} regels teruggezet naar open` : `${data.length} regels gemarkeerd als gefactureerd` })
  } catch (err) {
    return dbError(res, err)
  }
}
