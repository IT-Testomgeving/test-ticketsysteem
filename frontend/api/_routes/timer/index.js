import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { getTicket } from '../../_lib/events.js'
import { siteUrl } from '../../_lib/users.js'
import { currentTimer, stopTimer } from '../../_lib/timer.js'

// GET    /api/timer -> lopende timer van mij (of null)
// POST   /api/timer { ticket_id } -> starten; een lopende timer op een ander ticket wordt eerst gestopt en geboekt
// DELETE /api/timer -> lopende timer weggooien zonder te boeken
export default async function handler(req, res) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()
    const current = await currentTimer(user.id)

    if (req.method === 'GET') {
      if (current.error) return res.status(200).json({ timer: null, available: false })
      return res.status(200).json({ timer: current.data, available: true })
    }
    if (current.error) return dbError(res, current.error)

    if (req.method === 'DELETE') {
      await supabase.from('timers').delete().eq('user_id', user.id)
      return res.status(200).json({ message: 'Timer weggegooid' })
    }

    const ticketId = parseId((readBody(req) || {}).ticket_id)
    if (!ticketId) return res.status(400).json({ error: 'Ongeldig ticket' })
    if (!(await getTicket(ticketId))) return res.status(404).json({ error: 'Ticket niet gevonden' })
    if (current.data?.ticket_id === ticketId) return res.status(200).json({ timer: current.data, stopped: null })

    let stopped = null
    if (current.data) stopped = await stopTimer({ userId: user.id, timer: current.data, site: siteUrl(req) })
    const { data, error } = await supabase.from('timers').insert({ user_id: user.id, ticket_id: ticketId, started_at: new Date().toISOString() }).select('*').single()
    if (error) return dbError(res, error)
    return res.status(201).json({ timer: data, stopped })
  } catch (err) {
    return dbError(res, err)
  }
}
