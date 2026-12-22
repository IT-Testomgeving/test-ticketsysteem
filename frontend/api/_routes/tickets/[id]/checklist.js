import { readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { getTicket } from '../../../_lib/events.js'
import { parseChecklist, addChecklistItems, checklistFor, MAX_CHECKLIST } from '../../../_lib/templates.js'
import { notifyChange } from '../../../_lib/realtime.js'

// POST /api/tickets/:id/checklist { text } of { items: [...] } -> regels toevoegen
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })
    const body = readBody(req) || {}
    const parsed = parseChecklist(body.items ?? (typeof body.text === 'string' ? [body.text] : null))
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    if (!parsed.value.length) return res.status(400).json({ error: 'Vul een checklistregel in' })
    if (!(await getTicket(id))) return res.status(404).json({ error: 'Ticket niet gevonden' })
    const existing = await checklistFor(id)
    if (existing.length + parsed.value.length > MAX_CHECKLIST) return res.status(400).json({ error: `Maximaal ${MAX_CHECKLIST} checklistregels` })
    const items = await addChecklistItems(id, parsed.value)
    await notifyChange(id, 'checklist')
    return res.status(201).json(items)
  } catch (err) {
    return dbError(res, err)
  }
}
