import { getSupabase, readBody, parseId, methodNotAllowed, dbError } from '../../_lib/supabase.js'
import { requireUser } from '../../_lib/auth.js'
import { parseVisit, conflictsFor, enrichVisits } from '../../_lib/visits.js'
import { logEvents } from '../../_lib/events.js'

// PATCH/DELETE /api/visits/:id
export default async function handler(req, res) {
  if (!['PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['PATCH', 'DELETE'])
  try {
    const user = await requireUser(req, res)
    if (!user) return
    const id = parseId(req.query.id)
    if (!id) return res.status(400).json({ error: 'Ongeldig bezoek' })
    const supabase = getSupabase()
    const { data: current } = await supabase.from('visits').select('*').eq('id', id).maybeSingle()
    if (!current) return res.status(404).json({ error: 'Bezoek niet gevonden' })

    if (req.method === 'DELETE') {
      const { error } = await supabase.from('visits').delete().eq('id', id)
      if (error) return dbError(res, error)
      await logEvents(current.ticket_id, user.id, [{ type: 'visit_cancelled', old_value: current.starts_at, new_value: null }])
      return res.status(200).json({ message: 'Bezoek verwijderd' })
    }
    const parsed = await parseVisit(readBody(req), { partial: true, current })
    if (parsed.error) return res.status(400).json({ error: parsed.error })
    const { data, error } = await supabase.from('visits').update({ ...parsed.value, updated_at: new Date().toISOString() })
      .eq('id', id).select('*').single()
    if (error) return dbError(res, error)
    if (data.starts_at !== current.starts_at) {
      await logEvents(data.ticket_id, user.id, [{ type: 'visit_moved', old_value: current.starts_at, new_value: data.starts_at }])
    }
    return res.status(200).json({ ...(await enrichVisits([data]))[0], conflicts: await conflictsFor(data, id) })
  } catch (err) {
    return dbError(res, err)
  }
}
