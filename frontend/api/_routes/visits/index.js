import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseVisit, conflictsFor, enrichVisits } from '../../_lib/visits.js'
import { logEvents } from '../../_lib/events.js'

// GET  /api/visits?from=ISO&to=ISO&user_id=&ticket_id= -> bezoeken
// POST /api/visits -> bezoek plannen
export default async function handler(req, res) {
  if (!['GET', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const supabase = getSupabase()

    if (req.method === 'GET') {
      const { from, to, user_id: userId, ticket_id: ticketId } = req.query || {}
      let query = supabase.from('visits').select('*').order('starts_at', { ascending: true })
      if (from) { if (Number.isNaN(Date.parse(from))) return res.status(400).json({ error: 'Ongeldige periode' }); query = query.gte('ends_at', new Date(from).toISOString()) }
      if (to) { if (Number.isNaN(Date.parse(to))) return res.status(400).json({ error: 'Ongeldige periode' }); query = query.lt('starts_at', new Date(to).toISOString()) }
      if (userId) query = query.eq('user_id', userId)
      if (ticketId) {
        const id = parseId(ticketId)
        if (!id) return res.status(400).json({ error: 'Ongeldig ticket' })
        query = query.eq('ticket_id', id)
      }
      const { data, error } = await query
      if (error) {
        console.error('Bezoeken ophalen mislukt:', error.message)
        return res.status(200).json([])
      }
      return res.status(200).json(await enrichVisits(data))
    }

    const parsed = await parseVisit(readBody(req))
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const { data, error } = await supabase.from('visits').insert({ ...parsed.value, created_by: user.id }).select('*').single()
    if (error) return dbError(res, error)
    const conflicts = await conflictsFor(data, data.id)
    await logEvents(data.ticket_id, user.id, [{ type: 'visit_planned', old_value: null, new_value: data.starts_at }])
    return res.status(201).json({ ...(await enrichVisits([data]))[0], conflicts })
  } catch (err) {
    return dbError(res, err)
  }
}
