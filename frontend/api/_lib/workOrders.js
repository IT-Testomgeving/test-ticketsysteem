// Werkbonnen: uitgevoerd werk, tijd en materialen, door de klant op het scherm ondertekend.
// Een ondertekende werkbon verandert niet meer; alleen een beheerder kan hem verwijderen.
import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'
import { getTicket, logEvents } from './events.js'
import { isDate } from './time.js'
import { createTimeEntry } from './timeEntry.js'
import { siteUrl } from './users.js'

const MAX_SIGNATURE = 400000 // tekens van de data-URL (~300 KB)
const MAX_MATERIALS = 30
const PNG_RE = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/

export function workOrderNumber(row) {
  return `WB-${String(row.work_date).slice(0, 4)}-${String(row.id).padStart(4, '0')}`
}

export function parseSignature(value) {
  if (typeof value !== 'string' || !value) return { error: 'De handtekening ontbreekt' }
  if (value.length > MAX_SIGNATURE) return { error: 'De handtekening is te groot' }
  const m = PNG_RE.exec(value)
  if (!m) return { error: 'Ongeldige handtekening' }
  const head = Buffer.from(m[1].slice(0, 12), 'base64')
  if (head.length < 8 || head[0] !== 0x89 || head.toString('latin1', 1, 4) !== 'PNG') return { error: 'Ongeldige handtekening' }
  return { value }
}

export function parseWorkOrder(body) {
  const b = body || {}
  if (!isDate(b.work_date)) return { error: 'Ongeldige datum' }
  const performed = typeof b.performed === 'string' ? b.performed.trim() : ''
  if (!performed) return { error: 'Beschrijf het uitgevoerde werk' }
  if (performed.length > 4000) return { error: 'Uitgevoerd werk is te lang (max. 4000 tekens)' }
  const minutes = Number(b.minutes)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return { error: 'Tijd moet tussen 1 minuut en 24 uur liggen' }
  const signer = typeof b.signer_name === 'string' ? b.signer_name.trim() : ''
  if (!signer) return { error: 'Naam van de ondertekenaar is verplicht' }
  if (signer.length > 120) return { error: 'Naam is te lang (max. 120 tekens)' }
  const materials = []
  for (const raw of Array.isArray(b.materials) ? b.materials : []) {
    const description = typeof raw?.description === 'string' ? raw.description.trim() : ''
    if (!description) continue
    if (description.length > 200) return { error: 'Omschrijving van materiaal is te lang (max. 200 tekens)' }
    const quantity = raw.quantity === undefined || raw.quantity === null || raw.quantity === '' ? 1 : Number(String(raw.quantity).replace(',', '.'))
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) return { error: `Ongeldig aantal bij "${description}"` }
    materials.push({ description, quantity })
  }
  if (materials.length > MAX_MATERIALS) return { error: `Maximaal ${MAX_MATERIALS} materiaalregels` }
  const signature = parseSignature(b.signature)
  if (signature.error) return signature
  if (b.book_time !== undefined && typeof b.book_time !== 'boolean') return { error: 'Ongeldige waarde voor uren boeken' }
  if (b.billable !== undefined && typeof b.billable !== 'boolean') return { error: 'Ongeldige waarde voor factureerbaar' }
  return {
    value: { work_date: b.work_date, performed, minutes, signer_name: signer, materials, signature: signature.value },
    bookTime: b.book_time !== false,
    billable: b.billable !== false
  }
}

const summary = row => {
  const { signature, ...rest } = row
  return { ...rest, work_date: String(row.work_date).slice(0, 10), number: workOrderNumber(row), has_signature: Boolean(signature) }
}

// GET/POST /api/tickets/:id/work-orders
export async function ticketWorkOrders(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { data, error } = await supabase.from('work_orders').select('*').eq('ticket_id', id).order('id', { ascending: false })
      if (error) return dbError(res, error)
      return res.status(200).json(data.map(summary))
    }

    const parsed = parseWorkOrder(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    let timeEntryId = null
    if (parsed.bookTime) {
      const { data: entry, error } = await createTimeEntry({
        ticket, userId: user.id, site: siteUrl(req),
        value: { work_date: parsed.value.work_date, minutes: parsed.value.minutes, billable: parsed.billable, description: `Werkbon: ${parsed.value.performed}`.slice(0, 500) }
      })
      if (error) return dbError(res, error)
      timeEntryId = entry.id
    }
    const { data, error } = await supabase.from('work_orders').insert({
      ...parsed.value,
      ticket_id: id,
      client_id: ticket.client_id ?? null,
      time_entry_id: timeEntryId,
      signed_at: new Date().toISOString(),
      created_by: user.id
    }).select('*').single()
    if (error) return dbError(res, error)
    await logEvents(id, user.id, [{ type: 'work_order', old_value: null, new_value: workOrderNumber(data) }])
    return res.status(201).json(summary(data))
  } catch (err) {
    return dbError(res, err)
  }
}

// GET /api/work-orders/:id -> alles voor de PDF ; DELETE (beheerder)
export async function workOrder(req, res) {
  if (!['GET', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'DELETE'])
  try {
    const user = await requireUser(req, res, req.method === 'DELETE' ? { role: 'beheerder' } : { staff: true })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const supabase = getSupabase()
    const { data: row, error } = await supabase.from('work_orders').select('*').eq('id', id).maybeSingle()
    if (error) return dbError(res, error)
    if (!row) return res.status(404).json({ error: 'Werkbon niet gevonden' })

    if (req.method === 'DELETE') {
      const { error: delError } = await supabase.from('work_orders').delete().eq('id', id)
      if (delError) return dbError(res, delError)
      await logEvents(row.ticket_id, user.id, [{ type: 'work_order', old_value: workOrderNumber(row), new_value: null }])
      return res.status(200).json({ message: 'Werkbon verwijderd' })
    }

    const [ticket, client, author] = await Promise.all([
      supabase.from('tickets').select('id, title, contact_id').eq('id', row.ticket_id).maybeSingle(),
      row.client_id ? supabase.from('clients').select('id, name, client_number, address').eq('id', row.client_id).maybeSingle() : { data: null },
      supabase.from('profiles').select('full_name, email').eq('id', row.created_by).maybeSingle()
    ])
    return res.status(200).json({
      ...row,
      work_date: String(row.work_date).slice(0, 10),
      number: workOrderNumber(row),
      ticket: ticket.data,
      client: client.data,
      engineer: author.data?.full_name || author.data?.email || 'ICTmyday'
    })
  } catch (err) {
    return dbError(res, err)
  }
}
