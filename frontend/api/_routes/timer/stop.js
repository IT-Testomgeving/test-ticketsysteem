import { readBody, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { siteUrl } from '../../_lib/users.js'
import { currentTimer, stopTimer } from '../../_lib/timer.js'

// POST /api/timer/stop { description?, billable? } -> stoppen en boeken als urenregel
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const current = await currentTimer(user.id)
    if (current.error) return dbError(res, current.error)
    if (!current.data) return res.status(404).json({ error: 'Er loopt geen timer' })
    const body = readBody(req) || {}
    if (body.description !== undefined && body.description !== null && typeof body.description !== 'string') return res.status(400).json({ error: 'Ongeldige omschrijving' })
    if (body.billable !== undefined && typeof body.billable !== 'boolean') return res.status(400).json({ error: 'Ongeldige waarde voor factureerbaar' })
    const description = (body.description || '').trim().slice(0, 500)
    const result = await stopTimer({ userId: user.id, timer: current.data, description, billable: body.billable ?? true, site: siteUrl(req) })
    return res.status(200).json(result)
  } catch (err) {
    return dbError(res, err)
  }
}
