import { readBody, parseId, methodNotAllowed, dbError } from '../../../_lib/supabase.js'
import { requireUser } from '../../../_lib/auth.js'
import { getTicket } from '../../../_lib/events.js'
import { parseEntry } from '../../../_lib/time.js'
import { createTimeEntry } from '../../../_lib/timeEntry.js'
import { siteUrl } from '../../../_lib/users.js'

// POST /api/tickets/:id/time { work_date, minutes, description?, billable? }
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  try {
    const user = await requireUser(req, res)
    if (!user) return

    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig ticketnummer' })

    const parsed = parseEntry(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })

    const ticket = await getTicket(id)
    if (!ticket) return res.status(404).json({ error: 'Ticket niet gevonden' })

    const { data, error } = await createTimeEntry({ ticket, userId: user.id, value: parsed.value, site: siteUrl(req) })
    if (error) return dbError(res, error)

    return res.status(201).json(data)
  } catch (err) {
    return dbError(res, err)
  }
}
