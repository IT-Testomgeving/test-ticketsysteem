import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { createTicketFromTask } from '../../_lib/recurring.js'

// POST /api/recurring/run { id } -> ticket voor deze taak nu aanmaken (planning blijft gelijk)
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(readBody(req)?.id)
    if (!id) return res.status(400).json({ error: 'Ongeldige taak' })

    const { data: task } = await getSupabase().from('recurring_tasks').select('*').eq('id', id).maybeSingle()
    if (!task) return res.status(404).json({ error: 'Taak niet gevonden' })

    const ticket = await createTicketFromTask(task, { actorId: user.id, req })
    return res.status(201).json({ ticket_id: ticket.id })
  } catch (err) {
    return dbError(res, err)
  }
}
