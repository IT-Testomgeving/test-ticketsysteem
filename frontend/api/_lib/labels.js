// Vrije labels op tickets, zoals "wacht op levering" of "herhaalprobleem".
import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from './supabase.js'
import { requireUser } from './auth.js'
import { logEvents } from './events.js'

export const MAX_LABELS = 10
export const MAX_LABEL_LENGTH = 30
const LABEL_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._/&+-]*$/u

// Schoont een lijst labels op: spaties, dubbele (hoofdletterongevoelig) en lege eruit.
export function parseLabels(value) {
  if (!Array.isArray(value)) return { error: 'Labels moeten een lijst zijn' }
  const out = []
  const seen = new Set()
  for (const raw of value) {
    if (typeof raw !== 'string') return { error: 'Ongeldig label' }
    const label = raw.trim().replace(/\s+/g, ' ')
    if (!label) continue
    if (label.length > MAX_LABEL_LENGTH) return { error: `Een label is maximaal ${MAX_LABEL_LENGTH} tekens` }
    if (!LABEL_RE.test(label)) return { error: `Label "${label}" bevat tekens die niet zijn toegestaan` }
    const key = label.toLocaleLowerCase('nl')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  if (out.length > MAX_LABELS) return { error: `Maximaal ${MAX_LABELS} labels per ticket` }
  return { value: out }
}

// PUT /api/tickets/:id/labels { labels: [...] }
export async function ticketLabels(req, res) {
  if (req.method !== 'PUT') return methodNotAllowed(res, ['PUT'])
  try {
    const user = await requireUser(req, res, { staff: true })
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig nummer' })
    const parsed = parseLabels((readBody(req) || {}).labels)
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const supabase = getSupabase()
    const { data: ticket, error: findError } = await supabase.from('tickets').select('id, labels').eq('id', id).maybeSingle()
    if (findError) return dbError(res, findError)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const before = ticket.labels || []
    const { error } = await supabase.from('tickets')
      .update({ labels: parsed.value, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', id)
    if (error) return dbError(res, error)
    const lower = list => list.map(l => l.toLocaleLowerCase('nl'))
    const added = parsed.value.filter(l => !lower(before).includes(l.toLocaleLowerCase('nl')))
    const removed = before.filter(l => !lower(parsed.value).includes(l.toLocaleLowerCase('nl')))
    const events = [
      ...added.map(l => ({ type: 'label', old_value: null, new_value: l })),
      ...removed.map(l => ({ type: 'label', old_value: l, new_value: null }))
    ]
    if (events.length) await logEvents(id, user.id, events)
    return res.status(200).json({ labels: parsed.value })
  } catch (err) {
    return dbError(res, err)
  }
}
